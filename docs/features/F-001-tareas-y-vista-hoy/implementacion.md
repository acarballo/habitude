---
feature_id: F-001
owner: programador
estado: implementado
actualizado: 2026-11-30
---

# Implementacion: Tareas puntuales y vista Hoy

## Slice 1 — Fundacion del monorepo, API minima y conexion a base de datos

Estado: **implementado y verificado** (lint, typecheck, tests y build en verde en los dos paquetes).

Alcance cubierto:

- Monorepo con npm workspaces y dos paquetes TypeScript: `backend` (Fastify 5 + Prisma 6) y `frontend` (Angular 22).
- Carga y validacion de configuracion de entorno al arranque, con fallo claro (sin secretos en el mensaje).
- `GET /api/health` (liveness) conforme al contrato OpenAPI.
- Prisma con provider `mysql`, esquema inicial sin modelos de dominio y comprobacion de conectividad (`npm run db:check`).
- `.env.example` con todas las variables documentadas y valores de ejemplo no secretos.
- Tests de configuracion y del endpoint de salud.

Fuera de alcance en este slice (sin implementar): modelos `users`/`sessions`/`tasks`, auth, tareas, vista Hoy, UI funcional, PWA, Dockerfile, bootstrap del administrador y migraciones Prisma.

## Slice 2 — Modelo de datos, bootstrap del administrador y autenticacion

Estado: **implementado y verificado** (lint, typecheck, 47 tests y build en verde; migracion aplicada en la base de datos local).

Alcance cubierto:

- Modelos Prisma `User` (`users`) y `Session` (`sessions`) segun `diseno.md`, con email unico normalizado a minusculas y `admin_slot` generado + `UNIQUE` para garantizar un solo administrador (ADR-0006).
- Migracion inicial `20261114000000_init_users_sessions` compatible con MySQL 5.7 y MariaDB 11.4 (SQL comun, sin indices parciales).
- Bootstrap idempotente del administrador desde `ADMIN_EMAIL`/`ADMIN_PASSWORD`; si falta la contrasena se genera una temporal, se imprime una unica vez en stdout y la cuenta queda `must_change_password`.
- Endpoints `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` conforme a `openapi.yaml`.
- Sesiones opacas: token de 256 bits, solo SHA-256 en base de datos, cookie `HttpOnly` + `SameSite=Lax` (sin `Secure` por HTTP en red local), sin caducidad en servidor.
- Bloqueo por cuenta: 5 fallos consecutivos, 15 minutos, con reloj inyectable; cuenta solo si la cuenta existe; mensaje generico sin tiempo restante; se aplica tambien al administrador.
- Guarda `requireTaskAccess` preparada para rechazar (403 `PASSWORD_CHANGE_REQUIRED`) los futuros endpoints de tareas/Hoy mientras haya contrasena temporal pendiente.

Fuera de alcance (no implementado en este slice): tareas, vista Hoy, `change-password` (Slice 5), administracion (Slice 6), UI funcional, helmet/rate-limit (Slice 7).

### Estructura anadida

```
backend/
  prisma/
    schema.prisma                         modelos User y Session
    migrations/
      migration_lock.toml                 provider mysql
      20261114000000_init_users_sessions/
        migration.sql                     tablas + columna generada + UNIQUE admin
  src/
    auth/
      clock.ts                            Clock inyectable (systemClock)
      password.ts                         argon2id (m=19456, t=2, p=1) + temporal
      tokens.ts                           token de sesion, SHA-256 y UUID
      ports.ts                            UserRepository / SessionRepository
      prisma-repositories.ts              implementacion Prisma
      service.ts                          registro, login, bloqueo, sesion
      validation.ts                       normalizacion y validacion de dominio
      guard.ts                            guarda de sesion + guarda de tareas
    bootstrap/admin.ts                    provision del administrador unico
    http/
      errors.ts                           AppError y errores del contrato
      error-handler.ts                    envoltorio { code, message, fieldErrors }
    routes/auth.ts                        rutas /auth/*
  test/
    auth-register.test.ts                 registro y validaciones
    auth-login.test.ts                    login, bloqueo y desbloqueo
    auth-session.test.ts                  me, logout, sesion invalida, temporal
    bootstrap.test.ts                     idempotencia, temporal y concurrencia
    migration.test.ts                     contenido de la migracion y del esquema
    password.test.ts                      argon2id real
    support/in-memory.ts                  repositorios y reloj de prueba
```

### Modelo de datos y migracion

- `users`: `id` CHAR(36) PK, `email` VARCHAR(255) UNIQUE, `password_hash` VARCHAR(255), `must_change_password`, `is_admin`, `failed_attempts`, `locked_until` DATETIME(3), `created_at`/`updated_at` DATETIME(3).
- `sessions`: `token_hash` CHAR(64) PK, `user_id` FK con indice y borrado en cascada, `created_at`/`last_used_at` DATETIME(3).
- La migracion se genero con `prisma migrate diff` y se edito a mano para anadir:
  `admin_slot TINYINT GENERATED ALWAYS AS (IF(is_admin = 1, 1, NULL)) STORED` + `UNIQUE(admin_slot)`.
  Como `NULL` no colisiona y `1` solo puede existir una vez, la base de datos garantiza el administrador unico (ADR-0006).
- **Drift de Prisma**: para que `prisma migrate` no proponga borrar la columna generada, el esquema la declara como
  `adminSlot Unsupported("TINYINT")? @unique @map("admin_slot")`. Prisma Client no expone el campo (nunca se escribe desde la aplicacion) y
  `prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ...` devuelve una migracion vacia.
- **Como se genero la migracion**: con `prisma migrate diff --from-empty --to-schema-datamodel` y edicion manual del SQL (columna generada,
  que Prisma no puede expresar), aplicada con `prisma migrate deploy`. No se uso `prisma migrate dev` porque requiere crear una base
  "shadow" (privilegios de `CREATE DATABASE`) y marcaria la columna como drift. Para los proximos slices habra que confirmar que el usuario
  de base de datos puede crear esa base shadow o seguir usando `migrate diff` + `deploy`.

### Autenticacion y seguridad

- **Registro**: normaliza el email (trim + minusculas) antes de validar el formato, fuerza `is_admin = false` y abre sesion (201).
- **Login**: respuesta generica `401 INVALID_CREDENTIALS` para email inexistente o contrasena incorrecta; en el caso inexistente se ejecuta una verificacion argon2 ficticia para igualar tiempos y no se guarda estado (CL-21).
- **Bloqueo**: los fallos se cuentan solo si la cuenta existe. La quinta falla consecutiva responde `423 ACCOUNT_LOCKED` (se informa al usuario, CA-11) y deja `locked_until = now + 15 min` con el contador a cero. Con el bloqueo activo se rechaza incluso la contrasena correcta, sin revelar el tiempo. Al expirar, el estado se limpia de forma perezosa en el siguiente intento.
- **Sesion**: token opaco de 256 bits (`crypto.randomBytes(32)` en base64url); en base de datos solo el SHA-256. Cookie persistente `HttpOnly`, `SameSite=Lax`, `Path=/`, sin `Secure` (HTTP en red local). `last_used_at` se actualiza en cada peticion autenticada.
- **Contrasena temporal**: `must_change_password` se devuelve en `/me`; la guarda `requireTaskAccess` rechaza operaciones de tareas con `403 PASSWORD_CHANGE_REQUIRED`. `/auth/me` queda accesible para que el cliente muestre el estado.
- **Errores**: envoltorio unico `{ code, message, fieldErrors? }`; los errores de JSON Schema se traducen a `400 VALIDATION_ERROR` con el campo afectado.

