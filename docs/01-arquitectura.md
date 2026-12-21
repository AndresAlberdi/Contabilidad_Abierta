# 01 — Arquitectura de Contabilidad Abierta

## 1. Propósito y principios

**Contabilidad Abierta** es un sistema contable modular, abierto (Apache-2.0) y multiempresa (_multi-tenant_), diseñado para:

1. Complementar a `Gobernanza_Contable` cerrando el ciclo desde el respaldo de gobernanza (`registro_unificado`) hasta el Libro Mayor, Libros Legales y Estados Financieros.
2. Operar también de manera autónoma para comercios y empresas pequeñas y medianas en Bolivia.
3. Mantener operación _Always Free_ durante el piloto y costos mínimos controlados al escalar a empresas grandes.
4. Cumplir estándares internacionales (NIIF para PYMES / Plenas, ISO 21378:2019) y normativa boliviana (CTNAC, SIN/SIAT, Código de Comercio).

## 2. Arquitectura híbrida modular

Se adopta un **núcleo contable propio** sobre la misma pila tecnológica de `Gobernanza_Contable` (PostgreSQL 16 + Node.js 24 / TypeScript / Fastify + React / Vite), complementado con **componentes OSS de licencia permisiva** (MIT / Apache-2.0 / BSD):

- **Aritmética financiera exacta:** `NUMERIC(18,4)` en PostgreSQL y `decimal.js` en TypeScript.
- **Exportación oficial:** `ExcelJS` (XLSX y CSV SIAT RCV) y `Typst` o `PDFKit` (estados financieros y libros legales en PDF).
- **Conciliación bancaria:** `papaparse` y parsers OSS de `OFX`/`MT940` con perfiles para bancos bolivianos.
- **Contrato e interoperabilidad:** OpenAPI 3.1 (`openapi-typescript`) y exportación alineada a ISO 21378:2019.

### Estructura del monorepositorio

```text
Contabilidad_Abierta/
├── api/openapi.yaml                  # Contrato OpenAPI 3.1
├── db/
│   ├── migrations/                   # Migraciones SQL inmutables
│   ├── semillas/                     # Plan de cuentas base Bolivia y parámetros
│   └── pruebas/                      # Pruebas RLS e invariantes contables
├── packages/
│   ├── contrato/                     # Tipos generados desde openapi.yaml
│   ├── nucleo-contable/              # Motor puro sin E/S (partida doble, saldos, cierres)
│   ├── paquete-bo/                   # Normativa Bolivia (CTNAC, SIN/SIAT, UFV, DS 24051)
│   ├── conector-gobernanza/          # Ingesta idempotente desde Gobernanza_Contable
│   └── reportes/                     # EEFF, Libros Legales y exportadores
├── apps/
│   ├── api/                          # Fastify en Cloud Run (scale-to-zero)
│   └── web/                          # React + Vite + TanStack Query
└── docs/                             # Documentación de arquitectura y normativa
```

## 3. Integración con `Gobernanza_Contable`

```mermaid
flowchart LR
  subgraph GC["Gobernanza Contable (Pre-Ledger)"]
    FL["Flujos y Matriz de Autoridad"] --> BIT["Bitácora SHA-256"]
    BIT --> RU["registro_unificado + registro_linea"]
  end

  subgraph CA["Contabilidad Abierta (Ledger)"]
    ING["POST /v1/integracion/gobernanza/lotes"] --> DI["Libro Diario (asiento + asiento_linea)"]
    MAN["Asientos Manuales / Ajustes"] --> DI
    DI --> MY["Libro Mayor y Saldos"]
    MY --> EEFF["EEFF (NIIF / CTNAC)"]
    MY --> RCV["Libros Fiscales (RCV / IVA / IT / IUE)"]
  end

  RU -- "lote JSON / CSV ISO 21378 con huella_cierre" --> ING
  ING -. "acuse de contabilización (id asiento)" .-> RU
```

### Reglas de la frontera entre ambos sistemas

1. `Gobernanza_Contable` propone el asiento (`registro_linea`), pero **`Contabilidad_Abierta` es la única fuente de verdad del plan de cuentas, períodos cerrados y saldos contables**.
2. La ingesta es **estrictamente idempotente** mediante `(empresa_id, origen_sistema, origen_registro_id)`. Reenviar un registro ya contabilizado devuelve el asiento existente sin duplicarlo.
3. El contador puede mapear o reasignar cuentas sugeridas antes de confirmar el asiento; sin embargo, `origen_registro_id`, `origen_instancia_id` y `origen_huella_cierre` permanecen inmutables para auditoría.

## 4. Estrategia _Always Free_ y escalamiento

| Capa              | Desarrollo local                               | Piloto _Always Free_ (nube)                                                                                         | Escalamiento (empresa mediana/grande)                                       |
| ----------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Base de datos     | PostgreSQL 16 en Docker (`docker-compose.yml`) | PostgreSQL 16 gestionado gratuito (Neon Free o Supabase Free, aislado de la VM `e2-micro` de `Gobernanza_Contable`) | Cloud SQL PostgreSQL con PITR y réplicas de lectura (sin cambios de código) |
| API               | Node.js 24 + Fastify local                     | Cloud Run (escala a cero, dentro de 2M req/mes gratis)                                                              | Cloud Run con instancias mínimas + Redis si hay alta concurrencia           |
| Cliente web       | Vite dev server                                | Firebase Hosting (plan Spark) o Cloud Storage                                                                       | CDN + dominio propio                                                        |
| Identidad         | Token local de prueba                          | Identity Platform compartido (hasta 50.000 MAU gratis)                                                              | Identity Platform con SAML/OIDC corporativo si se requiere                  |
| CI/CD y Seguridad | `./security-local.sh` + `psql`                 | GitHub Actions (repositorio público Apache-2.0, Modo A gratuito con CodeQL + escáneres OSS)                         | Mismo pipeline con ambientes `staging` y `production`                       |
