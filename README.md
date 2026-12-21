# Contabilidad Abierta

Sistema contable modular, abierto (Apache-2.0), multiempresa y _Always Free_, diseñado como complemento contable de [`Gobernanza_Contable`](https://github.com/aab1-website/Gobernanza_Contable).

Orientado inicialmente a comercios y empresas pequeñas y medianas en **Bolivia**, conforme a **NIIF para PYMES / NIIF Plenas**, **Normas de Contabilidad del CTNAC**, **ISO 21378:2019** y obligaciones tributarias del **SIN / SIAT**, con arquitectura preparada para escalar a empresas grandes y múltiples jurisdicciones.

## Relación con `Gobernanza_Contable`

- **`Gobernanza_Contable`** cubre la gobernanza previa al libro mayor (_pre-ledger_): flujos, matriz de autoridad, segregación de funciones, bitácora encadenada SHA-256 y generación de `registro_unificado` + `registro_linea`.
- **`Contabilidad_Abierta`** cubre el libro mayor y el ciclo contable completo: plan de cuentas jerárquico, libro diario inmutable de partida doble, períodos y cierres, multimoneda, impuestos Bolivia, libros legales y estados financieros.
- Cada asiento originado en `Gobernanza_Contable` conserva de forma inmutable `origen_registro_id`, `origen_instancia_id` y `origen_huella_cierre`, garantizando trazabilidad completa de auditoría. Además, el sistema puede operar de manera autónoma para asientos manuales y ajustes contables.

## Estado

**Fase 0 — Diseño y cimientos.** Están definidos:

| Ruta                                        | Contenido                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `docs/01-arquitectura.md`                   | Arquitectura híbrida modular, integración con `Gobernanza_Contable` y estrategia _Always Free_       |
| `docs/02-modelo-contable-y-datos.md`        | Modelo relacional PostgreSQL 16, RLS multiempresa e invariantes contables                            |
| `docs/03-normativa-bolivia-y-niif.md`       | Cobertura NIIF, CTNAC (NC 1/3/6/11), SIN/SIAT, DS 24051 y parámetros con vigencia                    |
| `docs/04-hoja-de-ruta.md`                   | Fases 0 a 4, criterios de salida y camino de escalamiento                                            |
| `docs/05-plan-de-cuentas-bolivia.md`        | Estructura del Plan de Cuentas Profesional Bolivia (NIIF/CTNAC/DS 24051) y reglas de personalización |
| `db/migrations/0001_esquema_base.sql`       | Esquema PostgreSQL 16 con `FORCE ROW LEVEL SECURITY`, partida doble e inmutabilidad en BD            |
| `db/semillas/0001_plan_cuentas_bolivia.sql` | Plantilla base de Plan de Cuentas para Bolivia (codificación decimal NIIF/CTNAC)                     |
| `db/pruebas/verificar_invariantes.sql`      | Pruebas automatizadas de aislamiento RLS, partida doble, inmutabilidad y cierre de período           |
| `api/openapi.yaml`                          | Contrato inicial OpenAPI 3.1 (núcleo contable + ingesta de `registro_unificado`)                     |
| `CLAUDE.md`                                 | Contexto estable, decisiones y reglas de trabajo para Claude Code y agentes                          |

## Pila tecnológica (Híbrida Modular _Always Free_)

- **Base de datos:** PostgreSQL 16 con seguridad a nivel de fila (`FORCE ROW LEVEL SECURITY`) e invariantes contables en BD. Piloto en Docker local y Neon/Supabase Free en la nube.
- **Backend / API:** Monorepositorio `pnpm` en Node.js 24, TypeScript y Fastify (despliegue _scale-to-zero_ en Cloud Run).
- **Frontend:** React, Vite y TanStack Query (Firebase Hosting / Cloud Storage gratuito).
- **Componentes OSS permisivos:** `decimal.js`, `ExcelJS`, `Typst`/`PDFKit`, `papaparse`, `openapi-typescript`.
- **Seguridad y CI/CD:** Estándar DevSecOps de `SeguridadGeneral` (licencia Apache-2.0, Modo A público).

## Licencia

Distribuido bajo licencia **Apache 2.0**. Ver [`LICENSE`](LICENSE).