### Bootstrap del administrador

`ensureAdministrator` es idempotente y seguro ante dos arranques concurrentes:

| Situacion | Resultado |
| --- | --- |
| Ya existe un administrador | `already-provisioned` (no crea ni modifica nada) |
| `ADMIN_PASSWORD` informada | crea el administrador con esa contrasena (`must_change_password = false`) |
| `ADMIN_PASSWORD` ausente | crea una temporal (16 caracteres base64url), `must_change_password = true` y la devuelve para imprimirla una sola vez |
| `ADMIN_EMAIL` ocupado por una cuenta normal | `email-conflict` (no se promociona en silencio; requiere intervencion del operador) |

La contrasena temporal se escribe solo con `process.stdout.write` en el arranque; nunca se pasa al logger estructurado ni se guarda en disco.

### Proxy de desarrollo del frontend

- `frontend/proxy.conf.json` apunta ahora a `http://localhost:3010`, el puerto de la API definido en el `.env` del usuario (`PORT=3010`).
- `.env.example` se actualiza a `PORT="3010"` con nota para mantener sincronizados proxy y API.
- El contrato `docs/api/openapi.yaml` sigue declarando `http://localhost:3000/api` en `servers`; no se modifica (documentacion del arquitecto). Queda reportado como inconsistencia a resolver por el arquitecto.

### Verificacion ejecutada (Slice 2)

Comandos desde la raiz salvo donde se indica.

| Comando | Resultado exacto |
| --- | --- |
| `npm install @fastify/cookie --workspace backend` | exit 0. `added 6 packages, and audited 492 packages` tras instalar tambien `argon2` (12 avisos de auditoria: 9 moderate, 3 high, ver deuda tecnica) |
| `npm install argon2 --workspace backend` | exit 0. Compilacion nativa correcta en Windows; `@fastify/cookie` 11.1.5 y `argon2` 0.45.2 |
| `npm run db:check` | exit 0. `Conexion a la base de datos OK (localhost:3306/habitude).` |
| `prisma migrate deploy` (backend) | exit 0. `Applying migration 20261114000000_init_users_sessions` / `All migrations have been successfully applied.` |
| `npm run db:migrate` (raiz) | exit 0. `No pending migrations to apply.` |
| `prisma migrate status` (backend) | exit 0. `1 migration found` / `Database schema is up to date!` |
| `prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ...` | `-- This is an empty migration.` (sin drift por la columna generada) |
| Prueba SQL de unicidad con rollback | Segundo administrador rechazado por la base de datos (`P2010`, `ER_DUP_ENTRY`); 0 usuarios persistidos tras el rollback. `admin_slot` = `tinyint(4) STORED GENERATED`; indices `users_admin_slot_key` y `users_email_key` unicos |
| Smoke de punta a punta con Prisma real (usuario desechable, borrado al final) | `register 201`, `me 200`, `logout 204`, `me tras logout 401`, `login 200`, credenciales malas `401`; 1 usuario de prueba eliminado |
| `npm run lint` (raiz) | exit 0. Backend sin salida. Frontend `All files pass linting.` |
| `npm run typecheck` (raiz) | exit 0. Backend y frontend sin salida |
| `npm test` (raiz) | exit 0. Backend `tests 47 / suites 10 / pass 47 / fail 0 / cancelled 0 / duration_ms 533.43`. Frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run build` (raiz) | exit 0. Backend `tsc -p tsconfig.build.json`. Frontend `Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |

La migracion quedo **aplicada** en la base local (`MySQL 5.7.44`, base `habitude`). No se ejecuto el arranque completo de la API, por tanto **el administrador aun no esta provisionado**: se creara en el siguiente `npm run dev` (si `ADMIN_PASSWORD` esta vacia, la temporal se mostrara una sola vez en esa consola). Se evito aprovisionarlo desde la sesion del agente para no volcar una credencial temporal en la conversacion.

No se ha leido ni escrito `.env`: los comandos que lo necesitan lo cargan con `node --env-file-if-exists` y solo imprimen host/puerto/base.

## Slice 3 — Tareas puntuales (CRUD, completado y pendientes)

Estado: **implementado y verificado** (lint, typecheck, 79 tests de backend + 2 de frontend y build en verde; migracion de tareas aplicada en la base local; repositorio Prisma verificado contra la base real).

Alcance cubierto:

- Modelo Prisma `Task` (`tasks`) segun `diseno.md`: `id` CHAR(36), `user_id` FK con borrado en cascada, `title` VARCHAR(120), `due_date` DATE nullable, `weight` TINYINT 1..5 (default 3), `completed_at` DATETIME(3) nullable en UTC, `version` INT (base 1), `created_at`/`updated_at`.
- Migracion `20261114020000_add_tasks` generada con `prisma migrate diff` (SQL identico al que emite Prisma) y aplicada con `prisma migrate deploy`.
- Endpoints del contrato: `GET /api/tasks`, `POST /api/tasks`, `GET /api/tasks/{id}`, `PATCH /api/tasks/{id}`, `POST /api/tasks/{id}/complete`, `DELETE /api/tasks/{id}`.
- Validaciones de titulo (obligatorio tras recortar espacios, 1..120 caracteres Unicode), peso entero 1..5 (3 por defecto) y fecha limite de calendario opcional.
- Listado de pendientes con orden P-16 (fecha ascendente y sin fecha al final), `sort=weight` y paginacion por cursor opaco.
- Completado idempotente, concurrencia de ultima escritura con incremento de `version` y aislamiento entre usuarios (404 indistinguible).
- Rechazo de campos extra con `400` en tareas **y** en auth (register/login).
- Guardas reales de tareas: `403 PASSWORD_CHANGE_REQUIRED` con temporal pendiente y `403 TASK_ACCESS_FORBIDDEN` para el administrador.

Fuera de alcance en este slice (no implementado): vista Hoy (`/today`, Slice 4), cambio de contrasena (Slice 5), administracion (Slice 6), UI de tareas y E2E (Slice 7).

### Archivos y modulos principales

