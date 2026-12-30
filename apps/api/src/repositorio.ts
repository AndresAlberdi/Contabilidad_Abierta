import type pg from 'pg';
import type {
  AsientoEntrada,
  CuentaContable,
  MovimientoMayor,
  PeriodoContable,
} from '@ca/nucleo-contable';
import type { RolEmpresa } from './rbac.js';

export interface NuevaCuentaInput {
  codigo: string;
  padre_id?: string | null;
  nombre: string;
  nivel: number;
  naturaleza: CuentaContable['naturaleza'];
  saldo_normal: CuentaContable['saldo_normal'];
  imputable: boolean;
  clasificacion_eeff: string;
}

export interface ActualizarCuentaInput {
  nombre?: string;
  naturaleza?: CuentaContable['naturaleza'];
  saldo_normal?: CuentaContable['saldo_normal'];
  imputable?: boolean;
  clasificacion_eeff?: string;
  activa?: boolean;
}

export interface MembresiaEmpresa {
  empresa_id: string;
  usuario_sub: string;
  rol: RolEmpresa;
  activa: boolean;
}

export interface NuevoPeriodoInput {
  gestion: number;
  mes: number;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface AsientoGuardado extends AsientoEntrada {
  id: string;
  numero_correlativo: number | null;
  estado: 'borrador' | 'confirmado' | 'revertido';
}

export interface ResultadoLotePersistido {
  lote_id: string;
  procesados: number;
  omitidos_idempotentes: number;
}

export interface RepositorioContable {
  listarCuentas(): Promise<CuentaContable[]>;
  crearCuenta(entrada: NuevaCuentaInput): Promise<CuentaContable>;
  actualizarCuenta(
    cuentaId: string,
    cambios: ActualizarCuentaInput,
  ): Promise<CuentaContable | null>;
  eliminarODesactivarCuenta(
    cuentaId: string,
  ): Promise<{ accion: 'eliminada' | 'desactivada' } | null>;
  clonarPlanBolivia(): Promise<number>;
  listarMembresias(): Promise<MembresiaEmpresa[]>;
  asignarMembresia(
    usuarioSub: string,
    rol: RolEmpresa,
    activa?: boolean,
  ): Promise<MembresiaEmpresa>;
  listarPeriodos(): Promise<PeriodoContable[]>;
  crearPeriodo(entrada: NuevoPeriodoInput): Promise<PeriodoContable>;
  cerrarPeriodo(periodoId: string, usuarioSub: string): Promise<PeriodoContable | null>;
  listarAsientos(desde?: string, hasta?: string): Promise<AsientoGuardado[]>;
  obtenerAsiento(asientoId: string): Promise<AsientoGuardado | null>;
  crearAsiento(
    entrada: AsientoEntrada,
    confirmar: boolean,
    usuarioSub: string,
  ): Promise<AsientoGuardado>;
  marcarRevertido(asientoOriginalId: string, asientoReversionId: string): Promise<void>;
  ingerirLoteGobernanza(
    referenciaLote: string,
    origenSistema: string,
    asientos: AsientoEntrada[],
    usuarioSub: string,
  ): Promise<ResultadoLotePersistido>;
  obtenerMovimientosConfirmados(desde?: string, hasta?: string): Promise<MovimientoMayor[]>;
}

export function crearRepositorioPg(client: pg.PoolClient, empresaId: string): RepositorioContable {
  return {
    async listarCuentas() {
      const res = await client.query<CuentaContable>(
        `SELECT id, codigo, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff, activa
           FROM plan_cuentas
          WHERE empresa_id = $1
          ORDER BY codigo`,
        [empresaId],
      );
      return res.rows;
    },

    async crearCuenta(entrada) {
      const res = await client.query<CuentaContable>(
        `INSERT INTO plan_cuentas (
           empresa_id, codigo, padre_id, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, codigo, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff, activa`,
        [
          empresaId,
          entrada.codigo,
          entrada.padre_id ?? null,
          entrada.nombre,
          entrada.nivel,
          entrada.naturaleza,
          entrada.saldo_normal,
          entrada.imputable,
          entrada.clasificacion_eeff,
        ],
      );
      const fila = res.rows[0];
      if (!fila) throw new Error('No se pudo crear la cuenta');
      return fila;
    },

    async clonarPlanBolivia() {
      const res = await client.query<{ clonar_plan_cuentas_empresa: number }>(
        "SELECT clonar_plan_cuentas_empresa($1, 'BO')",
        [empresaId],
      );
      return res.rows[0]?.clonar_plan_cuentas_empresa ?? 0;
    },

    async actualizarCuenta(cuentaId, cambios) {
      const res = await client.query<CuentaContable>(
        `UPDATE plan_cuentas
            SET nombre = COALESCE($3, nombre),
                naturaleza = COALESCE($4, naturaleza),
                saldo_normal = COALESCE($5, saldo_normal),
                imputable = COALESCE($6, imputable),
                clasificacion_eeff = COALESCE($7, clasificacion_eeff),
                activa = COALESCE($8, activa)
          WHERE empresa_id = $1 AND id = $2
          RETURNING id, codigo, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff, activa`,
        [
          empresaId,
          cuentaId,
          cambios.nombre ?? null,
          cambios.naturaleza ?? null,
          cambios.saldo_normal ?? null,
          cambios.imputable ?? null,
          cambios.clasificacion_eeff ?? null,
          cambios.activa ?? null,
        ],
      );
      return res.rows[0] ?? null;
    },

    async eliminarODesactivarCuenta(cuentaId) {
      const movs = await client.query<{ total: string }>(
        'SELECT count(*)::text AS total FROM asiento_linea WHERE empresa_id = $1 AND cuenta_id = $2',
        [empresaId, cuentaId],
      );
      const hijas = await client.query<{ total: string }>(
        'SELECT count(*)::text AS total FROM plan_cuentas WHERE empresa_id = $1 AND padre_id = $2',
        [empresaId, cuentaId],
      );
      const tieneDependencias =
        Number(movs.rows[0]?.total ?? '0') > 0 || Number(hijas.rows[0]?.total ?? '0') > 0;

      if (tieneDependencias) {
        const upd = await client.query(
          'UPDATE plan_cuentas SET activa = false WHERE empresa_id = $1 AND id = $2 RETURNING id',
          [empresaId, cuentaId],
        );
        return upd.rowCount ? { accion: 'desactivada' } : null;
      }

      const del = await client.query(
        'DELETE FROM plan_cuentas WHERE empresa_id = $1 AND id = $2 RETURNING id',
        [empresaId, cuentaId],
      );
      return del.rowCount ? { accion: 'eliminada' } : null;
    },

    async listarMembresias() {
      const res = await client.query<MembresiaEmpresa>(
        `SELECT empresa_id, usuario_sub, rol, activa
           FROM membresia
          WHERE empresa_id = $1
          ORDER BY rol, usuario_sub`,
        [empresaId],
      );
      return res.rows;
    },

    async asignarMembresia(usuarioSub, rol, activa = true) {
      const res = await client.query<MembresiaEmpresa>(
        `INSERT INTO membresia (empresa_id, usuario_sub, rol, activa)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (empresa_id, usuario_sub)
         DO UPDATE SET rol = EXCLUDED.rol, activa = EXCLUDED.activa
         RETURNING empresa_id, usuario_sub, rol, activa`,
        [empresaId, usuarioSub, rol, activa],
      );
      const fila = res.rows[0];
      if (!fila) throw new Error('No se pudo asignar la membresía');
      return fila;
    },

    async listarPeriodos() {
      const res = await client.query<PeriodoContable>(
        `SELECT id, gestion, mes, fecha_inicio::text, fecha_fin::text, estado
           FROM periodo_contable
          WHERE empresa_id = $1
          ORDER BY gestion DESC, mes DESC`,
        [empresaId],
      );
      return res.rows;
    },

    async crearPeriodo(entrada) {
      const res = await client.query<PeriodoContable>(
        `INSERT INTO periodo_contable (empresa_id, gestion, mes, fecha_inicio, fecha_fin)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, gestion, mes, fecha_inicio::text, fecha_fin::text, estado`,
        [empresaId, entrada.gestion, entrada.mes, entrada.fecha_inicio, entrada.fecha_fin],
      );
      const fila = res.rows[0];
      if (!fila) throw new Error('No se pudo crear el período contable');
      return fila;
    },

    async cerrarPeriodo(periodoId, usuarioSub) {
      const res = await client.query<PeriodoContable>(
        `UPDATE periodo_contable
            SET estado = 'cerrado', cerrado_por = $3, cerrado_en = now()
          WHERE empresa_id = $1 AND id = $2
          RETURNING id, gestion, mes, fecha_inicio::text, fecha_fin::text, estado`,
        [empresaId, periodoId, usuarioSub],
      );
      return res.rows[0] ?? null;
    },

    async listarAsientos(desde, hasta) {
      const res = await client.query<Omit<AsientoGuardado, 'lineas'>>(
        `SELECT id, periodo_id, numero_correlativo, tipo, fecha_contable::text, glosa,
                moneda_transaccion, tipo_cambio::text, estado,
                origen_sistema, origen_registro_id, origen_instancia_id, origen_huella_cierre
           FROM asiento
          WHERE empresa_id = $1
            AND ($2::date IS NULL OR fecha_contable >= $2::date)
            AND ($3::date IS NULL OR fecha_contable <= $3::date)
          ORDER BY fecha_contable, numero_correlativo NULLS LAST`,
        [empresaId, desde ?? null, hasta ?? null],
      );
      return res.rows.map((r) => ({ ...r, lineas: [] }));
    },

    async obtenerAsiento(asientoId) {
      const cab = await client.query<Omit<AsientoGuardado, 'lineas'>>(
        `SELECT id, periodo_id, numero_correlativo, tipo, fecha_contable::text, glosa,
                moneda_transaccion, tipo_cambio::text, estado,
                origen_sistema, origen_registro_id, origen_instancia_id, origen_huella_cierre
           FROM asiento
          WHERE empresa_id = $1 AND id = $2`,
        [empresaId, asientoId],
      );
      const fila = cab.rows[0];
      if (!fila) return null;

      const lineas = await client.query<{
        cuenta_id: string;
        centro_costo_id: string | null;
        descripcion: string | null;
        debe_original: string;
        haber_original: string;
        debe_funcional: string;
        haber_funcional: string;
        contraparte_nit: string | null;
        documento_tipo: string | null;
        documento_numero: string | null;
      }>(
        `SELECT cuenta_id, centro_costo_id, descripcion,
                debe_original::text, haber_original::text,
                debe_funcional::text, haber_funcional::text,
                contraparte_nit, documento_tipo, documento_numero
           FROM asiento_linea
          WHERE empresa_id = $1 AND asiento_id = $2
          ORDER BY linea_numero`,
        [empresaId, asientoId],
      );

      return { ...fila, lineas: lineas.rows };
    },

    async crearAsiento(entrada, confirmar, usuarioSub) {
      const cab = await client.query<{ id: string }>(
        `INSERT INTO asiento (
           empresa_id, periodo_id, tipo, fecha_contable, glosa,
           moneda_transaccion, tipo_cambio, estado,
           origen_sistema, origen_registro_id, origen_instancia_id, origen_huella_cierre,
           creado_por
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'borrador',$8,$9,$10,$11,$12)
         RETURNING id`,
        [
          empresaId,
          entrada.periodo_id,
          entrada.tipo,
          entrada.fecha_contable,
          entrada.glosa,
          entrada.moneda_transaccion ?? 'BOB',
          entrada.tipo_cambio ?? '1',
          entrada.origen_sistema ?? null,
          entrada.origen_registro_id ?? null,
          entrada.origen_instancia_id ?? null,
          entrada.origen_huella_cierre ?? null,
          usuarioSub,
        ],
      );
      const asientoId = cab.rows[0]?.id;
      if (!asientoId) throw new Error('No se pudo insertar la cabecera del asiento');

      for (let i = 0; i < entrada.lineas.length; i += 1) {
        const l = entrada.lineas[i]!;
        await client.query(
          `INSERT INTO asiento_linea (
             empresa_id, asiento_id, linea_numero, cuenta_id, centro_costo_id, descripcion,
             debe_original, haber_original, debe_funcional, haber_funcional,
             contraparte_nit, documento_tipo, documento_numero
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            empresaId,
            asientoId,
            i + 1,
            l.cuenta_id,
            l.centro_costo_id ?? null,
            l.descripcion ?? null,
            l.debe_original ?? l.debe_funcional,
            l.haber_original ?? l.haber_funcional,
            l.debe_funcional,
            l.haber_funcional,
            l.contraparte_nit ?? null,
            l.documento_tipo ?? null,
            l.documento_numero ?? null,
          ],
        );
      }

      if (confirmar) {
        const corr = await client.query<{ siguiente: number }>(
          `SELECT COALESCE(MAX(numero_correlativo), 0) + 1 AS siguiente
             FROM asiento
            WHERE empresa_id = $1 AND periodo_id = $2`,
          [empresaId, entrada.periodo_id],
        );
        const numero = corr.rows[0]?.siguiente ?? 1;
        await client.query(
          `UPDATE asiento
              SET estado = 'confirmado',
                  numero_correlativo = $3,
                  confirmado_por = $4,
                  confirmado_en = now()
            WHERE empresa_id = $1 AND id = $2`,
          [empresaId, asientoId, numero, usuarioSub],
        );
      }

      const guardado = await this.obtenerAsiento(asientoId);
      if (!guardado) throw new Error('Error al recuperar el asiento recién creado');
      return guardado;
    },

    async marcarRevertido(asientoOriginalId, asientoReversionId) {
      await client.query(
        `UPDATE asiento
            SET estado = 'revertido', asiento_reversion_id = $3
          WHERE empresa_id = $1 AND id = $2`,
        [empresaId, asientoOriginalId, asientoReversionId],
      );
    },

    async ingerirLoteGobernanza(referenciaLote, origenSistema, asientos, usuarioSub) {
      const loteRes = await client.query<{ id: string }>(
        `INSERT INTO lote_gobernanza (
           empresa_id, origen_sistema, referencia_lote, cantidad_registros, recibido_por
         ) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (empresa_id, origen_sistema, referencia_lote)
         DO UPDATE SET referencia_lote = EXCLUDED.referencia_lote
         RETURNING id`,
        [empresaId, origenSistema, referenciaLote, asientos.length, usuarioSub],
      );
      const loteId = loteRes.rows[0]?.id;
      if (!loteId) throw new Error('No se pudo registrar el lote de gobernanza');

      let procesados = 0;
      let omitidos = 0;

      for (const asiento of asientos) {
        const existente = await client.query<{ id: string }>(
          `SELECT id FROM asiento
            WHERE empresa_id = $1 AND origen_sistema = $2 AND origen_registro_id = $3`,
          [empresaId, origenSistema, asiento.origen_registro_id ?? ''],
        );
        if (existente.rowCount && existente.rowCount > 0) {
          omitidos += 1;
          continue;
        }
        await this.crearAsiento(asiento, true, usuarioSub);
        procesados += 1;
      }

      return { lote_id: loteId, procesados, omitidos_idempotentes: omitidos };
    },

    async obtenerMovimientosConfirmados(desde, hasta) {
      const res = await client.query<MovimientoMayor>(
        `SELECT l.cuenta_id, l.debe_funcional::text, l.haber_funcional::text
           FROM asiento_linea l
           JOIN asiento a
             ON a.empresa_id = l.empresa_id
            AND a.id = l.asiento_id
          WHERE a.empresa_id = $1
            AND a.estado = 'confirmado'
            AND ($2::date IS NULL OR a.fecha_contable >= $2::date)
            AND ($3::date IS NULL OR a.fecha_contable <= $3::date)`,
        [empresaId, desde ?? null, hasta ?? null],
      );
      return res.rows;
    },
  };
}
