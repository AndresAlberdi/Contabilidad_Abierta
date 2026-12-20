-- Contabilidad Abierta — Migración 0001: Esquema base multiempresa (PostgreSQL 16)
-- Licencia: Apache-2.0
-- Invariantes impuestos en base de datos:
--   1. Aislamiento estricto multiempresa mediante FORCE ROW LEVEL SECURITY.
--   2. Partida doble estricta al confirmar asientos (SUM(debe_funcional) = SUM(haber_funcional)).
--   3. Inmutabilidad de asientos confirmados y revertidos (prohibido UPDATE/DELETE).
--   4. Bloqueo de contabilización en períodos cerrados o fuera de rango de fechas.
--   5. Idempotencia en la ingesta desde Gobernanza_Contable.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. Funciones auxiliares de contexto de sesión (tenencia)
-- ============================================================================

CREATE OR REPLACE FUNCTION app_empresa_actual() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.empresa_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION app_usuario_actual() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.usuario_id', true), '');
$$;

-- ============================================================================
-- 2. Catálogo global (plataforma, sin RLS por empresa)
-- ============================================================================

CREATE TABLE parametro_def (
  clave          text PRIMARY KEY,
  descripcion    text NOT NULL,
  tipo           text NOT NULL CHECK (tipo IN ('numero', 'booleano', 'texto')),
  personalizable boolean NOT NULL DEFAULT false,
  creado_en      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE parametro_pais (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pais           char(2) NOT NULL,
  clave          text NOT NULL REFERENCES parametro_def(clave),
  valor          text NOT NULL,
  vigente_desde  date NOT NULL,
  vigente_hasta  date,
  base_normativa text NOT NULL,
  verificado     boolean NOT NULL DEFAULT false,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde),
  UNIQUE (pais, clave, vigente_desde)
);

CREATE TABLE plantilla_cuenta (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pais                char(2) NOT NULL,
  codigo              text NOT NULL,
  codigo_padre        text,
  nombre              text NOT NULL,
  nivel               smallint NOT NULL CHECK (nivel BETWEEN 1 AND 6),
  naturaleza          text NOT NULL CHECK (
                        naturaleza IN (
                          'activo', 'pasivo', 'patrimonio',
                          'ingreso', 'costo', 'gasto',
                          'orden_deudora', 'orden_acreedora'
                        )
                      ),
  saldo_normal        text NOT NULL CHECK (saldo_normal IN ('deudor', 'acreedor')),
  imputable           boolean NOT NULL,
  clasificacion_eeff  text NOT NULL,
  norma_referencia    text,
  UNIQUE (pais, codigo)
);

CREATE TABLE ufv_indice (
  fecha          date PRIMARY KEY,
  valor          numeric(12, 5) NOT NULL CHECK (valor > 0),
  fuente         text NOT NULL DEFAULT 'BCB',
  cargado_en     timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. Tenencia (empresas y membresías)
-- ============================================================================

CREATE TABLE empresa (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razon_social       text NOT NULL,
  nit                text NOT NULL,
  pais               char(2) NOT NULL DEFAULT 'BO',
  moneda_funcional   char(3) NOT NULL DEFAULT 'BOB',
  mes_cierre_fiscal  smallint NOT NULL DEFAULT 12 CHECK (mes_cierre_fiscal BETWEEN 1 AND 12),
  activa             boolean NOT NULL DEFAULT true,
  creado_en          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pais, nit)
);

CREATE TABLE membresia (
  empresa_id   uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  usuario_sub  text NOT NULL,
  rol          text NOT NULL CHECK (rol IN ('administrador', 'contador', 'auxiliar', 'auditor')),
  activa       boolean NOT NULL DEFAULT true,
  creado_en    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, usuario_sub)
);

ALTER TABLE membresia ENABLE ROW LEVEL SECURITY;
ALTER TABLE membresia FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_membresia ON membresia
  USING (empresa_id = app_empresa_actual())
  WITH CHECK (empresa_id = app_empresa_actual());

-- ============================================================================
-- 4. Estructura contable por empresa (con FORCE ROW LEVEL SECURITY)
-- ============================================================================

CREATE TABLE parametro_empresa (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id     uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  clave          text NOT NULL REFERENCES parametro_def(clave),
  valor          text NOT NULL,
  vigente_desde  date NOT NULL,
  creado_por     text NOT NULL,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, clave, vigente_desde)
);

