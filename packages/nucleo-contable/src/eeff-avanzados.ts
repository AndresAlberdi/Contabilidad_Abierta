import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from './dinero.js';
import type { BalanceGeneral, EstadoResultados } from './tipos.js';

const CERO = new Decimal(0);

export interface ComponentesPatrimonio {
  capital_social: string;
  aportes_por_capitalizar: string;
  ajuste_capital: string;
  reserva_legal: string;
  otras_reservas: string;
  resultados_acumulados: string;
  resultado_gestion: string;
}

export interface FilaEvolucionPatrimonio extends ComponentesPatrimonio {
  concepto: string;
  total: string;
}

export interface EntradaEvolucionPatrimonio {
  moneda?: string;
  saldo_inicial: ComponentesPatrimonio;
  aportes_capital?: string;
  ajuste_nc3_capital?: string;
  ajuste_nc3_reservas?: string;
  constitucion_reserva_legal?: string;
  dividendos_distribuidos?: string;
  resultado_gestion: string;
}

export interface EstadoEvolucionPatrimonio {
  moneda: string;
  filas: FilaEvolucionPatrimonio[];
  saldo_final: FilaEvolucionPatrimonio;
}

function sumarComponentes(c: ComponentesPatrimonio): Decimal {
  return parsearMonto(c.capital_social)
    .plus(parsearMonto(c.aportes_por_capitalizar))
    .plus(parsearMonto(c.ajuste_capital))
    .plus(parsearMonto(c.reserva_legal))
    .plus(parsearMonto(c.otras_reservas))
    .plus(parsearMonto(c.resultados_acumulados))
    .plus(parsearMonto(c.resultado_gestion));
}

function filaPatrimonio(concepto: string, c: ComponentesPatrimonio): FilaEvolucionPatrimonio {
  return {
    concepto,
    capital_social: formatearMonto(parsearMonto(c.capital_social)),
    aportes_por_capitalizar: formatearMonto(parsearMonto(c.aportes_por_capitalizar)),
    ajuste_capital: formatearMonto(parsearMonto(c.ajuste_capital)),
    reserva_legal: formatearMonto(parsearMonto(c.reserva_legal)),
    otras_reservas: formatearMonto(parsearMonto(c.otras_reservas)),
    resultados_acumulados: formatearMonto(parsearMonto(c.resultados_acumulados)),
    resultado_gestion: formatearMonto(parsearMonto(c.resultado_gestion)),
    total: formatearMonto(sumarComponentes(c)),
  };
}

