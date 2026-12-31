import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  calcularBalanceGeneral,
  calcularEstadoEvolucionPatrimonio,
  calcularEstadoFlujosEfectivo,
  calcularEstadoResultados,
  calcularSumasYSaldos,
  conciliarExtractoBancario,
  construirContraasiento,
  parsearExtractoBancarioCsv,
  validarAsiento,
} from '@ca/nucleo-contable';
import { traducirLoteGobernanza } from '@ca/conector-gobernanza';
import {
  calcularAjusteDiferenciaCambio,
  calcularAjusteInflacionNc3,
  calcularDepreciacionPeriodo,
  calcularRetencionCompraSinFactura,
  filaRcvCompraSchema,
  filaRcvVentaSchema,
  generarRegistroComprasCsv,
  generarRegistroVentasCsv,
  liquidarMesIvaIt,
} from '@ca/paquete-bo';
import { exigirPermiso, type RolEmpresa } from './rbac.js';
import type { RepositorioContable } from './repositorio.js';

export type EjecutorEmpresa = <T>(
  empresaId: string,
  usuarioSub: string,
  fn: (repo: RepositorioContable, rol: RolEmpresa) => Promise<T>,
) => Promise<T>;

export type VerificadorIdentidad = (authorizationHeader: string | undefined) => Promise<string>;