CREATE TABLE plan_cuentas (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  codigo              text NOT NULL,
  padre_id            uuid,
  nombre              text NOT NULL,
  nivel               smallint NOT NULL CHECK (nivel BETWEEN 1 AND 6),
  naturaleza          text NOT NULL CHECK (
                        naturaleza IN (
                          'activo', 'pasivo', 'patrimonio',
                          'ingreso', 'costo', 'gasto',
                          'orden_deudora', 'orden_acreedora'
                        )
                      ),
  saldo_normal        text NOT NULL CHECK (saldo_normal IN ('deudor', 'acreedor')),
  imputable           boolean NOT NULL,
  clasificacion_eeff  text NOT NULL,
  moneda_especifica   char(3),
  activa              boolean NOT NULL DEFAULT true,
  creado_en           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, codigo),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, padre_id) REFERENCES plan_cuentas(empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE centro_costo (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  codigo      text NOT NULL,
  nombre      text NOT NULL,
  activo      boolean NOT NULL DEFAULT true,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, codigo),
  UNIQUE (empresa_id, id)
);

CREATE TABLE periodo_contable (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id    uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  gestion       smallint NOT NULL CHECK (gestion BETWEEN 2000 AND 2100),
  mes           smallint NOT NULL CHECK (mes BETWEEN 1 AND 12),
  fecha_inicio  date NOT NULL,
  fecha_fin     date NOT NULL,
  estado        text NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'en_cierre', 'cerrado')),
  cerrado_por   text,
  cerrado_en    timestamptz,
  creado_en     timestamptz NOT NULL DEFAULT now(),
  CHECK (fecha_fin >= fecha_inicio),
  UNIQUE (empresa_id, gestion, mes),
  UNIQUE (empresa_id, id)
);

CREATE TABLE tipo_cambio (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id     uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  fecha          date NOT NULL,
  moneda_origen  char(3) NOT NULL,
  moneda_destino char(3) NOT NULL,
  tasa_oficial   numeric(18, 6) NOT NULL CHECK (tasa_oficial > 0),
  fuente         text NOT NULL DEFAULT 'BCB',
  creado_en      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, fecha, moneda_origen, moneda_destino)
);

-- ============================================================================
-- 5. Libro Diario inmutable e integración con Gobernanza_Contable
-- ============================================================================

CREATE TABLE lote_gobernanza (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  origen_sistema      text NOT NULL DEFAULT 'gobernanza_contable',
  referencia_lote     text NOT NULL,
  cantidad_registros  integer NOT NULL CHECK (cantidad_registros >= 0),
  recibido_por        text NOT NULL,
  recibido_en         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, origen_sistema, referencia_lote),
  UNIQUE (empresa_id, id)
);

CREATE TABLE asiento (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id             uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  periodo_id             uuid NOT NULL,
  numero_correlativo     integer,
  tipo                   text NOT NULL CHECK (
                           tipo IN ('diario', 'ingreso', 'egreso', 'traspaso', 'apertura', 'ajuste', 'cierre', 'reversion')
                         ),
  fecha_contable         date NOT NULL,
  glosa                  text NOT NULL,
  moneda_transaccion     char(3) NOT NULL DEFAULT 'BOB',
  tipo_cambio            numeric(18, 6) NOT NULL DEFAULT 1 CHECK (tipo_cambio > 0),
  estado                 text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'confirmado', 'revertido')),
  asiento_reversion_id   uuid,
  lote_gobernanza_id     uuid,
  origen_sistema         text,
  origen_registro_id     text,
  origen_instancia_id    text,
  origen_huella_cierre   char(64),
  creado_por             text NOT NULL,
  creado_en              timestamptz NOT NULL DEFAULT now(),
  confirmado_por         text,
  confirmado_en          timestamptz,
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, periodo_id, numero_correlativo),
  FOREIGN KEY (empresa_id, periodo_id) REFERENCES periodo_contable(empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, asiento_reversion_id) REFERENCES asiento(empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, lote_gobernanza_id) REFERENCES lote_gobernanza(empresa_id, id) ON DELETE RESTRICT,
  CHECK (
    origen_huella_cierre IS NULL OR origen_huella_cierre ~ '^[0-9a-f]{64}$'
  ),
  CHECK (
    estado <> 'confirmado' OR (confirmado_por IS NOT NULL AND confirmado_en IS NOT NULL)
  )
);

-- Idempotencia de ingesta desde Gobernanza_Contable
CREATE UNIQUE INDEX idx_asiento_origen_unico
  ON asiento (empresa_id, origen_sistema, origen_registro_id)
  WHERE origen_registro_id IS NOT NULL;

CREATE INDEX idx_asiento_empresa_fecha
  ON asiento (empresa_id, fecha_contable, estado);

