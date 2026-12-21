export type NaturalezaCuenta =
  | 'activo'
  | 'pasivo'
  | 'patrimonio'
  | 'ingreso'
  | 'costo'
  | 'gasto'
  | 'orden_deudora'
  | 'orden_acreedora';

export type SaldoNormal = 'deudor' | 'acreedor';

export type EstadoPeriodo = 'abierto' | 'en_cierre' | 'cerrado';

export type TipoAsiento =
  'diario' | 'ingreso' | 'egreso' | 'traspaso' | 'apertura' | 'ajuste' | 'cierre' | 'reversion';

export type EstadoAsiento = 'borrador' | 'confirmado' | 'revertido';

export interface CuentaContable {
  id: string;
  codigo: string;
  nombre: string;
  nivel: number;
  naturaleza: NaturalezaCuenta;
  saldo_normal: SaldoNormal;
  imputable: boolean;
  clasificacion_eeff: string;
  activa: boolean;
}

export interface PeriodoContable {
  id: string;
  gestion: number;
  mes: number;
  fecha_inicio: string;
  fecha_fin: string;
  estado: EstadoPeriodo;
}

export interface LineaAsientoEntrada {
  cuenta_id: string;
  centro_costo_id?: string | null;
  descripcion?: string | null;
  debe_original?: string;
  haber_original?: string;
  debe_funcional: string;
  haber_funcional: string;
  contraparte_nit?: string | null;
  documento_tipo?: string | null;
  documento_numero?: string | null;
}

export interface AsientoEntrada {
  periodo_id: string;
  tipo: TipoAsiento;
  fecha_contable: string;
  glosa: string;
  moneda_transaccion?: string;
  tipo_cambio?: string;
  lineas: LineaAsientoEntrada[];
  origen_sistema?: string | null;
  origen_registro_id?: string | null;
  origen_instancia_id?: string | null;
  origen_huella_cierre?: string | null;
}

export interface ResultadoValidacionAsiento {
  valido: boolean;
  errores: string[];
  total_debe: string;
  total_haber: string;
}

export interface MovimientoMayor {
  cuenta_id: string;
  debe_funcional: string;
  haber_funcional: string;
}

export interface FilaSumasYSaldos {
  cuenta_id: string;
  cuenta_codigo: string;
  cuenta_nombre: string;
  naturaleza: NaturalezaCuenta;
  saldo_normal: SaldoNormal;
  clasificacion_eeff: string;
  suma_debe: string;
  suma_haber: string;
  saldo_deudor: string;
  saldo_acreedor: string;
}

export interface ResumenSumasYSaldos {
  moneda: string;
  cuadrado: boolean;
  total_debe: string;
  total_haber: string;
  total_saldo_deudor: string;
  total_saldo_acreedor: string;
  filas: FilaSumasYSaldos[];
}

export interface RubroEEFF {
  clasificacion: string;
  cuentas: Array<{
    codigo: string;
    nombre: string;
    saldo: string;
  }>;
  subtotal: string;
}

export interface BalanceGeneral {
  moneda: string;
  activo_corriente: RubroEEFF[];
  activo_no_corriente: RubroEEFF[];
  total_activo: string;
  pasivo_corriente: RubroEEFF[];
  pasivo_no_corriente: RubroEEFF[];
  total_pasivo: string;
  patrimonio: RubroEEFF[];
  resultado_gestion: string;
  total_patrimonio: string;
  cuadrado: boolean;
}

export interface EstadoResultados {
  moneda: string;
  ingresos_operativos: string;
  costo_ventas: string;
  utilidad_bruta: string;
  gastos_administracion: string;
  gastos_comercializacion: string;
  utilidad_operativa: string;
  ingresos_financieros: string;
  gastos_financieros: string;
  otros_ingresos: string;
  gastos_tributarios_deducibles: string;
  gastos_no_deducibles_iue: string;
  resultado_antes_iue: string;
  gasto_iue_ejercicio: string;
  resultado_neto: string;
}
