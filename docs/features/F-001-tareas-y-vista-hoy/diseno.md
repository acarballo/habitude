---
feature_id: F-001
owner: arquitecto
estado: borrador
actualizado: 2026-11-14
---

# Diseno tecnico: Tareas puntuales y vista Hoy

## Resumen

Diseno tecnico de F-001 (tareas puntuales y vista Hoy con login, bloqueo de cuenta y administrador unico). Actualizado con las **decisiones de stack del usuario (2026-11-12)**: TypeScript en todo el stack, frontend Angular, base de datos MySQL/MariaDB (no SQLite), backend Node.js LTS + Fastify, ORM Prisma y hash argon2id. Se mantienen sin cambios funcionales: un solo proceso de aplicacion en red local, sesiones opacas revocables (SHA-256 del token), administrador unico por variables de entorno, concurrencia por version, limite tecnico de contrasena 128, dimensionamiento de 10.000 tareas/usuario y PWA diferida (ADR-0005).

Fuentes: `prd.md` (P-01 a P-21), `analisis.md` (CA-01 a CA-16, CL-01 a CL-30, supuestos S-01 a S-33). Este documento decide los puntos abiertos para el arquitecto: S-24 (designacion del administrador), S-26 (limite tecnico de contrasena), S-28 (aviso de refresco sin push) y Q-01 (10.000 tareas).

### Resolucion de preguntas abiertas

- **S-26 (limite de contrasena)**: minimo 6 (producto, P-04). Limite tecnico **128 caracteres**, con rechazo explicito si se supera. Evita abuso de CPU en argon2 con entradas gigantes (vector de DoS). Se informa al PM.
- **S-28 (aviso de refresco sin push)**: mecanismo **pull por version**. Cada tarea lleva un `version` (entero) que se incrementa en cada escritura. El dispositivo que pierde la carrera detecta el cambio cuando interactua de nuevo (GET de la lista/Hoy o la propia escritura devuelve una version mas alta de la esperada) y muestra un aviso de refresco. No se usan WebSockets, SSE ni polling.
- **S-24 (designacion del administrador)**: el administrador **no se registra**. Se provisiona en la inicializacion (bootstrap) a partir de variables de entorno (`ADMIN_EMAIL`, `ADMIN_PASSWORD`); si no hay contrasena se genera una temporal que se imprime una sola vez en la salida del bootstrap. El registro publico fuerza `is_admin = false`. La garantia de administrador unico se mantiene a nivel de base de datos; como MySQL/MariaDB no admite indices parciales (a diferencia de SQLite), se usa una columna generada + indice unico (ver Modelo de datos y ADR-0006).
- **Q-01 (10.000 tareas)**: es volumen de dimensionamiento, no tope funcional (S-09). No se impone limite duro. Se mantiene rendimiento con indices, consulta limitada de Hoy (max 8) y paginacion por cursor en el listado de pendientes. Si se supera el volumen, se registra un aviso en logs (sin datos de tareas) para decision futura del PM.

## Stack y justificacion

Restricciones de partida: cliente-servidor web con API REST, responsive movil primero (360 px), red local sin exposicion a internet, despliegue sencillo para un mantenedor, ~20 usuarios, 10.000 tareas/usuario.

Decisiones del usuario (2026-11-12): TypeScript en todo el stack, Angular en frontend, base de datos MySQL/MariaDB (evitar SQLite), backend Node.js LTS + TypeScript, hash argon2id.

| Capa | Tecnologia | Version verificada | Decision |
| --- | --- | --- | --- |
| Lenguaje | TypeScript (todo el stack) | 5.x | Usuario |
| Backend | Node.js LTS + Fastify | Node 24 LTS / Fastify 5.12.x | Arquitecto (ADR-0008) |
| Base de datos | MariaDB 11.4 LTS | 11.4 | Arquitecto (ADR-0007) |
| ORM/migraciones | Prisma ORM + Prisma Migrate | 6.x | Arquitecto (ADR-0009) |
| Hash de contrasenas | argon2id (`argon2` / node-argon2) | 0.44.x | Mantener (ADR-0003) |
| Frontend | Angular + TypeScript | Angular 22 (CLI 22) | Usuario |
| PWA | `@angular/pwa` solo manifest; SW diferido | - | ADR-0005 |
| Logs | pino (integrado en Fastify) | - | Mantener |

