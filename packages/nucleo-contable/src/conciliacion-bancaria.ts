import { Decimal } from 'decimal.js';
import { formatearMonto, parsearMonto } from './dinero.js';

export interface MovimientoBancario {
  id: string;
  fecha: string;
  referencia: string;
  descripcion: string;
  monto: string; // Positivo = abono/depósito, negativo = cargo/retiro
}

export interface ParConciliado {
  libro_id: string;
  banco_id: string;
  monto: string;
  fecha_libro: string;
  fecha_banco: string;
}

export interface ResultadoConciliacionBancaria {
  conciliados: ParConciliado[];
  pendientes_en_libros: MovimientoBancario[];
  pendientes_en_banco: MovimientoBancario[];
  saldo_libros: string;
  saldo_banco: string;
  diferencia_pendiente: string;
}

function normalizarFecha(raw: string): string {
  const limpio = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return limpio;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpio);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  throw new Error(`Formato de fecha bancaria no soportado: "${raw}"`);
}

function diferenciaDias(fechaA: string, fechaB: string): number {
  const msA = Date.parse(`${fechaA}T00:00:00Z`);
  const msB = Date.parse(`${fechaB}T00:00:00Z`);
  return Math.abs(Math.round((msA - msB) / 86_400_000));
}

/**
 * Parsea extractos bancarios en CSV (formato estándar bancos bolivianos:
 * fecha;referencia;descripcion;debito;credito  o  fecha;referencia;descripcion;monto).
 */
export function parsearExtractoBancarioCsv(contenidoCsv: string): MovimientoBancario[] {
  const lineas = contenidoCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lineas.length <= 1) return [];

  const separador = lineas[0]!.includes(';') ? ';' : ',';
  const movimientos: MovimientoBancario[] = [];

  for (let i = 1; i < lineas.length; i += 1) {
    const cols = lineas[i]!.split(separador).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 4) continue;

    const fecha = normalizarFecha(cols[0]!);
    const referencia = cols[1] ?? '';
    const descripcion = cols[2] ?? '';

    let monto: Decimal;
    if (cols.length >= 5) {
      const debito = cols[3] ? parsearMonto(cols[3], 'debito') : new Decimal(0);
      const credito = cols[4] ? parsearMonto(cols[4], 'credito') : new Decimal(0);
      monto = credito.minus(debito);
    } else {
      monto = parsearMonto(cols[3]!, 'monto');
    }

    movimientos.push({
      id: `bco-${i}`,
      fecha,
      referencia,
      descripcion,
      monto: formatearMonto(monto),
    });
  }

  return movimientos;
}

export function conciliarExtractoBancario(
  movimientosLibros: readonly MovimientoBancario[],
  movimientosBanco: readonly MovimientoBancario[],
  toleranciaDias = 3,
): ResultadoConciliacionBancaria {
  const usadosBanco = new Set<string>();
  const conciliados: ParConciliado[] = [];
  const pendientesLibros: MovimientoBancario[] = [];

  for (const lib of movimientosLibros) {
    const montoLib = parsearMonto(lib.monto);
    const match = movimientosBanco.find(
      (bco) =>
        !usadosBanco.has(bco.id) &&
        parsearMonto(bco.monto).eq(montoLib) &&
        diferenciaDias(lib.fecha, bco.fecha) <= toleranciaDias,
    );

    if (match) {
      usadosBanco.add(match.id);
      conciliados.push({
        libro_id: lib.id,
        banco_id: match.id,
        monto: formatearMonto(montoLib),
        fecha_libro: lib.fecha,
        fecha_banco: match.fecha,
      });
    } else {
      pendientesLibros.push(lib);
    }
  }

  const pendientesBanco = movimientosBanco.filter((b) => !usadosBanco.has(b.id));

  const saldoLibros = movimientosLibros.reduce(
    (acc, m) => acc.plus(parsearMonto(m.monto)),
    new Decimal(0),
  );
  const saldoBanco = movimientosBanco.reduce(
    (acc, m) => acc.plus(parsearMonto(m.monto)),
    new Decimal(0),
  );

  return {
    conciliados,
    pendientes_en_libros: pendientesLibros,
    pendientes_en_banco: pendientesBanco,
    saldo_libros: formatearMonto(saldoLibros),
    saldo_banco: formatearMonto(saldoBanco),
    diferencia_pendiente: formatearMonto(saldoLibros.minus(saldoBanco)),
  };
}
