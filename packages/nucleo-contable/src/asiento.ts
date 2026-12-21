import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from './dinero.js';
import type {
  AsientoEntrada,
  CuentaContable,
  LineaAsientoEntrada,
  PeriodoContable,
  ResultadoValidacionAsiento,
} from './tipos.js';

const CERO = new Decimal(0);
const PATRON_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const PATRON_SHA256 = /^[0-9a-f]{64}$/;

export function validarAsiento(
  asiento: AsientoEntrada,
  periodo: PeriodoContable,
  cuentasPorId: ReadonlyMap<string, CuentaContable>,
): ResultadoValidacionAsiento {
  const errores: string[] = [];

  if (!asiento.glosa.trim()) {
    errores.push('La glosa del asiento es obligatoria');
  }

  if (!PATRON_FECHA_ISO.test(asiento.fecha_contable)) {
    errores.push(`Fecha contable inválida: ${asiento.fecha_contable}`);
  } else if (
    asiento.fecha_contable < periodo.fecha_inicio ||
    asiento.fecha_contable > periodo.fecha_fin
  ) {
    errores.push(
      `La fecha contable ${asiento.fecha_contable} está fuera del período (${periodo.fecha_inicio} a ${periodo.fecha_fin})`,
    );
  }

  if (periodo.estado === 'cerrado') {
    errores.push('No se pueden registrar asientos en un período contable cerrado');
  }

  if (
    asiento.origen_huella_cierre !== undefined &&
    asiento.origen_huella_cierre !== null &&
    !PATRON_SHA256.test(asiento.origen_huella_cierre)
  ) {
    errores.push('La huella de cierre de origen debe ser un SHA-256 hexadecimal de 64 caracteres');
  }

  if (asiento.lineas.length < 2) {
    errores.push('Un asiento contable requiere al menos 2 líneas');
  }

  let totalDebe = CERO;
  let totalHaber = CERO;

  asiento.lineas.forEach((linea, indice) => {
    const numero = indice + 1;
    const cuenta = cuentasPorId.get(linea.cuenta_id);
    if (!cuenta) {
      errores.push(`Línea ${numero}: cuenta inexistente (${linea.cuenta_id})`);
    } else {
      if (!cuenta.imputable) {
        errores.push(`Línea ${numero}: la cuenta ${cuenta.codigo} no es imputable`);
      }
      if (!cuenta.activa) {
        errores.push(`Línea ${numero}: la cuenta ${cuenta.codigo} está inactiva`);
      }
    }

    let debe: Decimal;
    let haber: Decimal;
    try {
      debe = parsearMonto(linea.debe_funcional, `línea ${numero} debe_funcional`);
      haber = parsearMonto(linea.haber_funcional, `línea ${numero} haber_funcional`);
    } catch (err) {
      errores.push(err instanceof Error ? err.message : `Línea ${numero}: monto inválido`);
      return;
    }

    if (debe.lt(0) || haber.lt(0)) {
      errores.push(`Línea ${numero}: los importes no pueden ser negativos`);
      return;
    }

    const soloDebe = debe.gt(0) && haber.eq(0);
    const soloHaber = haber.gt(0) && debe.eq(0);
    if (!soloDebe && !soloHaber) {
      errores.push(
        `Línea ${numero}: debe registrar un importe positivo en el debe o en el haber, nunca en ambos ni cero`,
      );
      return;
    }

    totalDebe = totalDebe.plus(debe);
    totalHaber = totalHaber.plus(haber);
  });

  if (totalDebe.lte(0) || !totalDebe.eq(totalHaber)) {
    errores.push(
      `Asiento descuadrado: total debe (${formatearMonto(totalDebe)}) distinto de total haber (${formatearMonto(totalHaber)})`,
    );
  }

  return {
    valido: errores.length === 0,
    errores,
    total_debe: formatearMonto(totalDebe),
    total_haber: formatearMonto(totalHaber),
  };
}

export function construirContraasiento(
  asientoOriginal: AsientoEntrada,
  periodoId: string,
  fechaContable: string,
  glosa: string,
): AsientoEntrada {
  const lineasInvertidas: LineaAsientoEntrada[] = asientoOriginal.lineas.map((linea) => ({
    cuenta_id: linea.cuenta_id,
    centro_costo_id: linea.centro_costo_id ?? null,
    descripcion: linea.descripcion
      ? `Reversión: ${linea.descripcion}`
      : 'Contraasiento de reversión',
    debe_original: linea.haber_original ?? linea.haber_funcional,
    haber_original: linea.debe_original ?? linea.debe_funcional,
    debe_funcional: linea.haber_funcional,
    haber_funcional: linea.debe_funcional,
    contraparte_nit: linea.contraparte_nit ?? null,
    documento_tipo: linea.documento_tipo ?? null,
    documento_numero: linea.documento_numero ?? null,
  }));

  return {
    periodo_id: periodoId,
    tipo: 'reversion',
    fecha_contable: fechaContable,
    glosa,
    moneda_transaccion: asientoOriginal.moneda_transaccion ?? 'BOB',
    tipo_cambio: asientoOriginal.tipo_cambio ?? '1',
    lineas: lineasInvertidas,
  };
}
