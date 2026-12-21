import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from '@ca/nucleo-contable';

const CERO = new Decimal(0);
const UNO = new Decimal(1);

export type TipoPartidaNoMonetaria = 'activo_no_monetario' | 'capital' | 'reservas';

export interface PartidaNoMonetariaNc3 {
  cuenta_codigo: string;
  cuenta_nombre: string;
  tipo: TipoPartidaNoMonetaria;
  valor_libros: string;
}

export interface LineaAjusteNc3 {
  cuenta_codigo: string;
  descripcion: string;
  debe_funcional: string;
  haber_funcional: string;
}

export interface ResultadoAjusteNc3 {
  aplicado: boolean;
  factor_ufv: string;
  aitb_acreedor: string;
  aitb_deudor: string;
  aitb_neto: string;
  lineas_propuestas: LineaAjusteNc3[];
}

export const CUENTA_AITB_ACREEDOR = '4.2.1.04';
export const CUENTA_AITB_DEUDOR = '5.4.1.05';
export const CUENTA_AJUSTE_CAPITAL = '3.1.1.03';
export const CUENTA_AJUSTE_RESERVAS = '3.2.1.04';

/**
 * Motor de ajuste por inflación NC 3 (CTNAC Bolivia — UFV / AITB).
 * Parametrizable por gestión mediante `aplicarNc3` según vigencia de resoluciones del CTNAC.
 */
export function calcularAjusteInflacionNc3(
  partidas: readonly PartidaNoMonetariaNc3[],
  ufvInicial: string,
  ufvFinal: string,
  aplicarNc3: boolean,
): ResultadoAjusteNc3 {
  if (!aplicarNc3) {
    return {
      aplicado: false,
      factor_ufv: '1.00000',
      aitb_acreedor: '0.00',
      aitb_deudor: '0.00',
      aitb_neto: '0.00',
      lineas_propuestas: [],
    };
  }

  const ufvIni = parsearMonto(ufvInicial, 'ufvInicial');
  const ufvFin = parsearMonto(ufvFinal, 'ufvFinal');
  if (ufvIni.lte(0) || ufvFin.lte(0)) {
    throw new Error('Los índices UFV deben ser estrictamente positivos');
  }

  const factor = ufvFin.div(ufvIni);
  const variacion = factor.minus(UNO);

  let aitbAcreedor = CERO;
  let aitbDeudor = CERO;
  const lineas: LineaAjusteNc3[] = [];

  for (const p of partidas) {
    const valor = parsearMonto(p.valor_libros, 'valor_libros');
    if (valor.lte(0)) continue;

    const ajuste = valor.mul(variacion).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (ajuste.eq(0)) continue;

    const monto = ajuste.abs();

    if (p.tipo === 'activo_no_monetario') {
      if (ajuste.gt(0)) {
        aitbAcreedor = aitbAcreedor.plus(monto);
        lineas.push({
          cuenta_codigo: p.cuenta_codigo,
          descripcion: `Actualización UFV NC 3 — ${p.cuenta_nombre}`,
          debe_funcional: formatearMonto(monto),
          haber_funcional: '0.00',
        });
        lineas.push({
          cuenta_codigo: CUENTA_AITB_ACREEDOR,
          descripcion: `AITB (NC 3) por ${p.cuenta_codigo}`,
          debe_funcional: '0.00',
          haber_funcional: formatearMonto(monto),
        });
      } else {
        aitbDeudor = aitbDeudor.plus(monto);
        lineas.push({
          cuenta_codigo: CUENTA_AITB_DEUDOR,
          descripcion: `AITB negativo (NC 3) por ${p.cuenta_codigo}`,
          debe_funcional: formatearMonto(monto),
          haber_funcional: '0.00',
        });
        lineas.push({
          cuenta_codigo: p.cuenta_codigo,
          descripcion: `Actualización UFV NC 3 — ${p.cuenta_nombre}`,
          debe_funcional: '0.00',
          haber_funcional: formatearMonto(monto),
        });
      }
    } else {
      // Patrimonio (Capital o Reservas): NC 3 abona Ajuste de Capital (3.1.1.03) o Ajuste de Reservas (3.2.1.04)
      const cuentaDestino = p.tipo === 'capital' ? CUENTA_AJUSTE_CAPITAL : CUENTA_AJUSTE_RESERVAS;
      if (ajuste.gt(0)) {
        aitbDeudor = aitbDeudor.plus(monto);
        lineas.push({
          cuenta_codigo: CUENTA_AITB_DEUDOR,
          descripcion: `AITB patrimonio (NC 3) — ${p.cuenta_nombre}`,
          debe_funcional: formatearMonto(monto),
          haber_funcional: '0.00',
        });
        lineas.push({
          cuenta_codigo: cuentaDestino,
          descripcion: `Actualización UFV NC 3 — ${p.cuenta_nombre}`,
          debe_funcional: '0.00',
          haber_funcional: formatearMonto(monto),
        });
      }
    }
  }

  return {
    aplicado: true,
    factor_ufv: factor.toDecimalPlaces(5, Decimal.ROUND_HALF_UP).toFixed(5),
    aitb_acreedor: formatearMonto(aitbAcreedor),
    aitb_deudor: formatearMonto(aitbDeudor),
    aitb_neto: formatearMonto(aitbAcreedor.minus(aitbDeudor)),
    lineas_propuestas: lineas,
  };
}
