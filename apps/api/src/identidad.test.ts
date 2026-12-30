import { describe, expect, it } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { crearVerificadorIdentidad } from './identidad.js';
import { exigirPermiso, tienePermiso } from './rbac.js';

describe('identidad.ts (módulo reutilizado de Gobernanza_Contable)', () => {
  it('acepta JWT RS256 válido de Identity Platform (password / google.com) y rechaza proveedores no permitidos o tenant', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'k1';
    const jwks = createLocalJWKSet({ keys: [jwk] });

    const ahora = new Date('2026-12-30T12:00:00Z');
    const ahoraSeg = Math.floor(ahora.getTime() / 1000);
    const verificador = crearVerificadorIdentidad({
      proyecto: 'contabilidad-abierta',
      jwks,
      ahora: () => ahora,
    });

    const tokenValido = await new SignJWT({
      firebase: { sign_in_provider: 'password' },
      auth_time: ahoraSeg - 10,
      email: 'alberdi.andres@gmail.com',
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer('https://securetoken.google.com/contabilidad-abierta')
      .setAudience('contabilidad-abierta')
      .setSubject('uid-admin-1')
      .setIssuedAt(ahoraSeg - 10)
      .setExpirationTime(ahoraSeg + 3600)
      .sign(privateKey);

    const ok = await verificador.verificarHeader(`Bearer ${tokenValido}`);
    expect(ok).toEqual({
      ok: true,
      sub: 'uid-admin-1',
      correo: 'alberdi.andres@gmail.com',
    });

    // Token con proveedor `custom` debe ser rechazado
    const tokenCustom = await new SignJWT({
      firebase: { sign_in_provider: 'custom' },
      auth_time: ahoraSeg - 10,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer('https://securetoken.google.com/contabilidad-abierta')
      .setAudience('contabilidad-abierta')
      .setSubject('uid-custom')
      .setIssuedAt(ahoraSeg - 10)
      .setExpirationTime(ahoraSeg + 3600)
      .sign(privateKey);

    const rejCustom = await verificador.verificarHeader(`Bearer ${tokenCustom}`);
    expect(rejCustom).toEqual({ ok: false, causa: 'proveedor_no_permitido' });

    // Sin cabecera
    const sinCab = await verificador.verificarHeader(undefined);
    expect(sinCab.ok).toBe(false);
  });
});

describe('rbac.ts (matriz de roles por empresa)', () => {
  it('impone permisos diferenciados para administrador, contador, auxiliar y auditor', () => {
    expect(tienePermiso('administrador', 'usuarios:gestionar')).toBe(true);
    expect(tienePermiso('contador', 'plan_cuentas:abm')).toBe(true);
    expect(tienePermiso('contador', 'usuarios:gestionar')).toBe(false);
    expect(tienePermiso('auxiliar', 'asiento:borrador')).toBe(true);
    expect(tienePermiso('auxiliar', 'asiento:confirmar')).toBe(false);
    expect(tienePermiso('auditor', 'lectura')).toBe(true);
    expect(tienePermiso('auditor', 'asiento:borrador')).toBe(false);

    expect(() => exigirPermiso('auditor', 'plan_cuentas:abm')).toThrow();
  });
});
