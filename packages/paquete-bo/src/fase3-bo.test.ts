import { describe, expect, it } from 'vitest';
import {
  calcularAjusteInflacionNc3,
  calcularDepreciacionPeriodo,
  CUENTA_AITB_ACREEDOR,
  CUENTA_AJUSTE_CAPITAL,
} from './index.js';

describe('Fase 3 Bolivia: Motor UFV / AITB (NC 3)', () => {
  it('no genera ajustes cuando NC 3 está suspendido (aplicarNc3 = false)', () => {
    const res = calcularAjusteInflacionNc3(
      [
        {
          cuenta_codigo: '1.2.3.07',
          cuenta_nombre: 'Computación',
          tipo: 'activo_no_monetario',
          valor_libros: '10000.00',
        },
      ],
      '2.50000',
      '2.60000',
      false,
    );
    expect(res.aplicado).toBe(false);
    expect(res.aitb_neto).toBe('0.00');
    expect(res.lineas_propuestas).toHaveLength(0);
  });

  it('calcula AITB sobre activos no monetarios y capital (3.1.1.03) cuando NC 3 está activo', () => {
    const res = calcularAjusteInflacionNc3(
      [
        {
          cuenta_codigo: '1.2.3.07',
          cuenta_nombre: 'Equipos Computación',
          tipo: 'activo_no_monetario',
          valor_libros: '10000.00',
        },
        {
          cuenta_codigo: '3.1.1.01',
          cuenta_nombre: 'Capital Social',
          tipo: 'capital',
          valor_libros: '50000.00',
        },
      ],
      '2.50000',
      '2.55000',
      true,
    );

    // Factor = 1.02000 (+2%): activo +200 (AITB acreedor), capital +1000 (AITB deudor -> 3.1.1.03)
    expect(res.aplicado).toBe(true);
    expect(res.factor_ufv).toBe('1.02000');
    expect(res.aitb_acreedor).toBe('200.00');
    expect(res.aitb_deudor).toBe('1000.00');
    expect(res.aitb_neto).toBe('-800.00');
    expect(res.lineas_propuestas.some((l) => l.cuenta_codigo === CUENTA_AITB_ACREEDOR)).toBe(true);
    expect(res.lineas_propuestas.some((l) => l.cuenta_codigo === CUENTA_AJUSTE_CAPITAL)).toBe(true);
  });
});

describe('Fase 3 Bolivia: Activos Fijos y Depreciación (Anexo DS 24051)', () => {
  it('calcula depreciación proporcional mensual y respeta valor residual de Bs 1', () => {
    const res = calcularDepreciacionPeriodo(
      [
        {
          codigo: 'AF-001',
          descripcion: 'Laptop Contabilidad',
          clase: 'equipos_computacion', // 25% anual
          valor_actualizado: '12000.00',
          depreciacion_acumulada_previa: '0.00',
        },
        {
          codigo: 'AF-002',
          descripcion: 'Vehículo casi totalmente depreciado',
          clase: 'vehiculos', // 20% anual
          valor_actualizado: '10000.00',
          depreciacion_acumulada_previa: '9950.00',
          valor_residual: '1.00',
        },
      ],
      1, // 1 mes
    );

    // AF-001: 12000 * 25% / 12 = 250.00
    // AF-002: teórica 166.67, pero solo quedan 49.00 depreciables antes del residual Bs 1.00
    expect(res.detalles[0]?.depreciacion_periodo).toBe('250.00');
    expect(res.detalles[1]?.depreciacion_periodo).toBe('49.00');
    expect(res.detalles[1]?.valor_neto_libros).toBe('1.00');
    expect(res.total_depreciacion).toBe('299.00');
    expect(res.lineas_propuestas).toHaveLength(4);
  });
});
