import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from './dinero.js';
import type {
  BalanceGeneral,
  CuentaContable,
  EstadoResultados,
  FilaSumasYSaldos,
  MovimientoMayor,
  ResumenSumasYSaldos,
  RubroEEFF,
} from './tipos.js';

const CERO = new Decimal(0);

interface AcumuladoCuenta {
  debe: Decimal;
  haber: Decimal;
}

function acumularPorCuenta(movimientos: readonly MovimientoMayor[]): Map<string, AcumuladoCuenta> {
  const mapa = new Map<string, AcumuladoCuenta>();
  for (const mov of movimientos) {
    const actual = mapa.get(mov.cuenta_id) ?? { debe: CERO, haber: CERO };
    actual.debe = actual.debe.plus(parsearMonto(mov.debe_funcional));
    actual.haber = actual.haber.plus(parsearMonto(mov.haber_funcional));
    mapa.set(mov.cuenta_id, actual);
  }
  return mapa;
}

export function calcularSumasYSaldos(
  cuentas: readonly CuentaContable[],
  movimientos: readonly MovimientoMayor[],
  moneda = 'BOB',
): ResumenSumasYSaldos {
  const acumulados = acumularPorCuenta(movimientos);
  const filas: FilaSumasYSaldos[] = [];

  let totalDebe = CERO;
  let totalHaber = CERO;
  let totalSaldoDeudor = CERO;
  let totalSaldoAcreedor = CERO;

  const cuentasOrdenadas = [...cuentas].sort((a, b) => a.codigo.localeCompare(b.codigo));

  for (const cuenta of cuentasOrdenadas) {
    const acc = acumulados.get(cuenta.id);
    if (!acc || (acc.debe.eq(0) && acc.haber.eq(0))) {
      continue;
    }

    const diferencia = acc.debe.minus(acc.haber);
    const saldoDeudor = diferencia.gt(0) ? diferencia : CERO;
    const saldoAcreedor = diferencia.lt(0) ? diferencia.abs() : CERO;

    totalDebe = totalDebe.plus(acc.debe);
    totalHaber = totalHaber.plus(acc.haber);
    totalSaldoDeudor = totalSaldoDeudor.plus(saldoDeudor);
    totalSaldoAcreedor = totalSaldoAcreedor.plus(saldoAcreedor);

    filas.push({
      cuenta_id: cuenta.id,
      cuenta_codigo: cuenta.codigo,
      cuenta_nombre: cuenta.nombre,
      naturaleza: cuenta.naturaleza,
      saldo_normal: cuenta.saldo_normal,
      clasificacion_eeff: cuenta.clasificacion_eeff,
      suma_debe: formatearMonto(acc.debe),
      suma_haber: formatearMonto(acc.haber),
      saldo_deudor: formatearMonto(saldoDeudor),
      saldo_acreedor: formatearMonto(saldoAcreedor),
    });
  }

  return {
    moneda,
    cuadrado: totalDebe.eq(totalHaber) && totalSaldoDeudor.eq(totalSaldoAcreedor),
    total_debe: formatearMonto(totalDebe),
    total_haber: formatearMonto(totalHaber),
    total_saldo_deudor: formatearMonto(totalSaldoDeudor),
    total_saldo_acreedor: formatearMonto(totalSaldoAcreedor),
    filas,
  };
}

function saldoSegunNaturaleza(cuenta: CuentaContable, debe: Decimal, haber: Decimal): Decimal {
  // Para activo, costo y gasto: saldo positivo cuando debe > haber (reguladoras con saldo acreedor restan)
  if (
    cuenta.naturaleza === 'activo' ||
    cuenta.naturaleza === 'costo' ||
    cuenta.naturaleza === 'gasto'
  ) {
    return debe.minus(haber);
  }
  // Para pasivo, patrimonio e ingreso: saldo positivo cuando haber > debe (devoluciones/descuentos restan)
  return haber.minus(debe);
}

