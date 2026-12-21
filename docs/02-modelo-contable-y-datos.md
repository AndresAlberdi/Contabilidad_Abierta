# 02 — Modelo Contable y de Datos

El esquema ejecutable vive en [`db/migrations/0001_esquema_base.sql`](../db/migrations/0001_esquema_base.sql). Este documento explica su estructura, aislamiento multiempresa e invariantes contables.

## 1. Grupos de tablas

| Grupo               | Ámbito               | Tablas                                                                                 | Propósito                                                                                     |
| ------------------- | -------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Catálogo global     | Plataforma           | `parametro_def`, `parametro_pais`, `plantilla_cuenta`, `ufv_indice`                    | Normativa por país con fecha de vigencia, plantilla de plan de cuentas y serie oficial de UFV |
| Tenencia            | Plataforma / Empresa | `empresa`, `membresia`                                                                 | Aislamiento multiempresa y membresía de usuarios (compatible con Identity Platform)           |
| Estructura contable | Empresa (RLS)        | `plan_cuentas`, `centro_costo`, `periodo_contable`, `tipo_cambio`, `parametro_empresa` | Cuentas jerárquicas, dimensiones analíticas, gestión y períodos mensuales, tipos de cambio    |
| Libro Diario        | Empresa (RLS)        | `asiento`, `asiento_linea`, `lote_gobernanza`                                          | Registro inmutable de partida doble y trazabilidad hacia `Gobernanza_Contable`                |

## 2. Aislamiento multiempresa (RLS)

Toda tabla con datos de empresa incluye:

- Columna obligatoria `empresa_id UUID NOT NULL REFERENCES empresa(id)`.
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY`.
- Política que exige `empresa_id = app_empresa_actual()`, donde `app_empresa_actual()` lee `current_setting('app.empresa_id', true)::uuid`.
- Si la transacción no fija `app.empresa_id`, la política deniega por defecto (devuelve 0 filas y rechaza inserciones).

## 3. Invariantes contables impuestos en PostgreSQL

La integridad contable **no depende solo del código de la aplicación**; la impone la base de datos:

1. **Partida doble estricta (`asiento_verificar_balance`):**
   - Un disparador de restricción diferido (`CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED`) valida, al confirmar un asiento (`estado = 'confirmado'`), que:
     - Tenga al menos 2 líneas.
     - `SUM(debe_funcional) = SUM(haber_funcional)` y ambos sean `> 0`.
     - Todas las cuentas usadas sean imputables (`imputable = true`) y estén activas.
2. **Inmutabilidad de asientos confirmados (`asiento_proteger_inmutabilidad` y `asiento_linea_proteger_inmutabilidad`):**
   - Una vez que un asiento pasa a `confirmado` (o `revertido`), la base de datos **prohíbe `DELETE`** y **prohíbe modificar** sus datos contables o sus líneas.
   - El único cambio permitido en la cabecera de un asiento `confirmado` es marcarlo como `revertido` cuando se enlaza a un contraasiento confirmado (`asiento_reversion_id`).
3. **Bloqueo de períodos cerrados (`asiento_verificar_periodo`):**
   - Ningún asiento puede confirmarse en un `periodo_contable` con estado `cerrado`, ni con una `fecha_contable` fuera del rango `[fecha_inicio, fecha_fin]` del período.
4. **Precisión monetaria:**
   - Todos los montos se almacenan como `NUMERIC(18, 4)` (hasta 99 billones con 4 decimales para tipos de cambio y redondeo intermedio sin pérdida).
   - Cada línea restringe `CHECK ((debe_funcional > 0 AND haber_funcional = 0) OR (haber_funcional > 0 AND debe_funcional = 0))`.
5. **Idempotencia e integridad de origen (`Gobernanza_Contable`):**
   - Índice único parcial `UNIQUE (empresa_id, origen_sistema, origen_registro_id) WHERE origen_registro_id IS NOT NULL`.
   - `origen_huella_cierre` almacena la huella SHA-256 de 64 caracteres hexadecimales generada por la bitácora de `Gobernanza_Contable`.

## 4. Plan de cuentas jerárquico y reportes

Cada cuenta en `plan_cuentas` declara:

- `codigo` (ej. `1.1.1.01`), `nombre`, `padre_id` y `nivel`.
- `naturaleza`: `activo`, `pasivo`, `patrimonio`, `ingreso`, `costo`, `gasto`, `orden_deudora`, `orden_acreedora`.
- `saldo_normal`: `deudor` o `acreedor`.
- `imputable`: `false` para rubros/grupos acumuladores, `true` para cuentas de movimiento.
- `clasificacion_eeff`: etiqueta estable (ej. `activo_corriente_disponibilidades`, `pasivo_corriente_tributario`, `ingresos_operativos`) para que la empresa personalice su plan de cuentas sin romper Balance General, Estado de Resultados ni Flujo de Efectivo.
