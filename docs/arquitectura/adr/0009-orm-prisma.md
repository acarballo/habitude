---
adr: 0009
titulo: ORM con Prisma (MySQL/MariaDB)
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0009: ORM con Prisma (MySQL/MariaDB)

## Contexto

Se necesita un ORM/migraciones compatible con MariaDB (ADR-0007) y TypeScript. Opciones: Drizzle, Prisma, Kysely, TypeORM. Criterios: compatibilidad MySQL/MariaDB, migraciones integradas, type-safety y madurez.

## Decision

Usar **Prisma ORM 6 + Prisma Migrate**.

- **Compatibilidad**: Prisma soporta MySQL y MariaDB con el provider `mysql` (y el driver `@prisma/adapter-mariadb` como opcion). Un unico schema cubre ambos motores.
- **Migraciones**: `prisma migrate` genera migraciones SQL declarativas y versionadas a partir del esquema; permite editar SQL manualmente (`--create-only`) para casos como la columna generada del administrador (ADR-0006).
- **Type-safety**: cliente tipado generado a partir del esquema; alineado con TypeScript en todo el stack.

## Consecuencias

### Positivas

- Esquema declarativo + migraciones versionadas sin herramientas extra.
- Tipado completo del cliente y de las consultas.
- Soporte oficial de primera clase para MariaDB/MySQL.

### Negativas

- El query engine (o el driver adapter) anade una dependencia mas pesada que un query builder puro.
- El esquema se expresa en DSL propio de Prisma (no en SQL), con curva de aprendizaje menor pero real.

## Alternativas consideradas

- **Drizzle**: alternativa valida (SQL-like, ligera, `drizzle-kit`); se descarta como primera opcion por ecosistema mas joven y migraciones menos "gestionadas" que Prisma Migrate.
- **Kysely**: descartado por carecer de migraciones y definicion de esquema integradas (mas trabajo manual).
- **TypeORM**: descartado por basarse en decoradores y metadata, con tipado menos estricto y mantenimiento irregular.

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
- Persistencia: ADR-0007
