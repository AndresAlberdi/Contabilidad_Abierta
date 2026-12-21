import { createRemoteJWKSet, jwtVerify } from 'jose';
import { crearPoolPg, enTransaccionDeEmpresa } from './db.js';
import { crearRepositorioPg } from './repositorio.js';
import { crearServidor } from './servidor.js';

const JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);
const jwks = createRemoteJWKSet(JWKS_URL);

async function verificarTokenIdentityPlatform(authHeader: string | undefined): Promise<string> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw Object.assign(new Error('Token de autorización requerido'), { statusCode: 401 });
  }
  const proyecto = process.env.IDP_PROYECTO;
  if (!proyecto) {
    throw Object.assign(new Error('IDP_PROYECTO no configurado'), { statusCode: 500 });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${proyecto}`,
      audience: proyecto,
    });
    if (!payload.sub) {
      throw new Error('Token sin sub');
    }
    return payload.sub;
  } catch {
    throw Object.assign(new Error('Token inválido o expirado'), { statusCode: 401 });
  }
}

const pool = crearPoolPg();
const app = crearServidor({
  verificarIdentidad: verificarTokenIdentityPlatform,
  ejecutarEnEmpresa: (empresaId, usuarioSub, fn) =>
    enTransaccionDeEmpresa(pool, empresaId, usuarioSub, (client) =>
      fn(crearRepositorioPg(client, empresaId)),
    ),
});

const port = Number(process.env.PORT ?? '8080');
await app.listen({ port, host: '0.0.0.0' });