CREATE TABLE asiento_linea (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id        uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  asiento_id        uuid NOT NULL,
  linea_numero      smallint NOT NULL CHECK (linea_numero > 0),
  cuenta_id         uuid NOT NULL,
  centro_costo_id   uuid,
  descripcion       text,
  debe_original     numeric(18, 4) NOT NULL DEFAULT 0 CHECK (debe_original >= 0),
  haber_original    numeric(18, 4) NOT NULL DEFAULT 0 CHECK (haber_original >= 0),
  debe_funcional    numeric(18, 4) NOT NULL DEFAULT 0 CHECK (debe_funcional >= 0),
  haber_funcional   numeric(18, 4) NOT NULL DEFAULT 0 CHECK (haber_funcional >= 0),
  contraparte_nit   text,
  documento_tipo    text,
  documento_numero  text,
  UNIQUE (empresa_id, asiento_id, linea_numero),
  FOREIGN KEY (empresa_id, asiento_id) REFERENCES asiento(empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, cuenta_id) REFERENCES plan_cuentas(empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, centro_costo_id) REFERENCES centro_costo(empresa_id, id) ON DELETE RESTRICT,
  CHECK (
    (debe_funcional > 0 AND haber_funcional = 0)
    OR (haber_funcional > 0 AND debe_funcional = 0)
  )
);

CREATE INDEX idx_asiento_linea_cuenta
  ON asiento_linea (empresa_id, cuenta_id);

-- ============================================================================
-- 6. Habilitar FORCE ROW LEVEL SECURITY en todas las tablas de empresa
-- ============================================================================

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'parametro_empresa',
    'plan_cuentas',
    'centro_costo',
    'periodo_contable',
    'tipo_cambio',
    'lote_gobernanza',
    'asiento',
    'asiento_linea'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING (empresa_id = app_empresa_actual()) WITH CHECK (empresa_id = app_empresa_actual())',
      'aislamiento_' || t,
      t
    );
  END LOOP;
END;
$$;

-- ============================================================================
-- 7. Disparadores de invariantes contables
-- ============================================================================

-- 7.1. Validar período abierto y rango de fechas al insertar o confirmar asiento
CREATE OR REPLACE FUNCTION fn_asiento_verificar_periodo() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_estado       text;
  v_inicio       date;
  v_fin          date;
BEGIN
  SELECT estado, fecha_inicio, fecha_fin
    INTO v_estado, v_inicio, v_fin
    FROM periodo_contable
   WHERE empresa_id = NEW.empresa_id
     AND id = NEW.periodo_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Período contable inexistente para la empresa';
  END IF;

  IF NEW.fecha_contable < v_inicio OR NEW.fecha_contable > v_fin THEN
    RAISE EXCEPTION 'La fecha contable % está fuera del rango del período (% a %)',
      NEW.fecha_contable, v_inicio, v_fin;
  END IF;

  IF NEW.estado = 'confirmado' AND v_estado = 'cerrado' THEN
    RAISE EXCEPTION 'No se puede confirmar un asiento en un período contable cerrado';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_asiento_verificar_periodo
  BEFORE INSERT OR UPDATE OF periodo_id, fecha_contable, estado ON asiento
  FOR EACH ROW
  EXECUTE FUNCTION fn_asiento_verificar_periodo();

-- 7.2. Proteger inmutabilidad de asientos confirmados o revertidos
CREATE OR REPLACE FUNCTION fn_asiento_proteger_inmutabilidad() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado IN ('confirmado', 'revertido') THEN
      RAISE EXCEPTION 'Prohibido eliminar un asiento en estado %', OLD.estado;
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF OLD.estado = 'revertido' THEN
    RAISE EXCEPTION 'Un asiento revertido es completamente inmutable';
  END IF;

  IF OLD.estado = 'confirmado' THEN
    -- Único cambio permitido: marcar como revertido enlazando su contraasiento
    IF NEW.estado = 'revertido'
       AND NEW.asiento_reversion_id IS NOT NULL
       AND OLD.asiento_reversion_id IS NULL
       AND NEW.empresa_id = OLD.empresa_id
       AND NEW.periodo_id = OLD.periodo_id
       AND NEW.numero_correlativo IS NOT DISTINCT FROM OLD.numero_correlativo
       AND NEW.tipo = OLD.tipo
       AND NEW.fecha_contable = OLD.fecha_contable
       AND NEW.glosa = OLD.glosa
       AND NEW.moneda_transaccion = OLD.moneda_transaccion
       AND NEW.tipo_cambio = OLD.tipo_cambio
       AND NEW.origen_sistema IS NOT DISTINCT FROM OLD.origen_sistema
       AND NEW.origen_registro_id IS NOT DISTINCT FROM OLD.origen_registro_id
       AND NEW.origen_instancia_id IS NOT DISTINCT FROM OLD.origen_instancia_id
       AND NEW.origen_huella_cierre IS NOT DISTINCT FROM OLD.origen_huella_cierre
       AND NEW.confirmado_por IS NOT DISTINCT FROM OLD.confirmado_por
       AND NEW.confirmado_en IS NOT DISTINCT FROM OLD.confirmado_en
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Un asiento confirmado es inmutable; utilice un contraasiento de reversión';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_asiento_proteger_inmutabilidad
  BEFORE UPDATE OR DELETE ON asiento
  FOR EACH ROW
  EXECUTE FUNCTION fn_asiento_proteger_inmutabilidad();

