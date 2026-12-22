# 06 — Despliegue Piloto _Always Free_ (0 USD/mes)

Esta guía documenta la arquitectura de despliegue _Always Free_ para el piloto de **Contabilidad Abierta**, manteniendo aislamiento respecto a la VM `e2-micro` de `Gobernanza_Contable` y cumplimiento con el estándar `SeguridadGeneral`.

## 1. Mapa de servicios _Always Free_

| Capa                         | Servicio recomendado                                                           | Límite gratuito permanente                                                     | Costo estimado piloto            |
| ---------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------------- |
| **Base de datos**            | **Neon Free** (PostgreSQL 16) o **Supabase Free**                              | 500–512 MB almacenamiento, SSL obligatorio, sin tarjeta de crédito             | **0,00 USD/mes**                 |
| **API (`apps/api`)**         | **Google Cloud Run** (`us-east1`, `min-instances=0`, `max-instances=2`)        | 2 millones de solicitudes/mes, 180.000 vCPU-s, 360.000 GB-s                    | **0,00 USD/mes** (escala a cero) |
| **Cliente web (`apps/web`)** | **Firebase Hosting (Plan Spark)** o **GitHub Pages** (repo público Apache-2.0) | 10 GB almacenamiento / 360 MB/día (Spark) o ilimitado razonable (GitHub Pages) | **0,00 USD/mes**                 |
| **Identidad**                | **Identity Platform** (compartido con `Gobernanza_Contable`)                   | Hasta 50.000 usuarios activos/mes (correo/contraseña y Google)                 | **0,00 USD/mes**                 |

---

## 2. Paso 1 — Inicializar PostgreSQL 16 en Neon / Supabase Free

1. Crear un proyecto PostgreSQL 16 en [Neon](https://neon.tech) o [Supabase](https://supabase.com) en región `us-east` (cercana a `us-east1` de GCP).
2. Aplicar esquema base y semilla del Plan de Cuentas Profesional Bolivia (219 cuentas):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0001_esquema_base.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/semillas/0001_plan_cuentas_bolivia.sql
```

3. Crear el rol restringido `ca_api` (sin `SUPERUSER`, sin `BYPASSRLS`) para que `FORCE ROW LEVEL SECURITY` proteja siempre el aislamiento multiempresa:

```sql
CREATE ROLE ca_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '...';
GRANT USAGE ON SCHEMA public TO ca_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ca_api;
```

---

## 3. Paso 2 — Construir y probar la imagen de la API en local

```bash
docker build -t contabilidad-abierta-api:prueba .
docker run --rm -p 8080:8080 \
  -e APP_ENV=local \
  -e IDP_PROYECTO=gobernanza-contable \
  -e PGSSLMODE=disable \
  contabilidad-abierta-api:prueba
curl -fsS http://127.0.0.1:8080/salud
```

## 4. Paso 3 — Desplegar API en Cloud Run (`us-east1`, escala a cero)

```bash
gcloud run deploy contabilidad-abierta-api \
  --project "<GCP_PROJECT_ID>" \
  --region us-east1 \
  --source . \
  --min-instances 0 \
  --max-instances 2 \
  --memory 256Mi \
  --cpu 1 \
  --no-allow-unauthenticated \
  --set-env-vars "APP_ENV=staging,IDP_PROYECTO=gobernanza-contable,PGSSLMODE=require"
```

_(Las variables `PGHOST`, `PGDATABASE`, `PGUSER` y `PGPASSWORD` se cargan como secretos en Secret Manager o variables privadas del servicio, nunca en código ni en git.)_

## 5. Paso 4 — Desplegar Cliente Web (`apps/web`)

### Opción A: Firebase Hosting (Plan Spark, 0 USD)

```bash
pnpm --filter @ca/web build
npx -y firebase-tools@latest deploy --only hosting --project "<FIREBASE_PROJECT_ID>" --non-interactive
```

### Opción B: GitHub Pages (0 USD estrictos, sin cuenta de facturación)

Al ser repositorio público Apache-2.0, `apps/web/dist` puede publicarse directamente en GitHub Pages (`https://andresalberdi.github.io/Contabilidad_Abierta/`).
