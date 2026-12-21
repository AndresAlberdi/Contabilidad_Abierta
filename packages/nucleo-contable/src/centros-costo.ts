import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from './dinero.js';
import type { CuentaContable } from './tipos.js';

const CERO = new Decimal(0);

export interface CentroCostoDef {
  id: string;
  codigo: string;
  nombre: string;
}

export interface MovimientoConCentro {
  cuenta_id: string;
  centro_costo_id?: string | null;
  debe_funcional: string;
  haber_funcional: string;
}

export interface ResultadoPorCentroCosto {
  centro_costo_id: string | null;
  codigo: string;
  nombre: string;
  ingresos: string;
  costos: string;
  gastos: string;
  resultado_neto: string;
}

export function calcularResultadosPorCentroCosto(
  cuentas: readonly CuentaContable[],
  movimientos: readonly MovimientoConCentro[],
  centros: readonly CentroCostoDef[],
): ResultadoPorCentroCosto[] {
  const cuentasPorId = new Map(cuentas.map((c) => [c.id, c]));
  const centrosPorId = new Map(centros.map((c) => [c.id, c]));

  const acumulados = new Map<
    string,
    { id: string | null; codigo: string; nombre: string; ing: Decimal; cos: Decimal; gas: Decimal }
  >();

  for (const mov of movimientos) {
    const cuenta = cuentasPorId.get(mov.cuenta_id);
    if (!cuenta) continue;
    if (
      cuenta.naturaleza !== 'ingreso' &&
      cuenta.naturaleza !== 'costo' &&
      cuenta.naturaleza !== 'gasto'
    ) {
      continue;
    }

    const clave = mov.centro_costo_id ?? '__SIN_CENTRO__';
    const centro = mov.centro_costo_id ? centrosPorId.get(mov.centro_costo_id) : undefined;
    const acc = acumulados.get(clave) ?? {
      id: mov.centro_costo_id ?? null,
      codigo: centro?.codigo ?? 'SIN-CC',
      nombre: centro?.nombre ?? 'Sin centro de costo asignado',
      ing: CERO,
      cos: CERO,
      gas: CERO,
    };

    const debe = parsearMonto(mov.debe_funcional);
    const haber = parsearMonto(mov.haber_funcional);

    if (cuenta.naturaleza === 'ingreso') {
      acc.ing = acc.ing.plus(haber.minus(debe));
    } else if (cuenta.naturaleza === 'costo') {
      acc.cos = acc.cos.plus(debe.minus(haber));
    } else {
      acc.gas = acc.gas.plus(debe.minus(haber));
    }

    acumulados.set(clave, acc);
  }

  return [...acumulados.values()]
    .sort((a, b) => a.codigo.localeCompare(b.codigo))
    .map((a) => ({
      centro_costo_id: a.id,
      codigo: a.codigo,
      nombre: a.nombre,
      ingresos: formatearMonto(a.ing),
      costos: formatearMonto(a.cos),
      gastos: formatearMonto(a.gas),
      resultado_neto: formatearMonto(a.ing.minus(a.cos).minus(a.gas)),
    }));
}