```
backend/
  prisma/
    schema.prisma                       + model Task y relacion User.tasks
    migrations/20261114020000_add_tasks/migration.sql
  src/
    tasks/
      ports.ts                          TaskRecord, TaskRepository, resultados de escritura
      validation.ts                     titulo/peso/fecha de calendario (dominio)
      ordering.ts                       comparador P-16/S-02 y cursor opaco
      service.ts                        DefaultTaskService (reglas y 404/400)
      prisma-repositories.ts            implementacion Prisma (keyset por tramos)
    routes/tasks.ts                     rutas /api/tasks/*
    http/schemas.ts                      errorResponse compartido
    http/errors.ts                      + TASK_NOT_FOUND, TASK_COMPLETED, TASK_ACCESS_FORBIDDEN
    http/error-handler.ts               + nombre del campo en additionalProperties
    auth/guard.ts                       requireTaskAccess: temporal (403) y admin (403)
    app.ts                              ajv.customOptions.removeAdditional = false + rutas de tareas
    server.ts                           cableado del servicio de tareas con Prisma
  test/
    tasks-crud.test.ts                  27 tests de CRUD, completado, privacidad y guardas
    auth-extra-fields.test.ts           rechazo de propiedades extra en register/login
    support/in-memory-tasks.ts          repositorio de tareas en memoria + fixture
    migration.test.ts                   + 4 tests de la migracion y el modelo Task
```

### Decisiones tecnicas (dentro del diseno aprobado)

1. **Concurrencia de ultima escritura (ADR-0004)**: ninguna escritura se rechaza por version y no existe `409` ni `expectedVersion`. Cada `PATCH` y cada primer `complete` incrementan `version` con `version: { increment: 1 }` y devuelven la tarea resultante. El cliente compara versiones para su aviso de refresco.
2. **Completado idempotente (S-06)**: `complete` usa `updateMany` condicionado a `completed_at IS NULL`. La segunda llamada no modifica `completed_at` ni `version` y devuelve la tarea tal cual. Es atomico: dos peticiones simultaneas no fijan dos fechas distintas.
3. **Editar tarea completada (S-27, P-14)**: `PATCH` se aplica con `updateMany` condicionado a `completed_at IS NULL`; si no actualiza y la tarea existe, responde `400 TASK_COMPLETED` (respuesta `400` ya declarada en el contrato). No se anade ningun estado nuevo.
4. **Aislamiento entre usuarios (CA-09)**: todas las consultas filtran por `user_id`; tarea ajena e inexistente producen el mismo `404 TASK_NOT_FOUND` con el mismo mensaje.
5. **Orden P-16 sin `NULLS LAST`**: MySQL/MariaDB ordenan `NULL` primero en ascendente y Prisma no admite `nulls` con provider `mysql`. El repositorio consulta dos tramos (con fecha y sin fecha) y los mezcla con el comparador compartido (`tasks/ordering.ts`), que es tambien el que usa el repositorio en memoria de los tests. Se pide `offset + limit + 1` de cada tramo para saber si hay pagina siguiente.
6. **Cursor opaco**: base64url de `{ sort, offset }`. Un cursor manipulado o de otro orden responde `400 VALIDATION_ERROR` con `fieldErrors[].field = "cursor"` (mismo tratamiento que un `limit` fuera de rango, que Fastify ya valida con 400).
7. **Rechazo de campos extra (decision 2026-11-14)**: `Fastify({ ajv: { customOptions: { removeAdditional: false } } })` mas `additionalProperties: false` en `TaskInput`, `TaskPatch`, `Credentials` y los querystring. El `error-handler` ahora reporta el nombre de la propiedad extra (`additionalProperty`) en lugar de `body`. Los tests cubren tareas y auth.
8. **Titulo (S-23)**: el `preValidation` recorta el titulo antes de que Ajv aplique `minLength`/`maxLength`, de modo que los espacios laterales no cuentan; un titulo vacio tras recortar responde `400` con mensaje "El titulo es obligatorio.". La validacion de dominio (tambien usada por llamadas directas al servicio) cuenta puntos de codigo Unicode.
9. **Fecha limite (S-01)**: en el dominio es la cadena `YYYY-MM-DD`. En Prisma se escribe como `Date` a medianoche UTC y se lee con las partes UTC, verificado contra la base real (round-trip `2026-11-20`).
10. **Guardas cableadas en las rutas reales**: `preHandler: [requireSession, requireTaskAccess]` en las seis rutas. `requireTaskAccess` mantiene el rechazo por temporal pendiente (FP-13) y ademas rechaza al administrador (`403 TASK_ACCESS_FORBIDDEN`), segun las notas de autorizacion del diseno y CA-09/FE-15.
11. **Servicio y puertos**: mismo patron que `auth` (puertos + repositorio Prisma + repositorio en memoria en tests + reloj inyectable), para probar la logica sin base de datos.

### Modelo y migracion

- La migracion de tareas se obtuvo con `prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ... --script` y se guardo tal cual en `20261114020000_add_tasks/migration.sql`; despues se aplico con `prisma migrate deploy`.
- Tras aplicar, `prisma migrate diff` vuelve a devolver `-- This is an empty migration.` (sin drift) y `prisma migrate status` informa `Database schema is up to date!`.
- `User.tasks` con `onDelete: Cascade` y dos indices: `tasks_pending_due_weight_idx` y `tasks_pending_due_idx`.

### Verificacion ejecutada (Slice 3)

Comandos desde la raiz salvo donde se indica.

