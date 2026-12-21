import { describe, expect, it } from 'vitest';
import type { CuentaContable, PeriodoContable } from '@ca/nucleo-contable';
import { traducirLoteGobernanza } from './index.js';

const PERIODOS: PeriodoContable[] = [
  {
    id: 'per-2026-01',
    gestion: 2026,
    mes: 1,
    fecha_inicio: '2026-01-01',
    fecha_fin: '2026-01-31',
    estado: 'abierto',
  },
];

const CUENTAS: CuentaContable[] = [
  {
    id: 'c-bancos',
    codigo: '1.1.1.04',
    nombre: 'Bancos Moneda Nacional (BOB)',
    nivel: 4,
    naturaleza: 'activo',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'activo_corriente_disponibilidades',
    activa: true,
  },
  {
    id: 'c-cf-iva',
    codigo: '1.1.4.01',
    nombre: 'Crédito Fiscal IVA (13%)',
    nivel: 4,
    naturaleza: 'activo',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'activo_corriente_tributario',
    activa: true,
  },
  {
    id: 'c-servicios',
    codigo: '5.2.2.03',
    nombre: 'Telecomunicaciones e Internet',
    nivel: 4,
    naturaleza: 'gasto',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'gastos_administracion_generales',
    activa: true,
  },
];

const HUELLA_VALIDA = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('traducirLoteGobernanza', () => {
  it('traduce un lote válido de Gobernanza_Contable preservando huella_cierre e instancia', () => {
    const res = traducirLoteGobernanza(
      {
        referencia_lote: 'LOTE-2026-01-001',
        registros: [
          {
            origen_registro_id: 'R-0001',
            origen_instancia_id: 'inst-abc-001',
            origen_huella_cierre: HUELLA_VALIDA,
            familia: 'costo',
            fecha_contable: '2026-01-12',
            glosa: 'Pago factura internet mensual',
            lineas: [
              { cuenta_codigo: '5.2.2.03', debe_funcional: '870.00', haber_funcional: '0' },
              { cuenta_codigo: '1.1.4.01', debe_funcional: '130.00', haber_funcional: '0' },
              { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '1000.00' },
            ],
          },
        ],
      },
      PERIODOS,
      CUENTAS,
    );

    expect(res.rechazados).toHaveLength(0);
    expect(res.asientos).toHaveLength(1);
    expect(res.asientos[0]?.tipo).toBe('egreso');
    expect(res.asientos[0]?.origen_registro_id).toBe('R-0001');
    expect(res.asientos[0]?.origen_huella_cierre).toBe(HUELLA_VALIDA);
  });

  it('permite reasignar cuentas sugeridas mediante mapeo personalizado por empresa', () => {
    const mapeo = new Map([['CUENTA_SUGERIDA_INTERNET', '5.2.2.03']]);
    const res = traducirLoteGobernanza(
      {
        referencia_lote: 'LOTE-2026-01-002',
        registros: [
          {
            origen_registro_id: 'R-0002',
            origen_instancia_id: 'inst-abc-002',
            origen_huella_cierre: HUELLA_VALIDA,
            familia: 'costo',
            fecha_contable: '2026-01-14',
            glosa: 'Servicio mapeado',
            lineas: [
              {
                cuenta_codigo: 'CUENTA_SUGERIDA_INTERNET',
                debe_funcional: '500.00',
                haber_funcional: '0',
              },
              { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '500.00' },
            ],
          },
        ],
      },
      PERIODOS,
      CUENTAS,
      mapeo,
    );

    expect(res.rechazados).toHaveLength(0);
    expect(res.asientos[0]?.lineas[0]?.cuenta_id).toBe('c-servicios');
  });

  it('rechaza registros con cuenta inexistente o asiento descuadrado', () => {
    const res = traducirLoteGobernanza(
      {
        referencia_lote: 'LOTE-2026-01-003',
        registros: [
          {
            origen_registro_id: 'R-0003',
            origen_instancia_id: 'inst-abc-003',
            origen_huella_cierre: HUELLA_VALIDA,
            familia: 'costo',
            fecha_contable: '2026-01-15',
            glosa: 'Cuenta inexistente',
            lineas: [
              { cuenta_codigo: '9.9.9.99', debe_funcional: '100.00', haber_funcional: '0' },
              { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '100.00' },
            ],
          },
          {
            origen_registro_id: 'R-0004',
            origen_instancia_id: 'inst-abc-004',
            origen_huella_cierre: HUELLA_VALIDA,
            familia: 'costo',
            fecha_contable: '2026-01-15',
            glosa: 'Descuadrado',
            lineas: [
              { cuenta_codigo: '5.2.2.03', debe_funcional: '100.00', haber_funcional: '0' },
              { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '90.00' },
            ],
          },
        ],
      },
      PERIODOS,
      CUENTAS,
    );

    expect(res.asientos).toHaveLength(0);
    expect(res.rechazados).toHaveLength(2);
  });
});
