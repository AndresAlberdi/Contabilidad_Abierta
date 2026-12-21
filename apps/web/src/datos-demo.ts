import type { AsientoEntrada, CuentaContable, PeriodoContable } from '@ca/nucleo-contable';
import type { LoteGobernanza } from '@ca/conector-gobernanza';

export interface EmpresaDemo {
  id: string;
  razonSocial: string;
  nit: string;
  moneda: string;
}

export interface AsientoUi extends AsientoEntrada {
  id: string;
  numero_correlativo: number;
  estado: 'confirmado' | 'revertido';
}

export const EMPRESAS_DEMO: EmpresaDemo[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    razonSocial: 'Comercial Andina S.R.L. (La Paz)',
    nit: '1020304050',
    moneda: 'BOB',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    razonSocial: 'Servicios del Oriente S.A. (Santa Cruz)',
    nit: '2030405060',
    moneda: 'BOB',
  },
];

export const PERIODO_DEMO: PeriodoContable = {
  id: '22222222-2222-2222-2222-222222222222',
  gestion: 2026,
  mes: 1,
  fecha_inicio: '2026-01-01',
  fecha_fin: '2026-01-31',
  estado: 'abierto',
};

export const PLAN_CUENTAS_DEMO: CuentaContable[] = [
  {
    id: 'c-11101',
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
    id: 'c-11104',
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
    id: 'c-11401',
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
    id: 'c-12307',
    codigo: '1.2.3.07',
    nombre: 'Equipos de Computación (4 años / 25%)',
    nivel: 4,
    naturaleza: 'activo',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'activo_no_corriente_ppe',
    activa: true,
  },
  {
    id: 'c-21201',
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
    id: 'c-21203',
    codigo: '2.1.2.03',
    nombre: 'Impuesto a las Transacciones (IT 3%) por Pagar',
    nivel: 4,
    naturaleza: 'pasivo',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'pasivo_corriente_tributario',
    activa: true,
  },
  {
    id: 'c-31101',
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
    id: 'c-41101',
    codigo: '4.1.1.01',
    nombre: 'Ventas de Mercaderías (Mercado Interno)',
    nivel: 4,
    naturaleza: 'ingreso',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'ingresos_operativos',
    activa: true,
  },
  {
    id: 'c-52203',
    codigo: '5.2.2.03',
    nombre: 'Telecomunicaciones e Internet',
    nivel: 4,
    naturaleza: 'gasto',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'gastos_administracion_generales',
    activa: true,
  },
  {
    id: 'c-53106',
    codigo: '5.3.1.06',
    nombre: 'Impuesto a las Transacciones (IT 3% — Gasto)',
    nivel: 4,
    naturaleza: 'gasto',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'gastos_comercializacion_tributario',
    activa: true,
  },
];

export const ASIENTOS_INICIALES_DEMO: AsientoUi[] = [
  {
    id: 'a-demo-1',
    numero_correlativo: 1,
    periodo_id: PERIODO_DEMO.id,
    tipo: 'apertura',
    fecha_contable: '2026-01-02',
    glosa: 'Asiento de apertura — Aporte de capital en Bancos BOB',
    moneda_transaccion: 'BOB',
    tipo_cambio: '1',
    estado: 'confirmado',
    lineas: [
      { cuenta_id: 'c-11104', debe_funcional: '50000.00', haber_funcional: '0' },
      { cuenta_id: 'c-31101', debe_funcional: '0', haber_funcional: '50000.00' },
    ],
  },
  {
    id: 'a-demo-2',
    numero_correlativo: 2,
    periodo_id: PERIODO_DEMO.id,
    tipo: 'ingreso',
    fecha_contable: '2026-01-10',
    glosa: 'Venta facturada #0001 (IVA 13% + IT 3%)',
    moneda_transaccion: 'BOB',
    tipo_cambio: '1',
    estado: 'confirmado',
    lineas: [
      { cuenta_id: 'c-11101', debe_funcional: '10000.00', haber_funcional: '0' },
      { cuenta_id: 'c-53106', debe_funcional: '300.00', haber_funcional: '0' },
      { cuenta_id: 'c-41101', debe_funcional: '0', haber_funcional: '8700.00' },
      { cuenta_id: 'c-21201', debe_funcional: '0', haber_funcional: '1300.00' },
      { cuenta_id: 'c-21203', debe_funcional: '0', haber_funcional: '300.00' },
    ],
  },
];

export const LOTE_GOBERNANZA_EJEMPLO: LoteGobernanza = {
  referencia_lote: 'LOTE-GC-2026-01-001',
  origen_sistema: 'gobernanza_contable',
  registros: [
    {
      origen_registro_id: 'R-0001',
      origen_instancia_id: 'inst-bo-0001',
      origen_huella_cierre: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      familia: 'costo',
      fecha_contable: '2026-01-15',
      glosa: 'Pago servicio de internet corporativo (con factura SIN)',
      moneda_transaccion: 'BOB',
      tipo_cambio: '1',
      lineas: [
        { cuenta_codigo: '5.2.2.03', debe_funcional: '870.00', haber_funcional: '0' },
        { cuenta_codigo: '1.1.4.01', debe_funcional: '130.00', haber_funcional: '0' },
        { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '1000.00' },
      ],
    },
  ],
};
