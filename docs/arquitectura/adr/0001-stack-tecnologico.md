---
adr: 0001
titulo: Stack tecnologico (TypeScript full-stack)
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0001: Stack tecnologico (TypeScript full-stack)

## Contexto

F-001 es la primera feature. El stack estaba pendiente de decision. Requisitos: cliente-servidor web con API REST, responsive movil primero, despliegue en red local sin internet, un unico mantenedor, ~20 usuarios, 10.000 tareas por usuario, seguridad de contrasenas y sesiones, y coste de mantenimiento bajo.

El usuario fijo el 2026-11-12: TypeScript en todo el stack, frontend Angular (no React) y base de datos MySQL/MariaDB (no SQLite). El resto de capas (backend, ORM) se resuelven en ADR-0008 y ADR-0009; la base de datos en ADR-0007.

## Decision

Adoptar un stack TypeScript full-stack:

- Lenguaje: TypeScript en todo el stack.
- Backend: Node.js LTS + Fastify 5 (ver ADR-0008).
- Base de datos: MariaDB 11.4 LTS (ver ADR-0007).
- ORM/migraciones: Prisma ORM + Prisma Migrate (ver ADR-0009).
- Hash de contrasenas: argon2id (`argon2` 0.44.x).
- Frontend: Angular 22 (CLI 22) + TypeScript, servido por el mismo proceso Fastify (`@fastify/static`).
- PWA: `@angular/pwa` (manifest; service worker diferido, ver ADR-0005).
- Logs: pino (integrado en Fastify).

Alternativas consideradas: Python/FastAPI + React (dos lenguajes), Next.js (SSR que no aporta y despliegue mas complejo) y React (descartado por el usuario). Se descartan a favor de un solo lenguaje, Angular por decision del usuario y menor superficie operativa.

## Consecuencias

### Positivas

- Un solo lenguaje y ecosistema para un mantenedor.
- Angular da estructura para una SPA que crecera (F-002/F-003) con build y validacion gestionados por el CLI.
- Validacion por JSON Schema alineada con el contrato OpenAPI (API first).
- Sesiones revocables y argon2id nativos en Node, sin servicios extra.

### Negativas

- MariaDB anade una pieza operativa (proceso/container) frente a SQLite (decision del usuario).
- Node + argon2 requiere compilacion nativa en el despliegue (alternativa `@node-rs/argon2`).

## Alternativas consideradas

- Python (FastAPI) + React: valido, pero duplica el tooling.
- Next.js: SSR innecesario y acopla el contrato REST al framework.
- React + Vite: descartado por decision del usuario a favor de Angular.

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
- ADR-0007 (persistencia), ADR-0008 (backend), ADR-0009 (ORM)
