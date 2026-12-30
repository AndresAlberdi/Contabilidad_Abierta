import type { AsientoEntrada, CuentaContable, PeriodoContable } from '@ca/nucleo-contable';
import type { LoteGobernanza } from '@ca/conector-gobernanza';
import type { ActivoFijoEntrada, PartidaNoMonetariaNc3 } from '@ca/paquete-bo';

export interface EmpresaDemo {
  id: string;
  razonSocial: string;
  nit: string;
  moneda: string;
  rubro: string;
}

export interface AsientoUi extends AsientoEntrada {
  id: string;
  numero_correlativo: number;
  estado: 'confirmado' | 'revertido';
}

export interface DatosEmpresaDemo {
  asientosIniciales: AsientoUi[];
  loteGobernanza: LoteGobernanza;
  activosFijos: ActivoFijoEntrada[];
  partidasNc3: PartidaNoMonetariaNc3[];
}

export const EMPRESA_ANDINA_ID = '11111111-1111-1111-1111-111111111111';
export const EMPRESA_ORIENTE_ID = '22222222-2222-2222-2222-222222222222';

export const EMPRESAS_DEMO: EmpresaDemo[] = [
  {
    id: EMPRESA_ANDINA_ID,
    razonSocial: 'Comercial Andina S.R.L. (La Paz)',
    nit: '1020304050',
    moneda: 'BOB',
    rubro: 'Comercio minorista y mayorista',
  },
  {
    id: EMPRESA_ORIENTE_ID,
    razonSocial: 'Servicios del Oriente S.A. (Santa Cruz)',
    nit: '2030405060',
    moneda: 'BOB',
    rubro: 'Servicios profesionales y consultoría',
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
    id: 'c-41103',
    codigo: '4.1.1.03',
    nombre: 'Ingresos por Prestación de Servicios',
    nivel: 4,
    naturaleza: 'ingreso',
    saldo_normal: 'acreedor',
    imputable: true,
    clasificacion_eeff: 'ingresos_operativos',
    activa: true,
  },
  {
    id: 'c-52201',
    codigo: '5.2.2.01',
    nombre: 'Alquileres de Oficinas y Locales',
    nivel: 4,
    naturaleza: 'gasto',
    saldo_normal: 'deudor',
    imputable: true,
    clasificacion_eeff: 'gastos_administracion_generales',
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

export const DATOS_POR_EMPRESA_DEMO: Record<string, DatosEmpresaDemo> = {
  [EMPRESA_ANDINA_ID]: {
    asientosIniciales: [
      {
        id: 'a-lpz-1',
        numero_correlativo: 1,
        periodo_id: PERIODO_DEMO.id,
        tipo: 'apertura',
        fecha_contable: '2026-01-02',
        glosa: 'Apertura Comercial Andina — Aporte de capital en Bancos BOB',
        moneda_transaccion: 'BOB',
        tipo_cambio: '1',
        estado: 'confirmado',
        lineas: [
          { cuenta_id: 'c-11104', debe_funcional: '50000.00', haber_funcional: '0' },
          { cuenta_id: 'c-31101', debe_funcional: '0', haber_funcional: '50000.00' },
        ],
      },
      {
        id: 'a-lpz-2',
        numero_correlativo: 2,
        periodo_id: PERIODO_DEMO.id,
        tipo: 'ingreso',
        fecha_contable: '2026-01-10',
        glosa: 'Venta de mercaderías factura #0001 (IVA 13% + IT 3%)',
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
    ],
    loteGobernanza: {
      referencia_lote: 'LOTE-GC-LPZ-2026-01-001',
      origen_sistema: 'gobernanza_contable',
      registros: [
        {
          origen_registro_id: 'LPZ-R-0001',
          origen_instancia_id: 'inst-lpz-0001',
          origen_huella_cierre: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
          familia: 'costo',
          fecha_contable: '2026-01-15',
          glosa: 'Pago internet fibra La Paz (con factura SIN)',
          moneda_transaccion: 'BOB',
          tipo_cambio: '1',
          lineas: [
            { cuenta_codigo: '5.2.2.03', debe_funcional: '870.00', haber_funcional: '0' },
            { cuenta_codigo: '1.1.4.01', debe_funcional: '130.00', haber_funcional: '0' },
            { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '1000.00' },
          ],
        },
      ],
    },
    activosFijos: [
      {
        codigo: 'LPZ-AF-001',
        descripcion: 'Equipos de Computación (4 años / 25%)',
        clase: 'equipos_computacion',
        valor_actualizado: '12000.00',
        depreciacion_acumulada_previa: '0.00',
      },
      {
        codigo: 'LPZ-AF-002',
        descripcion: 'Muebles y Enseres Tienda Central (10 años / 10%)',
        clase: 'muebles_enseres',
        valor_actualizado: '24000.00',
        depreciacion_acumulada_previa: '2000.00',
      },
    ],
    partidasNc3: [
      {
        cuenta_codigo: '1.2.3.07',
        cuenta_nombre: 'Equipos de Computación',
        tipo: 'activo_no_monetario',
        valor_libros: '12000.00',
      },
      {
        cuenta_codigo: '3.1.1.01',
        cuenta_nombre: 'Capital Social',
        tipo: 'capital',
        valor_libros: '50000.00',
      },
    ],
  },
  [EMPRESA_ORIENTE_ID]: {
    asientosIniciales: [
      {
        id: 'a-scz-1',
        numero_correlativo: 1,
        periodo_id: PERIODO_DEMO.id,
        tipo: 'apertura',
        fecha_contable: '2026-01-02',
        glosa: 'Apertura Servicios del Oriente S.A. — Capital pagado en Bancos BOB',
        moneda_transaccion: 'BOB',
        tipo_cambio: '1',
        estado: 'confirmado',
        lineas: [
          { cuenta_id: 'c-11104', debe_funcional: '120000.00', haber_funcional: '0' },
          { cuenta_id: 'c-31101', debe_funcional: '0', haber_funcional: '120000.00' },
        ],
      },
      {
        id: 'a-scz-2',
        numero_correlativo: 2,
        periodo_id: PERIODO_DEMO.id,
        tipo: 'ingreso',
        fecha_contable: '2026-01-08',
        glosa: 'Factura #0104 — Consultoría empresarial Santa Cruz (IVA 13% + IT 3%)',
        moneda_transaccion: 'BOB',
        tipo_cambio: '1',
        estado: 'confirmado',
        lineas: [
          { cuenta_id: 'c-11104', debe_funcional: '25000.00', haber_funcional: '0' },
          { cuenta_id: 'c-53106', debe_funcional: '750.00', haber_funcional: '0' },
          { cuenta_id: 'c-41103', debe_funcional: '0', haber_funcional: '21750.00' },
          { cuenta_id: 'c-21201', debe_funcional: '0', haber_funcional: '3250.00' },
          { cuenta_id: 'c-21203', debe_funcional: '0', haber_funcional: '750.00' },
        ],
      },
      {
        id: 'a-scz-3',
        numero_correlativo: 3,
        periodo_id: PERIODO_DEMO.id,
        tipo: 'egreso',
        fecha_contable: '2026-01-12',
        glosa: 'Pago alquiler oficina Equipetrol (con factura SIN)',
        moneda_transaccion: 'BOB',
        tipo_cambio: '1',
        estado: 'confirmado',
        lineas: [
          { cuenta_id: 'c-52201', debe_funcional: '3480.00', haber_funcional: '0' },
          { cuenta_id: 'c-11401', debe_funcional: '520.00', haber_funcional: '0' },
          { cuenta_id: 'c-11104', debe_funcional: '0', haber_funcional: '4000.00' },
        ],
      },
    ],
    loteGobernanza: {
      referencia_lote: 'LOTE-GC-SCZ-2026-01-001',
      origen_sistema: 'gobernanza_contable',
      registros: [
        {
          origen_registro_id: 'SCZ-R-0001',
          origen_instancia_id: 'inst-scz-0001',
          origen_huella_cierre: '4e07408562bedb8b60ce05c1decfe3ad16b72230967de01f640b7e4729b49fce',
          familia: 'costo',
          fecha_contable: '2026-01-16',
          glosa: 'Servicio enlace dedicado Santa Cruz (con factura SIN)',
          moneda_transaccion: 'BOB',
          tipo_cambio: '1',
          lineas: [
            { cuenta_codigo: '5.2.2.03', debe_funcional: '1740.00', haber_funcional: '0' },
            { cuenta_codigo: '1.1.4.01', debe_funcional: '260.00', haber_funcional: '0' },
            { cuenta_codigo: '1.1.1.04', debe_funcional: '0', haber_funcional: '2000.00' },
          ],
        },
      ],
    },
    activosFijos: [
      {
        codigo: 'SCZ-AF-001',
        descripcion: 'Camioneta Operativa (5 años / 20%)',
        clase: 'vehiculos',
        valor_actualizado: '144000.00',
        depreciacion_acumulada_previa: '12000.00',
      },
      {
        codigo: 'SCZ-AF-002',
        descripcion: 'Estaciones de Trabajo Consultores (4 años / 25%)',
        clase: 'equipos_computacion',
        valor_actualizado: '36000.00',
        depreciacion_acumulada_previa: '3000.00',
      },
    ],
    partidasNc3: [
      {
        cuenta_codigo: '1.2.3.06',
        cuenta_nombre: 'Vehículos Automotores',
        tipo: 'activo_no_monetario',
        valor_libros: '144000.00',
      },
      {
        cuenta_codigo: '3.1.1.01',
        cuenta_nombre: 'Capital Social',
        tipo: 'capital',
        valor_libros: '120000.00',
      },
    ],
  },
};

export const ASIENTOS_INICIALES_DEMO: AsientoUi[] =
  DATOS_POR_EMPRESA_DEMO[EMPRESA_ANDINA_ID]!.asientosIniciales;

export const LOTE_GOBERNANZA_EJEMPLO: LoteGobernanza =
  DATOS_POR_EMPRESA_DEMO[EMPRESA_ANDINA_ID]!.loteGobernanza;
