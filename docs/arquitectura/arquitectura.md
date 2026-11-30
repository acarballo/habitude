---
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# Arquitectura

## Estado

Stack propuesto en F-001 con las decisiones del usuario (2026-11-12) incorporadas: TypeScript en todo el stack, Angular, MariaDB (no SQLite), Node.js LTS + Fastify y Prisma. Pendiente de aprobacion explicita del usuario en Gate 2. El contrato REST de F-001 esta definido en `docs/api/openapi.yaml`.

## Vision global

Aplicacion web cliente-servidor de un solo proceso de aplicacion desplegada en red local:

- Backend: Node.js LTS + Fastify 5, sirviendo la API REST bajo `/api` y los estaticos del frontend (SPA de Angular) desde el mismo origen.
- Base de datos: MariaDB 11.4 LTS (proceso/container separado), migraciones con Prisma Migrate.
- Autenticacion: argon2id para contrasenas; sesiones opacas revocables en servidor (cookie HttpOnly, hash SHA-256 del token).
- Frontend: Angular 22 + TypeScript, movil primero (360 px), accesible WCAG 2.2 AA.
- PWA: manifest basico; service worker/instalabilidad diferidos (contexto seguro no disponible en HTTP de red local).

## Restricciones conocidas

- Aplicacion web cliente-servidor.
- API REST como contrato entre cliente y servidor (API first).
- Uso solo en red local, sin exposicion a internet.
- Un unico proceso de aplicacion (la base de datos MariaDB es la unica dependencia externa, por decision del usuario).
- Documentacion y contratos versionados en el repositorio.

## Decisiones registradas

- ADR-0001: Stack TypeScript full-stack (Angular + Fastify + MariaDB + Prisma).
- ADR-0002: Persistencia con SQLite en WAL (reemplazado por ADR-0007).
- ADR-0003: Autenticacion argon2id + sesiones opacas revocables.
- ADR-0004: Concurrencia de ultima escritura con aviso de refresco por version.
- ADR-0005: PWA instalable diferida por contexto seguro.
- ADR-0006: Administrador unico provisionado en bootstrap (unicidad por columna generada en MariaDB).
- ADR-0007: Persistencia con MariaDB 11.4 LTS.
- ADR-0008: Backend Node.js LTS + Fastify.
- ADR-0009: ORM Prisma (MySQL/MariaDB).

## Decisiones pendientes

- Aprobacion del usuario del diseno en Gate 2.
- Contexto seguro (HTTPS/dominio local) si se quiere PWA instalable en el futuro.
- Habilitar el Angular CLI MCP (`npx -y @angular/cli mcp`) en `opencode.json` como propuesta a presentar al usuario.

## Referencias

- ADRs: `docs/arquitectura/adr/`.
- Contrato REST: `docs/api/openapi.yaml`.
- Diseno F-001: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`.
