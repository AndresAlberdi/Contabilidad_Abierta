-- Contabilidad Abierta — Suite de verificación de invariantes contables y RLS
-- Ejecutar sobre una base PostgreSQL 16 limpia tras aplicar 0001_esquema_base.sql
-- Falla inmediatamente (ON_ERROR_STOP=1) si cualquier invariante no se cumple.

\set ON_ERROR_STOP on

-- Preparar rol de aplicación sin privilegios de superusuario (no puede saltar RLS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ca_prueba_app') THEN
    CREATE ROLE ca_prueba_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END;
$$;

GRANT USAGE ON SCHEMA public TO ca_prueba_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ca_prueba_app;

-- Crear dos empresas de prueba como superusuario
INSERT INTO empresa (id, razon_social, nit, pais, moneda_funcional) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Comercial Andina S.R.L.', '1020304050', 'BO', 'BOB'),
  ('22222222-2222-2222-2222-222222222222', 'Servicios del Oriente S.A.', '2030405060', 'BO', 'BOB');

-- Cambiar al rol sin BYPASSRLS
SET ROLE ca_prueba_app;

-- ============================================================================
-- PRUEBA 1: Sin app.empresa_id, no se ven filas y se rechazan inserciones
-- ============================================================================
RESET app.empresa_id;

DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM plan_cuentas;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALLO PRUEBA 1: se leyeron filas sin empresa_id';
  END IF;

  BEGIN
    INSERT INTO plan_cuentas (empresa_id, codigo, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff)
    VALUES ('11111111-1111-1111-1111-111111111111', '1.1', 'Caja', 2, 'activo', 'deudor', true, 'activo_corriente_disponibilidades');
    RAISE EXCEPTION 'FALLO PRUEBA 1: permitió insertar sin app.empresa_id';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- Esperado por RLS
  END;
END;
$$;

-- ============================================================================
-- PRUEBA 2: Aislamiento entre Empresa A y Empresa B
-- ============================================================================
SELECT set_config('app.empresa_id', '11111111-1111-1111-1111-111111111111', false);

INSERT INTO plan_cuentas (id, empresa_id, codigo, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff) VALUES
  ('aaaaaaaa-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111', '1.1.1.01', 'Caja BOB', 4, 'activo', 'deudor', true, 'activo_corriente_disponibilidades'),
  ('aaaaaaaa-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111', '4.1.1.01', 'Ventas', 4, 'ingreso', 'acreedor', true, 'ingresos_operativos');

INSERT INTO periodo_contable (id, empresa_id, gestion, mes, fecha_inicio, fecha_fin, estado) VALUES
  ('bbbbbbbb-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111', 2026, 1, '2026-01-01', '2026-01-31', 'abierto'),
  ('bbbbbbbb-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111', 2026, 2, '2026-02-01', '2026-02-28', 'cerrado');

-- Cambiar a Empresa B: no debe ver cuentas ni períodos de Empresa A
SELECT set_config('app.empresa_id', '22222222-2222-2222-2222-222222222222', false);

DO $$
DECLARE
  v_cuentas integer;
BEGIN
  SELECT count(*) INTO v_cuentas FROM plan_cuentas;
  IF v_cuentas <> 0 THEN
    RAISE EXCEPTION 'FALLO PRUEBA 2: Empresa B vio % cuentas de Empresa A', v_cuentas;
  END IF;
END;
$$;

-- Volver a Empresa A para pruebas contables
SELECT set_config('app.empresa_id', '11111111-1111-1111-1111-111111111111', false);

-- ============================================================================
-- PRUEBA 3: Asiento cuadrado se confirma correctamente + idempotencia Gobernanza
-- ============================================================================
BEGIN;
  INSERT INTO asiento (
    id, empresa_id, periodo_id, numero_correlativo, tipo, fecha_contable, glosa,
    estado, origen_sistema, origen_registro_id, origen_instancia_id, origen_huella_cierre,
    creado_por
  ) VALUES (
    'cccccccc-0001-0001-0001-000000000001',
    '11111111-1111-1111-1111-111111111111',
    'bbbbbbbb-0001-0001-0001-000000000001',
    1, 'ingreso', '2026-01-15', 'Venta al contado (desde Gobernanza)',
    'borrador', 'gobernanza_contable', 'R-0001', 'inst-001',
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    'usr_contador'
  );

  INSERT INTO asiento_linea (empresa_id, asiento_id, linea_numero, cuenta_id, debe_original, debe_funcional)
  VALUES ('11111111-1111-1111-1111-111111111111', 'cccccccc-0001-0001-0001-000000000001', 1, 'aaaaaaaa-0001-0001-0001-000000000001', 1000.00, 1000.00);

  INSERT INTO asiento_linea (empresa_id, asiento_id, linea_numero, cuenta_id, haber_original, haber_funcional)
  VALUES ('11111111-1111-1111-1111-111111111111', 'cccccccc-0001-0001-0001-000000000001', 2, 'aaaaaaaa-0001-0001-0001-000000000002', 1000.00, 1000.00);

  UPDATE asiento
     SET estado = 'confirmado', confirmado_por = 'usr_contador', confirmado_en = now()
   WHERE id = 'cccccccc-0001-0001-0001-000000000001';
COMMIT;

-- ============================================================================
-- PRUEBA 4: Inmutabilidad — prohibido editar o borrar un asiento confirmado
-- ============================================================================
DO $$
BEGIN
  BEGIN
    UPDATE asiento SET glosa = 'Alterada' WHERE id = 'cccccccc-0001-0001-0001-000000000001';
    RAISE EXCEPTION 'FALLO PRUEBA 4: permitió modificar asiento confirmado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%inmutable%' THEN RAISE; END IF;
  END;

  BEGIN
    DELETE FROM asiento WHERE id = 'cccccccc-0001-0001-0001-000000000001';
    RAISE EXCEPTION 'FALLO PRUEBA 4: permitió eliminar asiento confirmado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%Prohibido eliminar%' THEN RAISE; END IF;
  END;

  BEGIN
    DELETE FROM asiento_linea WHERE asiento_id = 'cccccccc-0001-0001-0001-000000000001';
    RAISE EXCEPTION 'FALLO PRUEBA 4: permitió eliminar línea de asiento confirmado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%modificar ni eliminar líneas%' THEN RAISE; END IF;
  END;
END;
$$;

-- ============================================================================
-- PRUEBA 5: Partida doble — asiento descuadrado falla al confirmar
-- ============================================================================
DO $$
BEGIN
  BEGIN
    INSERT INTO asiento (
      id, empresa_id, periodo_id, numero_correlativo, tipo, fecha_contable, glosa,
      estado, creado_por, confirmado_por, confirmado_en
    ) VALUES (
      'cccccccc-0001-0001-0001-000000000002',
      '11111111-1111-1111-1111-111111111111',
      'bbbbbbbb-0001-0001-0001-000000000001',
      2, 'diario', '2026-01-16', 'Asiento descuadrado',
      'borrador', 'usr_contador', NULL, NULL
    );

    INSERT INTO asiento_linea (empresa_id, asiento_id, linea_numero, cuenta_id, debe_original, debe_funcional)
    VALUES ('11111111-1111-1111-1111-111111111111', 'cccccccc-0001-0001-0001-000000000002', 1, 'aaaaaaaa-0001-0001-0001-000000000001', 500.00, 500.00);

    INSERT INTO asiento_linea (empresa_id, asiento_id, linea_numero, cuenta_id, haber_original, haber_funcional)
    VALUES ('11111111-1111-1111-1111-111111111111', 'cccccccc-0001-0001-0001-000000000002', 2, 'aaaaaaaa-0001-0001-0001-000000000002', 499.99, 499.99);

    UPDATE asiento
       SET estado = 'confirmado', confirmado_por = 'usr_contador', confirmado_en = now()
     WHERE id = 'cccccccc-0001-0001-0001-000000000002';

    SET CONSTRAINTS trg_asiento_verificar_balance IMMEDIATE;
    RAISE EXCEPTION 'FALLO PRUEBA 5: permitió confirmar asiento descuadrado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%Asiento descuadrado%' THEN RAISE; END IF;
  END;
END;
$$;

-- ============================================================================
-- PRUEBA 6: Período cerrado rechaza confirmación de asiento
-- ============================================================================
DO $$
BEGIN
  BEGIN
    INSERT INTO asiento (
      id, empresa_id, periodo_id, numero_correlativo, tipo, fecha_contable, glosa,
      estado, creado_por, confirmado_por, confirmado_en
    ) VALUES (
      'cccccccc-0001-0001-0001-000000000003',
      '11111111-1111-1111-1111-111111111111',
      'bbbbbbbb-0001-0001-0001-000000000002',
      1, 'diario', '2026-02-10', 'Intento en período cerrado',
      'confirmado', 'usr_contador', 'usr_contador', now()
    );
    RAISE EXCEPTION 'FALLO PRUEBA 6: permitió confirmar en período cerrado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%período contable cerrado%' THEN RAISE; END IF;
  END;
END;
$$;

-- ============================================================================
-- PRUEBA 7: Idempotencia — rechaza duplicar registro de Gobernanza_Contable
-- ============================================================================
DO $$
BEGIN
  BEGIN
    INSERT INTO asiento (
      empresa_id, periodo_id, numero_correlativo, tipo, fecha_contable, glosa,
      estado, origen_sistema, origen_registro_id, creado_por
    ) VALUES (
      '11111111-1111-1111-1111-111111111111',
      'bbbbbbbb-0001-0001-0001-000000000001',
      99, 'ingreso', '2026-01-15', 'Duplicado R-0001',
      'borrador', 'gobernanza_contable', 'R-0001', 'usr_contador'
    );
    RAISE EXCEPTION 'FALLO PRUEBA 7: permitió duplicar origen_registro_id';
  EXCEPTION WHEN unique_violation THEN
    NULL; -- Esperado
  END;
END;
$$;

-- ============================================================================
-- PRUEBA 8: Contraasiento de reversión enlaza y marca original como revertido
-- ============================================================================
BEGIN;
  INSERT INTO asiento (
    id, empresa_id, periodo_id, numero_correlativo, tipo, fecha_contable, glosa,
    estado, creado_por
  ) VALUES (
    'cccccccc-0001-0001-0001-000000000004',
    '11111111-1111-1111-1111-111111111111',
    'bbbbbbbb-0001-0001-0001-000000000001',
    3, 'reversion', '2026-01-20', 'Reversión de asiento #1',
    'borrador', 'usr_contador'
  );

  INSERT INTO asiento_linea (empresa_id, asiento_id, linea_numero, cuenta_id, haber_original, haber_funcional)
  VALUES ('11111111-1111-1111-1111-111111111111', 'cccccccc-0001-0001-0001-000000000004', 1, 'aaaaaaaa-0001-0001-0001-000000000001', 1000.00, 1000.00);

  INSERT INTO asiento_linea (empresa_id, asiento_id, linea_numero, cuenta_id, debe_original, debe_funcional)
  VALUES ('11111111-1111-1111-1111-111111111111', 'cccccccc-0001-0001-0001-000000000004', 2, 'aaaaaaaa-0001-0001-0001-000000000002', 1000.00, 1000.00);

  UPDATE asiento
     SET estado = 'confirmado', confirmado_por = 'usr_contador', confirmado_en = now()
   WHERE id = 'cccccccc-0001-0001-0001-000000000004';

  UPDATE asiento
     SET estado = 'revertido', asiento_reversion_id = 'cccccccc-0001-0001-0001-000000000004'
   WHERE id = 'cccccccc-0001-0001-0001-000000000001';
COMMIT;

-- ============================================================================
-- PRUEBA 9: Integridad del árbol del Plan de Cuentas Bolivia y clonado por empresa
-- ============================================================================
DO $$
DECLARE
  v_huerfanas integer;
  v_total_bo  integer;
  v_clonadas  integer;
  v_en_emp_b  integer;
  v_sin_padre integer;
BEGIN
  -- Verificar que ninguna cuenta de plantilla_cuenta BO tenga codigo_padre inexistente
  SELECT count(*) INTO v_huerfanas
    FROM plantilla_cuenta hija
    LEFT JOIN plantilla_cuenta padre
      ON padre.pais = hija.pais
     AND padre.codigo = hija.codigo_padre
   WHERE hija.pais = 'BO'
     AND hija.codigo_padre IS NOT NULL
     AND (padre.id IS NULL OR padre.nivel <> hija.nivel - 1);

  IF v_huerfanas > 0 THEN
    RAISE EXCEPTION 'FALLO PRUEBA 9: hay % cuentas en plantilla_cuenta BO con padre inexistente o nivel inconsistente', v_huerfanas;
  END IF;

  SELECT count(*) INTO v_total_bo FROM plantilla_cuenta WHERE pais = 'BO';
  IF v_total_bo < 150 THEN
    RAISE EXCEPTION 'FALLO PRUEBA 9: plantilla Bolivia incompleta (tiene % cuentas)', v_total_bo;
  END IF;

  -- Clonar el Plan de Cuentas completo para Empresa B respetando RLS
  PERFORM set_config('app.empresa_id', '22222222-2222-2222-2222-222222222222', false);
  SELECT clonar_plan_cuentas_empresa('22222222-2222-2222-2222-222222222222', 'BO') INTO v_clonadas;

  IF v_clonadas <> v_total_bo THEN
    RAISE EXCEPTION 'FALLO PRUEBA 9: se esperaban % cuentas clonadas y se insertaron %', v_total_bo, v_clonadas;
  END IF;

  -- Verificar idempotencia del clonado (segunda ejecución inserta 0)
  SELECT clonar_plan_cuentas_empresa('22222222-2222-2222-2222-222222222222', 'BO') INTO v_clonadas;
  IF v_clonadas <> 0 THEN
    RAISE EXCEPTION 'FALLO PRUEBA 9: clonar_plan_cuentas_empresa no fue idempotente (%)', v_clonadas;
  END IF;

  -- Verificar que todas las cuentas de nivel > 1 tienen padre_id enlazado
  SELECT count(*) INTO v_en_emp_b FROM plan_cuentas;
  SELECT count(*) INTO v_sin_padre FROM plan_cuentas WHERE nivel > 1 AND padre_id IS NULL;

  IF v_en_emp_b <> v_total_bo OR v_sin_padre > 0 THEN
    RAISE EXCEPTION 'FALLO PRUEBA 9: Empresa B tiene % cuentas (% sin padre_id)', v_en_emp_b, v_sin_padre;
  END IF;
END;
$$;

RESET ROLE;
SELECT 'OK: Todas las pruebas de RLS, Plan de Cuentas e invariantes contables pasaron correctamente' AS resultado;