| Comando | Resultado exacto |
| --- | --- |
| `npm run prisma:generate --workspace backend` | exit 0. `Generated Prisma Client (v6.19.3) to .\..\node_modules\@prisma\client in 56ms` |
| `npx prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ... --script` (antes de migrar) | exit 0. Emite exactamente el `CREATE TABLE tasks` + FK guardado en la migracion |
| `npm run db:migrate` | exit 0. `Applying migration 20261114020000_add_tasks` / `All migrations have been successfully applied.` (sin credenciales en la salida) |
| `npx prisma migrate status --schema backend/prisma/schema.prisma` | exit 0. `2 migrations found` / `Database schema is up to date!` |
| `npx prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ... --script` (tras migrar) | `-- This is an empty migration.` (sin drift) |
| Smoke de punta a punta con Prisma real (usuarios desechables, borrados al final) | `dueDate="2026-11-20"`, orden `antes \| con fecha \| sin fecha`, `complete idempotente=true version=2`, `update dueDate="2026-12-24" version=2`, `cross-user 404/TASK_NOT_FOUND`, `edit-completed 400/TASK_COMPLETED`, `deleted 404/TASK_NOT_FOUND` |
| `npm run lint` | exit 0. Backend `eslint .` sin salida. Frontend `All files pass linting.` |
| `npm run typecheck` | exit 0. Backend y frontend sin salida |
| `npm test` | exit 0. Backend `tests 79 / suites 14 / pass 79 / fail 0 / duration_ms 1178.05`. Frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`. Frontend `Initial total 190.77 kB` (52.20 kB estimados) |

El script de smoke era temporal: se ejecuto contra la base local y se elimino despues (no queda codigo muerto). No se leyo ni se escribio `.env`; los comandos lo cargaron con `node --env-file-if-exists` o con el propio Prisma y la salida solo mostro host y nombre de la base.

### Limitaciones y deuda tecnica (Slice 3)

- **Pagina del repositorio Prisma**: el listado recupera `offset + limit + 1` filas de cada tramo (con y sin fecha). Para volumenes de 10.000 pendientes y `limit` 500 es aceptable, pero el coste crece con el `offset`; si hiciera falta, se sustituiria por keyset sobre `(due_date, created_at, id)`.
- **Coherencia entre tramos**: las dos consultas del listado no estan en una transaccion; con escrituras concurrentes la pagina puede mezclar instantes. Aceptado por la concurrencia de ultima escritura y la red local.
- **`sort=weight`**: el orden se resuelve igualmente en memoria tras los dos tramos; los empates usan fecha limite (sin fecha al final) y fecha de creacion, segun S-02.
- **Sin tests contra base real en la suite**: los tests usan el repositorio en memoria; la ruta Prisma se verifico con el smoke manual (como la migracion). Automatizarlo requiere una base de datos de test.
- **`TASK_ACCESS_FORBIDDEN`**: codigo de error nuevo para el 403 del administrador; el contrato declara `403 Forbidden` sin ejemplo de codigo, por lo que no se modifica `openapi.yaml`.
- **`cursor` invalido responde 400**: el contrato no declara 400 en `GET /tasks`; es el mismo comportamiento que Fastify aplica a cualquier query invalida (`limit` fuera de rango) y no introduce codigos de negocio nuevos.
- **Sin vista Hoy ni UI**: `/today` es el Slice 4; el frontend sigue siendo el shell sin pantallas de tareas.

## Correccion D-04 — mensajes de validacion de tareas (2026-11-14)

- **D-04 corregido** sin tocar el contrato ni el formato de error: `http/error-handler.ts` traduce los errores de JSON Schema del campo `weight` (`type`, `minimum`, `maximum`) al mensaje "El peso debe ser un numero entero entre 1 y 5." y aplica el mismo criterio a `dueDate` ("La fecha limite no es valida.") y `title` ("El titulo es obligatorio." si falta; "El titulo debe ser un texto de 1 a 120 caracteres." si no es texto). Los mensajes se comparten con `tasks/validation.ts` (`WEIGHT_RANGE_MESSAGE`, `DUE_DATE_INVALID_MESSAGE`, `TITLE_REQUIRED_MESSAGE`, `TITLE_NOT_TEXT_MESSAGE`) para que la validacion de dominio, el `preValidation` del titulo y la de esquema no divergan; la respuesta sigue siendo `400 VALIDATION_ERROR` con `fieldErrors[].field` correcto. Tests nuevos en `tasks-crud.test.ts` (POST y PATCH de peso, fecha limite invalida, titulo ausente/no textual). Verificacion: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm test` exit 0 (backend 82/82, frontend 2/2), `npm run build` exit 0.
- Nota: Ajv coacciona tipos (`coerceTypes: 'array'` por defecto en Fastify), asi que `weight: "3"` se acepta como `3`; es comportamiento previo a esta correccion. Un texto no numerico (`"alto"`) si se rechaza con el mensaje de rango.

## Slice 4 — Vista Hoy (`GET /today`, solo backend)

Estado: **implementado y verificado** (lint, typecheck, 97 tests de backend + 2 de frontend y build en verde; consulta Prisma verificada contra la base real). Sin interfaz de usuario: la pantalla Hoy y la navegacion quedan para el Slice 7.

Alcance cubierto:

- Endpoint `GET /api/today?date=YYYY-MM-DD` conforme a `docs/api/openapi.yaml` (`getToday` / `TodayView`), con guardas de sesion y de tareas.
- Regla de Hoy (diseno, "Reglas de la vista Hoy"): solo pendientes con `due_date <= date`; fuera las tareas sin fecha y las futuras (P-02, P-03); completadas excluidas.
- Seleccion del top-8 por peso en base de datos (`ORDER BY weight DESC, due_date ASC, created_at ASC LIMIT 8`) y `hasMore` con un `count` del conjunto (P-01, S-02, S-04).
- Presentacion: primero vencidas (`due_date < date`), despues de hoy (`due_date = date`); dentro de cada grupo, peso descendente con los desempates de S-02.
- Validacion de `date` obligatorio, con formato `date` en el schema y comprobacion de calendario real en el servicio (rechazo `400 VALIDATION_ERROR`, campo `date`).
- Aislamiento por `user_id` (CA-09) y mismas guardas: `403 PASSWORD_CHANGE_REQUIRED` con temporal pendiente y `403 TASK_ACCESS_FORBIDDEN` para el administrador.

### Archivos y modulos principales

```
backend/
  src/
    today/
      ordering.ts            TODAY_LIMIT=8, orden de seleccion y de presentacion
      validation.ts          validacion de calendario de `date` + mensaje compartido
      service.ts             DefaultTodayService (regla, hasMore y orden final)
    routes/today.ts          GET /api/today (querystring, guardas y response schema)
    tasks/view.ts            taskViewResponse + toTaskView (compartidos con tareas)
    tasks/ports.ts           + TaskRepository.listToday / TodayCandidates
    tasks/prisma-repositories.ts  + listToday (findMany acotado + count)
    routes/tasks.ts          usa el mapper compartido de tasks/view
    http/error-handler.ts    + mensaje del campo `date` (format/type)
    app.ts                   + registro de todayRoutes y opcion `today`
    server.ts                + DefaultTodayService cableado con el mismo repositorio
  test/
    support/in-memory-tasks.ts   + listToday en memoria + servicio today en el fixture
    today.test.ts                15 tests de regla, contrato y guardas
```

### Decisiones tecnicas (dentro del diseno aprobado)

1. **Consulta eficiente en base de datos**: `listToday` ejecuta un `findMany` acotado con `take = 8` y el orden de seleccion, mas un `count` del mismo `where` para `hasMore`. No se cargan todas las tareas del usuario; ambos van en `Promise.all`.
2. **Seleccion y presentacion separadas**: el repositorio devuelve las 8 de mayor peso en orden de seleccion y el servicio las reordena para presentarlas (vencidas primero). Asi el `LIMIT 8` se aplica en SQL con el criterio de P-01 y la agrupacion de presentacion queda en dominio, cubierta por tests.
3. **`hasMore` por total del conjunto**: `total > 8`; exactamente 8 devuelve `false` (S-04), 10 devuelven `true` y solo las 8 de mayor peso (CA-07).
4. **`date` obligatorio (S-17)**: el cliente manda el dia local. El schema exige `format: date`; el servicio revalida con `isValidCalendarDate` (calendario real, p. ej. `2026-02-30`) para cubrir llamadas directas y compartir mensaje con el handler.
5. **Mapper de tarea compartido**: `taskViewResponse` y `toTaskView` se extrajeron a `tasks/view.ts` para que tareas y Hoy serialicen identico (`components/schemas/Task`).
6. **Reutilizacion del repositorio de tareas**: `listToday` es un metodo mas de `TaskRepository`, con lo que la vista Hoy y el CRUD comparten semantica y el repositorio en memoria de tests se mantiene alineado con Prisma.

