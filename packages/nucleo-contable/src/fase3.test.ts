import { describe, expect, it } from 'vitest';
import {
  calcularBalanceGeneral,
  calcularEstadoEvolucionPatrimonio,
  calcularEstadoFlujosEfectivo,
  calcularEstadoResultados,
  calcularResultadosPorCentroCosto,
  conciliarExtractoBancario,
  generarNotasEeff,
  parsearExtractoBancarioCsv,
  type CuentaContable,
} from './index.js';

describe('Fase 3: Evolución del Patrimonio, Flujo de Efectivo y Notas EEFF', () => {
  it('calcula Estado de Evolución del Patrimonio con traspaso, reserva legal y resultado', () => {
    const eep = calcularEstadoEvolucionPatrimonio({
      moneda: 'BOB',
      saldo_inicial: {
        capital_social: '100000.00',
        aportes_por_capitalizar: '0.00',
        ajuste_capital: '0.00',
        reserva_legal: '5000.00',
        otras_reservas: '0.00',
        resultados_acumulados: '10000.00',
        resultado_gestion: '20000.00',
      },
      constitucion_reserva_legal: '1000.00',
      dividendos_distribuidos: '5000.00',
      resultado_gestion: '25000.00',
    });

    // 100000 + 5000 + 1000 + (10000 + 20000 - 1000 - 5000 = 24000) + 25000 = 155000
    expect(eep.saldo_final.reserva_legal).toBe('6000.00');
    expect(eep.saldo_final.resultados_acumulados).toBe('24000.00');
    expect(eep.saldo_final.resultado_gestion).toBe('25000.00');
    expect(eep.saldo_final.total).toBe('155000.00');
  });

  it('cuadra el Estado de Flujos de Efectivo (NIC 7 método indirecto)', () => {
    const fe = calcularEstadoFlujosEfectivo({
      resultado_neto: '15000.00',
      depreciacion_amortizacion: '2000.00',
      variacion_cuentas_por_cobrar: '3000.00',
      variacion_inventarios: '1000.00',
      variacion_cuentas_por_pagar: '2000.00',
      compra_activos_fijos: '5000.00',
      prestamos_obtenidos: '4000.00',
      dividendos_pagados: '1000.00',
      efectivo_inicial: '10000.00',
      efectivo_final_libros: '23000.00',
    });

    // Op: 15000 + 2000 - 3000 - 1000 + 2000 = 15000
    // Inv: -5000 | Fin: 4000 - 1000 = 3000 -> Var neta = +13000 -> Final = 23000
    expect(fe.flujo_operacion).toBe('15000.00');
    expect(fe.flujo_inversion).toBe('-5000.00');
    expect(fe.flujo_financiamiento).toBe('3000.00');
    expect(fe.efectivo_final_calculado).toBe('23000.00');
    expect(fe.cuadrado).toBe(true);
  });

  it('genera 4 notas estructuradas a los EEFF con referencia normativa Bolivia', () => {
    const bg = calcularBalanceGeneral([], [], 'BOB');
    const er = calcularEstadoResultados([], [], 'BOB');
    const notas = generarNotasEeff({
      razon_social: 'Comercial Andina S.R.L.',
      nit: '1020304050',
      fecha_cierre: '2026-12-31',
      moneda: 'BOB',
      aplicar_nc3_ufv: false,
      balance: bg,
      resultados: er,
    });
    expect(notas).toHaveLength(4);
    expect(notas[1]?.contenido).toContain('SUSPENDIDO');
  });
});

describe('Fase 3: Conciliación bancaria y Centros de Costo', () => {
  it('parsea extracto CSV boliviano (DD/MM/YYYY) y concilia contra libros', () => {
    const csv = [
      'FECHA;REFERENCIA;DESCRIPCION;DEBITO;CREDITO',
      '10/01/2026;DEP-01;Deposito ventas;0;1500.00',
      '15/01/2026;COM-01;Comision bancaria;25.00;0',
    ].join('\n');

    const banco = parsearExtractoBancarioCsv(csv);
    expect(banco).toHaveLength(2);
    expect(banco[0]?.fecha).toBe('2026-01-10');
    expect(banco[1]?.monto).toBe('-25.00');

    const res = conciliarExtractoBancario(
      [
        {
          id: 'lib-1',
          fecha: '2026-01-10',
          referencia: 'DEP-01',
          descripcion: 'Venta',
          monto: '1500.00',
        },
        {
          id: 'lib-2',
          fecha: '2026-01-20',
          referencia: 'CHQ-99',
          descripcion: 'Cheque en transito',
          monto: '-400.00',
        },
      ],
      banco,
    );

    expect(res.conciliados).toHaveLength(1);
    expect(res.pendientes_en_libros).toHaveLength(1);
    expect(res.pendientes_en_banco).toHaveLength(1);
    expect(res.saldo_libros).toBe('1100.00');
    expect(res.saldo_banco).toBe('1475.00');
    expect(res.diferencia_pendiente).toBe('-375.00');
  });

  it('calcula resultados analíticos por centro de costo', () => {
    const cuentas: CuentaContable[] = [
      {
        id: 'c-v',
        codigo: '4.1.1.01',
        nombre: 'Ventas',
        nivel: 4,
        naturaleza: 'ingreso',
        saldo_normal: 'acreedor',
        imputable: true,
        clasificacion_eeff: 'ingresos_operativos',
        activa: true,
      },
      {
        id: 'c-g',
        codigo: '5.2.2.01',
        nombre: 'Alquileres',
        nivel: 4,
        naturaleza: 'gasto',
        saldo_normal: 'deudor',
        imputable: true,
        clasificacion_eeff: 'gastos_administracion_generales',
        activa: true,
      },
    ];

    const res = calcularResultadosPorCentroCosto(
      cuentas,
      [
        {
          cuenta_id: 'c-v',
          centro_costo_id: 'cc-lpz',
          debe_funcional: '0',
          haber_funcional: '5000.00',
        },
        {
          cuenta_id: 'c-g',
          centro_costo_id: 'cc-lpz',
          debe_funcional: '1200.00',
          haber_funcional: '0',
        },
        { cuenta_id: 'c-g', centro_costo_id: null, debe_funcional: '300.00', haber_funcional: '0' },
      ],
      [{ id: 'cc-lpz', codigo: 'SUC-LPZ', nombre: 'Sucursal La Paz' }],
    );

    expect(res).toHaveLength(2);
    expect(res.find((r) => r.codigo === 'SUC-LPZ')?.resultado_neto).toBe('3800.00');
    expect(res.find((r) => r.codigo === 'SIN-CC')?.resultado_neto).toBe('-300.00');
  });
});
