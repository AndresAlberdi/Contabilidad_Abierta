import type {
  AsientoEntrada,
  BalanceGeneral,
  CuentaContable,
  EstadoResultados,
  PeriodoContable,
  ResumenSumasYSaldos,
} from '@ca/nucleo-contable';
import type { LoteGobernanza } from '@ca/conector-gobernanza';

export interface ConfiguracionClienteApi {
  baseUrl: string;
  empresaId: string;
  obtenerToken: () => Promise<string>;
  fetchImpl?: typeof fetch;
}

export function crearClienteApi(config: ConfiguracionClienteApi) {
  const fetchFn = config.fetchImpl ?? fetch;

  async function solicitar<T>(ruta: string, init?: RequestInit): Promise<T> {
    const token = await config.obtenerToken();
    const res = await fetchFn(`${config.baseUrl.replace(/\/$/, '')}${ruta}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        'x-empresa-id': config.empresaId,
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      const texto = await res.text();
      throw new Error(`Error HTTP ${res.status}: ${texto}`);
    }
    return (await res.json()) as T;
  }

  return {
    listarPlanCuentas: () => solicitar<CuentaContable[]>('/v1/plan-cuentas'),
    clonarPlanBolivia: () =>
      solicitar<{ pais: string; cuentas_insertadas: number }>('/v1/plan-cuentas/clonar-bolivia', {
        method: 'POST',
      }),
    listarPeriodos: () => solicitar<PeriodoContable[]>('/v1/periodos'),
    crearAsiento: (asiento: AsientoEntrada & { confirmar: boolean }) =>
      solicitar<AsientoEntrada & { id: string; estado: string }>('/v1/asientos', {
        method: 'POST',
        body: JSON.stringify(asiento),
      }),
    ingerirLoteGobernanza: (lote: LoteGobernanza) =>
      solicitar<{ lote_id: string; procesados: number; omitidos_idempotentes: number }>(
        '/v1/integracion/gobernanza/lotes',
        {
          method: 'POST',
          body: JSON.stringify(lote),
        },
      ),
    obtenerSumasYSaldos: (desde?: string, hasta?: string) => {
      const params = new URLSearchParams();
      if (desde) params.set('desde', desde);
      if (hasta) params.set('hasta', hasta);
      const q = params.toString();
      return solicitar<ResumenSumasYSaldos>(`/v1/reportes/sumas-saldos${q ? `?${q}` : ''}`);
    },
    obtenerBalanceGeneral: (fechaCorte?: string) =>
      solicitar<BalanceGeneral>(
        `/v1/reportes/balance-general${fechaCorte ? `?fecha_corte=${encodeURIComponent(fechaCorte)}` : ''}`,
      ),
    obtenerEstadoResultados: (desde?: string, hasta?: string) => {
      const params = new URLSearchParams();
      if (desde) params.set('desde', desde);
      if (hasta) params.set('hasta', hasta);
      const q = params.toString();
      return solicitar<EstadoResultados>(`/v1/reportes/estado-resultados${q ? `?${q}` : ''}`);
    },
  };
}
