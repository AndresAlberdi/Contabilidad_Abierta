import { describe, expect, it } from 'vitest';
import {
  calcularBalanceGeneral,
  calcularEstadoResultados,
  calcularSumasYSaldos,
  construirContraasiento,
  convertirAMonedaFuncional,
  parsearMonto,
  validarAsiento,
  type CuentaContable,
  type MovimientoMayor,
  type PeriodoContable,
} from './index.js';

const PERIODO_ABIERTO: PeriodoContable = {
  id: 'per-2026-01',
  gestion: 2026,
  mes: 1,
  fecha_inicio: '2026-01-01',
  fecha_fin: '2026-01-31',
  estado: 'abierto',
};

const PERIODO_CERRADO: PeriodoContable = {
  ...PERIODO_ABIERTO,
  id: 'per-2026-02',
  mes: 2,
  fecha_inicio: '2026-02-01',
  fecha_fin: '2026-02-28',
  estado: 'cerrado',
};

const CUENTAS: CuentaContable[] = [
  {
    id: 'c-caja',
    codigo: '1.1.1.01',
    nombre: 'Caja Moneda Nacional (BOB)',
    nivel: 4,
    naturaleza: 'activo',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'activo_corriente_disponibilidades',
    activa: true,
  },
  {
    id: 'c-ppe',
    codigo: '1.2.3.07',
    nombre: 'Equipos de Computación',
    nivel: 4,
    naturaleza: 'activo',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'activo_no_corriente_ppe',
    activa: true,
  },
  {
    id: 'c-dep-acum',
    codigo: '1.2.3.97',
    nombre: 'Depreciación Acumulada Equipos de Computación',
    nivel: 4,
    naturaleza: 'activo',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'activo_no_corriente_ppe_dep',
    activa: true,
  },
  {
    id: 'c-df-iva',
    codigo: '2.1.2.01',
    nombre: 'Débito Fiscal IVA (13%)',
    nivel: 4,
    naturaleza: 'pasivo',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'pasivo_corriente_tributario',
    activa: true,
  },
  {
    id: 'c-capital',
    codigo: '3.1.1.01',
    nombre: 'Capital Social Pagado',
    nivel: 4,
    naturaleza: 'patrimonio',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'patrimonio_capital',
    activa: true,
  },
  {
    id: 'c-ventas',
    codigo: '4.1.1.01',
    nombre: 'Ventas de Mercaderías',
    nivel: 4,
    naturaleza: 'ingreso',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'ingresos_operativos',
    activa: true,
  },
  {
    id: 'c-devoluciones',
    codigo: '4.1.1.91',
    nombre: 'Devoluciones sobre Ventas',
    nivel: 4,
    naturaleza: 'ingreso',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'ingresos_operativos_reg',
    activa: true,
  },
  {
    id: 'c-gasto-dep',
    codigo: '5.2.3.05',
    nombre: 'Depreciación Equipos de Computación',
    nivel: 4,
    naturaleza: 'gasto',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'gastos_administracion_depreciacion',
    activa: true,
  },
  {
    id: 'c-no-deducible',
    codigo: '5.5.1.02',
    nombre: 'Multas Tributarias (No Deducible)',
    nivel: 4,
    naturaleza: 'gasto',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'gastos_no_deducibles_iue',
    activa: true,
  },
  {
    id: 'c-rubro-no-imputable',
    codigo: '1.1',
    nombre: 'ACTIVO CORRIENTE',
    nivel: 2,
    naturaleza: 'activo',
    saldo_normal: 'deudor',
    imputable: false,
    clasificacion_eeff: 'activo_corriente',
    activa: true,
  },
];

const MAPA_CUENTAS = new Map(CUENTAS.map((c) => [c.id, c]));

describe('dinero (aritmética decimal exacta)', () => {
  it('convierte USD a BOB sin errores de punto flotante', () => {
    expect(convertirAMonedaFuncional('100.10', '6.96')).toBe('696.70');
  });

  it('rechaza formatos inválidos y tipo de cambio <= 0', () => {
    expect(() => parsearMonto('abc')).toThrow();
    expect(() => convertirAMonedaFuncional('100', '0')).toThrow();
  });
});

