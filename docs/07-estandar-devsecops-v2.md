# 07 — Estándar de Calidad DevSecOps v2 (`SeguridadGeneral`)

Este documento resume la adopción del estándar **DevSecOps v2** (`SeguridadGeneral`, versión 2.17) en **Contabilidad Abierta** (repositorio público Apache-2.0, **Modo A**).

## 1. Matriz de cumplimiento por principio rector

| Principio (`01-politica-cicd-devsecops.md`) | Implementación en `Contabilidad_Abierta`                                                                                                                                                                                                                                                  | Estado |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **§3.1 Shift-left (3 capas)**               | Local (`./security-local.sh`, `.pre-commit-config.yaml`) + CI en PR (`ci-solo-ci.yml`, `codeql.yml`) + revisión de dependencias (`dependency-review-action`). Mismas reglas `.github/{gitleaks.toml,semgrep.yml,trivy.yaml}`.                                                             | Activo |
| **§3.2 Mínimo privilegio**                  | `permissions: contents: read` por defecto; rol de BD `ca_api` (`NOSUPERUSER`, `NOBYPASSRLS`); Cloud Run privado por IAM (`--no-allow-unauthenticated`); RBAC de 4 roles (`administrador`, `contador`, `auxiliar`, `auditor`) por empresa.                                                 | Activo |
| **§3.3 Inmutabilidad de artefactos**        | Todas las GitHub Actions fijadas por SHA completo con comentario `# vX`; imagen Docker base fijada por digest SHA-256 (`node:24-bookworm-slim@sha256:...`); asientos contables inmutables en PostgreSQL.                                                                                  | Activo |
| **§3.4 Todo como código**                   | Manifiesto `.devsecops.yml` validado por esquema, `Dockerfile`, `firebase.json`, migraciones SQL inmutables `db/migrations/` y políticas RLS versionadas en git.                                                                                                                          | Activo |
| **§3.5 Paridad entre modos + CodeQL**       | Modo A público con **CodeQL** (`security-extended`, `.github/workflows/codeql.yml`) + **Semgrep CE**, **Gitleaks**, **Trivy**, **Checkov**, **OSV-Scanner** y **`pnpm audit`**.                                                                                                           | Activo |
| **§3.6 Cero credenciales estáticas**        | Secretos de BD solo en GCP Secret Manager (`ca-neon-pgpassword`), nunca en código ni en `.env` versionado; `pnpm-workspace.yaml` con `minimumReleaseAge: 10080`, `trustPolicy: no-downgrade` y `blockExoticSubdeps: true`.                                                                | Activo |
| **§3.7 Identidad y control de acceso**      | Identity Platform / Firebase Auth propio (`contabilidad-abierta`) con alta solo por invitación (`disabledUserSignup: true`), contraseñas ≥ 12 caracteres (`ENFORCE`), protección anti-enumeración y verificador RS256 reutilizado de `Gobernanza_Contable` (`apps/api/src/identidad.ts`). | Activo |

## 2. Compuerta de calidad obligatoria (`compuerta-pr`)

Todo Pull Request hacia `main` exige:

1. `preparar`: validación de `.devsecops.yml` contra `.github/devsecops.schema.json`.
2. `calidad`: ESLint (`no-explicit-any: error`), Prettier, `tsc --noEmit` y Vitest con cobertura mínima **≥ 70%** en líneas, sentencias, funciones y ramas.
3. `seguridad-estatica`: Gitleaks, Semgrep CE, Trivy, Checkov, OSV-Scanner y `pnpm audit` con bloqueo en **CRITICAL** y **HIGH** (`excepciones: []`).
4. `CodeQL` + `revision-dependencias`: análisis inter-archivo `security-extended` y bloqueo ante dependencias vulnerables `high`/`critical`.
5. `compuerta-pr`: agrega los checks en un único contexto estable exigido por el ruleset de `main`.

## 3. Roles y permisos RBAC por empresa

| Acción / Módulo                                            | `administrador` | `contador` | `auxiliar` | `auditor` |
| ---------------------------------------------------------- | :-------------: | :--------: | :--------: | :-------: |
| Consultar Plan de Cuentas, Diario, Mayor y EEFF            |       Sí        |     Sí     |     Sí     |    Sí     |
| ABM Plan de Cuentas (Alta, Edición, Baja/Desactivación)    |       Sí        |     Sí     |     No     |    No     |
| Crear asientos en borrador                                 |       Sí        |     Sí     |     Sí     |    No     |
| Confirmar asientos, revertir y cerrar períodos             |       Sí        |     Sí     |     No     |    No     |
| Ingerir lotes de `Gobernanza_Contable`                     |       Sí        |     Sí     |     No     |    No     |
| Liquidación Fiscal Bolivia, RCV SIAT, NC 3 y Activos Fijos |       Sí        |     Sí     |  Consulta  | Consulta  |
| Gestionar usuarios y roles de la empresa                   |       Sí        |     No     |     No     |    No     |