### Verificacion ejecutada (Slice 4)

Comandos desde la raiz salvo donde se indica.

| Comando | Resultado exacto |
| --- | --- |
| `node --env-file-if-exists=../.env --import tsx scripts/_smoke-today.ts` (temporal, backend) | exit 0. `smoke today: pesos=[5,4,3,5,4,4,3,3] fechas=[2026-01-05,2026-01-04,2026-01-03,2026-11-12,2026-11-12,2026-11-12,2026-11-12,2026-11-12] hasMore=true` (vencidas primero, top-8 por peso, sin datos sensibles; usuario desechable borrado al final y script eliminado) |
| `npm run lint` | exit 0. Backend `eslint .` sin salida. Frontend `All files pass linting.` |
| `npm run typecheck` | exit 0. Backend y frontend sin salida |
| `npm test` | exit 0. Backend `tests 97 / suites 15 / pass 97 / fail 0 / duration_ms 1153.81`. Frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`. Frontend `Initial total 190.77 kB` (52.20 kB estimados) |

No se leyo ni se escribio `.env`: el smoke cargo el archivo con `node --env-file-if-exists` y solo imprimio pesos, fechas y `hasMore`. No hay migracion nueva (el modelo `Task` del Slice 3 ya cubre Hoy con sus indices) ni se ejecuto `prisma migrate`.

### Limitaciones y deuda tecnica (Slice 4)

- **Contrato sin `400` en `/today`**: el `openapi.yaml` declara solo `200/401/403` para `getToday`; la ausencia o un formato invalido de `date` producen `400 VALIDATION_ERROR` (comportamiento estandar de Fastify y del envoltorio de errores, igual que el `cursor` invalido de `/tasks`). No se modifica el contrato; queda reportado al arquitecto por si quiere declarar el `400`.
- **`hasMore` sin conteo exacto expuesto**: solo se devuelve el booleano, como exige `TodayView`; no se expone el total ni cuantas quedan fuera.
- **Sin UI ni E2E de Hoy**: el endpoint queda verificado por tests de integracion (Fastify `inject` + repositorio en memoria) y un smoke contra Prisma real; la pantalla, el estado vacio y la accion "ver todas las pendientes" (CA-08, CA-10) son del Slice 7.
- **Suite sin base real**: como en slices anteriores, la logica se prueba con el repositorio en memoria; la ruta Prisma de `listToday` se verifico manualmente contra la base local (no automatizado).

## Slice 5 — Cambio de contrasena propia (backend)

Estado: **implementado y verificado** (lint, typecheck, 106 tests de backend + 2 de frontend y build en verde). Sin administracion (Slice 6) ni interfaz de usuario.

Alcance cubierto:

- Endpoint `POST /api/auth/change-password` conforme a `docs/api/openapi.yaml` (`changePassword` / `ChangePasswordRequest`): `204`, `400`, `401`, `423`.
- Requiere sesion activa (`requireSession`): `401 UNAUTHENTICATED` sin cookie o con token desconocido.
- `currentPassword` obligatoria salvo cuando la cuenta tiene contrasena temporal pendiente (`mustChangePassword`), donde es opcional (contrato y FP-13). Si falta en una cuenta normal: `400 VALIDATION_ERROR` con campo `currentPassword`.
- Contrasena actual incorrecta: `400 CURRENT_PASSWORD_INCORRECT`, la contrasena no cambia y el fallo cuenta para el bloqueo (FE-12, CL-22, S-21). El bloqueo por 5 fallos responde `423 ACCOUNT_LOCKED` con el mismo criterio que el login.
- Contrasena nueva validada `6..128` (P-04, S-26) en JSON Schema y en dominio. El contrato no exige que difiera de la actual, asi que **no** se rechaza por coincidir.
- Cifrado con argon2id (mismo `PasswordHasher` del registro, ADR-0003).
- Al cambiar: `must_change_password` pasa a `false` (FP-13, P-18) y las tareas dejan de responder `403 PASSWORD_CHANGE_REQUIRED`; se invalidan todas las sesiones del usuario **excepto la del dispositivo actual** (S-20, CA-13), que sigue valida.
- Rechazo de campos extra con `400` (mismo `removeAdditional: false` + `additionalProperties: false`).
- Sin registro de contrasenas, tokens ni hashes en logs (no se anade logging en el flujo).

Fuera de alcance en este slice (no implementado): administracion, restablecimiento por administrador (Slice 6), UI de cambio de contrasena, rate-limit/helmet y E2E (Slice 7).

### Archivos y modulos principales

```
backend/
  src/
    auth/
      ports.ts                 + UserRepository.updatePassword, SessionRepository.deleteAllForUserExcept
      service.ts               + changePassword, clearActiveLock y recordFailedAttempt (reutilizados por login)
      validation.ts            + validateNewPassword (6..128, mensaje con campo newPassword)
      prisma-repositories.ts   + updatePassword (hash, must=false, resetea bloqueo) y deleteAllForUserExcept
    http/errors.ts             + CURRENT_PASSWORD_INCORRECT (400, FE-12)
    routes/auth.ts             + POST /auth/change-password (schema, requireSession, 204)
  test/
    auth-change-password.test.ts   9 tests de flujo, bloqueo, rango, extras, sesiones y desbloqueo
    support/in-memory.ts           + updatePassword, deleteAllForUserExcept y countForUser
