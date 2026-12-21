import { describe, expect, it, vi } from 'vitest';
import { crearClienteApi } from './cliente-api.js';
import { LOTE_GOBERNANZA_EJEMPLO } from './datos-demo.js';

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
});