Justificacion general:

- Un solo lenguaje (TypeScript) en todo el stack: un mantenedor mantiene un solo ecosistema.
- Angular proporciona estructura (modulos/standalone, DI, router, HTTP client, forms), adecuada para una SPA que crecera en F-002/F-003, sin depender de piezas externas. La validacion y el build los gestiona el Angular CLI.
- Fastify aporta validacion por JSON Schema (encaja con API-first y con el `openapi.yaml`), bajo overhead y pino integrado.
- MariaDB (no SQLite) segun preferencia del usuario; proceso separado y copias de seguridad regulares. Prisma cubre MariaDB/MySQL con un unico provider.
- argon2id se mantiene: `argon2` (node-argon2) 0.44.x funciona en Node LTS; requiere compilacion nativa (ver Riesgos y alternativa `@node-rs/argon2`).

### Comparativas (recomendacion marcada)

**Base de datos — MySQL 8 vs MariaDB** (ver ADR-0007):

| Criterio | MySQL 8.4 LTS | MariaDB 11.4 LTS |
| --- | --- | --- |
| Licencia | Oracle (GPL; mantenido por Oracle) | GPL, gobernanza comunitaria |
| Compatibilidad ORM (Prisma) | `mysql` provider, soporte oficial | `mysql` provider, soporte oficial + driver `mariadb` |
| Windows | Instalador oficial MySQL Installer | Instalador MSI oficial |
| Docker | Imagen oficial `mysql` | Imagen oficial `mariadb` |
| Horizonte de soporte | 8.4 LTS con EOL de 8.0 en 2026 | 11.4 LTS (largo recorrido) |
| **Recomendacion** | Alternativa valida | **RECOMENDADA** |

**Backend — Fastify vs NestJS** (ver ADR-0008):

| Criterio | Fastify 5 | NestJS 12 |
| --- | --- | --- |
| Superficie/ceremonia | Baja (rutas + plugins) | Alta (modulos, DI, decoradores, guards) |
| Validacion | JSON Schema nativo (alineado a OpenAPI) | Class-validator/DTOs + pipes |
| Rendimiento/overhead | Muy alto/bajo | Alto (sobre Express o Fastify) |
| Afinidad con Angular | Neutra | Muy alta (misma filosofia: DI + decoradores) |
| Logging | pino integrado | Configurable (pino/logger) |
| Ajuste a F-001 | CRUD pequeno, un mantenedor | Sobredimensionado para esta escala |
| **Recomendacion** | **RECOMENDADO** | Alternativa valida |

**ORM — Drizzle vs Prisma vs Kysely vs TypeORM** (ver ADR-0009):

| Criterio | Prisma 6 | Drizzle | Kysely | TypeORM |
| --- | --- | --- | --- | --- |
| Soporte MySQL/MariaDB | Oficial (`mysql` provider) | `mysql2` driver | `mysql2` driver | Nativo |
| Migraciones | `prisma migrate` declarativo | `drizzle-kit` | Manual/terceros | Migraciones propias |
| Type-safety | Muy alta | Muy alta (SQL-like) | Muy alta | Media (decoradores) |
| Curva/madurez | Alta, ecosistema grande | Media, mas joven | Media | Media |
| Motor/bundle | Query engine (o driver adapter) | Ligero, sin engine | Ligero, sin engine | Decoradores + metadatos |
| **Recomendacion** | **RECOMENDADO** | Alternativa valida | Descartado (sin migraciones integradas) | Descartado (decoradores y tipado mas debil) |

## Arquitectura de componentes

Despliegue de **un solo proceso de aplicacion** en red local: Fastify sirve la API bajo `/api` y los estaticos del frontend (build de Angular) con `@fastify/static`, mas una ruta catch-all para el enrutado del lado cliente de Angular. Mismo origen -> sin CORS, cookies de sesion directas. La unica dependencia externa es el **servidor MariaDB** (proceso/container separado por decision del usuario).

