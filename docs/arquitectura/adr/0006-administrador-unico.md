---
adr: 0006
titulo: Administrador unico provisionado en bootstrap
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0006: Administrador unico provisionado en bootstrap

## Contexto

P-08/S-24: existe un unico administrador separado, designado en la configuracion inicial, no por registro. Puede desbloquear cuentas y restablecer contrasenas con temporal; no ve tareas.

## Decision

- El administrador se crea en la **inicializacion del sistema** (bootstrap) a partir de variables de entorno `ADMIN_EMAIL` y `ADMIN_PASSWORD`; si no hay contrasena, se genera una temporal que se imprime una sola vez en la salida del bootstrap.
- El registro publico fuerza `is_admin = false`.
- La unicidad del administrador se garantiza a nivel de base de datos. En SQLite se usaba un indice unico parcial (`WHERE is_admin = 1`); al pasar a MariaDB (ADR-0007), que **no admite indices parciales**, se usa una columna generada `admin_slot TINYINT GENERATED ALWAYS AS (IF(is_admin = 1, 1, NULL)) STORED` con `UNIQUE(admin_slot)`: los `NULL` no colisionan entre si y `1` solo puede aparecer una vez, de modo que solo existe un administrador. La columna se anade en la migracion inicial mediante SQL.
- El administrador esta sujeto a las mismas reglas de bloqueo (S-33) y no accede a tareas (P-08).

## Consecuencias

### Positivas

- No hay via de registro que escale privilegios.
- Un solo administrador, de confianza, sin vista de tareas.

### Negativas

- Si el administrador olvida su contrasena, el restablecimiento es manual en el servidor (R-02, aceptado por el usuario).

## Alternativas consideradas

- Marcar un usuario como admin tras el registro: descartado (via de escalado).
- Varios administradores: descartado por requisito de "un unico administrador".

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
