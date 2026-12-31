import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Módulo de verificación de identidad reutilizado de Gobernanza_Contable.
 * Verifica tokens ID de Identity Platform / Firebase Authentication (RS256):
 * - emisor y audiencia exactos (`IDP_PROYECTO`)
 * - solo proveedores admitidos: `password` y `google.com` (excluye custom/anonymous/phone)
 * - sin `tenant`
 * - valida `iat` y `auth_time` contra reloj con tolerancia acotada
 */
export const URL_JWKS_GOOGLE =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const TOLERANCIA_RELOJ_SEGUNDOS = 5;
const LARGO_MAXIMO_SUB = 128;
const LARGO_MAXIMO_TOKEN = 4096;
const PROVEEDORES_PERMITIDOS: ReadonlySet<string> = new Set(['password', 'google.com']);
const CABECERA_BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*)$/i;

export type ResultadoVerificacion =
  | { readonly ok: true; readonly sub: string; readonly correo: string | null }
  | { readonly ok: false; readonly causa: string };

export interface OpcionesVerificadorIdentidad {
  readonly proyecto: string;
  readonly jwks?: JWTVerifyGetKey;
  readonly ahora?: () => Date;
}

export function crearVerificadorIdentidad(opciones: OpcionesVerificadorIdentidad) {
  const { proyecto } = opciones;
  const emisor = `https://securetoken.google.com/${proyecto}`;
  const jwks: JWTVerifyGetKey =
    opciones.jwks ?? createRemoteJWKSet(new URL(URL_JWKS_GOOGLE), { timeoutDuration: 3000 });
  const ahora = opciones.ahora ?? (() => new Date());

  return {
    async verificarHeader(authHeader: string | undefined): Promise<ResultadoVerificacion> {
      if (!authHeader || authHeader.length > LARGO_MAXIMO_TOKEN) {
        return { ok: false, causa: 'cabecera_invalida' };
      }
      const match = CABECERA_BEARER.exec(authHeader);
      if (!match?.[1]) {
        return { ok: false, causa: 'formato_bearer_invalido' };
      }
      return this.verificarToken(match[1]);
    },

    async verificarToken(token: string): Promise<ResultadoVerificacion> {
      try {
        const { payload } = await jwtVerify(token, jwks, {
          algorithms: ['RS256'],
          issuer: emisor,
          audience: proyecto,
          clockTolerance: TOLERANCIA_RELOJ_SEGUNDOS,
          currentDate: ahora(),
          requiredClaims: ['exp', 'iat', 'sub'],
        });

        if (typeof payload.aud !== 'string' || payload.aud !== proyecto) {
          return { ok: false, causa: 'aud_invalido' };
        }

        const firebase: unknown = payload['firebase'];
        if (typeof firebase !== 'object' || firebase === null || Array.isArray(firebase)) {
          return { ok: false, causa: 'firebase_ausente' };
        }
        const { sign_in_provider: proveedor, tenant } = firebase as Record<string, unknown>;
        if (tenant !== undefined) {
          return { ok: false, causa: 'tenant_no_admitido' };
        }
        if (typeof proveedor !== 'string' || !PROVEEDORES_PERMITIDOS.has(proveedor)) {
          return { ok: false, causa: 'proveedor_no_permitido' };
        }

        const limite = Math.floor(ahora().getTime() / 1000) + TOLERANCIA_RELOJ_SEGUNDOS;
        if (typeof payload.iat !== 'number' || payload.iat > limite) {
          return { ok: false, causa: 'iat_invalido' };
        }
        const authTime = payload['auth_time'];
        if (typeof authTime !== 'number' || authTime > limite) {
          return { ok: false, causa: 'auth_time_invalido' };
        }

        const sub = payload.sub;
        if (typeof sub !== 'string' || sub.length === 0 || sub.length > LARGO_MAXIMO_SUB) {
          return { ok: false, causa: 'sub_invalido' };
        }

        const correo = typeof payload['email'] === 'string' ? payload['email'] : null;
        return { ok: true, sub, correo };
      } catch (error) {
        const causa =
          error instanceof errors.JOSEError
            ? error.code
            : error instanceof Error
              ? error.name
              : 'desconocida';
        return { ok: false, causa };
      }
    },
  };
}