```
[ Movil / escritorio (360px) ] --HTTP red local--> [ Servidor de aplicacion (un solo proceso) ]
                                                      ├─ /api/*  Fastify (REST, JSON Schema, argon2id, sesiones, Prisma)
                                                      ├─ /*      @fastify/static (SPA de Angular + manifest PWA)
                                                      └─ catch-all -> index.html (Angular Router)
                                                        │
                                                        └──> [ MariaDB 11.4 ] (datos, sesiones, bloqueos)
```

Componentes logicos del backend (modulos, no microservicios):

- `auth`: registro, login, logout, `me`, cambio de contrasena, bloqueo por intentos, generacion/verificacion de temporales.
- `sessions`: almacen y revocacion de sesiones opacas (token hash en MariaDB).
- `tasks`: CRUD de tareas, completado idempotente, regla de concurrencia (version).
- `today`: calculo de la vista Hoy (regla de 8, vencidas primero).
- `admin`: listado de cuentas, desbloqueo y restablecimiento con temporal.
- `bootstrap`: provision del administrador inicial desde variables de entorno.
- `observability`: logs estructurados pino con redaccion de datos sensibles.

Responsabilidades del frontend (SPA Angular):

- Determina el **dia local del dispositivo** y lo envia como `date` a `/today` (S-17).
- Deriva visualmente "vencida" vs "vence hoy" comparando `dueDate` con `date`.
- Gestiona el aviso de refresco por version (S-28) y el flujo de contrasena temporal obligatoria (FP-13).
- Accesibilidad WCAG 2.2 AA (S-13), areas tactiles 44x44 (S-14), sin scroll horizontal en 360 px (CA-10).
- Build con Angular CLI (`ng build --configuration production`), servido por el mismo Fastify.

## Modelo de datos

MariaDB 11.4. Identificadores: UUID v4 como `CHAR(36)`. Fechas: `due_date` como fecha de calendario `DATE` (`YYYY-MM-DD`, sin hora, S-01); timestamps como `DATETIME(3)` UTC. Esquema definido en Prisma (`schema.prisma`) y versionado con `prisma migrate`.

### `users`

| Columna | Tipo MariaDB | Notas |
| --- | --- | --- |
| `id` | CHAR(36) PK | UUID v4 |
| `email` | VARCHAR(255) UNIQUE | normalizado a minusculas y sin espacios (S-08, CL-08) |
| `password_hash` | VARCHAR(255) | argon2id |
| `must_change_password` | TINYINT(1) | contrasena temporal pendiente (S-30) |
| `is_admin` | TINYINT(1) | unico admin (S-24) |
| `failed_attempts` | INT NOT NULL DEFAULT 0 | fallos consecutivos |
| `locked_until` | DATETIME(3) NULL | timestamp UTC del fin de bloqueo |
| `created_at`, `updated_at` | DATETIME(3) | ISO 8601 UTC |

Indices: `UNIQUE(email)`. **Administrador unico sin indice parcial**: MySQL/MariaDB no soporta indices parciales (`WHERE is_admin = 1`); se crea una columna generada `admin_slot TINYINT GENERATED ALWAYS AS (IF(is_admin = 1, 1, NULL)) STORED` con `UNIQUE(admin_slot)`. Como los `NULL` no colisionan entre si y `1` solo aparece una vez, se garantiza un unico administrador a nivel de base de datos (equivalente al indice parcial de SQLite). Esta columna se anade en la migracion inicial mediante SQL (ver ADR-0006).

### `sessions`

| Columna | Tipo MariaDB | Notas |
| --- | --- | --- |
| `token_hash` | CHAR(64) PK | SHA-256 del token (no se guarda el token en claro) |
| `user_id` | CHAR(36) FK -> users.id | indice |
| `created_at`, `last_used_at` | DATETIME(3) | sin caducidad automatica (P-12) |

### `tasks`

