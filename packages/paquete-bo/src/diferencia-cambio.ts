import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto, type SaldoNormal } from '@ca/nucleo-contable';

const CERO = new Decimal(0);

export interface PartidaMonedaExtranjera {
  cuenta_codigo: string;
  cuenta_nombre: string;
  saldo_normal: SaldoNormal;
  moneda_original: string;
  saldo_original: string;
  saldo_funcional_libros: string;
}

export interface LineaAjusteCambio {
  cuenta_codigo: string;
  descripcion: string;
  debe_funcional: string;
  haber_funcional: string;
}

export interface ResultadoDiferenciaCambio {
  tipo_cambio_cierre: string;
  ganancia_total: string;
  perdida_total: string;
  efecto_neto: string;
  lineas_propuestas: LineaAjusteCambio[];
}

export const CUENTA_DIFERENCIA_CAMBIO_GANANCIA = '4.2.1.02';
export const CUENTA_DIFERENCIA_CAMBIO_PERDIDA = '5.4.1.03';

/**
 * Calcula el ajuste por diferencias de cambio de partidas monetarias en moneda extranjera
 * al cierre de período (NIC 21 / NC 6 Bolivia) y propone un asiento cuadrado.
 */
export function calcularAjusteDiferenciaCambio(
  partidas: readonly PartidaMonedaExtranjera[],
  tipoCambioCierre: string,
): ResultadoDiferenciaCambio {
  const tasa = parsearMonto(tipoCambioCierre, 'tipoCambioCierre');
  if (tasa.lte(0)) {
    throw new Error('El tipo de cambio de cierre debe ser estrictamente positivo');
  }

  const lineas: LineaAjusteCambio[] = [];
  let gananciaTotal = CERO;
  let perdidaTotal = CERO;

  for (const p of partidas) {
    const saldoOrig = parsearMonto(p.saldo_original, 'saldo_original');
    const saldoLibros = parsearMonto(p.saldo_funcional_libros, 'saldo_funcional_libros');
    const saldoRevaluado = saldoOrig.mul(tasa).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const diferencia = saldoRevaluado.minus(saldoLibros);

    if (diferencia.eq(0)) continue;

    const monto = diferencia.abs();
    const esGanancia =
      (p.saldo_normal === 'deudor' && diferencia.gt(0)) ||
      (p.saldo_normal === 'acreedor' && diferencia.lt(0));

    if (esGanancia) {
      gananciaTotal = gananciaTotal.plus(monto);
      if (p.saldo_normal === 'deudor') {
        lineas.push({
          cuenta_codigo: p.cuenta_codigo,
          descripcion: `Actualización ${p.moneda_original} a TC ${tipoCambioCierre} (${p.cuenta_nombre})`,
          debe_funcional: formatearMonto(monto),
          haber_funcional: '0.00',
        });
      } else {
        lineas.push({
          cuenta_codigo: p.cuenta_codigo,
          descripcion: `Actualización ${p.moneda_original} a TC ${tipoCambioCierre} (${p.cuenta_nombre})`,
          debe_funcional: formatearMonto(monto),
          haber_funcional: '0.00',
        });
      }
      lineas.push({
        cuenta_codigo: CUENTA_DIFERENCIA_CAMBIO_GANANCIA,
        descripcion: `Diferencia de cambio (ganancia) — ${p.cuenta_codigo}`,
        debe_funcional: '0.00',
        haber_funcional: formatearMonto(monto),
      });
    } else {
      perdidaTotal = perdidaTotal.plus(monto);
      lineas.push({
        cuenta_codigo: CUENTA_DIFERENCIA_CAMBIO_PERDIDA,
        descripcion: `Diferencia de cambio (pérdida) — ${p.cuenta_codigo}`,
        debe_funcional: formatearMonto(monto),
        haber_funcional: '0.00',
      });
      lineas.push({
        cuenta_codigo: p.cuenta_codigo,
        descripcion: `Actualización ${p.moneda_original} a TC ${tipoCambioCierre} (${p.cuenta_nombre})`,
        debe_funcional: '0.00',
        haber_funcional: formatearMonto(monto),
      });
    }
  }

  return {
    tipo_cambio_cierre: tipoCambioCierre,
    ganancia_total: formatearMonto(gananciaTotal),
    perdida_total: formatearMonto(perdidaTotal),
    efecto_neto: formatearMonto(gananciaTotal.minus(perdidaTotal)),
    lineas_propuestas: lineas,
  };
}
