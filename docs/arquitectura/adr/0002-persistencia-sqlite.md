---
adr: 0002
titulo: Persistencia con SQLite en WAL
owner: arquitecto
estado: reemplazado por ADR-0007
actualizado: 2026-11-12
---

# ADR 0002: Persistencia con SQLite en WAL (REEMPLAZADO por ADR-0007)

> **Nota**: este ADR queda reemplazado por [ADR-0007](0007-persistencia-mariadb.md). El usuario descarto SQLite el 2026-11-12 por malas experiencias y opto por MySQL/MariaDB. Se conserva el documento por trazabilidad; el contenido original se mantiene a continuacion.

## Contexto

F-001 dimensiona 20 usuarios y 10.000 tareas por usuario (~200.000 filas), en un unico host de red local. Se necesita persistencia fiable, migraciones y minimo mantenimiento operativo.

## Decision

Usar SQLite en modo WAL como base de datos unica, accedida desde el proceso Fastify mediante better-sqlite3, con migraciones versionadas (drizzle-kit).

## Consecuencias

### Positivas

- Cero infraestructura: un unico archivo, backup copiando el archivo.
- WAL permite lecturas y escrituras concurrentes suficientes para el volumen previsto.
- Menos piezas que mantener (frente a PostgreSQL/MySQL).

### Negativas

- No escala horizontalmente ni admite multiples procesos de escritura concurrentes a gran escala.
- Si en el futuro se necesitara alta disponibilidad, habria migracion.

## Alternativas consideradas

- PostgreSQL/MySQL: descartados por anadir un proceso y mantenimiento sin beneficio a este volumen.
- SQLite sin WAL: descartado por bloqueo de escritura.

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