| Columna | Tipo MariaDB | Notas |
| --- | --- | --- |
| `id` | CHAR(36) PK | UUID v4 |
| `user_id` | CHAR(36) FK -> users.id | indice |
| `title` | VARCHAR(120) | 1..120 caracteres tras recortar espacios (P-06, CL-25) |
| `due_date` | DATE NULL | `YYYY-MM-DD` |
| `weight` | TINYINT 1..5 | default 3 (P-02) |
| `completed_at` | DATETIME(3) NULL | null = pendiente; fecha+hora de cierre (P-17) |
| `version` | INT NOT NULL DEFAULT 1 | concurrencia (S-28) |
| `created_at`, `updated_at` | DATETIME(3) | ISO 8601 UTC |

Indices para rendimiento (P-11): `(user_id, completed_at, due_date, weight)`, `(user_id, completed_at, due_date)`. Con 200.000 filas totales es trivial para MariaDB.

### Reglas de la vista Hoy (algoritmo en servidor)

1. Conjunto = tareas pendientes (`completed_at IS NULL`) con `due_date <= date` (incluye vencidas `< date` y de hoy `= date`). Sin fecha y futuras quedan fuera (P-02, P-03).
2. **Seleccion** del top-8 por peso: `ORDER BY weight DESC, due_date ASC, created_at ASC LIMIT 8` (empates S-02).
3. **Presentacion** de los 8: primero vencidas (`due_date < date`), despues de hoy (`due_date = date`); dentro de cada grupo por peso descendente.
4. `hasMore = true` si el conteo del conjunto (1) es mayor que 8 (P-01); si es exactamente 8, `hasMore = false` (S-04).

## Contrato REST

**Sin cambios funcionales** respecto a `docs/api/openapi.yaml`: el contrato es independiente del stack y no se modifica al pasar de React a Angular ni de SQLite a MariaDB. Base `/api`, cookie de sesion `HttpOnly`, `SameSite=Lax`. Resumen:

| Metodo | Ruta | Proposito | Codigos |
| --- | --- | --- | --- |
| GET | `/health` | liveness | 200 |
| POST | `/auth/register` | crear cuenta | 201, 409, 400 |
| POST | `/auth/login` | iniciar sesion | 200, 400, 401, 423 |
| POST | `/auth/logout` | cerrar sesion | 204, 401 |
| GET | `/auth/me` | usuario actual | 200, 401 |
| POST | `/auth/change-password` | cambiar contrasena propia/temporal | 204, 400, 401, 423 |
| GET | `/today` | vista Hoy | 200, 401, 403 |
| GET | `/tasks` | pendientes (cursor) | 200, 401, 403 |
| POST | `/tasks` | crear tarea | 201, 400, 401, 403 |
| GET | `/tasks/{id}` | detalle | 200, 401, 403, 404 |
| PATCH | `/tasks/{id}` | editar (ultima escritura gana) | 200, 400, 401, 403, 404 |
| POST | `/tasks/{id}/complete` | completar (idempotente) | 200, 401, 403, 404 |
| DELETE | `/tasks/{id}` | borrar | 204, 401, 403, 404 |
| GET | `/admin/accounts` | listado de cuentas (admin) | 200, 401, 403 |
| POST | `/admin/accounts/{id}/unlock` | desbloquear (admin) | 204, 401, 403, 404 |
| POST | `/admin/accounts/{id}/reset-password` | restablecer con temporal (admin) | 200, 401, 403, 404 |

Notas de autorizacion:

- Los endpoints de tareas y `/today` requieren cuenta **no administradora**. Una cuenta `is_admin` recibe 403 en `/today`, `/tasks/*` (y en operaciones sobre tarea ajena/inexistente se responde 404, indistinguible — CA-09, FE-15).
- Los endpoints `/admin/*` requieren `is_admin`; un usuario normal recibe 403 (FE-16).

## Validacion y errores

- Validacion por **JSON Schema de Fastify** + validacion de dominio (longitud tras `trim`, peso 1..5 entero, email normalizado, `due_date` formato fecha).
- Envoltorio de error uniforme:

```json
{ "code": "ERROR_CODE", "message": "texto claro en espanol", "fieldErrors": [ { "field": "title", "message": "..." } ] }
```

