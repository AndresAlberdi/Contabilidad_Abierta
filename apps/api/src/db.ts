import pg from 'pg';
import type { RolEmpresa } from './rbac.js';

const { Pool } = pg;

export function crearPoolPg(): pg.Pool {
  return new Pool({
    host: process.env.PGHOST ?? 'localhost',
    port: Number(process.env.PGPORT ?? '5432'),
    database: process.env.PGDATABASE ?? 'contabilidad_abierta',
    user: process.env.PGUSER ?? 'ca_api',
    password: process.env.PGPASSWORD,
    max: Number(process.env.PGPOOL_MAX ?? '4'),
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  });
}

export async function enTransaccionDeEmpresa<T>(
  pool: pg.Pool,
  empresaId: string,
  usuarioSub: string,
  trabajo: (client: pg.PoolClient, rol: RolEmpresa) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.empresa_id', $1, true)", [empresaId]);
    await client.query("SELECT set_config('app.usuario_id', $1, true)", [usuarioSub]);

    const membresia = await client.query<{ rol: RolEmpresa }>(
      'SELECT rol FROM membresia WHERE empresa_id = $1 AND usuario_sub = $2 AND activa = true',
      [empresaId, usuarioSub],
    );
    const rol = membresia.rows[0]?.rol;
    if (!rol) {
      throw Object.assign(new Error('Usuario sin membresía activa en la empresa solicitada'), {
        statusCode: 403,
      });
    }

    const resultado = await trabajo(client, rol);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    await client.query('DISCARD ALL').catch(() => undefined);
    client.release();
  }
}
