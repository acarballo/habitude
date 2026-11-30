---
adr: 0007
titulo: Persistencia con MariaDB 11.4 LTS
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0007: Persistencia con MariaDB 11.4 LTS

## Contexto

F-001 dimensiona 20 usuarios y 10.000 tareas por usuario (~200.000 filas), en un unico host de red local. El usuario descarto SQLite (ADR-0002) el 2026-11-12 por malas experiencias y pidio elegir entre MySQL 8 y MariaDB, con recomendacion justificada por: compatibilidad con el ORM elegido (Prisma, ADR-0009), disponibilidad en Windows y en Docker, y mantenimiento.

## Decision

Usar **MariaDB 11.4 LTS** como base de datos unica, accedida desde Fastify mediante Prisma (`mysql` provider) con migraciones versionadas (`prisma migrate`). Se despliega como proceso/container separado del proceso de aplicacion.

Criterios de la eleccion frente a MySQL 8.4 LTS:

- **Licencia y gobernanza**: MariaDB es GPL con gobernanza comunitaria y sin dependencia de Oracle; menor friccion de licenciamiento para un proyecto local de un mantenedor.
- **Compatibilidad con Prisma**: equivalente. Prisma soporta MariaDB y MySQL con el mismo provider `mysql`; ademas existe el driver `@prisma/adapter-mariadb` (compatible con cualquier MySQL). No hay penalizacion de ORM por elegir MariaDB.
- **Windows y Docker**: ambos con instalador MSI oficial y con imagen oficial de Docker (`mariadb`). Sin diferencia operativa.
- **Mantenimiento**: MariaDB 11.4 es una version LTS con horizonte de soporte largo; evita la ambiguedad de versiones de MySQL (8.0 en fin de soporte en 2026, 8.4 LTS, 9.x innovation).
- MariaDB es drop-in compatible con MySQL, de modo que cambiar a MySQL 8.4 LTS en el futuro no exige reescribir esquema ni consultas.

## Consecuencias

### Positivas

- Base de datos relacional madura y mantenible para un host de red local, con copias de seguridad y administracion estandar.
- Sin la restriccion de un solo archivo ni bloqueos de SQLite; concurrencia robusta a este volumen.
- Una sola cadena de migraciones declarativas con Prisma Migrate.

### Negativas

- Anade una pieza operativa (proceso/container, credenciales, backup) que SQLite no requeria; aceptado por decision del usuario.
- MySQL/MariaDB **no soporta indices parciales**: la unicidad del administrador (ADR-0006) pasa a una columna generada + `UNIQUE`.

## Alternativas consideradas

- MySQL 8.4 LTS: alternativa valida y equivalente; se descarta como primera opcion solo por licenciamiento/gobernanza y horizonte LTS.
- SQLite (ADR-0002): descartado por decision del usuario.
- PostgreSQL: descartado por no estar entre las opciones del usuario y por mantener el ecosistema MySQL/MariaDB pedido.

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
- Reemplaza: ADR-0002
- ORM: ADR-0009
