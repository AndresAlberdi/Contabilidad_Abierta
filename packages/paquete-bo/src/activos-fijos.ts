import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from '@ca/nucleo-contable';

export type ClaseActivoFijoBo =
  | 'edificaciones'
  | 'muebles_enseres'
  | 'maquinaria'
  | 'equipos_instalaciones'
  | 'vehiculos'
  | 'equipos_computacion'
  | 'herramientas';

export interface ReglaDepreciacionDs24051 {
  clase: ClaseActivoFijoBo;
  nombre: string;
  vida_util_anios: number;
  coeficiente_anual: string;
  cuenta_activo: string;
  cuenta_dep_acumulada: string;
  cuenta_gasto_dep: string;
  base_normativa: string;
  verificado: boolean;
}

/**
 * Coeficientes de depreciación del Anexo del DS 24051 (Bolivia).
 * Marcados verificado = false hasta confirmación formal de CPA.
 */
export const TABLA_DEPRECIACION_DS24051: Record<ClaseActivoFijoBo, ReglaDepreciacionDs24051> = {
  edificaciones: {
    clase: 'edificaciones',
    nombre: 'Edificaciones',
    vida_util_anios: 40,
    coeficiente_anual: '0.025',
    cuenta_activo: '1.2.3.02',
    cuenta_dep_acumulada: '1.2.3.92',
    cuenta_gasto_dep: '5.2.3.01',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
  muebles_enseres: {
    clase: 'muebles_enseres',
    nombre: 'Muebles y Enseres',
    vida_util_anios: 10,
    coeficiente_anual: '0.10',
    cuenta_activo: '1.2.3.03',
    cuenta_dep_acumulada: '1.2.3.93',
    cuenta_gasto_dep: '5.2.3.02',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
  maquinaria: {
    clase: 'maquinaria',
    nombre: 'Maquinaria en General',
    vida_util_anios: 8,
    coeficiente_anual: '0.125',
    cuenta_activo: '1.2.3.04',
    cuenta_dep_acumulada: '1.2.3.94',
    cuenta_gasto_dep: '5.2.3.03',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
  equipos_instalaciones: {
    clase: 'equipos_instalaciones',
    nombre: 'Equipos e Instalaciones',
    vida_util_anios: 8,
    coeficiente_anual: '0.125',
    cuenta_activo: '1.2.3.05',
    cuenta_dep_acumulada: '1.2.3.95',
    cuenta_gasto_dep: '5.2.3.03',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
  vehiculos: {
    clase: 'vehiculos',
    nombre: 'Vehículos Automotores',
    vida_util_anios: 5,
    coeficiente_anual: '0.20',
    cuenta_activo: '1.2.3.06',
    cuenta_dep_acumulada: '1.2.3.96',
    cuenta_gasto_dep: '5.2.3.04',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
  equipos_computacion: {
    clase: 'equipos_computacion',
    nombre: 'Equipos de Computación',
    vida_util_anios: 4,
    coeficiente_anual: '0.25',
    cuenta_activo: '1.2.3.07',
    cuenta_dep_acumulada: '1.2.3.97',
    cuenta_gasto_dep: '5.2.3.05',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
  herramientas: {
    clase: 'herramientas',
    nombre: 'Herramientas en General',
    vida_util_anios: 4,
    coeficiente_anual: '0.25',
    cuenta_activo: '1.2.3.08',
    cuenta_dep_acumulada: '1.2.3.98',
    cuenta_gasto_dep: '5.2.3.06',
    base_normativa: 'DS 24051, Anexo Art. 22',
    verificado: false,
  },
};

export interface ActivoFijoEntrada {
  codigo: string;
  descripcion: string;
  clase: ClaseActivoFijoBo;
  valor_actualizado: string;
  depreciacion_acumulada_previa: string;
  valor_residual?: string;
}

export interface DetalleDepreciacionActivo {
  codigo: string;
  descripcion: string;
  clase: ClaseActivoFijoBo;
  depreciacion_periodo: string;
  depreciacion_acumulada_nueva: string;
  valor_neto_libros: string;
}

export interface ResultadoDepreciacionPeriodo {
  meses: number;
  total_depreciacion: string;
  detalles: DetalleDepreciacionActivo[];
  lineas_propuestas: Array<{
    cuenta_codigo: string;
    descripcion: string;
    debe_funcional: string;
    haber_funcional: string;
  }>;
}

export function calcularDepreciacionPeriodo(
  activos: readonly ActivoFijoEntrada[],
  meses: number,
): ResultadoDepreciacionPeriodo {
  if (!Number.isInteger(meses) || meses < 1 || meses > 12) {
    throw new Error('Los meses de depreciación deben estar entre 1 y 12');
  }

  const detalles: DetalleDepreciacionActivo[] = [];
  const lineas: ResultadoDepreciacionPeriodo['lineas_propuestas'] = [];
  let totalDep = new Decimal(0);

  for (const act of activos) {
    const regla = TABLA_DEPRECIACION_DS24051[act.clase];
    const valor = parsearMonto(act.valor_actualizado, 'valor_actualizado');
    const depPrevia = parsearMonto(
      act.depreciacion_acumulada_previa,
      'depreciacion_acumulada_previa',
    );
    const residual = parsearMonto(act.valor_residual ?? '1.00', 'valor_residual');
    const depreciableRestante = Decimal.max(new Decimal(0), valor.minus(depPrevia).minus(residual));

    const coef = parsearMonto(regla.coeficiente_anual, 'coeficiente_anual');
    const depTeorica = valor.mul(coef).mul(meses).div(12).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const depPeriodo = Decimal.min(depTeorica, depreciableRestante);
    const depAcumNueva = depPrevia.plus(depPeriodo);
    const valorNeto = valor.minus(depAcumNueva);

    detalles.push({
      codigo: act.codigo,
      descripcion: act.descripcion,
      clase: act.clase,
      depreciacion_periodo: formatearMonto(depPeriodo),
      depreciacion_acumulada_nueva: formatearMonto(depAcumNueva),
      valor_neto_libros: formatearMonto(valorNeto),
    });

    if (depPeriodo.gt(0)) {
      totalDep = totalDep.plus(depPeriodo);
      lineas.push({
        cuenta_codigo: regla.cuenta_gasto_dep,
        descripcion: `Depreciación (${meses} mes/es) — ${act.codigo} ${act.descripcion}`,
        debe_funcional: formatearMonto(depPeriodo),
        haber_funcional: '0.00',
      });
      lineas.push({
        cuenta_codigo: regla.cuenta_dep_acumulada,
        descripcion: `Depreciación acumulada — ${act.codigo} ${act.descripcion}`,
        debe_funcional: '0.00',
        haber_funcional: formatearMonto(depPeriodo),
      });
    }
  }

  return {
    meses,
    total_depreciacion: formatearMonto(totalDep),
    detalles,
    lineas_propuestas: lineas,
  };
}