- Codigos de estado: `200/201/204` exito; `400` validacion/dominio; `401` no autenticado o credenciales incorrectas; `403` rol insuficiente o contrasena temporal pendiente; `404` recurso inexistente o ajeno; `409` email ya registrado; `423` cuenta bloqueada.
- **Campos desconocidos en los cuerpos de peticion**: los schemas de entrada (`Credentials`, `ChangePasswordRequest`, `TaskInput`, `TaskPatch`) declaran `additionalProperties: false` y el servidor **rechaza con 400** cualquier propiedad no declarada (p. ej. `is_admin` en `/auth/register`), en lugar de descartarla en silencio. Nota de implementacion: Fastify elimina propiedades extra por defecto (Ajv con `removeAdditional: true`); para rechazarlas hay que fijar `removeAdditional: false` en `ajv.customOptions` de la fabrica Fastify, ademas de declarar `additionalProperties: false` en cada schema. Decision de contrato (2026-11-14): se rechazan campos extra para evitar que se cuelen campos como `is_admin`.
- Errores relevantes: `INVALID_CREDENTIALS` (401, generico, FE-04), `ACCOUNT_LOCKED` (423, sin tiempo restante, FE-05), `EMAIL_ALREADY_REGISTERED` (409, P-04), `PASSWORD_CHANGE_REQUIRED` (403, FE-18), `CURRENT_PASSWORD_INCORRECT` (400, FE-12), `TASK_NOT_FOUND` (404, no distingue ajeno/inexistente, CA-09).

## Seguridad

- **Contrasenas**: argon2id (OWASP), parametros recomendados m=19456 KiB (19 MiB), t=2, p=1. Maximo tecnico 128 caracteres (S-26). Se mantiene `argon2` (node-argon2); alternativa de respaldo `@node-rs/argon2` (binarios precompilados, sin toolchain nativo) si la compilacion nativa resulta un problema en el despliegue.
- **Sesiones**: token opaco de 256 bits (`crypto.randomBytes(32)` -> base64url); en base de datos se guarda solo su SHA-256. Revocable borrando la fila. Sin caducidad (P-12). Cookie `HttpOnly`, `SameSite=Lax`, `Path=/`; `Secure` solo si se sirve por HTTPS (limitacion de red local HTTP, ver Riesgos).
- **Invalidacion de sesiones**: al cambiar la contrasena propia se borran todas las sesiones de la cuenta salvo la actual (P-12, S-20); al restablecer, se borran todas (S-32).
- **Bloqueo por cuenta** (P-10, S-21, S-22): 5 fallos -> `locked_until = now + 15 min`. Durante el bloqueo se rechaza con `423` sin revelar el tiempo. Los fallos cuentan solo si la cuenta existe (CL-21); email inexistente devuelve `401` identico y no almacena estado (se ejecuta una verificacion argon2 "ficticia" para igualar tiempos). El fallo de contrasena actual en el cambio de contrasena cuenta como intento (CL-22).
- **Concurrencia** (P-07, S-28): ultima escritura gana; `version` se incrementa en cada escritura y se devuelve para que el cliente detecte refrescos.
- **Administrador**: provision por bootstrap, nunca por registro; sin acceso a tareas (P-08); sujeto a las mismas reglas de bloqueo (S-33); si olvida su contrasena, restablecimiento manual en servidor (R-02). Unicidad garantizada por columna generada + `UNIQUE` (ver Modelo de datos).
- **Red local**: no exponer a internet (PRD); `@fastify/helmet` para cabeceras; rate-limit modesto en `/auth/login` y `/auth/register` como defensa en profundidad.
- **CSRF**: mitigado por cookie `SameSite=Lax` + `Content-Type: application/json` en mutaciones y despliegue same-origin. Si en el futuro se sirve cross-origin, anadir token CSRF.
- **Configuracion sensible por variables de entorno** (nunca secretos en el repo). El programador creara `.env.example` sin valores reales. Variables previstas:

