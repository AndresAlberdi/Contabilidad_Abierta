# 04 — Hoja de Ruta

## Fase 0 — Diseño y cimientos (Actual)

- [x] Análisis de factibilidad, comparativa OSS y definición de arquitectura híbrida _Always Free_.
- [x] Inicialización del repositorio Apache-2.0 (`Contabilidad_Abierta`).
- [x] Documentación base (`docs/01` a `docs/04`) y `CLAUDE.md`.
- [x] Esquema inicial PostgreSQL 16 (`db/migrations/0001_esquema_base.sql`) con RLS e invariantes contables.
- [x] Plantilla base de Plan de Cuentas para Bolivia (`db/semillas/0001_plan_cuentas_bolivia.sql`).
- [x] Suite de pruebas SQL (`db/pruebas/verificar_invariantes.sql`) y contrato inicial `api/openapi.yaml`.
- [ ] Aplicar `SeguridadGeneral` (`bootstrap-repo.sh` Modo A, workflows CI con `compuerta-pr` y `prueba-invariantes`).
- [ ] Primer push a `https://github.com/AndresAlberdi/Contabilidad_Abierta.git` y verificación en verde en GitHub Actions.

**Criterio de salida:** `verificar_invariantes.sql` en verde sobre PostgreSQL 16 limpio y pipeline CI bloqueando PRs sin pasar calidad, seguridad estática ni pruebas de invariantes.

## Fase 1 — Núcleo Contable MVP + Conector `Gobernanza_Contable`

- `packages/contrato`: generación automática de tipos desde `api/openapi.yaml`.
- `packages/nucleo-contable`: motor puro sin E/S (validación de partida doble, aritmética `decimal.js`, generación de contraasientos, cálculo de saldos y mayores).
- `packages/conector-gobernanza`: ingesta idempotente de `registro_unificado` + `registro_linea` (API JSON y CSV ISO 21378), conservación de `origen_huella_cierre` y mapeo configurable de cuentas.
- `apps/api`: Fastify + `pg.Pool` + `enTransaccionDeEmpresa` (RLS), autenticación Identity Platform, rutas `/v1` de plan de cuentas, períodos, asientos, reversión, ingesta de gobernanza y reportes base (Diario, Mayor, Sumas y Saldos, Balance General, Estado de Resultados).
- `apps/web`: interfaz contable inicial (React + Vite + TanStack Query).
- Despliegue piloto _Always Free_ (Cloud Run + Neon/Supabase Free + Firebase Hosting).

**Criterio de salida:** Una empresa piloto en Bolivia puede registrar asientos manuales, importar lotes desde `Gobernanza_Contable` con trazabilidad verificable hasta `huella_cierre`, cerrar un período mensual y emitir Balance General y Estado de Resultados cuadrados al centavo.

## Fase 2 — Fiscal Bolivia y Multimoneda

- `packages/paquete-bo`: reglas IVA/IT/IUE/retenciones con fecha de vigencia (incl. preparación para Ley 1733).
- Libros auxiliares **RCV (Registro de Compras y Ventas)** con exportación compatible con **SIAT**.
- Liquidación mensual asistida de IVA e IT (y compensación IUE/IT).
- Multimoneda completa (NIC 21 / NC 6): registro en `USD`/`BOB`, tipo de cambio oficial y asiento automático de diferencias de cambio al cierre.
- Exportación PDF y XLSX profesional (`ExcelJS` + `Typst`/`PDFKit`).

## Fase 3 — Contabilidad Profesional Avanzada

- Estado de Flujos de Efectivo (NIC 7), Estado de Evolución del Patrimonio y Notas estructuradas a los EEFF.
- Motor **UFV / AITB (NC 3)** parametrizable por gestión.
- Conciliación bancaria con importadores CSV/OFX para bancos bolivianos (BNB, Mercantil, BCP, Bisa, Unión).
- Centros de costo y reportes analíticos por unidad de negocio/proyecto.
- Módulo de activos fijos y depreciación (anexo DS 24051).

## Fase 4 — Escalamiento Corporativo

- Inventarios valorados (CPP / PEPS, NIC 2).
- Presupuestos vs. ejecutado.
- Consolidación multiempresa (grupos empresariales y eliminaciones intercompañía).
- Exportación completa **ISO 21378:2019** para auditoría externa y conectores hacia ERPs externos.
- Migración transparente de base de datos a Cloud SQL con alta disponibilidad para producción comercial.
