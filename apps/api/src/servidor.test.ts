import { describe, expect, it } from 'vitest';
import type { CuentaContable, MovimientoMayor, PeriodoContable } from '@ca/nucleo-contable';
import type { AsientoGuardado, RepositorioContable } from './repositorio.js';
import { crearServidor } from './servidor.js';

const EMPRESA_ID = '11111111-1111-1111-1111-111111111111';
const PERIODO_ID = '22222222-2222-2222-2222-222222222222';
const CUENTA_CAJA = '33333333-3333-3333-3333-333333333331';
const CUENTA_VENTAS = '33333333-3333-3333-3333-333333333332';
const HUELLA = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

function crearRepositorioMemoria(): RepositorioContable {
  const cuentas: CuentaContable[] = [
    {
      id: CUENTA_CAJA,
      codigo: '1.1.1.01',
      nombre: 'Caja Moneda Nacional (BOB)',
      nivel: 4,
      naturaleza: 'activo',
      saldo_normal: 'deudor',
      imputable: true,
      clasificacion_eeff: 'activo_corriente_disponibilidades',
      activa: true,
    },
    {
      id: CUENTA_VENTAS,
      codigo: '4.1.1.01',
      nombre: 'Ventas de Mercaderías',
      nivel: 4,
      naturaleza: 'ingreso',
      saldo_normal: 'acreedor',
      imputable: true,
      clasificacion_eeff: 'ingresos_operativos',
      activa: true,
    },
  ];
  const periodos: PeriodoContable[] = [
    {
      id: PERIODO_ID,
      gestion: 2026,
      mes: 1,
      fecha_inicio: '2026-01-01',
      fecha_fin: '2026-01-31',
      estado: 'abierto',
    },
  ];
  const asientos: AsientoGuardado[] = [];
  let seq = 1;

  return {
    async listarCuentas() {
      return cuentas;
    },
    async crearCuenta(e) {
      const nueva: CuentaContable = {
        id: `44444444-4444-4444-4444-44444444440${seq++}`,
        codigo: e.codigo,
        nombre: e.nombre,
        nivel: e.nivel,
        naturaleza: e.naturaleza,
        saldo_normal: e.saldo_normal,
        imputable: e.imputable,
        clasificacion_eeff: e.clasificacion_eeff,
        activa: true,
      };
      cuentas.push(nueva);
      return nueva;
    },
    async actualizarCuenta(id, cambios) {
      const c = cuentas.find((x) => x.id === id);
      if (!c) return null;
      Object.assign(c, cambios);
      return c;
    },
    async eliminarODesactivarCuenta(id) {
      const idx = cuentas.findIndex((x) => x.id === id);
      if (idx < 0) return null;
      const tieneMovs = asientos.some((a) => a.lineas.some((l) => l.cuenta_id === id));
      if (tieneMovs) {
        cuentas[idx]!.activa = false;
        return { accion: 'desactivada' };
      }
      cuentas.splice(idx, 1);
      return { accion: 'eliminada' };
    },
    async listarMembresias() {
      return [
        { empresa_id: EMPRESA_ID, usuario_sub: 'usr_admin', rol: 'administrador', activa: true },
      ];
    },
    async asignarMembresia(usuarioSub, rol, activa = true) {
      return { empresa_id: EMPRESA_ID, usuario_sub: usuarioSub, rol, activa };
    },
    async clonarPlanBolivia() {
      return 219;
    },
    async listarPeriodos() {
      return periodos;
    },
    async crearPeriodo(e) {
      const p: PeriodoContable = {
        id: `55555555-5555-5555-5555-55555555550${seq++}`,
        ...e,
        estado: 'abierto',
      };
      periodos.push(p);
      return p;
    },
    async cerrarPeriodo(id) {
      const p = periodos.find((x) => x.id === id);
      if (!p) return null;
      p.estado = 'cerrado';
      return p;
    },
    async listarAsientos() {
      return asientos;
    },
    async obtenerAsiento(id) {
      return asientos.find((a) => a.id === id) ?? null;
    },
    async crearAsiento(entrada, confirmar) {
      const guardado: AsientoGuardado = {
        ...entrada,
        id: `66666666-6666-6666-6666-66666666660${seq++}`,
        numero_correlativo: confirmar ? seq : null,
        estado: confirmar ? 'confirmado' : 'borrador',
      };
      asientos.push(guardado);
      return guardado;
    },
    async marcarRevertido(originalId) {
      const a = asientos.find((x) => x.id === originalId);
      if (a) a.estado = 'revertido';
    },
    async ingerirLoteGobernanza(_ref, origenSistema, lista) {
      let procesados = 0;
      let omitidos = 0;
      for (const item of lista) {
        const existe = asientos.some(
          (a) =>
            a.origen_sistema === origenSistema && a.origen_registro_id === item.origen_registro_id,
        );
        if (existe) {
          omitidos += 1;
          continue;
        }
        await this.crearAsiento(item, true, 'usr_api');
        procesados += 1;
      }
      return {
        lote_id: '77777777-7777-7777-7777-777777777777',
        procesados,
        omitidos_idempotentes: omitidos,
      };
    },
    async obtenerMovimientosConfirmados() {
      const movs: MovimientoMayor[] = [];
      for (const a of asientos) {
        if (a.estado !== 'confirmado') continue;
        for (const l of a.lineas) {
          movs.push({
            cuenta_id: l.cuenta_id,
            debe_funcional: l.debe_funcional,
            haber_funcional: l.haber_funcional,
          });
        }
      }
      return movs;
    },
  };
}

