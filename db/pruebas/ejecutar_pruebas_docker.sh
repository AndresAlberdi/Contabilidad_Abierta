#!/usr/bin/env bash
set -euo pipefail

CONTENEDOR="ca-pg-prueba-$$"
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

limpiar() {
  docker rm -f "$CONTENEDOR" >/dev/null 2>&1 || true
}
trap limpiar EXIT

echo "==> Iniciando PostgreSQL 16 desechable ($CONTENEDOR)..."
docker run -d --rm \
  --name "$CONTENEDOR" \
  -e POSTGRES_DB=contabilidad_prueba \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=prueba_local_efimera \
  postgres:16-alpine >/dev/null

echo "==> Esperando disponibilidad de PostgreSQL..."
for _ in $(seq 1 30); do
  if docker exec "$CONTENEDOR" pg_isready -U postgres -d contabilidad_prueba >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

docker exec "$CONTENEDOR" pg_isready -U postgres -d contabilidad_prueba >/dev/null

echo "==> Aplicando migración 0001_esquema_base.sql..."
docker exec -i "$CONTENEDOR" psql -v ON_ERROR_STOP=1 -U postgres -d contabilidad_prueba \
  < "$RAIZ/db/migrations/0001_esquema_base.sql"

echo "==> Aplicando semilla 0001_plan_cuentas_bolivia.sql..."
docker exec -i "$CONTENEDOR" psql -v ON_ERROR_STOP=1 -U postgres -d contabilidad_prueba \
  < "$RAIZ/db/semillas/0001_plan_cuentas_bolivia.sql"

echo "==> Ejecutando pruebas de RLS e invariantes contables..."
docker exec -i "$CONTENEDOR" psql -v ON_ERROR_STOP=1 -U postgres -d contabilidad_prueba \
  < "$RAIZ/db/pruebas/verificar_invariantes.sql"