describe('validarAsiento y construirContraasiento', () => {
  it('aprueba un asiento cuadrado de venta con IVA (13%) en período abierto', () => {
    const res = validarAsiento(
      {
        periodo_id: PERIODO_ABIERTO.id,
        tipo: 'ingreso',
        fecha_contable: '2026-01-15',
        glosa: 'Venta facturada #001',
        origen_huella_cierre: 'a'.repeat(64),
        lineas: [
          { cuenta_id: 'c-caja', debe_funcional: '1000.00', haber_funcional: '0' },
          { cuenta_id: 'c-ventas', debe_funcional: '0', haber_funcional: '870.00' },
          { cuenta_id: 'c-df-iva', debe_funcional: '0', haber_funcional: '130.00' },
        ],
      },
      PERIODO_ABIERTO,
      MAPA_CUENTAS,
    );

    expect(res.valido).toBe(true);
    expect(res.total_debe).toBe('1000.00');
    expect(res.total_haber).toBe('1000.00');
  });

  it('rechaza asiento descuadrado, en período cerrado o con cuenta no imputable', () => {
    const res = validarAsiento(
      {
        periodo_id: PERIODO_CERRADO.id,
        tipo: 'diario',
        fecha_contable: '2026-02-10',
        glosa: 'Prueba inválida',
        lineas: [
          { cuenta_id: 'c-rubro-no-imputable', debe_funcional: '500.00', haber_funcional: '0' },
          { cuenta_id: 'c-ventas', debe_funcional: '0', haber_funcional: '499.99' },
        ],
      },
      PERIODO_CERRADO,
      MAPA_CUENTAS,
    );

    expect(res.valido).toBe(false);
    expect(res.errores.some((e) => e.includes('cerrado'))).toBe(true);
    expect(res.errores.some((e) => e.includes('no es imputable'))).toBe(true);
    expect(res.errores.some((e) => e.includes('descuadrado'))).toBe(true);
  });

  it('genera un contraasiento exactamente invertido y cuadrado', () => {
    const original = {
      periodo_id: PERIODO_ABIERTO.id,
      tipo: 'ingreso' as const,
      fecha_contable: '2026-01-15',
      glosa: 'Venta original',
      lineas: [
        { cuenta_id: 'c-caja', debe_funcional: '200.00', haber_funcional: '0' },
        { cuenta_id: 'c-ventas', debe_funcional: '0', haber_funcional: '200.00' },
      ],
    };

    const reversion = construirContraasiento(
      original,
      PERIODO_ABIERTO.id,
      '2026-01-20',
      'Anulación de venta',
    );
    const validacion = validarAsiento(reversion, PERIODO_ABIERTO, MAPA_CUENTAS);

    expect(reversion.tipo).toBe('reversion');
    expect(reversion.lineas[0]?.haber_funcional).toBe('200.00');
    expect(reversion.lineas[1]?.debe_funcional).toBe('200.00');
    expect(validacion.valido).toBe(true);
  });
});

describe('reportes financieros (Sumas y Saldos, ER, Balance General)', () => {
  const movimientos: MovimientoMayor[] = [
    // Aporte de capital: Caja 10.000 / Capital 10.000
    { cuenta_id: 'c-caja', debe_funcional: '10000.00', haber_funcional: '0' },
    { cuenta_id: 'c-capital', debe_funcional: '0', haber_funcional: '10000.00' },
    // Compra equipo computación: PPE 4.000 / Caja 4.000
    { cuenta_id: 'c-ppe', debe_funcional: '4000.00', haber_funcional: '0' },
    { cuenta_id: 'c-caja', debe_funcional: '0', haber_funcional: '4000.00' },
    // Venta con factura: Caja 2.000 / Ventas 1.740 + DF IVA 260
    { cuenta_id: 'c-caja', debe_funcional: '2000.00', haber_funcional: '0' },
    { cuenta_id: 'c-ventas', debe_funcional: '0', haber_funcional: '1740.00' },
    { cuenta_id: 'c-df-iva', debe_funcional: '0', haber_funcional: '260.00' },
    // Devolución sobre ventas: Devoluciones 100 / Caja 100
    { cuenta_id: 'c-devoluciones', debe_funcional: '100.00', haber_funcional: '0' },
    { cuenta_id: 'c-caja', debe_funcional: '0', haber_funcional: '100.00' },
    // Depreciación mensual: Gasto Dep 100 / Dep Acumulada 100 (cuenta reguladora)
    { cuenta_id: 'c-gasto-dep', debe_funcional: '100.00', haber_funcional: '0' },
    { cuenta_id: 'c-dep-acum', debe_funcional: '0', haber_funcional: '100.00' },
    // Multa tributaria no deducible: Multas 50 / Caja 50
    { cuenta_id: 'c-no-deducible', debe_funcional: '50.00', haber_funcional: '0' },
    { cuenta_id: 'c-caja', debe_funcional: '0', haber_funcional: '50.00' },
  ];

  it('emite Balance de Comprobación de Sumas y Saldos cuadrado', () => {
    const sys = calcularSumasYSaldos(CUENTAS, movimientos, 'BOB');
    expect(sys.cuadrado).toBe(true);
    expect(sys.total_debe).toBe(sys.total_haber);
    expect(sys.total_saldo_deudor).toBe(sys.total_saldo_acreedor);
  });

  it('calcula Estado de Resultados con devoluciones y gastos no deducibles IUE', () => {
    const er = calcularEstadoResultados(CUENTAS, movimientos, 'BOB');
    // Ventas 1740 - Devoluciones 100 = 1640
    expect(er.ingresos_operativos).toBe('1640.00');
    expect(er.gastos_administracion).toBe('100.00');
    expect(er.gastos_no_deducibles_iue).toBe('50.00');
    // 1640 - 100 - 50 = 1490
    expect(er.resultado_neto).toBe('1490.00');
  });

  it('cuadra la ecuación contable en el Balance General (incl. reguladoras de PPE)', () => {
    const bg = calcularBalanceGeneral(CUENTAS, movimientos, 'BOB');
    // Activo: Caja (10000 - 4000 + 2000 - 100 - 50 = 7850) + PPE neto (4000 - 100 = 3900) = 11750
    expect(bg.total_activo).toBe('11750.00');
    // Pasivo: DF IVA 260
    expect(bg.total_pasivo).toBe('260.00');
    // Patrimonio: Capital 10000 + Resultado 1490 = 11490
    expect(bg.total_patrimonio).toBe('11490.00');
    expect(bg.cuadrado).toBe(true);
  });
});