export function calcularEstadoEvolucionPatrimonio(
  entrada: EntradaEvolucionPatrimonio,
): EstadoEvolucionPatrimonio {
  const moneda = entrada.moneda ?? 'BOB';
  const ceroComp = (parcial: Partial<ComponentesPatrimonio>): ComponentesPatrimonio => ({
    capital_social: '0.00',
    aportes_por_capitalizar: '0.00',
    ajuste_capital: '0.00',
    reserva_legal: '0.00',
    otras_reservas: '0.00',
    resultados_acumulados: '0.00',
    resultado_gestion: '0.00',
    ...parcial,
  });

  const filas: FilaEvolucionPatrimonio[] = [
    filaPatrimonio('Saldos al inicio de la gestión', entrada.saldo_inicial),
  ];

  // Traspaso del resultado de la gestión anterior a resultados acumulados
  const resAnterior = parsearMonto(entrada.saldo_inicial.resultado_gestion);
  if (!resAnterior.eq(0)) {
    filas.push(
      filaPatrimonio(
        'Traspaso resultado gestión anterior a acumulados',
        ceroComp({
          resultados_acumulados: formatearMonto(resAnterior),
          resultado_gestion: formatearMonto(resAnterior.neg()),
        }),
      ),
    );
  }

  const aportes = parsearMonto(entrada.aportes_capital ?? '0');
  if (!aportes.eq(0)) {
    filas.push(
      filaPatrimonio('Aportes de capital', ceroComp({ capital_social: formatearMonto(aportes) })),
    );
  }

  const ajCap = parsearMonto(entrada.ajuste_nc3_capital ?? '0');
  const ajRes = parsearMonto(entrada.ajuste_nc3_reservas ?? '0');
  if (!ajCap.eq(0) || !ajRes.eq(0)) {
    filas.push(
      filaPatrimonio(
        'Ajuste por inflación del patrimonio (NC 3)',
        ceroComp({
          ajuste_capital: formatearMonto(ajCap),
          otras_reservas: formatearMonto(ajRes),
        }),
      ),
    );
  }

  const resLegal = parsearMonto(entrada.constitucion_reserva_legal ?? '0');
  if (!resLegal.eq(0)) {
    filas.push(
      filaPatrimonio(
        'Constitución de Reserva Legal (Art. 169 Cód. Comercio)',
        ceroComp({
          reserva_legal: formatearMonto(resLegal),
          resultados_acumulados: formatearMonto(resLegal.neg()),
        }),
      ),
    );
  }

  const div = parsearMonto(entrada.dividendos_distribuidos ?? '0');
  if (!div.eq(0)) {
    filas.push(
      filaPatrimonio(
        'Distribución de dividendos / utilidades',
        ceroComp({ resultados_acumulados: formatearMonto(div.abs().neg()) }),
      ),
    );
  }

  const resGestion = parsearMonto(entrada.resultado_gestion);
  filas.push(
    filaPatrimonio(
      'Resultado neto de la gestión',
      ceroComp({ resultado_gestion: formatearMonto(resGestion) }),
    ),
  );

  const acum = {
    capital_social: CERO,
    aportes_por_capitalizar: CERO,
    ajuste_capital: CERO,
    reserva_legal: CERO,
    otras_reservas: CERO,
    resultados_acumulados: CERO,
    resultado_gestion: CERO,
  };

  for (const f of filas) {
    acum.capital_social = acum.capital_social.plus(parsearMonto(f.capital_social));
    acum.aportes_por_capitalizar = acum.aportes_por_capitalizar.plus(
      parsearMonto(f.aportes_por_capitalizar),
    );
    acum.ajuste_capital = acum.ajuste_capital.plus(parsearMonto(f.ajuste_capital));
    acum.reserva_legal = acum.reserva_legal.plus(parsearMonto(f.reserva_legal));
    acum.otras_reservas = acum.otras_reservas.plus(parsearMonto(f.otras_reservas));
    acum.resultados_acumulados = acum.resultados_acumulados.plus(
      parsearMonto(f.resultados_acumulados),
    );
    acum.resultado_gestion = acum.resultado_gestion.plus(parsearMonto(f.resultado_gestion));
  }

  const saldoFinal = filaPatrimonio('Saldos al cierre de la gestión', {
    capital_social: formatearMonto(acum.capital_social),
    aportes_por_capitalizar: formatearMonto(acum.aportes_por_capitalizar),
    ajuste_capital: formatearMonto(acum.ajuste_capital),
    reserva_legal: formatearMonto(acum.reserva_legal),
    otras_reservas: formatearMonto(acum.otras_reservas),
    resultados_acumulados: formatearMonto(acum.resultados_acumulados),
    resultado_gestion: formatearMonto(acum.resultado_gestion),
  });

  return { moneda, filas, saldo_final: saldoFinal };
}

export interface EntradaFlujoEfectivoIndirecto {
  moneda?: string;
  resultado_neto: string;
  depreciacion_amortizacion: string;
  otras_partidas_no_monetarias?: string;
  variacion_cuentas_por_cobrar: string;
  variacion_inventarios: string;
  variacion_cuentas_por_pagar: string;
  variacion_otras_operativas?: string;
  compra_activos_fijos?: string;
  venta_activos_fijos?: string;
  aportes_capital_efectivo?: string;
  prestamos_obtenidos?: string;
  pago_prestamos?: string;
  dividendos_pagados?: string;
  efectivo_inicial: string;
  efectivo_final_libros: string;
}

export interface EstadoFlujosEfectivo {
  moneda: string;
  metodo: 'indirecto';
  flujo_operacion: string;
  flujo_inversion: string;
  flujo_financiamiento: string;
  variacion_neta_efectivo: string;
  efectivo_inicial: string;
  efectivo_final_calculado: string;
  efectivo_final_libros: string;
  cuadrado: boolean;
}

/**
 * Estado de Flujos de Efectivo (NIC 7 / NIIF para PYMES Sección 7) — Método Indirecto.
 * Convención de signos en variaciones de capital de trabajo:
 *   - Aumento de activo (CxC, Inventarios) = salida de efectivo (se resta).
 *   - Aumento de pasivo (CxP) = entrada de efectivo (se suma).
 */
