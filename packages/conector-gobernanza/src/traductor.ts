import {
  validarAsiento,
  type AsientoEntrada,
  type CuentaContable,
  type PeriodoContable,
} from '@ca/nucleo-contable';
import { loteGobernanzaSchema, type LoteGobernanza } from './esquema.js';

export interface RegistroRechazado {
  origen_registro_id: string;
  errores: string[];
}

export interface ResultadoTraduccionLote {
  referencia_lote: string;
  origen_sistema: string;
  asientos: AsientoEntrada[];
  rechazados: RegistroRechazado[];
}

function buscarPeriodoPorFecha(
  periodos: readonly PeriodoContable[],
  fecha: string,
): PeriodoContable | undefined {
  return periodos.find((p) => fecha >= p.fecha_inicio && fecha <= p.fecha_fin);
}

export function traducirLoteGobernanza(
  entrada: unknown,
  periodos: readonly PeriodoContable[],
  cuentas: readonly CuentaContable[],
  mapeoCuentas?: ReadonlyMap<string, string>,
): ResultadoTraduccionLote {
  const lote: LoteGobernanza = loteGobernanzaSchema.parse(entrada);
  const cuentasPorCodigo = new Map(cuentas.map((c) => [c.codigo, c]));
  const cuentasPorId = new Map(cuentas.map((c) => [c.id, c]));

  const asientos: AsientoEntrada[] = [];
  const rechazados: RegistroRechazado[] = [];

  for (const reg of lote.registros) {
    const errores: string[] = [];
    const periodo = buscarPeriodoPorFecha(periodos, reg.fecha_contable);

    if (!periodo) {
      errores.push(`No existe período contable para la fecha ${reg.fecha_contable}`);
    }

    const lineasTraducidas = reg.lineas.map((linea, idx) => {
      const codigoFinal = mapeoCuentas?.get(linea.cuenta_codigo) ?? linea.cuenta_codigo;
      const cuenta = cuentasPorCodigo.get(codigoFinal);
      if (!cuenta) {
        errores.push(`Línea ${idx + 1}: código de cuenta "${codigoFinal}" no existe en el plan`);
      }
      return {
        cuenta_id: cuenta?.id ?? '',
        descripcion: linea.descripcion ?? null,
        debe_original: linea.debe_funcional,
        haber_original: linea.haber_funcional,
        debe_funcional: linea.debe_funcional,
        haber_funcional: linea.haber_funcional,
        contraparte_nit: linea.contraparte_nit ?? null,
        documento_tipo: linea.documento_tipo ?? null,
        documento_numero: linea.documento_numero ?? null,
      };
    });

    if (errores.length > 0 || !periodo) {
      rechazados.push({ origen_registro_id: reg.origen_registro_id, errores });
      continue;
    }

    const asiento: AsientoEntrada = {
      periodo_id: periodo.id,
      tipo: reg.familia === 'ingreso' ? 'ingreso' : 'egreso',
      fecha_contable: reg.fecha_contable,
      glosa: reg.glosa,
      moneda_transaccion: reg.moneda_transaccion,
      tipo_cambio: reg.tipo_cambio,
      lineas: lineasTraducidas,
      origen_sistema: lote.origen_sistema,
      origen_registro_id: reg.origen_registro_id,
      origen_instancia_id: reg.origen_instancia_id,
      origen_huella_cierre: reg.origen_huella_cierre,
    };

    const validacion = validarAsiento(asiento, periodo, cuentasPorId);
    if (!validacion.valido) {
      rechazados.push({
        origen_registro_id: reg.origen_registro_id,
        errores: validacion.errores,
      });
      continue;
    }

    asientos.push(asiento);
  }

  return {
    referencia_lote: lote.referencia_lote,
    origen_sistema: lote.origen_sistema,
    asientos,
    rechazados,
  };
}