-- 7.3. Proteger inmutabilidad de líneas cuando el asiento ya no está en borrador
CREATE OR REPLACE FUNCTION fn_asiento_linea_proteger_inmutabilidad() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_estado text;
  v_empresa uuid;
  v_asiento uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_empresa := OLD.empresa_id;
    v_asiento := OLD.asiento_id;
  ELSE
    v_empresa := NEW.empresa_id;
    v_asiento := NEW.asiento_id;
  END IF;

  SELECT estado INTO v_estado
    FROM asiento
   WHERE empresa_id = v_empresa
     AND id = v_asiento;

  IF v_estado IN ('confirmado', 'revertido') THEN
    RAISE EXCEPTION 'No se pueden modificar ni eliminar líneas de un asiento en estado %', v_estado;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_asiento_linea_proteger_inmutabilidad
  BEFORE INSERT OR UPDATE OR DELETE ON asiento_linea
  FOR EACH ROW
  EXECUTE FUNCTION fn_asiento_linea_proteger_inmutabilidad();

-- 7.4. Disparador diferido de partida doble y cuentas imputables al confirmar
CREATE OR REPLACE FUNCTION fn_asiento_verificar_balance() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_lineas            integer;
  v_total_debe        numeric(18, 4);
  v_total_haber       numeric(18, 4);
  v_cuentas_invalidas integer;
BEGIN
  IF NEW.estado <> 'confirmado' THEN
    RETURN NEW;
  END IF;

  SELECT count(*),
         COALESCE(SUM(debe_funcional), 0),
         COALESCE(SUM(haber_funcional), 0)
    INTO v_lineas, v_total_debe, v_total_haber
    FROM asiento_linea
   WHERE empresa_id = NEW.empresa_id
     AND asiento_id = NEW.id;

  IF v_lineas < 2 THEN
    RAISE EXCEPTION 'Un asiento confirmado requiere al menos 2 líneas (tiene %)', v_lineas;
  END IF;

  IF v_total_debe <= 0 OR v_total_debe <> v_total_haber THEN
    RAISE EXCEPTION 'Asiento descuadrado: debe=% haber=%', v_total_debe, v_total_haber;
  END IF;

  SELECT count(*)
    INTO v_cuentas_invalidas
    FROM asiento_linea l
    JOIN plan_cuentas c
      ON c.empresa_id = l.empresa_id
     AND c.id = l.cuenta_id
   WHERE l.empresa_id = NEW.empresa_id
     AND l.asiento_id = NEW.id
     AND (NOT c.imputable OR NOT c.activa);

  IF v_cuentas_invalidas > 0 THEN
    RAISE EXCEPTION 'El asiento contiene % línea(s) con cuentas no imputables o inactivas', v_cuentas_invalidas;
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_asiento_verificar_balance
  AFTER INSERT OR UPDATE OF estado ON asiento
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION fn_asiento_verificar_balance();

-- ============================================================================
-- 8. Clonado idempotente del Plan de Cuentas desde plantilla_cuenta
-- ============================================================================

CREATE OR REPLACE FUNCTION clonar_plan_cuentas_empresa(
  p_empresa_id uuid,
  p_pais       char(2) DEFAULT 'BO'
) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  v_nivel      smallint;
  v_insertadas integer := 0;
  v_parcial    integer := 0;
BEGIN
  IF p_empresa_id IS DISTINCT FROM app_empresa_actual() THEN
    RAISE EXCEPTION 'La empresa solicitada no coincide con app.empresa_id activa';
  END IF;

  FOR v_nivel IN 1..6 LOOP
    INSERT INTO plan_cuentas (
      empresa_id, codigo, padre_id, nombre, nivel,
      naturaleza, saldo_normal, imputable, clasificacion_eeff
    )
    SELECT
      p_empresa_id,
      pc.codigo,
      padre.id,
      pc.nombre,
      pc.nivel,
      pc.naturaleza,
      pc.saldo_normal,
      pc.imputable,
      pc.clasificacion_eeff
    FROM plantilla_cuenta pc
    LEFT JOIN plan_cuentas padre
      ON padre.empresa_id = p_empresa_id
     AND padre.codigo = pc.codigo_padre
    WHERE pc.pais = p_pais
      AND pc.nivel = v_nivel
      AND (pc.codigo_padre IS NULL OR padre.id IS NOT NULL)
    ON CONFLICT (empresa_id, codigo) DO NOTHING;

    GET DIAGNOSTICS v_parcial = ROW_COUNT;
    v_insertadas := v_insertadas + v_parcial;
  END LOOP;

  RETURN v_insertadas;
END;
$$;

COMMIT;