```

### Decisiones tecnicas (dentro del diseno aprobado)

1. **Una sola maquina de bloqueo**: `clearActiveLock` y `recordFailedAttempt` se extraen del login y los reutiliza `changePassword`, de modo que los 5 fallos / 15 minutos / `423` se comportan identico en acceso y cambio de contrasena (S-21, CL-22) sin duplicar logica.
2. **La actual es opcional solo con temporal**: se aplica literalmente el contrato (`ChangePasswordRequest`). En una cuenta normal la ausencia de `currentPassword` es un error de validacion previo a la verificacion y **no** incrementa el contador (no es un intento de credenciales); un valor presente pero incorrecto si cuenta.
3. **Formato antes que credenciales**: `validateNewPassword` se ejecuta antes de verificar la actual; una nueva contrasena fuera de rango responde `400` sin tocar el contador de fallos.
4. **Reinicio del bloqueo al cambiar**: `updatePassword` fija `passwordHash`, `mustChangePassword = false`, `failedAttempts = 0` y `lockedUntil = null` (un cambio correcto equivale a un acceso correcto, S-21).
5. **Invalidacion selectiva**: `deleteAllForUserExcept(userId, keepTokenHash)` borra las sesiones del usuario salvo la del token usado en la peticion; la sesion actual no se recrea ni cambia de token.
6. **Sin coincidencia obligatoria**: no se anade la regla "nueva distinta de la actual" porque el contrato no la exige (evita comportamiento no declarado).
7. **Respuesta `204` sin cuerpo**: la ruta responde `reply.code(204).send()` y no declara schema de respuesta de exito, igual que `logout`.

### Verificacion ejecutada (Slice 5)

Comandos desde la raiz salvo donde se indica.

| Comando | Resultado exacto |
| --- | --- |
| `npm run lint` | exit 0. Backend `eslint .` sin salida. Frontend `All files pass linting.` |
| `npm run typecheck` | exit 0. Backend `tsc -p tsconfig.json --noEmit` y frontend `tsc ... --noEmit` sin salida |
| `npm test` | exit 0. Backend `tests 106 / suites 16 / pass 106 / fail 0 / cancelled 0 / duration_ms 1110.42`. Frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`. Frontend `Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |

No se leyo ni se escribio `.env`; no se ejecuto migracion (el Slice 5 no cambia el modelo de datos: `users.password_hash` y `users.must_change_password` ya existian). No se registran contrasenas, tokens ni hashes en logs y la nueva funcionalidad no anade logging.

### Limitaciones y deuda tecnica (Slice 5)

- **Sin UI**: el formulario de cambio de contrasena y el flujo de temporal en pantalla son del Slice 7; el endpoint queda cubierto por tests de integracion (`inject` + repositorios en memoria).
- **Suite sin base real**: como en slices anteriores, `updatePassword` y `deleteAllForUserExcept` de Prisma no tienen test automatizado contra MySQL; siguen el mismo patron verificado manualmente en slices previos. Si se quiere cerrar, hace falta una base de datos de test.
- **La nueva puede coincidir con la actual**: aceptado por el contrato; si producto quisiera prohibirlo, seria un cambio de contrato del arquitecto.
- **`currentPassword` ausente no cuenta como fallo**: es validacion, no un intento de credenciales. Si se prefiriera contarlo, hay que decidirlo en analisis/diseno.
- **Cambio y revocacion no son una transaccion**: `updatePassword` y `deleteAllForUserExcept` son dos sentencias; si la segunda fallara tras la primera, la contrasena ya seria la nueva pero otras sesiones seguirian vivas hasta su siguiente uso. A la escala actual y con la probabilidad de fallo de una escritura local se acepta; cerrarlo requeriria `$transaction` en el repositorio Prisma.
- **Sin rate-limit por IP**: el bloqueo por cuenta cubre la fuerza bruta; `@fastify/helmet` y rate-limit son del Slice 7.

## Estructura creada

```
habitude/
  package.json                 npm workspaces + scripts raiz (dev, build, lint, typecheck, test, db:check)
  package-lock.json            lockfile unico del monorepo
  .gitignore                   ignora node_modules, dist, .env (excepto .env.example)
  .env.example                 plantilla de configuracion (sin valores reales)
  backend/
    package.json               Fastify + Prisma; scripts dev/start/build/lint/typecheck/test/db:check
    tsconfig.json              typecheck (src + test + scripts)
    tsconfig.build.json        compilacion a dist/ (solo src)
    eslint.config.js           ESLint 10 flat config + typescript-eslint
    prisma/schema.prisma       provider mysql, sin modelos (Slice 2 anade users/sessions)
    src/config/env.ts          loadEnvConfig + EnvConfigError + describeDatabaseTarget
    src/db/prisma.ts           createPrismaClient + checkDatabaseConnection
    src/routes/health.ts       GET /health (registrada bajo /api)
    src/app.ts                 buildApp(): instancia Fastify sin abrir puerto
    src/server.ts              arranque: config, logger pino redactado, DB check, listen, shutdown
    scripts/check-db.ts        comprobacion manual de conexion (npm run db:check)
    test/env.test.ts           10 tests de configuracion
    test/health.test.ts        3 tests del endpoint (via app.inject)
  frontend/
    angular.json               workspace Angular 22 (build/serve/test/lint)
    proxy.conf.json            dev: /api -> http://localhost:3000
    eslint.config.js           generado por @angular-eslint/schematics
    src/app/app.ts|html|css|spec.ts   shell minimo (sin UI de negocio)
    src/index.html             lang="es", titulo "Habitude"
```

## Slices implementados

| Slice | Contenido | Estado |
| --- | --- | --- |
| 1 | Monorepo, config de entorno, `/api/health`, Prisma + `db:check`, `.env.example`, tests de fundacion | Implementado |
| 2 | Modelos `users`/`sessions`, migracion inicial, bootstrap del administrador, registro/login/logout/me, bloqueo y sesiones opacas | Implementado |
| 3 | Modelo `tasks` + migracion, CRUD de tareas, completado idempotente, listado de pendientes con cursor, version/ultima escritura, rechazo de campos extra y guardas de acceso | Implementado |
| 4 | Vista Hoy `GET /api/today` (regla de 8, vencidas primero, `hasMore`, validacion de `date` y guardas), sin UI | Implementado |
| 5 | Cambio de contrasena propia y de temporal: verificacion de la actual, bloqueo, argon2id, invalidacion de las demas sesiones, limpieza de `must_change_password` y desbloqueo de tareas, sin UI | Implementado |
| 6 a 7 | Administracion y pulido (UI, accesibilidad, PWA, E2E) | Pendientes (siguientes slices) |

## Configuracion de entorno

| Variable | Obligatoria | Default | Validacion |
| --- | --- | --- | --- |
| `DATABASE_URL` | Si | — | URL con esquema `mysql://` y host no vacio |
| `ADMIN_EMAIL` | Si | — | formato de email; se normaliza a minusculas |
| `ADMIN_PASSWORD` | No | vacia | 6..128 caracteres si se informa |
| `PORT` | No | `3000` | entero 1..65535 |
| `HOST` | No | `0.0.0.0` | sin espacios |
| `SESSION_COOKIE_NAME` | No | `session` | token de cookie valido |
| `LOG_LEVEL` | No | `info` | `fatal,error,warn,info,debug,trace,silent` |
| `NODE_ENV` | No | `development` | `development,production,test` |

Comportamiento:

- Los errores se agregan en un unico `EnvConfigError`; `server.ts` lo imprime por stderr y sale con codigo 1.
- Los mensajes **nunca** incluyen valores de variables: solo el nombre del campo y una pista de formato. Hay un test especifico que lo comprueba.
- La carga de `.env` usa la opcion nativa de Node 24 `--env-file-if-exists=../.env` (sin dependencia `dotenv`). El archivo `.env` vive en la raiz y lo crea el usuario.

## Endpoint de salud

`GET /api/health` → `200 {"status":"ok"}`.

- Registrado con prefijo `/api` segun `docs/api/openapi.yaml` (`servers[0].url = http://localhost:3000/api`).
- Devuelve **solo** `status`, con JSON Schema de respuesta en la ruta.
- No consulta la base de datos ni expone configuracion, por lo que el contrato OpenAPI no cambia. La conectividad se verifica en el arranque (aviso no bloqueante) y con `npm run db:check`.