export function calcularEstadoFlujosEfectivo(
  entrada: EntradaFlujoEfectivoIndirecto,
): EstadoFlujosEfectivo {
  const moneda = entrada.moneda ?? 'BOB';

  const flujoOperacion = parsearMonto(entrada.resultado_neto)
    .plus(parsearMonto(entrada.depreciacion_amortizacion))
    .plus(parsearMonto(entrada.otras_partidas_no_monetarias ?? '0'))
    .minus(parsearMonto(entrada.variacion_cuentas_por_cobrar))
    .minus(parsearMonto(entrada.variacion_inventarios))
    .plus(parsearMonto(entrada.variacion_cuentas_por_pagar))
    .plus(parsearMonto(entrada.variacion_otras_operativas ?? '0'));

  const flujoInversion = parsearMonto(entrada.venta_activos_fijos ?? '0').minus(
    parsearMonto(entrada.compra_activos_fijos ?? '0').abs(),
  );

  const flujoFinanciamiento = parsearMonto(entrada.aportes_capital_efectivo ?? '0')
    .plus(parsearMonto(entrada.prestamos_obtenidos ?? '0'))
    .minus(parsearMonto(entrada.pago_prestamos ?? '0').abs())
    .minus(parsearMonto(entrada.dividendos_pagados ?? '0').abs());

  const variacionNeta = flujoOperacion.plus(flujoInversion).plus(flujoFinanciamiento);
  const efectivoInicial = parsearMonto(entrada.efectivo_inicial);
  const efectivoCalculado = efectivoInicial.plus(variacionNeta);
  const efectivoLibros = parsearMonto(entrada.efectivo_final_libros);

  return {
    moneda,
    metodo: 'indirecto',
    flujo_operacion: formatearMonto(flujoOperacion),
    flujo_inversion: formatearMonto(flujoInversion),
    flujo_financiamiento: formatearMonto(flujoFinanciamiento),
    variacion_neta_efectivo: formatearMonto(variacionNeta),
    efectivo_inicial: formatearMonto(efectivoInicial),
    efectivo_final_calculado: formatearMonto(efectivoCalculado),
    efectivo_final_libros: formatearMonto(efectivoLibros),
    cuadrado: efectivoCalculado.eq(efectivoLibros),
  };
}

export interface NotaEeff {
  numero: number;
  titulo: string;
  contenido: string;
}

export function generarNotasEeff(params: {
  razon_social: string;
  nit: string;
  fecha_cierre: string;
  moneda: string;
  aplicar_nc3_ufv: boolean;
  balance: BalanceGeneral;
  resultados: EstadoResultados;
}): NotaEeff[] {
  return [
    {
      numero: 1,
      titulo: 'Naturaleza y objeto de la entidad',
      contenido: `${params.razon_social} (NIT ${params.nit}) opera en el Estado Plurinacional de Bolivia y prepara sus estados financieros al ${params.fecha_cierre} expresados en ${params.moneda}.`,
    },
    {
      numero: 2,
      titulo: 'Bases de preparación y marco normativo',
      contenido: `Los estados financieros han sido preparados conforme a las Normas de Contabilidad del CTNAC (NC 1, NC 3, NC 6, NC 11) y en convergencia con las NIIF para PYMES. Ajuste por inflación NC 3 (UFV/AITB) en esta gestión: ${params.aplicar_nc3_ufv ? 'APLICADO' : 'SUSPENDIDO conforme resolución CTNAC vigente'}.`,
    },
    {
      numero: 3,
      titulo: 'Resumen de posición financiera y resultados',
      contenido: `Al ${params.fecha_cierre}, el Total Activo asciende a ${params.moneda} ${params.balance.total_activo}, el Total Pasivo a ${params.moneda} ${params.balance.total_pasivo} y el Total Patrimonio a ${params.moneda} ${params.balance.total_patrimonio}. El resultado neto del período es de ${params.moneda} ${params.resultados.resultado_neto}.`,
    },
    {
      numero: 4,
      titulo: 'Partidas tributarias y control IUE (DS 24051)',
      contenido: `Durante el período se registraron gastos no deducibles para efectos del IUE por ${params.moneda} ${params.resultados.gastos_no_deducibles_iue}, debidamente identificados en el subrubro 5.5 del Plan de Cuentas para la conciliación tributaria anual.`,
    },
  ];
}
