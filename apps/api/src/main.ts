import { crearPoolPg, enTransaccionDeEmpresa } from './db.js';
import { crearVerificadorIdentidad } from './identidad.js';
import { crearRepositorioPg } from './repositorio.js';
import { crearServidor } from './servidor.js';

const proyectoIdp = process.env.IDP_PROYECTO ?? 'contabilidad-abierta';
const verificador = crearVerificadorIdentidad({ proyecto: proyectoIdp });

const pool = crearPoolPg();
const app = crearServidor({
  verificarIdentidad: async (authHeader) => {
    const res = await verificador.verificarHeader(authHeader);
    if (!res.ok) {
      throw Object.assign(new Error('No autorizado'), { statusCode: 401 });
    }
    return res.sub;
  },
  ejecutarEnEmpresa: (empresaId, usuarioSub, fn) =>
    enTransaccionDeEmpresa(pool, empresaId, usuarioSub, (client, rol) =>
      fn(crearRepositorioPg(client, empresaId), rol),
    ),
});

const port = Number(process.env.PORT ?? '8080');
await app.listen({ port, host: '0.0.0.0' });