Arranque (resumen de `server.ts`): valida config → crea `PrismaClient` → registra logger pino con redaccion de `cookie`/`authorization`/`set-cookie` → comprueba DB (aviso si falla, sin registrar el error de conexion) → `listen` → cierre ordenado en `SIGINT`/`SIGTERM`.

## Decisiones tecnicas (dentro del diseno aprobado)

1. **npm workspaces** con `backend` y `frontend` en la raiz; scripts raiz encadenan cada verificacion en ambos paquetes.
2. **Angular 22 generado con Angular CLI 22.2.7** (`ng new`), no a mano: standalone, `zoneless`, routing, CSS, Vitest + jsdom, TS ~6.0.2. El MCP `angular-cli` no expone herramienta de generacion de workspace (solo targets/build/tests), por eso la generacion se hizo con el CLI; el MCP queda para build/test y buenas practicas.
3. **Config de entorno sin libreria extra**: validador propio tipado en `src/config/env.ts`. Evita una dependencia (zod) y permite un mensaje unico y testeable. `ADMIN_EMAIL` se exige ya en el Slice 1 porque el diseno la marca obligatoria; el bootstrap que la consume llega en el Slice 2.
4. **`/health` no toca la base de datos**: el contrato solo define `{status}` y `200`; anadir `database` o un `503` habria sido un cambio de contrato. La conectividad se prueba aparte (`db:check`) y en el arranque.
5. **Prisma 6.19.3** con provider `mysql` (cubre MySQL 5.7/8.x en desarrollo y MariaDB 11.4 en produccion). Esquema inicial con datasource y generator, sin modelos, para no adelantar el modelo de datos del Slice 2. `postinstall: prisma generate` deja el cliente listo tras `npm install`.
6. **Cliente Prisma con `datasourceUrl`** inyectada desde la config validada (no lee `process.env` por su cuenta en runtime).
7. **Logs pino** (integrado en Fastify) con nivel configurable y redaccion; no se registran objetos de error de conexion porque pueden contener la URL con credenciales. Los mensajes de operacion muestran solo host, puerto y nombre de base.
8. **Lint**: ESLint 10 + `typescript-eslint` en backend; `angular-eslint` 22.6.0 en frontend (anadido con `ng add @angular-eslint/schematics@22`), con target `lint` en `angular.json`.
9. **TypeScript 6.0.x** en ambos paquetes (hoisted una sola version), que es lo que genera Angular CLI 22 y esta soportado por `typescript-eslint` 8.72.
10. **Dev del frontend** con `proxy.conf.json` (`/api` → `http://localhost:3000`), preparado para cuando existan pantallas; en produccion el Fastify servira el build (Slice posterior), por lo que no se configura CORS.

## Verificacion ejecutada

Comandos ejecutados desde la raiz del repositorio salvo donde se indica.

| Comando | Resultado exacto |
| --- | --- |
| `npm install` | exit 0. `added 470 packages, and audited 473 packages` (13 avisos de auditoria, ver deuda tecnica) |
| `npm run lint` | exit 0. Backend `eslint .` sin salida (sin errores). Frontend: `Linting "habitude-frontend"... All files pass linting.` |
| `npm run typecheck` | exit 0. Backend `tsc -p tsconfig.json --noEmit` sin salida. Frontend `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.spec.json --noEmit` sin salida |
| `npm test` | exit 0. Backend: `tests 15 / pass 15 / fail 0` (suites 3). Frontend: `Test Files 1 passed`, `Tests 2 passed` (Vitest 5.1.0) |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json` genera `backend/dist`. Frontend: `Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |
| `npm run prisma:generate` (`backend`) | exit 0. `Generated Prisma Client (v6.19.3)` |
| `npx prisma validate` (`backend`, con `DATABASE_URL` de prueba) | `The schema at prisma\schema.prisma is valid` |
| `node dist/server.js` sin `.env` ni variables | exit 1. `Error de configuracion al arrancar:` + `- DATABASE_URL es obligatoria. Ejemplo de formato: mysql://usuario:contrasena@localhost:3306/habitude` + `- ADMIN_EMAIL es obligatoria: email del administrador unico.` |
| Arranque con variables de prueba (URL placeholder, no secreta) y `GET http://127.0.0.1:3999/api/health` | `status 200` y body `{"status":"ok"}`. Log: `[arranque] Aviso: no se pudo verificar la conexion a la base de datos (localhost:3306/habitude)...` (sin credenciales) |
| `npm run db:check` con la misma URL placeholder | exit 1. `No se pudo conectar a la base de datos (localhost:3306/habitude). Revisa DATABASE_URL y que el servidor MySQL/MariaDB este en marcha.` (sin credenciales) |

Comprobaciones adicionales:

- `GET /health` sin prefijo devuelve `404` (la ruta solo existe bajo `/api`), cubierto por test.
- El body de `/api/health` no contiene `mysql://` ni nombres de variables, cubierto por test.
- No se ha creado ni modificado `.env`: no existe en el arbol de trabajo. No hay secretos en archivos versionados (solo placeholders y valores de prueba).
- No se han hecho commits ni push (el directorio no es un repositorio git).

## Compatibilidad Prisma 6 / MySQL 5.7 (verificado con context7)

- Version instalada: **Prisma 6.19.3** (`prisma` y `@prisma/client`), la ultima de la linea 6.x.
- Documentacion consultada via context7 (`/prisma/web`, rama `v6`): `content/200-orm/500-reference/375-supported-databases.mdx` lista como bases soportadas **MySQL 5.6, 5.7, 8.0 y 8.4**, y **MariaDB 10.0+ / 11.0+**. Por tanto **si se soporta MySQL 5.7 y es el mismo provider `mysql` que se usara con MariaDB 11.4**.
- Prisma 6 exige Node 18.18+/20.9+/22.11+; el proyecto usa Node 24.16.0. El engine nativo de Prisma 6.19.3 carga correctamente en este entorno (se ejecuto `$queryRaw` en el arranque y en `db:check`; el fallo observado fue solo de autenticacion contra una URL placeholder).
- El codigo no usa SQL exclusivo de MySQL 5.7 ni de MySQL: el unico SQL propio es `SELECT 1` para la comprobacion. La columna generada del administrador (ADR-0006) es compatible con MySQL 5.7 y MariaDB 11.4 y se implementara en la migracion del Slice 2.
- No se ha podido comprobar contra el servidor MySQL 5.7 real (`entorno_sql-db-1`) porque no hay credenciales disponibles en el repo (correcto). Queda como paso del usuario con `.env` real.

## Limitaciones y deuda tecnica

