# Contabilidad Abierta

Sistema contable modular, abierto (Apache-2.0), multiempresa y _Always Free_, complementario a `Gobernanza_Contable`. Jurisdicción inicial: Bolivia (NIIF para PYMES / NIIF Plenas, CTNAC, SIN/SIAT, ISO 21378:2019).

Consume `registro_unificado` y `registro_linea` desde `Gobernanza_Contable` preservando `origen_huella_cierre` para trazabilidad de auditoría, y opera también de forma autónoma para asientos manuales, ajustes, cierres y reportes financieros.

- Repositorio: https://github.com/AndresAlberdi/Contabilidad_Abierta.git (Apache-2.0)
- Estándar DevSecOps: `/home/andres-alberdi/SeguridadGeneral` (v2.x, Modo A en repositorio público)

## Dónde está cada cosa

| Ruta                                   | Contenido                                                                           |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `docs/01-arquitectura.md`              | Arquitectura híbrida modular, integración y estrategia _Always Free_                |
| `docs/02-modelo-contable-y-datos.md`   | Modelo de datos, aislamiento RLS e invariantes contables en PostgreSQL 16           |
| `docs/03-normativa-bolivia-y-niif.md`  | Normas NIIF, CTNAC, SIN/SIAT, DS 24051 y parámetros tributarios por confirmar       |
| `docs/04-hoja-de-ruta.md`              | Fases 0 a 4 y criterios de salida                                                   |
| `db/migrations/`                       | Migraciones SQL numeradas, solo hacia adelante; nunca editar una migración aplicada |
| `db/semillas/`                         | Plan de cuentas base Bolivia y parámetros globales de referencia                    |
| `db/pruebas/verificar_invariantes.sql` | Comprobaciones de RLS, partida doble, inmutabilidad, período cerrado e idempotencia |
| `api/openapi.yaml`                     | Contrato OpenAPI 3.1 de la API                                                      |
| `docker-compose.yml`                   | PostgreSQL 16 local para desarrollo y pruebas de invariantes                        |

## Decisiones de arquitectura

1. **Enfoque híbrido modular:** núcleo contable propio en PostgreSQL 16 + TypeScript/Fastify + React, complementado con librerías OSS de licencia permisiva (MIT/Apache/BSD). No se adopta ERP monolítico pesado por incompatibilidad con _Always Free_ en GCP y divergencia de pila frente a `Gobernanza_Contable`.
2. **Base de datos aislada en piloto:** PostgreSQL 16 local (Docker) para desarrollo y base gratuita gestionada independiente (Neon/Supabase Free) en staging/piloto, sin compartir la RAM de la VM `e2-micro` de `Gobernanza_Contable`.
3. **Aislamiento multiempresa en BD:** toda tabla con datos de empresa lleva `empresa_id`, política de aislamiento y `FORCE ROW LEVEL SECURITY`. La API fija `app.empresa_id` y `app.usuario_id` por transacción y ejecuta `DISCARD ALL` al devolver la conexión.
4. **Invariantes contables en BD:**
   - Partida doble estricta (`SUM(debe_funcional) = SUM(haber_funcional)`) impuesta por disparador diferido al confirmar el asiento.
   - Inmutabilidad estricta: un asiento `confirmado` o `revertido` no admite `UPDATE` ni `DELETE`; toda corrección se realiza por contraasiento enlazado (`asiento_reversion_id`).
   - Bloqueo de períodos cerrados: no se permite confirmar asientos en un período con estado `cerrado`.
   - Aritmética exacta: `NUMERIC(18, 4)` en PostgreSQL y `decimal.js` en TypeScript; prohibido usar `float`/`number` para importes monetarios.
5. **Integración con `Gobernanza_Contable` desde Fase 1:** ingesta idempotente de `registro_unificado` + `registro_linea` con clave única `(empresa_id, origen_sistema, origen_registro_id)` y conservación inmutable de `origen_instancia_id` y `origen_huella_cierre`.
6. **Parámetros normativos con fecha de vigencia:** alícuotas, umbrales, UFV y régimen de IVA (incluida la futura entrada en vigor de la Ley 1733) se parametrizan por fecha de vigencia. Todo parámetro sin validación formal de un contador público autorizado boliviano se marca `verificado = false`.

## Reglas de trabajo

- Idioma: español latinoamericano formal, sin voseo, en documentación, mensajes de commit, interfaz e identificadores del dominio (`empresa_id`, `asiento_linea`, `periodo_contable`), por coherencia con `Gobernanza_Contable`.
- Nunca crear recursos facturables en la nube ni salir del nivel _Always Free_ sin aprobación explícita de Andrés.
- Todo cambio de esquema debe mantener en verde `db/pruebas/verificar_invariantes.sql`.
- Toda tabla nueva con datos de empresa debe incluir `empresa_id`, política RLS y `FORCE ROW LEVEL SECURITY`.
- Nunca confirmar secretos (`.env`, llaves, JSON de service accounts, tokens) ni desactivar controles de seguridad.
- Commits siguiendo Conventional Commits (`feat`, `fix`, `docs`, `refactor`, `test`, `build`, `ci`, `chore`, `security`, `revert`) con descripción en español.
- Aplicar el estándar DevSecOps de `/home/andres-alberdi/SeguridadGeneral` (acciones fijadas por SHA, `compuerta-pr`, `./security-local.sh` sin CRITICAL/HIGH).
- No modificar archivos en `/home/andres-alberdi/Gobernanza_Contable` ni otros proyectos sin instrucción explícita.
- Antes de inicializar infraestructura en la nube o cambiar arquitectura, presentar el plan y esperar aprobación.
