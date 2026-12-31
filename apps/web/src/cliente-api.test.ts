import { describe, expect, it, vi } from 'vitest';
import { calcularBalanceGeneral } from '@ca/nucleo-contable';
import {
  cerrarSesionLocal,
  confirmarNuevaContrasena,
  enviarEnlaceContrasena,
  extraerCodigoOob,
  iniciarSesionConCorreo,
  leerSesionActiva,
  verificarCodigoRestablecimiento,
} from './auth-firebase.js';
import { crearClienteApi } from './cliente-api.js';
import {
  DATOS_POR_EMPRESA_DEMO,
  EMPRESA_ANDINA_ID,
  EMPRESA_ORIENTE_ID,
  LOTE_GOBERNANZA_EJEMPLO,
  PLAN_CUENTAS_DEMO,
} from './datos-demo.js';

describe('crearClienteApi', () => {
  it('envía cabeceras Authorization y X-Empresa-Id en consultas y mutaciones', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ pais: 'BO', cuentas_insertadas: 219 }),
      text: async () => '',
    })) as unknown as typeof fetch;

    const api = crearClienteApi({
      baseUrl: 'https://api.contabilidad.example/',
      empresaId: '11111111-1111-1111-1111-111111111111',
      obtenerToken: async () => 'jwt-demo',
      fetchImpl: fetchMock,
    });

    const res = await api.clonarPlanBolivia();
    expect(res.cuentas_insertadas).toBe(219);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.contabilidad.example/v1/plan-cuentas/clonar-bolivia',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          authorization: 'Bearer jwt-demo',
          'x-empresa-id': '11111111-1111-1111-1111-111111111111',
        }),
      }),
    );

    await api.listarPlanCuentas();
    await api.listarPeriodos();
    await api.ingerirLoteGobernanza(LOTE_GOBERNANZA_EJEMPLO);
    await api.obtenerSumasYSaldos('2026-01-01', '2026-01-31');
    await api.obtenerBalanceGeneral('2026-01-31');
    await api.obtenerEstadoResultados('2026-01-01', '2026-01-31');
  });

  it('lanza error descriptivo cuando la API devuelve estado no exitoso', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 403,
      text: async () => 'Sin membresía',
    })) as unknown as typeof fetch;

    const api = crearClienteApi({
      baseUrl: 'https://api.contabilidad.example',
      empresaId: '11111111-1111-1111-1111-111111111111',
      obtenerToken: async () => 'jwt-demo',
      fetchImpl: fetchMock,
    });

    await expect(api.listarPlanCuentas()).rejects.toThrow('Error HTTP 403: Sin membresía');
  });

  it('mantiene datos contables y saldos aislados y distintos por empresa en modo multiempresa', () => {
    const movsAndina = DATOS_POR_EMPRESA_DEMO[EMPRESA_ANDINA_ID]!.asientosIniciales.flatMap(
      (a) => a.lineas,
    );
    const movsOriente = DATOS_POR_EMPRESA_DEMO[EMPRESA_ORIENTE_ID]!.asientosIniciales.flatMap(
      (a) => a.lineas,
    );

    const bgAndina = calcularBalanceGeneral(PLAN_CUENTAS_DEMO, movsAndina, 'BOB');
    const bgOriente = calcularBalanceGeneral(PLAN_CUENTAS_DEMO, movsOriente, 'BOB');

    expect(bgAndina.cuadrado).toBe(true);
    expect(bgOriente.cuadrado).toBe(true);
    expect(bgAndina.total_activo).not.toBe(bgOriente.total_activo);
    expect(bgAndina.total_patrimonio).not.toBe(bgOriente.total_patrimonio);
  });

  it('autentica con Identity Toolkit REST API y solicita enlace de contraseña', async () => {
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'clave-publica-prueba');
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        localId: 'uid-admin',
        email: 'alberdi.andres@gmail.com',
        idToken: 'jwt-id-token',
        expiresIn: '3600',
      }),
    })) as unknown as typeof fetch;

    const sesion = await iniciarSesionConCorreo(
      'alberdi.andres@gmail.com',
      'ClaveSegura1234',
      fetchMock,
    );
    expect(sesion.uid).toBe('uid-admin');
    expect(sesion.correo).toBe('alberdi.andres@gmail.com');

    await enviarEnlaceContrasena('alberdi.andres@gmail.com', fetchMock);
    cerrarSesionLocal();
    expect(leerSesionActiva()).toBeNull();
    vi.unstubAllEnvs();
  });

  it('extrae oobCode tolerando &amp; y completa el flujo de restablecimiento de contraseña', async () => {
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'clave-publica-prueba');
    expect(extraerCodigoOob('?mode=resetPassword&amp;oobCode=COD123&amp;lang=es')).toBe('COD123');
    expect(extraerCodigoOob('?mode=resetPassword')).toBeNull();

    const fetchOk = vi.fn(async () => ({
      ok: true,
      json: async () => ({ email: 'alberdi.andres@gmail.com' }),
    })) as unknown as typeof fetch;

    expect(await verificarCodigoRestablecimiento('COD123', fetchOk)).toBe(
      'alberdi.andres@gmail.com',
    );
    expect(await confirmarNuevaContrasena('COD123', 'NuevaClaveSegura123', fetchOk)).toBe(
      'alberdi.andres@gmail.com',
    );

    const fetchExpirado = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: { message: 'EXPIRED_OOB_CODE' } }),
    })) as unknown as typeof fetch;
    await expect(verificarCodigoRestablecimiento('MALO', fetchExpirado)).rejects.toThrow(/expiró/);
    await expect(
      confirmarNuevaContrasena('MALO', 'NuevaClaveSegura123', fetchExpirado),
    ).rejects.toThrow(/expiró/);

    const fetchInvalido = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: { message: 'INVALID_OOB_CODE' } }),
    })) as unknown as typeof fetch;
    await expect(
      confirmarNuevaContrasena('USADO', 'NuevaClaveSegura123', fetchInvalido),
    ).rejects.toThrow(/ya fue utilizado/);

    vi.unstubAllEnvs();
  });
});