- **Conexion y migracion validadas en local**: `db:check` OK y migracion aplicada en `MySQL 5.7.44`. Queda pendiente aplicar la misma migracion en la MariaDB 11.4 de produccion (el SQL es comun a ambos motores; no se ha probado contra MariaDB real). El arranque sigue siendo liveness (no readiness); cambiarlo requiere decision del arquitecto.
- **Bootstrap pendiente de ejecutar en el arranque real**: el administrador se crea en el siguiente `npm run dev`. Si `ADMIN_PASSWORD` esta vacia, la temporal se muestra una vez; no se aprovisiono desde la sesion del agente para no exponer la credencial en la conversacion.
- **`change-password` y administracion aun no implementados**: son los Slices 5 y 6. La guarda `requireTaskAccess` y el estado `must_change_password` ya estan preparados.
- **`admin_slot` como `Unsupported`**: el esquema depende de que Prisma trate `Unsupported(...)? @unique` como columna mapeada; se verifico que `migrate diff` queda vacio, pero debe repetirse esa comprobacion al subir de version mayor de Prisma.
- **Bloqueo no atomico**: `failed_attempts` se lee y se escribe en dos pasos; dos intentos simultaneos podrian perder una cuenta. A la escala de red local se acepta; si se quiere cerrar, pasar a un `UPDATE ... SET failed_attempts = failed_attempts + 1` atomico.
- **Cookie persistente 400 dias**: es el maximo que respetan los navegadores; la sesion en base de datos no caduca. Si el navegador descarta la cookie, el usuario vuelve al formulario de acceso.
- **Auditoria npm**: 12 avisos (9 moderate, 3 high) en toolchain de desarrollo (`prisma` CLI, ESLint/`typescript-eslint`). No afectan a dependencias de ejecucion; sin fix dentro de Prisma 6.
- **Sin `@fastify/helmet`, rate-limit, estaticos ni catch-all SPA**: pendientes del Slice 7. El bloqueo por cuenta cubre parte de la fuerza bruta, pero falta la limitacion por IP.
- **Tests sin base de datos en CI**: la suite usa repositorios en memoria y reloj falso; la unicidad del administrador y la migracion se verificaron manualmente contra MySQL 5.7.44 (no queda automatizado).
- **`openapi.yaml` desactualizado en `servers`**: declara `localhost:3000` mientras la API usa `PORT=3010`. No se modifica por ser documentacion del arquitecto.
- **Windows**: `npm install`/`prisma generate` falla con `EPERM` si un proceso Node tiene cargado `query_engine-windows.dll.node` (ocurrio con un `npm run dev` previo). Solucion: detener ese proceso y repetir.
- **Frontend sin funcionalidad**: solo shell. `npm run dev:frontend` sirve en 4200 con proxy a la API en 3010.
- **Sin Docker ni despliegue**: fuera de alcance de estos slices.

## Como lo usa el usuario

```bash
# 1. Crear el archivo de entorno (no lo crea el agente)
cp .env.example .env
# 2. Editar .env y poner la contrasena real de habitude_app en DATABASE_URL

npm install                # instala workspaces y genera el cliente Prisma
npm run db:check           # comprueba la conexion a MySQL/MariaDB
npm run db:migrate         # aplica migraciones pendientes (prisma migrate deploy)
npm run dev                # API en http://localhost:3010 (GET /api/health); provisiona el admin
npm run dev:frontend       # SPA en http://localhost:4200 (proxy /api -> 3010)
```

## Anexo: verificacion previa del servidor MCP de Angular CLI

Tarea de verificacion de tooling, **no** de implementacion de la feature. No se escribio codigo de aplicacion ni se creo workspace Angular en esa tarea.

Entorno: Node.js `v24.16.0`, npm `11.13.0`, Windows (win32), `@angular/cli` `22.2.7` (resuelto via `npx`).

### Resultado

| Paso | Comprobacion | Resultado |
| --- | --- | --- |
| 1 | Bloque `mcp["angular-cli"]` en `opencode.json` | OK: `type: local`, `command: ["npx","-y","@angular/cli","mcp"]`, `enabled: true`, `timeout: 120000` |
| 2 | `npm view @angular/cli version` | `22.2.7` |
| 3 | `npx -y @angular/cli mcp --help` | OK: el subcomando `mcp` existe y documenta opciones |
| 4 | `npx -y @angular/cli mcp --read-only --help` | OK: la opcion de solo lectura esta soportada |
| 5 | `opencode mcp list` | OK: `angular-cli` aparece como **connected** (4 servidores en total: trail, context7, playwright, angular-cli) |

Salida relevante del paso 3 y 4 (identica, el CLI imprime la ayuda antes de aplicar `--read-only`):

```
ng mcp

Options:
  --help        Shows a help message for this command in the console.  [boolean]
  --root        Allowed root directory paths for filesystem access and workspace discovery. Can be specified multiple times.  [array]
  --read-only   Only register read-only tools.  [boolean] [default: false]
  --local-only  Only register tools that do not require internet access.  [boolean] [default: false]
```

Salida relevante del paso 5:

```
●  ✓ angular-cli connected
      npx -y @angular/cli mcp
└  4 server(s)
```

### Decisiones tecnicas

- No se modifica `opencode.json`: la configuracion actual ya es la correcta para stdio local (`type: local` + `command`).
- Se mantiene `npx -y @angular/cli mcp` (sin `--read-only`) porque el agente `programador` necesita herramientas que modifican el proyecto. Para `qa` se podria usar un servidor adicional en solo lectura, pero requeriria ampliar `opencode.json` (fuera del alcance de esta tarea; ver pendientes).
- No se instala el CLI de forma global ni local: `npx` lo resuelve bajo demanda; el proyecto permanece limpio.
- En el Slice 1 se confirmo la limitacion: el MCP no ofrece generacion de workspace, solo lectura/analisis y ejecucion de targets. La generacion se hizo con `ng new`; el MCP se uso para `get_best_practices` con la ruta del workspace.

### Comandos ejecutados y resultado

| Comando | Resultado |
| --- | --- |
| `npm view @angular/cli version` | exit 0 -> `22.2.7` |
| `npx -y @angular/cli mcp --help` | exit 0 -> ayuda con `--read-only`, `--local-only`, `--root` |
| `npx -y @angular/cli mcp --read-only --help` | exit 0 -> misma ayuda |
| `opencode mcp list` | exit 0 -> `angular-cli connected` |

### Limitaciones y deuda tecnica (anexo)

- La primera ejecucion en frio de `npx -y @angular/cli` puede tardar en descargar el paquete; el `timeout: 120000` configurado deberia cubrirlo, pero no se ha medido el arranque en frio del servidor como cliente MCP.
- `list_projects` del MCP devolvio un error de esquema (`data must have required property 'parsingErrors'`/`versioningErrors`) al consultar el workspace; `get_best_practices` con la ruta del workspace si respondio. No bloquea la implementacion; se revisara la version del MCP.
- No existe un servidor `angular-cli` en modo `--read-only` separado para `qa`; evaluarlo cuando se aproxime el Gate 4.
- `--local-only` esta disponible y no se usa; podria anadirse si se quiere evitar salida a internet desde las herramientas del MCP.