| Variable | Proposito | Obligatoria |
| --- | --- | --- |
| `DATABASE_URL` | `mysql://user:pass@host:3306/habitude` (Prisma) | Si |
| `ADMIN_EMAIL` | email del administrador unico | Si |
| `ADMIN_PASSWORD` | contrasena inicial (si falta, se genera temporal e imprime una vez) | No |
| `PORT` / `HOST` | puerto y bind (0.0.0.0 para LAN) | No (defaults) |
| `SESSION_COOKIE_NAME` | nombre de la cookie de sesion | No (default `session`) |
| `LOG_LEVEL` | nivel de pino | No (default `info`) |
| `NODE_ENV` | entorno (`production`/`development`) | No |

## Estrategia de pruebas

- **Unitarias**: regla de Hoy (seleccion/orden/aviso), validaciones (titulo/trim/peso), maquina de bloqueo, incremento de version.
- **Integracion**: Fastify + MariaDB de test (o un contenedor/instancia dedicada); cada endpoint, incluidas las respuestas indistinguibles (404 ajeno/inexistente). Se valida la unicidad del administrador (columna generada) y las migraciones de Prisma.
- **Seguridad**: bloqueo (5 fallos / 15 min / desbloqueo), invalidacion de sesiones, cross-user 404, admin sin tareas, redaccion de logs.
- **Contrato**: lint del `openapi.yaml` y generacion de tipos del cliente a partir del contrato.
- **E2E** (Playwright, agente qa/programador): registro, login, crear/completar tarea, vista Hoy (8+aviso), flujo de temporal, administracion.
- **Rendimiento**: carga sintetica (20 usuarios, 10.000 tareas) verificando p95 < 500 ms y primera carga < 2 s (P-11).

## Observabilidad

Logs estructurados pino a stdout. Eventos (S-15): login exito/fallo, registro, bloqueo, desbloqueo, cambio de contrasena, restablecimiento por administrador, invalidacion de sesiones y errores de servidor. **Redaccion**: nunca contrasenas, temporales, tokens ni titulos de tareas; no debe ser posible reconstruir el contenido de las tareas desde los logs. `/health` para liveness. Sin servicios externos (privacidad). Se puede registrar metrica de conexion a MariaDB (sin datos sensibles) para detectar caidas del motor.

## Plan de implementacion por slices

Cada slice es vertical (atraviesa API, datos y frontend) y se puede verificar.

1. **Slice 1 — Fundacion**: monorepo (npm workspaces), MariaDB + migraciones Prisma (incluida la columna generada del administrador), bootstrap del administrador, `/health`, logging redactado.
2. **Slice 2 — Registro y acceso**: `register`, `login`, `logout`, `me`, sesiones opacas, bloqueo por cuenta. (CA-01, CA-11)
3. **Slice 3 — Tareas**: CRUD + listado paginado + completado idempotente + version/concurrencia. (CA-02, CA-03, CA-09, CA-15, CA-16)
4. **Slice 4 — Vista Hoy**: `/today` con regla de 8 y aviso; pantallas Hoy y pendientes. (CA-04 a CA-08, CA-10)
5. **Slice 5 — Contrasenas**: cambio propio (invalida otras sesiones) y flujo de temporal obligatoria. (CA-13, CA-14)
6. **Slice 6 — Administracion**: listado, desbloqueo y restablecimiento con temporal. (CA-12)
7. **Slice 7 — Pulido transversal**: accesibilidad WCAG 2.2 AA, manifest PWA (ADR-0005), rendimiento y carga, E2E final.

## Propuesta: Angular CLI MCP (a presentar al PM)

El Angular CLI incluye un servidor MCP integrado que expone herramientas de codigo (generacion, analisis de workspace, ejecutar build/test) a asistentes de IA. No es un paquete aparte: vive dentro de `@angular/cli`.

- **Comando exacto (transporte stdio, tipo local en opencode)**:
  ```json
  {
    "mcp": {
      "angular-cli": {
        "type": "local",
        "command": ["npx", "-y", "@angular/cli", "mcp"],
        "enabled": true,
        "timeout": 120000
      }
    }
  }
  ```
  (Se alinea con el esquema `mcp` ya usado en `opencode.json` para `trail` y `playwright`; comando equivalente a `ng mcp`.)