function construirAppPrueba(
  rolActivo: 'administrador' | 'contador' | 'auxiliar' | 'auditor' = 'administrador',
) {
  const repo = crearRepositorioMemoria();
  return crearServidor({
    verificarIdentidad: async (auth) => {
      if (auth !== 'Bearer token-valido') {
        throw Object.assign(new Error('No autorizado'), { statusCode: 401 });
      }
      return 'usr_contador';
    },
    ejecutarEnEmpresa: async (_empresaId, _usuarioSub, fn) => fn(repo, rolActivo),
  });
}

describe('API Contabilidad Abierta (/salud y /v1)', () => {
  it('responde 200 en /salud con cabeceras de seguridad', async () => {
    const app = construirAppPrueba();
    const res = await app.inject({ method: 'GET', url: '/salud' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.json()).toEqual({ estado: 'ok', version: '0.1.0' });
  });

  it('deniega acceso sin token (401) o sin X-Empresa-Id válido (400)', async () => {
    const app = construirAppPrueba();
    const r401 = await app.inject({ method: 'GET', url: '/v1/plan-cuentas' });
    expect(r401.statusCode).toBe(401);

    const r400 = await app.inject({
      method: 'GET',
      url: '/v1/plan-cuentas',
      headers: { authorization: 'Bearer token-valido' },
    });
    expect(r400.statusCode).toBe(400);
  });

  it('clona Plan de Cuentas Bolivia, ingiere lote idempotente de Gobernanza y emite EEFF cuadrados', async () => {
    const app = construirAppPrueba();
    const headers = {
      authorization: 'Bearer token-valido',
      'x-empresa-id': EMPRESA_ID,
    };

    const clonar = await app.inject({
      method: 'POST',
      url: '/v1/plan-cuentas/clonar-bolivia',
      headers,
    });
    expect(clonar.statusCode).toBe(201);
    expect(clonar.json().cuentas_insertadas).toBe(219);

    const lotePayload = {
      referencia_lote: 'LOTE-2026-01',
      registros: [
        {
          origen_registro_id: 'R-0001',
          origen_instancia_id: 'inst-1',
          origen_huella_cierre: HUELLA,
          familia: 'ingreso',
          fecha_contable: '2026-01-10',
          glosa: 'Venta desde Gobernanza_Contable',
          lineas: [
            { cuenta_codigo: '1.1.1.01', debe_funcional: '1500.00', haber_funcional: '0' },
            { cuenta_codigo: '4.1.1.01', debe_funcional: '0', haber_funcional: '1500.00' },
          ],
        },
      ],
    };

    const ing1 = await app.inject({
      method: 'POST',
      url: '/v1/integracion/gobernanza/lotes',
      headers,
      payload: lotePayload,
    });
    expect(ing1.statusCode).toBe(201);
    expect(ing1.json().procesados).toBe(1);
    expect(ing1.json().omitidos_idempotentes).toBe(0);

    // Reenviar mismo lote: idempotente
    const ing2 = await app.inject({
      method: 'POST',
      url: '/v1/integracion/gobernanza/lotes',
      headers,
      payload: lotePayload,
    });
    expect(ing2.statusCode).toBe(201);
    expect(ing2.json().procesados).toBe(0);
    expect(ing2.json().omitidos_idempotentes).toBe(1);

    const bg = await app.inject({
      method: 'GET',
      url: '/v1/reportes/balance-general',
      headers,
    });
    expect(bg.statusCode).toBe(200);
    expect(bg.json().total_activo).toBe('1500.00');
    expect(bg.json().total_patrimonio).toBe('1500.00');
    expect(bg.json().cuadrado).toBe(true);
  });

  it('crea asiento manual, revierte mediante contraasiento y cierra período', async () => {
    const app = construirAppPrueba();
    const headers = {
      authorization: 'Bearer token-valido',
      'x-empresa-id': EMPRESA_ID,
    };

    const creado = await app.inject({
      method: 'POST',
      url: '/v1/asientos',
      headers,
      payload: {
        periodo_id: PERIODO_ID,
        tipo: 'ingreso',
        fecha_contable: '2026-01-12',
        glosa: 'Venta manual',
        confirmar: true,
        lineas: [
          { cuenta_id: CUENTA_CAJA, debe_funcional: '300.00', haber_funcional: '0' },
          { cuenta_id: CUENTA_VENTAS, debe_funcional: '0', haber_funcional: '300.00' },
        ],
      },
    });
    expect(creado.statusCode).toBe(201);
    const asientoId = creado.json().id as string;

    const rev = await app.inject({
      method: 'POST',
      url: `/v1/asientos/${asientoId}/reversion`,
      headers,
      payload: {
        periodo_id: PERIODO_ID,
        fecha_contable: '2026-01-13',
        glosa: 'Corrección por error de importe',
      },
    });
    expect(rev.statusCode).toBe(201);
    expect(rev.json().tipo).toBe('reversion');

    const cierre = await app.inject({
      method: 'POST',
      url: `/v1/periodos/${PERIODO_ID}/cerrar`,
      headers,
    });
    expect(cierre.statusCode).toBe(200);
    expect(cierre.json().estado).toBe('cerrado');
  });

  it('cubre creación de cuenta, períodos, listado de asientos, sumas y saldos, estado de resultados y errores 400/422', async () => {
    const app = construirAppPrueba();
    const headers = {
      authorization: 'Bearer token-valido',
      'x-empresa-id': EMPRESA_ID,
    };

    const nuevaCuenta = await app.inject({
      method: 'POST',
      url: '/v1/plan-cuentas',
      headers,
      payload: {
        codigo: '1.1.1.04',
        nombre: 'Bancos BOB',
        nivel: 4,
        naturaleza: 'activo',
        saldo_normal: 'deudor',
        imputable: true,
        clasificacion_eeff: 'activo_corriente_disponibilidades',
      },
    });
    expect(nuevaCuenta.statusCode).toBe(201);

    const nuevoPeriodo = await app.inject({
      method: 'POST',
      url: '/v1/periodos',
      headers,
      payload: {
        gestion: 2026,
        mes: 2,
        fecha_inicio: '2026-02-01',
        fecha_fin: '2026-02-28',
      },
    });
    expect(nuevoPeriodo.statusCode).toBe(201);

    const periodos = await app.inject({ method: 'GET', url: '/v1/periodos', headers });
    expect(periodos.statusCode).toBe(200);
    expect(periodos.json()).toHaveLength(2);

    const asientos = await app.inject({ method: 'GET', url: '/v1/asientos', headers });
    expect(asientos.statusCode).toBe(200);

    const sys = await app.inject({ method: 'GET', url: '/v1/reportes/sumas-saldos', headers });
    expect(sys.statusCode).toBe(200);
    expect(sys.json().cuadrado).toBe(true);

    const er = await app.inject({
      method: 'GET',
      url: '/v1/reportes/estado-resultados',
      headers,
    });
    expect(er.statusCode).toBe(200);
    expect(er.json().resultado_neto).toBe('0.00');

    // Error 400 de validación Zod
    const badReq = await app.inject({
      method: 'POST',
      url: '/v1/plan-cuentas',
      headers,
      payload: { codigo: '' },
    });
    expect(badReq.statusCode).toBe(400);

    // Error 422 asiento descuadrado
    const descuadrado = await app.inject({
      method: 'POST',
      url: '/v1/asientos',
      headers,
      payload: {
        periodo_id: PERIODO_ID,
        tipo: 'diario',
        fecha_contable: '2026-01-12',
        glosa: 'Descuadrado',
        confirmar: true,
        lineas: [
          { cuenta_id: CUENTA_CAJA, debe_funcional: '100.00', haber_funcional: '0' },
          { cuenta_id: CUENTA_VENTAS, debe_funcional: '0', haber_funcional: '50.00' },
        ],
      },
    });
    expect(descuadrado.statusCode).toBe(422);
  });

  it('expone endpoints fiscales de Bolivia (/v1/bo/*): retenciones, liquidación, diferencia de cambio y RCV CSV', async () => {
    const app = construirAppPrueba();
    const headers = {
      authorization: 'Bearer token-valido',
      'x-empresa-id': EMPRESA_ID,
    };

    const ret = await app.inject({
      method: 'POST',
      url: '/v1/bo/retenciones/calcular',
      headers,
      payload: {
        importe: '1000.00',
        tipo_operacion: 'bienes',
        empresa_asume_impuesto: false,
        fecha: '2026-01-15',
      },
    });
    expect(ret.statusCode).toBe(200);
    expect(ret.json().total_retenciones).toBe('80.00');

    const liq = await app.inject({
      method: 'POST',
      url: '/v1/bo/liquidacion-mensual',
      headers,
      payload: {
        fecha_cierre: '2026-01-31',
        debito_fiscal_iva: '1300.00',
        credito_fiscal_iva: '300.00',
        ingresos_gravados_it: '10000.00',
        saldo_iue_por_compensar: '100.00',
      },
    });
    expect(liq.statusCode).toBe(200);
    expect(liq.json().iva_por_pagar).toBe('1000.00');
    expect(liq.json().it_por_pagar).toBe('200.00');

    const fx = await app.inject({
      method: 'POST',
      url: '/v1/bo/diferencia-cambio',
      headers,
      payload: {
        tipo_cambio_cierre: '7.00',
        partidas: [
          {
            cuenta_codigo: '1.1.1.05',
            cuenta_nombre: 'Bancos USD',
            saldo_normal: 'deudor',
            moneda_original: 'USD',
            saldo_original: '100.00',
            saldo_funcional_libros: '696.00',
          },
        ],
      },
    });
    expect(fx.statusCode).toBe(200);
    expect(fx.json().ganancia_total).toBe('4.00');

    const rcv = await app.inject({
      method: 'POST',
      url: '/v1/bo/rcv/exportar',
      headers,
      payload: {
        libro: 'ventas',
        filas: [
          {
            fecha_factura: '2026-01-15',
            numero_factura: '1',
            codigo_autorizacion: 'CUF-001',
            nit_ci_cliente: '102030',
            nombre_razon_social: 'Cliente Demo',
            importe_total: '1000.00',
            importe_base_df: '1000.00',
            debito_fiscal: '130.00',
            estado: 'V',
          },
        ],
      },
    });
    expect(rcv.statusCode).toBe(200);
    expect(rcv.headers['content-type']).toContain('text/csv');
    expect(rcv.body).toContain('Cliente Demo');
  });

  it('expone endpoints avanzados de Fase 3 (Flujo de Efectivo, Patrimonio, Conciliación, NC 3 y Activos Fijos)', async () => {
    const app = construirAppPrueba();
    const headers = {
      authorization: 'Bearer token-valido',
      'x-empresa-id': EMPRESA_ID,
    };

    const fe = await app.inject({
      method: 'POST',
      url: '/v1/reportes/flujo-efectivo',
      headers,
      payload: {
        resultado_neto: '1000.00',
        depreciacion_amortizacion: '200.00',
        variacion_cuentas_por_cobrar: '0.00',
        variacion_inventarios: '0.00',
        variacion_cuentas_por_pagar: '0.00',
        efectivo_inicial: '5000.00',
        efectivo_final_libros: '6200.00',
      },
    });
    expect(fe.statusCode).toBe(200);
    expect(fe.json().cuadrado).toBe(true);

    const eep = await app.inject({
      method: 'POST',
      url: '/v1/reportes/evolucion-patrimonio',
      headers,
      payload: {
        saldo_inicial: {
          capital_social: '50000.00',
          aportes_por_capitalizar: '0.00',
          ajuste_capital: '0.00',
          reserva_legal: '0.00',
          otras_reservas: '0.00',
          resultados_acumulados: '0.00',
          resultado_gestion: '0.00',
        },
        resultado_gestion: '5000.00',
      },
    });
    expect(eep.statusCode).toBe(200);
    expect(eep.json().saldo_final.total).toBe('55000.00');

    const conc = await app.inject({
      method: 'POST',
      url: '/v1/conciliacion/bancaria',
      headers,
      payload: {
        movimientos_libros: [
          { id: 'l1', fecha: '2026-01-10', referencia: 'D1', descripcion: 'Dep', monto: '500.00' },
        ],
        extracto_csv: 'FECHA;REF;DESC;DEBITO;CREDITO\n10/01/2026;D1;Dep;0;500.00',
      },
    });
    expect(conc.statusCode).toBe(200);
    expect(conc.json().conciliados).toHaveLength(1);

    const nc3 = await app.inject({
      method: 'POST',
      url: '/v1/bo/nc3-ufv',
      headers,
      payload: {
        ufv_inicial: '2.50000',
        ufv_final: '2.55000',
        aplicar_nc3: true,
        partidas: [
          {
            cuenta_codigo: '1.2.3.07',
            cuenta_nombre: 'Equipos',
            tipo: 'activo_no_monetario',
            valor_libros: '1000.00',
          },
        ],
      },
    });
    expect(nc3.statusCode).toBe(200);
    expect(nc3.json().aitb_acreedor).toBe('20.00');

    const dep = await app.inject({
      method: 'POST',
      url: '/v1/bo/activos-fijos/depreciacion',
      headers,
      payload: {
        meses: 1,
        activos: [
          {
            codigo: 'AF-1',
            descripcion: 'Equipo',
            clase: 'equipos_computacion',
            valor_actualizado: '12000.00',
            depreciacion_acumulada_previa: '0.00',
          },
        ],
      },
    });
    expect(dep.statusCode).toBe(200);
    expect(dep.json().total_depreciacion).toBe('250.00');
  });

  it('permite ABM de cuentas y gestión de usuarios para administrador, y deniega (403) a auditor', async () => {
    const appAdmin = construirAppPrueba('administrador');
    const headers = {
      authorization: 'Bearer token-valido',
      'x-empresa-id': EMPRESA_ID,
    };

    const sesion = await appAdmin.inject({ method: 'GET', url: '/v1/sesion', headers });
    expect(sesion.statusCode).toBe(200);
    expect(sesion.json().rol).toBe('administrador');

    const editada = await appAdmin.inject({
      method: 'PATCH',
      url: `/v1/plan-cuentas/${CUENTA_CAJA}`,
      headers,
      payload: { nombre: 'Caja Central BOB' },
    });
    expect(editada.statusCode).toBe(200);
    expect(editada.json().nombre).toBe('Caja Central BOB');

    const baja = await appAdmin.inject({
      method: 'DELETE',
      url: `/v1/plan-cuentas/${CUENTA_CAJA}`,
      headers,
    });
    expect(baja.statusCode).toBe(200);
    expect(baja.json().accion).toBe('eliminada');

    const usuarios = await appAdmin.inject({ method: 'GET', url: '/v1/usuarios', headers });
    expect(usuarios.statusCode).toBe(200);

    const asignar = await appAdmin.inject({
      method: 'POST',
      url: '/v1/usuarios',
      headers,
      payload: { usuario_sub: 'uid-nuevo', rol: 'contador', activa: true },
    });
    expect(asignar.statusCode).toBe(201);

    // Auditor recibe 403 al intentar modificar plan de cuentas o gestionar usuarios
    const appAuditor = construirAppPrueba('auditor');
    const r403Plan = await appAuditor.inject({
      method: 'PATCH',
      url: `/v1/plan-cuentas/${CUENTA_VENTAS}`,
      headers,
      payload: { nombre: 'No permitido' },
    });
    expect(r403Plan.statusCode).toBe(403);

    const r403Usr = await appAuditor.inject({ method: 'GET', url: '/v1/usuarios', headers });
    expect(r403Usr.statusCode).toBe(403);
  });
});