export interface OpcionesServidor {
  ejecutarEnEmpresa: EjecutorEmpresa;
  verificarIdentidad: VerificadorIdentidad;
  version?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nuevaCuentaSchema = z.object({
  codigo: z.string().min(1),
  padre_id: z.string().regex(UUID_REGEX).nullable().optional(),
  nombre: z.string().min(1),
  nivel: z.number().int().min(1).max(6),
  naturaleza: z.enum([
    'activo',
    'pasivo',
    'patrimonio',
    'ingreso',
    'costo',
    'gasto',
    'orden_deudora',
    'orden_acreedora',
  ]),
  saldo_normal: z.enum(['deudor', 'acreedor']),
  imputable: z.boolean(),
  clasificacion_eeff: z.string().min(1),
});

const nuevoPeriodoSchema = z.object({
  gestion: z.number().int().min(2000).max(2100),
  mes: z.number().int().min(1).max(12),
  fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fecha_fin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const nuevoAsientoSchema = z.object({
  periodo_id: z.string().regex(UUID_REGEX),
  tipo: z.enum(['diario', 'ingreso', 'egreso', 'traspaso', 'apertura', 'ajuste', 'cierre']),
  fecha_contable: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  glosa: z.string().min(1),
  moneda_transaccion: z.string().length(3).default('BOB'),
  tipo_cambio: z.string().default('1'),
  confirmar: z.boolean().default(false),
  lineas: z
    .array(
      z.object({
        cuenta_id: z.string().regex(UUID_REGEX),
        centro_costo_id: z.string().regex(UUID_REGEX).nullable().optional(),
        descripcion: z.string().nullable().optional(),
        debe_funcional: z.string(),
        haber_funcional: z.string(),
      }),
    )
    .min(2),
});

const reversionSchema = z.object({
  periodo_id: z.string().regex(UUID_REGEX),
  fecha_contable: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  glosa: z.string().min(1),
});

export function crearServidor(opciones: OpcionesServidor): FastifyInstance {
  const app = Fastify({ logger: false });
  const version = opciones.version ?? '0.1.0';

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cache-Control', 'no-store');
    return payload;
  });

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof z.ZodError) {
      return reply.status(400).type('application/problem+json').send({
        type: 'about:blank',
        title: 'Datos de entrada inválidos',
        status: 400,
        detalles: error.issues,
      });
    }
    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    const mensaje =
      statusCode >= 500
        ? 'Error interno del servidor'
        : error instanceof Error
          ? error.message
          : 'Error en la solicitud';
    return reply.status(statusCode).type('application/problem+json').send({
      type: 'about:blank',
      title: mensaje,
      status: statusCode,
    });
  });

  app.get('/salud', async () => ({ estado: 'ok', version }));

  async function extraerContexto(req: {
    headers: Record<string, string | string[] | undefined>;
  }): Promise<{ empresaId: string; usuarioSub: string }> {
    const auth =
      typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const usuarioSub = await opciones.verificarIdentidad(auth);
    const empresaHeader = req.headers['x-empresa-id'];
    const empresaId = typeof empresaHeader === 'string' ? empresaHeader : '';
    if (!UUID_REGEX.test(empresaId)) {
      throw Object.assign(new Error('Cabecera X-Empresa-Id inválida o ausente'), {
        statusCode: 400,
      });
    }
    return { empresaId, usuarioSub };
  }

  app.get('/v1/sesion', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, async (_repo, rol) => ({
      usuario_sub: usuarioSub,
      empresa_id: empresaId,
      rol,
    }));
  });

  app.get('/v1/usuarios', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'usuarios:gestionar');
      return repo.listarMembresias();
    });
  });

  app.post('/v1/usuarios', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const cuerpo = z
      .object({
        usuario_sub: z.string().min(1).max(128),
        rol: z.enum(['administrador', 'contador', 'auxiliar', 'auditor']),
        activa: z.boolean().default(true),
      })
      .parse(req.body);
    const membresia = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'usuarios:gestionar');
      return repo.asignarMembresia(cuerpo.usuario_sub, cuerpo.rol, cuerpo.activa);
    });
    return reply.status(201).send(membresia);
  });

  app.get('/v1/plan-cuentas', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'lectura');
      return repo.listarCuentas();
    });
  });

  app.post('/v1/plan-cuentas', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const cuerpo = nuevaCuentaSchema.parse(req.body);
    const cuenta = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'plan_cuentas:abm');
      return repo.crearCuenta(cuerpo);
    });
    return reply.status(201).send(cuenta);
  });

  app.patch('/v1/plan-cuentas/:cuentaId', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const { cuentaId } = req.params as { cuentaId: string };
    const cuerpo = nuevaCuentaSchema
      .omit({ codigo: true, padre_id: true, nivel: true })
      .extend({ activa: z.boolean().optional() })
      .partial()
      .parse(req.body);
    const cuenta = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'plan_cuentas:abm');
      return repo.actualizarCuenta(cuentaId, cuerpo);
    });
    if (!cuenta) {
      return reply.status(404).type('application/problem+json').send({
        title: 'Cuenta contable no encontrada',
        status: 404,
      });
    }
    return cuenta;
  });

  app.delete('/v1/plan-cuentas/:cuentaId', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const { cuentaId } = req.params as { cuentaId: string };
    const resultado = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'plan_cuentas:abm');
      return repo.eliminarODesactivarCuenta(cuentaId);
    });
    if (!resultado) {
      return reply.status(404).type('application/problem+json').send({
        title: 'Cuenta contable no encontrada',
        status: 404,
      });
    }
    return resultado;
  });

  app.post('/v1/plan-cuentas/clonar-bolivia', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const insertadas = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'plan_cuentas:abm');
      return repo.clonarPlanBolivia();
    });
    return reply.status(201).send({ pais: 'BO', cuentas_insertadas: insertadas });
  });

  app.get('/v1/periodos', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'lectura');
      return repo.listarPeriodos();
    });
  });

  app.post('/v1/periodos', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const cuerpo = nuevoPeriodoSchema.parse(req.body);
    const periodo = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'periodo:gestionar');
      return repo.crearPeriodo(cuerpo);
    });
    return reply.status(201).send(periodo);
  });

  app.post('/v1/periodos/:periodoId/cerrar', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const { periodoId } = req.params as { periodoId: string };
    const cerrado = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'periodo:gestionar');
      return repo.cerrarPeriodo(periodoId, usuarioSub);
    });
    if (!cerrado) {
      return reply.status(404).type('application/problem+json').send({
        title: 'Período contable no encontrado',
        status: 404,
      });
    }
    return cerrado;
  });

  app.get('/v1/asientos', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const q = req.query as { desde?: string; hasta?: string };
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, (repo, rol) => {
      exigirPermiso(rol, 'lectura');
      return repo.listarAsientos(q.desde, q.hasta);
    });
  });

  app.post('/v1/asientos', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const cuerpo = nuevoAsientoSchema.parse(req.body);

    const asiento = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, async (repo, rol) => {
      exigirPermiso(rol, cuerpo.confirmar ? 'asiento:confirmar' : 'asiento:borrador');
      const [cuentas, periodos] = await Promise.all([repo.listarCuentas(), repo.listarPeriodos()]);
      const periodo = periodos.find((p) => p.id === cuerpo.periodo_id);
      if (!periodo) {
        throw Object.assign(new Error('Período contable no encontrado'), { statusCode: 404 });
      }
      const validacion = validarAsiento(cuerpo, periodo, new Map(cuentas.map((c) => [c.id, c])));
      if (!validacion.valido) {
        throw Object.assign(new Error(validacion.errores.join('; ')), { statusCode: 422 });
      }
      return repo.crearAsiento(cuerpo, cuerpo.confirmar, usuarioSub);
    });

    return reply.status(201).send(asiento);
  });

  app.post('/v1/asientos/:asientoId/reversion', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const { asientoId } = req.params as { asientoId: string };
    const cuerpo = reversionSchema.parse(req.body);

    const contraasiento = await opciones.ejecutarEnEmpresa(
      empresaId,
      usuarioSub,
      async (repo, rol) => {
        exigirPermiso(rol, 'asiento:revertir');
        const original = await repo.obtenerAsiento(asientoId);
        if (!original) {
          throw Object.assign(new Error('Asiento original no encontrado'), { statusCode: 404 });
        }
        if (original.estado !== 'confirmado') {
          throw Object.assign(new Error('Solo se pueden revertir asientos en estado confirmado'), {
            statusCode: 422,
          });
        }
        const [cuentas, periodos] = await Promise.all([
          repo.listarCuentas(),
          repo.listarPeriodos(),
        ]);
        const periodo = periodos.find((p) => p.id === cuerpo.periodo_id);
        if (!periodo) {
          throw Object.assign(new Error('Período contable de reversión no encontrado'), {
            statusCode: 404,
          });
        }
        const entradaRev = construirContraasiento(
          original,
          cuerpo.periodo_id,
          cuerpo.fecha_contable,
          cuerpo.glosa,
        );
        const validacion = validarAsiento(
          entradaRev,
          periodo,
          new Map(cuentas.map((c) => [c.id, c])),
        );
        if (!validacion.valido) {
          throw Object.assign(new Error(validacion.errores.join('; ')), { statusCode: 422 });
        }
        const creado = await repo.crearAsiento(entradaRev, true, usuarioSub);
        await repo.marcarRevertido(original.id, creado.id);
        return creado;
      },
    );

    return reply.status(201).send(contraasiento);
  });

  app.post('/v1/integracion/gobernanza/lotes', async (req, reply) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const resultado = await opciones.ejecutarEnEmpresa(empresaId, usuarioSub, async (repo, rol) => {
      exigirPermiso(rol, 'gobernanza:ingerir');
      const [cuentas, periodos] = await Promise.all([repo.listarCuentas(), repo.listarPeriodos()]);
      const traducido = traducirLoteGobernanza(req.body, periodos, cuentas);
      if (traducido.rechazados.length > 0) {
        throw Object.assign(
          new Error(
            `Lote rechazado por ${traducido.rechazados.length} registro(s) inválido(s): ${traducido.rechazados[0]?.errores.join(', ')}`,
          ),
          { statusCode: 422 },
        );
      }
      return repo.ingerirLoteGobernanza(
        traducido.referencia_lote,
        traducido.origen_sistema,
        traducido.asientos,
        usuarioSub,
      );
    });
    return reply.status(201).send(resultado);
  });

  app.get('/v1/reportes/sumas-saldos', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const q = req.query as { desde?: string; hasta?: string };
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, async (repo) => {
      const [cuentas, movs] = await Promise.all([
        repo.listarCuentas(),
        repo.obtenerMovimientosConfirmados(q.desde, q.hasta),
      ]);
      return calcularSumasYSaldos(cuentas, movs, 'BOB');
    });
  });

  app.get('/v1/reportes/balance-general', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const q = req.query as { fecha_corte?: string };
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, async (repo) => {
      const [cuentas, movs] = await Promise.all([
        repo.listarCuentas(),
        repo.obtenerMovimientosConfirmados(undefined, q.fecha_corte),
      ]);
      return calcularBalanceGeneral(cuentas, movs, 'BOB');
    });
  });

  app.get('/v1/reportes/estado-resultados', async (req) => {
    const { empresaId, usuarioSub } = await extraerContexto(req);
    const q = req.query as { desde?: string; hasta?: string };
    return opciones.ejecutarEnEmpresa(empresaId, usuarioSub, async (repo) => {
      const [cuentas, movs] = await Promise.all([
        repo.listarCuentas(),
        repo.obtenerMovimientosConfirmados(q.desde, q.hasta),
      ]);
      return calcularEstadoResultados(cuentas, movs, 'BOB');
    });
  });

  app.post('/v1/bo/retenciones/calcular', async (req) => {
    await extraerContexto(req);
    const cuerpo = z
      .object({
        importe: z.string(),
        tipo_operacion: z.enum(['bienes', 'servicios']),
        empresa_asume_impuesto: z.boolean().default(false),
        fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(req.body);
    return calcularRetencionCompraSinFactura(
      cuerpo.importe,
      cuerpo.tipo_operacion,
      cuerpo.empresa_asume_impuesto,
      cuerpo.fecha,
    );
  });

  app.post('/v1/bo/liquidacion-mensual', async (req) => {
    await extraerContexto(req);
    const cuerpo = z
      .object({
        fecha_cierre: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        debito_fiscal_iva: z.string(),
        credito_fiscal_iva: z.string(),
        saldo_credito_anterior: z.string().optional(),
        ufv_anterior: z.string().optional(),
        ufv_actual: z.string().optional(),
        ingresos_gravados_it: z.string(),
        saldo_iue_por_compensar: z.string().optional(),
      })
      .parse(req.body);
    return liquidarMesIvaIt(cuerpo);
  });

  app.post('/v1/bo/diferencia-cambio', async (req) => {
    await extraerContexto(req);
    const cuerpo = z
      .object({
        tipo_cambio_cierre: z.string(),
        partidas: z.array(
          z.object({
            cuenta_codigo: z.string().min(1),
            cuenta_nombre: z.string().min(1),
            saldo_normal: z.enum(['deudor', 'acreedor']),
            moneda_original: z.string().length(3),
            saldo_original: z.string(),
            saldo_funcional_libros: z.string(),
          }),
        ),
      })
      .parse(req.body);
    return calcularAjusteDiferenciaCambio(cuerpo.partidas, cuerpo.tipo_cambio_cierre);
  });

  app.post('/v1/bo/rcv/exportar', async (req, reply) => {
    await extraerContexto(req);
    const cuerpo = z
      .discriminatedUnion('libro', [
        z.object({
          libro: z.literal('compras'),
          filas: z.array(filaRcvCompraSchema),
        }),
        z.object({
          libro: z.literal('ventas'),
          filas: z.array(filaRcvVentaSchema),
        }),
      ])
      .parse(req.body);

    const csv =
      cuerpo.libro === 'compras'
        ? generarRegistroComprasCsv(cuerpo.filas)
        : generarRegistroVentasCsv(cuerpo.filas);

    return reply
      .type('text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="rcv-${cuerpo.libro}.csv"`)
      .send(csv);
  });

  app.post('/v1/reportes/flujo-efectivo', async (req) => {
    await extraerContexto(req);
    const cuerpo = z
      .object({
        moneda: z.string().length(3).optional(),
        resultado_neto: z.string(),
        depreciacion_amortizacion: z.string(),
        otras_partidas_no_monetarias: z.string().optional(),
        variacion_cuentas_por_cobrar: z.string(),
        variacion_inventarios: z.string(),
        variacion_cuentas_por_pagar: z.string(),
        variacion_otras_operativas: z.string().optional(),
        compra_activos_fijos: z.string().optional(),
        venta_activos_fijos: z.string().optional(),
        aportes_capital_efectivo: z.string().optional(),
        prestamos_obtenidos: z.string().optional(),
        pago_prestamos: z.string().optional(),
        dividendos_pagados: z.string().optional(),
        efectivo_inicial: z.string(),
        efectivo_final_libros: z.string(),
      })
      .parse(req.body);
    return calcularEstadoFlujosEfectivo(cuerpo);
  });

  app.post('/v1/reportes/evolucion-patrimonio', async (req) => {
    await extraerContexto(req);
    const compSchema = z.object({
      capital_social: z.string(),
      aportes_por_capitalizar: z.string(),
      ajuste_capital: z.string(),
      reserva_legal: z.string(),
      otras_reservas: z.string(),
      resultados_acumulados: z.string(),
      resultado_gestion: z.string(),
    });
    const cuerpo = z
      .object({
        moneda: z.string().length(3).optional(),
        saldo_inicial: compSchema,
        aportes_capital: z.string().optional(),
        ajuste_nc3_capital: z.string().optional(),
        ajuste_nc3_reservas: z.string().optional(),
        constitucion_reserva_legal: z.string().optional(),
        dividendos_distribuidos: z.string().optional(),
        resultado_gestion: z.string(),
      })
      .parse(req.body);
    return calcularEstadoEvolucionPatrimonio(cuerpo);
  });

  app.post('/v1/conciliacion/bancaria', async (req) => {
    await extraerContexto(req);
    const movSchema = z.object({
      id: z.string().min(1),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      referencia: z.string(),
      descripcion: z.string(),
      monto: z.string(),
    });
    const cuerpo = z
      .object({
        movimientos_libros: z.array(movSchema),
        extracto_csv: z.string().min(1),
        tolerancia_dias: z.number().int().min(0).max(30).default(3),
      })
      .parse(req.body);
    const banco = parsearExtractoBancarioCsv(cuerpo.extracto_csv);
    return conciliarExtractoBancario(cuerpo.movimientos_libros, banco, cuerpo.tolerancia_dias);
  });

  app.post('/v1/bo/nc3-ufv', async (req) => {
    await extraerContexto(req);
    const cuerpo = z
      .object({
        ufv_inicial: z.string(),
        ufv_final: z.string(),
        aplicar_nc3: z.boolean(),
        partidas: z.array(
          z.object({
            cuenta_codigo: z.string().min(1),
            cuenta_nombre: z.string().min(1),
            tipo: z.enum(['activo_no_monetario', 'capital', 'reservas']),
            valor_libros: z.string(),
          }),
        ),
      })
      .parse(req.body);
    return calcularAjusteInflacionNc3(
      cuerpo.partidas,
      cuerpo.ufv_inicial,
      cuerpo.ufv_final,
      cuerpo.aplicar_nc3,
    );
  });

  app.post('/v1/bo/activos-fijos/depreciacion', async (req) => {
    await extraerContexto(req);
    const cuerpo = z
      .object({
        meses: z.number().int().min(1).max(12),
        activos: z.array(
          z.object({
            codigo: z.string().min(1),
            descripcion: z.string().min(1),
            clase: z.enum([
              'edificaciones',
              'muebles_enseres',
              'maquinaria',
              'equipos_instalaciones',
              'vehiculos',
              'equipos_computacion',
              'herramientas',
            ]),
            valor_actualizado: z.string(),
            depreciacion_acumulada_previa: z.string(),
            valor_residual: z.string().optional(),
          }),
        ),
      })
      .parse(req.body);
    return calcularDepreciacionPeriodo(cuerpo.activos, cuerpo.meses);
  });

  return app;
}