- **Requisitos/version minima**: requiere `@angular/cli` con el comando `mcp` (introducido en Angular v20; disponible en el CLI v22 actual). No exige instalacion global previa: `npx -y @angular/cli` descarga el CLI bajo demanda. En frio, la primera descarga puede tardar; por eso se sugiere `timeout: 120000` (o instalar el CLI local en el workspace Angular).
- **Opciones utiles**: `--read-only` (solo herramientas que no modifican el proyecto) y `--local-only` (solo herramientas sin internet). Para un agente `programador` se puede usar sin `--read-only`; para `qa`/verificacion, `--read-only`.
- **Implicaciones**: el MCP da al programador acceso a `run_target` (build/test), generacion de codigo y mejores practicas Angular; no sustituye los gates ni el contrato OpenAPI. No se instala ni configura todavia: queda como propuesta para que el PM la presente al usuario.
- Referencia: `https://angular.dev/ai/mcp`.

## Alternativas descartadas

- **JWT**: descartado; es stateless y revocar "todas las sesiones salvo la actual" al cambiar contrasena es mas fragil. Se usa token opaco revocable en servidor (ADR-0003).
- **SQLite**: descartado por decision del usuario (malas experiencias); se pasa a MariaDB (ADR-0007 reemplaza ADR-0002).
- **React + Vite**: descartado por decision del usuario; se adopta Angular.
- **Next.js (SSR)**: descartado por complejidad de despliegue y acoplamiento del contrato REST (ADR-0001).
- **SSE/WebSocket/polling** para el aviso de refresco: descartados (requisito "sin push"); se resuelve por version en la siguiente interaccion (ADR-0004).
- **bcrypt** como hash: valido, pero se prefiere argon2id (recomendacion OWASP).
- **Redis** para sesiones/rate-limit: descartado; MariaDB basta y evita un proceso extra.
- **Kysely**: descartado por carecer de migraciones integradas. **TypeORM**: descartado por decoradores y tipado menos estricto. **Drizzle**: alternativa valida; se prefiere Prisma por migraciones declarativas y soporte oficial de primera clase (ADR-0009).

## Riesgos

- **HTTP en red local**: cookies sin `Secure` y service worker no disponible en contexto no seguro. Mitigacion: red local de confianza, sin exposicion a internet, `SameSite=Lax`; PWA diferida (ADR-0005).
- **MariaDB anade una pieza operativa** (proceso/container, credenciales, copias de seguridad) frente a SQLite: aceptado por decision del usuario; se documenta el procedimiento de backup en la fase de implementacion.
- **Compilacion nativa de `argon2` (node-argon2)** en el despliegue: requiere toolchain (build-essential/Python). Mitigacion: `@node-rs/argon2` (binarios precompilados) como respaldo; misma funcion argon2id.
- **Bloqueo revela existencia de cuenta**: aceptado por producto (S-22); se documenta el trade-off.
- **Restablecimiento por administrador = posible toma de cuenta** (R-03): mitigado por cuenta separada sin tareas, temporal de uso propio, invalidacion de sesiones y auditoria en logs.
- **Ultima escritura gana** puede sobrescribir un cambio concurrente sin bloquear: aceptado (P-07); el aviso de refresco por version reduce la confusion.
- **Contrasenas debiles** (min 6, sin complejidad): mitigado por bloqueo, argon2id y red local.
- **Diferencia SQLite -> MariaDB en la unicidad del administrador**: sin indices parciales; resuelto con columna generada + `UNIQUE` (ver Modelo de datos y ADR-0006).

## Referencias

- OpenAPI: `docs/api/openapi.yaml` (sin cambios funcionales en esta revision)
- ADRs: `0001-stack-tecnologico`, `0002-persistencia-sqlite` (reemplazado por `0007`), `0003-autenticacion-y-sesiones`, `0004-concurrencia-ultima-escritura`, `0005-pwa-diferida`, `0006-administrador-unico`, `0007-persistencia-mariadb`, `0008-backend-fastify`, `0009-orm-prisma`
- Analisis: `docs/features/F-001-tareas-y-vista-hoy/analisis.md`; PRD: `docs/features/F-001-tareas-y-vista-hoy/prd.md`
