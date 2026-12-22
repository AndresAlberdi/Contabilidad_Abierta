# Imagen de la API (@ca/api) para Cloud Run (Always Free, escala a cero).
# Contexto de construcción: raíz del repositorio.
# Base fijada por digest SHA-256 conforme a SeguridadGeneral.

# --- Etapa 1: construcción ----------------------------------------------------
FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS construir
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm --filter "@ca/api..." build
RUN pnpm --filter @ca/api deploy --prod --legacy /prod/api

# --- Etapa 2: ejecución -------------------------------------------------------
FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS ejecucion
ENV NODE_ENV=production
WORKDIR /app
# Eliminar herramientas de empaquetado innecesarias en runtime y aplicar parches de Debian
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  && apt-get update \
  && apt-get -y --no-install-recommends upgrade \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*
COPY --from=construir /prod/api/ ./
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/salud').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
