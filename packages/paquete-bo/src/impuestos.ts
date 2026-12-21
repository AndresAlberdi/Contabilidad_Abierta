import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from '@ca/nucleo-contable';
import {
  PARAMETROS_BOLIVIA_DEFECTO,
  resolverParametroVigente,
  type ParametroNormativoBo,
} from './parametros.js';

const CERO = new Decimal(0);
const UNO = new Decimal(1);

export type RegimenIvaBo = 'incluido' | 'separado';

export interface ResultadoIva {
  regimen: RegimenIvaBo;
  alicuota: string;
  importe_total: string;
  importe_neto: string;
  iva: string;
  verificado: boolean;
}

export function calcularIvaCompraVenta(
  importeTotal: string,
  fecha: string,
  regimenForzado?: RegimenIvaBo,
  catalogo: readonly ParametroNormativoBo[] = PARAMETROS_BOLIVIA_DEFECTO,
): ResultadoIva {
  const total = parsearMonto(importeTotal, 'importeTotal');
  if (total.lt(0)) {
    throw new Error('El importe total no puede ser negativo');
  }

  const paramAlicuota = resolverParametroVigente('iva_alicuota', fecha, catalogo);
  const paramRegimen = resolverParametroVigente('iva_regimen', fecha, catalogo);
  const alicuota = parsearMonto(paramAlicuota.valor, 'iva_alicuota');
  const regimen: RegimenIvaBo =
    regimenForzado ?? (paramRegimen.valor === 'separado' ? 'separado' : 'incluido');

  let neto: Decimal;
  let iva: Decimal;

  if (regimen === 'incluido') {
    // Régimen vigente Ley 843: 13% sobre el total facturado
    iva = total.mul(alicuota).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    neto = total.minus(iva);
  } else {
    // Régimen futuro Ley 1733 (IVA separado): neto = total / (1 + alícuota)
    neto = total.div(UNO.plus(alicuota)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    iva = total.minus(neto);
  }

  return {
    regimen,
    alicuota: paramAlicuota.valor,
    importe_total: formatearMonto(total),
    importe_neto: formatearMonto(neto),
    iva: formatearMonto(iva),
    verificado: paramAlicuota.verificado && paramRegimen.verificado,
  };
}

export interface ResultadoRetencion {
  tipo_operacion: 'bienes' | 'servicios';
  empresa_asume_impuesto: boolean;
  monto_bruto: string;
  retencion_iue: string;
  retencion_it: string;
  total_retenciones: string;
  liquido_pagable: string;
  verificado: boolean;
}

export function calcularRetencionCompraSinFactura(
  importe: string,
  tipoOperacion: 'bienes' | 'servicios',
  empresaAsumeImpuesto: boolean,
  fecha: string,
  catalogo: readonly ParametroNormativoBo[] = PARAMETROS_BOLIVIA_DEFECTO,
): ResultadoRetencion {
  const base = parsearMonto(importe, 'importe');
  if (base.lte(0)) {
    throw new Error('El importe de la compra sin factura debe ser positivo');
  }

  const pIue = resolverParametroVigente(
    tipoOperacion === 'bienes' ? 'retencion_iue_bienes' : 'retencion_iue_servicios',
    fecha,
    catalogo,
  );
  const pIt = resolverParametroVigente('retencion_it', fecha, catalogo);

  const tasaIue = parsearMonto(pIue.valor, 'retencion_iue');
  const tasaIt = parsearMonto(pIt.valor, 'retencion_it');
  const tasaTotal = tasaIue.plus(tasaIt);

  // Si la empresa asume el impuesto (gross-up), el importe ingresado es el líquido pagable
  const montoBruto = empresaAsumeImpuesto
    ? base.div(UNO.minus(tasaTotal)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : base;

  const retIue = montoBruto.mul(tasaIue).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const retIt = montoBruto.mul(tasaIt).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const totalRet = retIue.plus(retIt);
  const liquido = empresaAsumeImpuesto ? base : montoBruto.minus(totalRet);

  return {
    tipo_operacion: tipoOperacion,
    empresa_asume_impuesto: empresaAsumeImpuesto,
    monto_bruto: formatearMonto(montoBruto),
    retencion_iue: formatearMonto(retIue),
    retencion_it: formatearMonto(retIt),
    total_retenciones: formatearMonto(totalRet),
    liquido_pagable: formatearMonto(liquido),
    verificado: pIue.verificado && pIt.verificado,
  };
}

export interface EntradaLiquidacionMensual {
  fecha_cierre: string;
  debito_fiscal_iva: string;
  credito_fiscal_iva: string;
  saldo_credito_anterior?: string;
  ufv_anterior?: string;
  ufv_actual?: string;
  ingresos_gravados_it: string;
  saldo_iue_por_compensar?: string;
}

export interface ResultadoLiquidacionMensual {
  debito_fiscal_iva: string;
  credito_fiscal_periodo: string;
  mantenimiento_valor_credito: string;
  credito_fiscal_total: string;
  iva_por_pagar: string;
  saldo_credito_siguiente: string;
  it_determinado: string;
  iue_compensado: string;
  it_por_pagar: string;
  saldo_iue_restante: string;
}

export function liquidarMesIvaIt(
  entrada: EntradaLiquidacionMensual,
  catalogo: readonly ParametroNormativoBo[] = PARAMETROS_BOLIVIA_DEFECTO,
): ResultadoLiquidacionMensual {
  const df = parsearMonto(entrada.debito_fiscal_iva, 'debito_fiscal_iva');
  const cfPeriodo = parsearMonto(entrada.credito_fiscal_iva, 'credito_fiscal_iva');
  const saldoAnterior = parsearMonto(
    entrada.saldo_credito_anterior ?? '0',
    'saldo_credito_anterior',
  );

  let mantenimientoValor = CERO;
  if (saldoAnterior.gt(0) && entrada.ufv_anterior && entrada.ufv_actual) {
    const ufvAnt = parsearMonto(entrada.ufv_anterior, 'ufv_anterior');
    const ufvAct = parsearMonto(entrada.ufv_actual, 'ufv_actual');
    if (ufvAnt.gt(0) && ufvAct.gt(ufvAnt)) {
      mantenimientoValor = saldoAnterior
        .mul(ufvAct.div(ufvAnt).minus(UNO))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    }
  }

  const cfTotal = cfPeriodo.plus(saldoAnterior).plus(mantenimientoValor);
  const diffIva = df.minus(cfTotal);
  const ivaPorPagar = diffIva.gt(0) ? diffIva : CERO;
  const saldoCreditoSiguiente = diffIva.lt(0) ? diffIva.abs() : CERO;

  const pIt = resolverParametroVigente('it_alicuota', entrada.fecha_cierre, catalogo);
  const alicuotaIt = parsearMonto(pIt.valor, 'it_alicuota');
  const ingresosIt = parsearMonto(entrada.ingresos_gravados_it, 'ingresos_gravados_it');
  const itDeterminado = ingresosIt.mul(alicuotaIt).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const saldoIue = parsearMonto(entrada.saldo_iue_por_compensar ?? '0', 'saldo_iue_por_compensar');
  const iueCompensado = Decimal.min(itDeterminado, saldoIue);
  const itPorPagar = itDeterminado.minus(iueCompensado);
  const saldoIueRestante = saldoIue.minus(iueCompensado);

  return {
    debito_fiscal_iva: formatearMonto(df),
    credito_fiscal_periodo: formatearMonto(cfPeriodo),
    mantenimiento_valor_credito: formatearMonto(mantenimientoValor),
    credito_fiscal_total: formatearMonto(cfTotal),
    iva_por_pagar: formatearMonto(ivaPorPagar),
    saldo_credito_siguiente: formatearMonto(saldoCreditoSiguiente),
    it_determinado: formatearMonto(itDeterminado),
    iue_compensado: formatearMonto(iueCompensado),
    it_por_pagar: formatearMonto(itPorPagar),
    saldo_iue_restante: formatearMonto(saldoIueRestante),
  };
}

export interface ResultadoConciliacionIue {
  resultado_contable_antes_iue: string;
  gastos_no_deducibles: string;
  ingresos_no_imponibles: string;
  utilidad_neta_imponible: string;
  alicuota_iue: string;
  iue_determinado: string;
}

export function calcularConciliacionIue(
  resultadoContableAntesIue: string,
  gastosNoDeducibles: string,
  ingresosNoImponibles = '0',
  fechaCierre = '2026-12-31',
  catalogo: readonly ParametroNormativoBo[] = PARAMETROS_BOLIVIA_DEFECTO,
): ResultadoConciliacionIue {
  const resultado = parsearMonto(resultadoContableAntesIue, 'resultadoContableAntesIue');
  const noDed = parsearMonto(gastosNoDeducibles, 'gastosNoDeducibles');
  const noImp = parsearMonto(ingresosNoImponibles, 'ingresosNoImponibles');

  const pIue = resolverParametroVigente('iue_alicuota', fechaCierre, catalogo);
  const alicuota = parsearMonto(pIue.valor, 'iue_alicuota');

  const baseImponible = resultado.plus(noDed).minus(noImp);
  const iue = baseImponible.gt(0)
    ? baseImponible.mul(alicuota).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : CERO;

  return {
    resultado_contable_antes_iue: formatearMonto(resultado),
    gastos_no_deducibles: formatearMonto(noDed),
    ingresos_no_imponibles: formatearMonto(noImp),
    utilidad_neta_imponible: formatearMonto(baseImponible),
    alicuota_iue: pIue.valor,
    iue_determinado: formatearMonto(iue),
  };
}
