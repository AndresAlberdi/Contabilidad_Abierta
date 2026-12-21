import { describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { enTransaccionDeEmpresa } from './db.js';
import { crearRepositorioPg } from './repositorio.js';

function crearMockClient(respuestas: Array<{ rows: unknown[]; rowCount?: number }>) {
  let idx = 0;
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  const client = {
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      queries.push({ sql, params });
      const r = respuestas[idx++] ?? { rows: [], rowCount: 0 };
      return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
    }),
    release: vi.fn(),
  };
  return { client: client as unknown as pg.PoolClient, queries, release: client.release };
}

describe('enTransaccionDeEmpresa (aislamiento RLS y DISCARD ALL)', () => {
  it('fija app.empresa_id y app.usuario_id, verifica membresía, hace COMMIT y ejecuta DISCARD ALL', async () => {
    const { client, queries, release } = crearMockClient([
      { rows: [] }, // BEGIN
      { rows: [] }, // set_config empresa
      { rows: [] }, // set_config usuario
      { rows: [{ rol: 'contador' }], rowCount: 1 }, // membresia
      { rows: [] }, // COMMIT
      { rows: [] }, // DISCARD ALL
    ]);
    const pool = { connect: vi.fn(async () => client) } as unknown as pg.Pool;

    const resultado = await enTransaccionDeEmpresa(pool, 'emp-1', 'usr-1', async () => 'ok');

    expect(resultado).toBe('ok');
    expect(queries.map((q) => q.sql)).toEqual([
      'BEGIN',
      "SELECT set_config('app.empresa_id', $1, true)",
      "SELECT set_config('app.usuario_id', $1, true)",
      'SELECT rol FROM membresia WHERE empresa_id = $1 AND usuario_sub = $2 AND activa = true',
      'COMMIT',
      'DISCARD ALL',
    ]);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('rechaza con 403 si no tiene membresía, hace ROLLBACK y ejecuta DISCARD ALL', async () => {
    const { client, queries, release } = crearMockClient([
      { rows: [] }, // BEGIN
      { rows: [] }, // set_config empresa
      { rows: [] }, // set_config usuario
      { rows: [], rowCount: 0 }, // membresia vacía
      { rows: [] }, // ROLLBACK
      { rows: [] }, // DISCARD ALL
    ]);
    const pool = { connect: vi.fn(async () => client) } as unknown as pg.Pool;

    await expect(
      enTransaccionDeEmpresa(pool, 'emp-1', 'usr-intruso', async () => 'no'),
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(queries.some((q) => q.sql === 'ROLLBACK')).toBe(true);
    expect(queries.at(-1)?.sql).toBe('DISCARD ALL');
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe('crearRepositorioPg', () => {
  it('ejecuta consultas de plan de cuentas, períodos, asientos e ingesta idempotente', async () => {
    const { client } = crearMockClient([
      { rows: [{ id: 'c1', codigo: '1.1.1.01' }] }, // listarCuentas
      { rows: [{ id: 'c2', codigo: '1.1.1.02' }] }, // crearCuenta
      { rows: [{ clonar_plan_cuentas_empresa: 219 }] }, // clonarPlanBolivia
      { rows: [{ id: 'p1', gestion: 2026, mes: 1, estado: 'abierto' }] }, // listarPeriodos
      { rows: [{ id: 'p2', gestion: 2026, mes: 2, estado: 'abierto' }] }, // crearPeriodo
      { rows: [{ id: 'p2', gestion: 2026, mes: 2, estado: 'cerrado' }] }, // cerrarPeriodo
      { rows: [{ id: 'a1', tipo: 'diario', estado: 'confirmado' }] }, // listarAsientos
      { rows: [{ cuenta_id: 'c1', debe_funcional: '100', haber_funcional: '0' }] }, // obtenerMovimientosConfirmados
      { rows: [] }, // marcarRevertido
      { rows: [{ id: 'lote-1' }] }, // ingerirLote: insert lote
      { rows: [{ id: 'a-existente' }], rowCount: 1 }, // ingerirLote: ya existe -> omitido
    ]);

    const repo = crearRepositorioPg(client, 'emp-1');

    expect(await repo.listarCuentas()).toHaveLength(1);
    expect(
      await repo.crearCuenta({
        codigo: '1.1.1.02',
        nombre: 'Caja USD',
        nivel: 4,
        naturaleza: 'activo',
        saldo_normal: 'deudor',
        imputable: true,
        clasificacion_eeff: 'activo_corriente_disponibilidades',
      }),
    ).toMatchObject({ id: 'c2' });
    expect(await repo.clonarPlanBolivia()).toBe(219);
    expect(await repo.listarPeriodos()).toHaveLength(1);
    expect(
      await repo.crearPeriodo({
        gestion: 2026,
        mes: 2,
        fecha_inicio: '2026-02-01',
        fecha_fin: '2026-02-28',
      }),
    ).toMatchObject({ id: 'p2' });
    expect(await repo.cerrarPeriodo('p2', 'usr-1')).toMatchObject({ estado: 'cerrado' });
    expect(await repo.listarAsientos('2026-01-01', '2026-01-31')).toHaveLength(1);
    expect(await repo.obtenerMovimientosConfirmados()).toHaveLength(1);
    await repo.marcarRevertido('a1', 'a2');

    const lote = await repo.ingerirLoteGobernanza(
      'LOTE-1',
      'gobernanza_contable',
      [
        {
          periodo_id: 'p1',
          tipo: 'ingreso',
          fecha_contable: '2026-01-10',
          glosa: 'Duplicado',
          origen_registro_id: 'R-0001',
          lineas: [],
        },
      ],
      'usr-1',
    );
    expect(lote).toEqual({ lote_id: 'lote-1', procesados: 0, omitidos_idempotentes: 1 });
  });

  it('inserta cabecera, líneas, asigna correlativo al confirmar y recupera el asiento completo', async () => {
    const { client } = crearMockClient([
      { rows: [{ id: 'a-nuevo' }] }, // insert asiento
      { rows: [] }, // insert linea 1
      { rows: [] }, // insert linea 2
      { rows: [{ siguiente: 1 }] }, // max correlativo
      { rows: [] }, // update confirmado
      {
        rows: [
          {
            id: 'a-nuevo',
            periodo_id: 'p1',
            numero_correlativo: 1,
            tipo: 'ingreso',
            fecha_contable: '2026-01-10',
            glosa: 'Venta',
            moneda_transaccion: 'BOB',
            tipo_cambio: '1',
            estado: 'confirmado',
          },
        ],
      }, // obtenerAsiento cab
      {
        rows: [
          { cuenta_id: 'c1', debe_funcional: '100', haber_funcional: '0' },
          { cuenta_id: 'c2', debe_funcional: '0', haber_funcional: '100' },
        ],
      }, // obtenerAsiento lineas
    ]);

    const repo = crearRepositorioPg(client, 'emp-1');
    const guardado = await repo.crearAsiento(
      {
        periodo_id: 'p1',
        tipo: 'ingreso',
        fecha_contable: '2026-01-10',
        glosa: 'Venta',
        lineas: [
          { cuenta_id: 'c1', debe_funcional: '100', haber_funcional: '0' },
          { cuenta_id: 'c2', debe_funcional: '0', haber_funcional: '100' },
        ],
      },
      true,
      'usr-1',
    );

    expect(guardado.id).toBe('a-nuevo');
    expect(guardado.estado).toBe('confirmado');
    expect(guardado.lineas).toHaveLength(2);
  });
});