export function calcularEstadoResultados(
  cuentas: readonly CuentaContable[],
  movimientos: readonly MovimientoMayor[],
  moneda = 'BOB',
): EstadoResultados {
  const acumulados = acumularPorCuenta(movimientos);

  let ingresosOperativos = CERO;
  let costoVentas = CERO;
  let gastosAdministracion = CERO;
  let gastosComercializacion = CERO;
  let ingresosFinancieros = CERO;
  let gastosFinancieros = CERO;
  let otrosIngresos = CERO;
  let gastosTributariosDeducibles = CERO;
  let gastosNoDeduciblesIue = CERO;
  let gastoIueEjercicio = CERO;

  for (const cuenta of cuentas) {
    const acc = acumulados.get(cuenta.id);
    if (!acc) continue;
    const saldo = saldoSegunNaturaleza(cuenta, acc.debe, acc.haber);
    const c = cuenta.clasificacion_eeff;

    if (c.startsWith('ingresos_operativos')) {
      ingresosOperativos = ingresosOperativos.plus(saldo);
    } else if (c.startsWith('costo_ventas')) {
      costoVentas = costoVentas.plus(saldo);
    } else if (c.startsWith('gastos_administracion')) {
      gastosAdministracion = gastosAdministracion.plus(saldo);
    } else if (c.startsWith('gastos_comercializacion')) {
      gastosComercializacion = gastosComercializacion.plus(saldo);
    } else if (c.startsWith('ingresos_financieros')) {
      ingresosFinancieros = ingresosFinancieros.plus(saldo);
    } else if (c.startsWith('gastos_financieros')) {
      gastosFinancieros = gastosFinancieros.plus(saldo);
    } else if (c.startsWith('ingresos_no_operativos')) {
      otrosIngresos = otrosIngresos.plus(saldo);
    } else if (c === 'gastos_tributarios_deducibles') {
      gastosTributariosDeducibles = gastosTributariosDeducibles.plus(saldo);
    } else if (c === 'gastos_no_deducibles_iue') {
      gastosNoDeduciblesIue = gastosNoDeduciblesIue.plus(saldo);
    } else if (c === 'gasto_iue_ejercicio') {
      gastoIueEjercicio = gastoIueEjercicio.plus(saldo);
    }
  }

  const utilidadBruta = ingresosOperativos.minus(costoVentas);
  const utilidadOperativa = utilidadBruta.minus(gastosAdministracion).minus(gastosComercializacion);
  const resultadoAntesIue = utilidadOperativa
    .plus(ingresosFinancieros)
    .plus(otrosIngresos)
    .minus(gastosFinancieros)
    .minus(gastosTributariosDeducibles)
    .minus(gastosNoDeduciblesIue);
  const resultadoNeto = resultadoAntesIue.minus(gastoIueEjercicio);

  return {
    moneda,
    ingresos_operativos: formatearMonto(ingresosOperativos),
    costo_ventas: formatearMonto(costoVentas),
    utilidad_bruta: formatearMonto(utilidadBruta),
    gastos_administracion: formatearMonto(gastosAdministracion),
    gastos_comercializacion: formatearMonto(gastosComercializacion),
    utilidad_operativa: formatearMonto(utilidadOperativa),
    ingresos_financieros: formatearMonto(ingresosFinancieros),
    gastos_financieros: formatearMonto(gastosFinancieros),
    otros_ingresos: formatearMonto(otrosIngresos),
    gastos_tributarios_deducibles: formatearMonto(gastosTributariosDeducibles),
    gastos_no_deducibles_iue: formatearMonto(gastosNoDeduciblesIue),
    resultado_antes_iue: formatearMonto(resultadoAntesIue),
    gasto_iue_ejercicio: formatearMonto(gastoIueEjercicio),
    resultado_neto: formatearMonto(resultadoNeto),
  };
}

function agruparRubros(
  cuentas: readonly CuentaContable[],
  acumulados: Map<string, AcumuladoCuenta>,
  prefijo: string,
): { rubros: RubroEEFF[]; total: Decimal } {
  const porClasificacion = new Map<
    string,
    { cuentas: Array<{ codigo: string; nombre: string; saldo: string }>; subtotal: Decimal }
  >();
  let total = CERO;

  const filtradas = cuentas
    .filter((c) => c.clasificacion_eeff.startsWith(prefijo))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));

  for (const cuenta of filtradas) {
    const acc = acumulados.get(cuenta.id);
    if (!acc) continue;
    const saldo = saldoSegunNaturaleza(cuenta, acc.debe, acc.haber);
    if (saldo.eq(0)) continue;

    const grupo = porClasificacion.get(cuenta.clasificacion_eeff) ?? {
      cuentas: [],
      subtotal: CERO,
    };
    grupo.cuentas.push({
      codigo: cuenta.codigo,
      nombre: cuenta.nombre,
      saldo: formatearMonto(saldo),
    });
    grupo.subtotal = grupo.subtotal.plus(saldo);
    porClasificacion.set(cuenta.clasificacion_eeff, grupo);
    total = total.plus(saldo);
  }

  const rubros: RubroEEFF[] = [...porClasificacion.entries()].map(([clasificacion, datos]) => ({
    clasificacion,
    cuentas: datos.cuentas,
    subtotal: formatearMonto(datos.subtotal),
  }));

  return { rubros, total };
}

export function calcularBalanceGeneral(
  cuentas: readonly CuentaContable[],
  movimientos: readonly MovimientoMayor[],
  moneda = 'BOB',
): BalanceGeneral {
  const acumulados = acumularPorCuenta(movimientos);

  const ac = agruparRubros(cuentas, acumulados, 'activo_corriente');
  const anc = agruparRubros(cuentas, acumulados, 'activo_no_corriente');
  const pc = agruparRubros(cuentas, acumulados, 'pasivo_corriente');
  const pnc = agruparRubros(cuentas, acumulados, 'pasivo_no_corriente');
  const pat = agruparRubros(cuentas, acumulados, 'patrimonio');

  const er = calcularEstadoResultados(cuentas, movimientos, moneda);
  const resultadoGestion = parsearMonto(er.resultado_neto);

  const totalActivo = ac.total.plus(anc.total);
  const totalPasivo = pc.total.plus(pnc.total);
  const totalPatrimonio = pat.total.plus(resultadoGestion);

  return {
    moneda,
    activo_corriente: ac.rubros,
    activo_no_corriente: anc.rubros,
    total_activo: formatearMonto(totalActivo),
    pasivo_corriente: pc.rubros,
    pasivo_no_corriente: pnc.rubros,
    total_pasivo: formatearMonto(totalPasivo),
    patrimonio: pat.rubros,
    resultado_gestion: formatearMonto(resultadoGestion),
    total_patrimonio: formatearMonto(totalPatrimonio),
    cuadrado: totalActivo.eq(totalPasivo.plus(totalPatrimonio)),
  };
}
