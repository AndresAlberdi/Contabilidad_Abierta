import { Decimal } from 'decimal.js';

const PATRON_MONTO = /^-?\d+(\.\d{1,6})?$/;

export function parsearMonto(valor: string, nombreCampo = 'monto'): Decimal {
  const limpio = valor.trim();
  if (!PATRON_MONTO.test(limpio)) {
    throw new Error(`Formato decimal inválido para ${nombreCampo}: "${valor}"`);
  }
  return new Decimal(limpio);
}

export function formatearMonto(valor: Decimal, decimales = 2): string {
  return valor.toDecimalPlaces(decimales, Decimal.ROUND_HALF_UP).toFixed(decimales);
}

export function convertirAMonedaFuncional(
  montoOriginal: string,
  tipoCambio: string,
  decimales = 2,
): string {
  const original = parsearMonto(montoOriginal, 'montoOriginal');
  const tasa = parsearMonto(tipoCambio, 'tipoCambio');
  if (tasa.lte(0)) {
    throw new Error('El tipo de cambio debe ser estrictamente positivo');
  }
  return formatearMonto(original.mul(tasa), decimales);
}

export function sumarMontos(valores: string[]): Decimal {
  return valores.reduce((acc, actual) => acc.plus(parsearMonto(actual)), new Decimal(0));
}
