---
feature_id: F-001
owner: qa
estado: parcial
actualizado: 2026-11-30
---

# Plan de pruebas: Tareas puntuales y vista Hoy — Slices 2 y 3 (usuarios/autenticacion y tareas)

> Este plan cubre **solo el Slice 2** (modelo de usuarios, administrador inicial, registro,
> login, logout, `/me`, bloqueo por intentos y preparacion de la guarda de contrasena
> temporal). Los criterios de tareas, vista Hoy, cambio de contrasena y administracion se
> marcan como **NO VERIFICADO** porque pertenecen a slices posteriores (3 a 6) y aun no estan
> implementados.

## Alcance

En alcance:

- CA-01 completo (registro libre, login, email duplicado, credenciales incorrectas).
- CA-11 completo (5 fallos, bloqueo 15 min, rechazo con contrasena correcta, mensaje sin
  tiempo, desbloqueo automatico, reinicio del contador, admin con las mismas reglas).
- CA-12 solo en su parte de "existe un administrador unico": no se prueban desbloqueo ni
  restablecimiento por el administrador (Slice 6).
- CA-13 parcial: persistencia de sesion y logout por dispositivo.
- FP-13 parcial: `mustChangePassword` expuesto en login y `/me`; guarda
  `requireTaskAccess` preparada y probada a nivel unitario.
- CL-19, CL-21; CL-20 y CL-22 quedan fuera de alcance funcional (dependen de administracion y
  cambio de contrasena).
- Contrato de `/api/auth/*` frente a `docs/api/openapi.yaml` (codigos y forma del cuerpo).
- Regresion: tests, lint, typecheck, build, `/api/health`, migracion aplicada y ausencia de
  secretos.

Fuera de alcance:

- Tareas (Slice 3), vista Hoy (Slice 4), cambio de contrasena (Slice 5), administracion y
  desbloqueo/restablecimiento (Slice 6), helmet/rate-limit y UI (Slice 7).
- Pruebas de carga, de seguridad ofensiva o de red real mas alla de comprobar que la API
  escucha en la interfaz de red local.

## Estrategia

1. **Verificacion estatica**: inspeccion del codigo de auth (`service.ts`, `guard.ts`,
   `validation.ts`, `routes/auth.ts`, `bootstrap/admin.ts`), del esquema Prisma y de la
   migracion; comprobacion de que la guarda de contrasena temporal existe y donde se prueba.
2. **Suite automatizada**: ejecucion de `npm test`, `npm run lint`, `npm run typecheck` y
   `npm run build` y contraste con lo declarado en `implementacion.md`.
3. **Pruebas de API en vivo** contra `http://localhost:3010/api` con usuarios desechables
   (`qa.*@test.local`), cookie de sesion manipulada manualmente y sin usar herramientas de
   terceros. Cada caso se contrasta con la base de datos (`users.failed_attempts`,
   `locked_until`, `sessions`) mediante Prisma.
4. **Verificacion de invariantes en base de datos**: columna generada `admin_slot` + indice
   unico, unicidad de email e intento real de insertar un segundo administrador con rollback.
5. **Contrato**: comparacion manual de cada respuesta observada con `openapi.yaml`.
6. **Limpieza**: borrado de todos los usuarios `qa.%` creados y restauracion del estado del
   administrador si una prueba lo modifico.

No se usa Playwright: el frontend no tiene pantallas de negocio y el Slice 2 es enteramente
API + persistencia.

## Casos de prueba

| ID | Criterio | Escenario | Tipo | Resultado esperado |
| --- | --- | --- | --- | --- |
| TC-01 | CA-01 | Registro con email nuevo y contrasena >= 6 | API | 201 con `{id,email,isAdmin:false,mustChangePassword:false}` y `Set-Cookie` de sesion |
| TC-02 | CA-01 | Registro con el mismo email en mayusculas y con espacios laterales | API | 409 `EMAIL_ALREADY_REGISTERED`, sin segunda cuenta |
| TC-03 | CA-01 | Login con credenciales correctas | API | 200, cuerpo `User`, cookie de sesion nueva |
| TC-04 | CA-01 / CL-19 | Login con contrasena incorrecta de una cuenta existente | API | 401 `INVALID_CREDENTIALS`, mensaje generico |
| TC-05 | CA-01 | Registro con email con formato invalido | API | 400 `VALIDATION_ERROR` con `fieldErrors[0].field = email` |
| TC-06 | CA-01 / P-04 | Registro con contrasena de 5 caracteres | API | 400 `VALIDATION_ERROR` con `field = password` |
| TC-07 | CA-13 | `GET /auth/me` con cookie valida | API | 200 con el usuario de la sesion |
| TC-08 | CA-13 | `GET /auth/me` sin cookie y con token inventado | API | 401 `UNAUTHENTICATED` en ambos casos |
| TC-09 | CA-13 | `POST /auth/logout` con sesion y `GET /auth/me` despues | API | 204, cookie borrada y 401 posterior; la sesion desaparece de `sessions` |
| TC-10 | Contrato | `POST /auth/logout` sin sesion | API | 401 `UNAUTHENTICATED` (declarado en el contrato) |
| TC-11 | CA-11 | Cuatro fallos seguidos y un quinto fallo | API + BD | 401 x4, 423 `ACCOUNT_LOCKED` en el quinto; `locked_until = now + 15 min`; contador a 0 |
| TC-12 | CA-11 | Login con la contrasena **correcta** estando bloqueada | API | 423, mismo mensaje |
| TC-13 | CA-11 / S-22 | Revisar el texto del 423 | API | Sin horas, minutos ni fecha de desbloqueo |
| TC-14 | CA-11 | Simular que han pasado los 15 minutos (`locked_until` en el pasado) y entrar | API + BD | 200 y estado de bloqueo limpiado |
| TC-15 | CA-11 | Tres fallos y despues acceso correcto | API + BD | 200 y `failed_attempts = 0` |
| TC-16 | CL-21 | Cinco intentos con un email no registrado | API + BD | 401 identico en los cinco; no se crea cuenta ni estado de bloqueo |
| TC-17 | CA-11 / P-21 | Cinco fallos sobre la cuenta administrador | API + BD | Misma secuencia (401 x4, 423) y bloqueo real; se restaura despues |
| TC-18 | Admin unico | Contar administradores y comprobar `admin_slot` e indices | BD | Exactamente 1 administrador; `admin_slot` generada + UNIQUE |
| TC-19 | Admin unico | Insertar un segundo administrador dentro de una transaccion | BD | Rechazado con `P2002` sobre `users_admin_slot_key`; rollback sin residuos |
| TC-20 | Admin unico | Verificar que el registro publico nunca crea administradores | API + codigo | `isAdmin` siempre `false` |
| TC-21 | FP-13 | Cuenta con `must_change_password = true`: login y `/me` | API + BD | 200 con `mustChangePassword: true` en ambos |
| TC-22 | FP-13 | Guarda `requireTaskAccess` frente a la temporal pendiente | Unitario (suite) | 403 `PASSWORD_CHANGE_REQUIRED` sobre una ruta sonda; deja pasar sin temporal |
| TC-23 | FP-13 | Pedir `/today` y `/tasks` con la temporal pendiente | API | 404 (endpoints aun no existen); no hay bypass que verificar |
| TC-24 | CA-13 | Mantener la cookie tras reiniciar el proceso de la API | API | `GET /auth/me` sigue devolviendo 200 |
| TC-25 | Contrato | Comparar cada respuesta de `/auth/*` con `openapi.yaml` | Manual | Codigos y cuerpos iguales a los declarados |
| TC-26 | RNF seguridad | Comprobar que la cookie es opaca y en BD solo hay SHA-256 | API + BD | El token de la cookie no es igual al valor almacenado (64 hex) |
| TC-27 | RNF seguridad | Propiedades de la cookie | API | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` persistente, sin `Secure` (HTTP local) |
| TC-28 | CA-12 / CL-20 | Desbloqueo y restablecimiento por el administrador | - | NO VERIFICADO (Slice 6) |
| TC-29 | CA-13 / CA-14 | Cambio de contrasena e invalidacion de sesiones de otros dispositivos | API | VERIFICADO en Slice 5 (2026-11-30): ver `revision-qa.md` Slice 5. PASS por API en vivo |
| TC-30 | CL-22 | Contrasena actual incorrecta al cambiarla cuenta como intento | API | VERIFICADO en Slice 5 (2026-11-30): 4 fallos cuentan y el 5.o bloquea (423). PASS |

## Casos limite y errores

| ID | Escenario | Esperado |
| --- | --- | --- |
| CE-01 | Email con espacios y mayusculas en registro/login | Normalizado antes de validar y comparar |
| CE-02 | `password` de 5 caracteres en login | 400 `VALIDATION_ERROR` (ojo: el contrato no declara 400 para login) |
| CE-03 | `password` ausente en login | 400 con `fieldErrors[0].field = password` |
| CE-04 | Campo extra en el cuerpo de registro | La API lo descarta en silencio y responde 201 (Fastify `removeAdditional`); el contrato no lo especifica |
| CE-05 | Token de sesion inventado | 401 `UNAUTHENTICATED`, sin distinguirlo de "sin cookie" |
| CE-06 | Email inexistente repetido | Nunca 423; mismo 401 que una contrasena mala |
| CE-07 | Cuenta bloqueada con contrasena correcta | 423, nunca 200 |
| CE-08 | Bloqueo caducado sin login intermedio | Se limpia de forma perezosa en el siguiente intento |
| CE-09 | Login correcto tras fallos | Contador a cero |
| CE-10 | Administrador con 5 fallos | Se bloquea igual que un usuario normal |
| CE-11 | Contrasena temporal pendiente | `/me` accesible y con la marca; tareas bloqueadas por guarda (aun sin ruta) |

## Pruebas de API

Endpoints y codigos a ejercitar:

| Endpoint | Codigos esperados | Observaciones |
| --- | --- | --- |
| `POST /api/auth/register` | 201, 400, 409 | Cuerpo `User`; `Set-Cookie` |
| `POST /api/auth/login` | 200, 401, 423 (+ 400 no declarado) | Cuerpo `User`; `Set-Cookie` |
| `POST /api/auth/logout` | 204, 401 | Borra cookie y sesion |
| `GET /api/auth/me` | 200, 401 | Incluye `mustChangePassword` |
| `GET /api/health` | 200 | Precondicion del entorno |

Cabeceras a comprobar en las respuestas de sesion: `Set-Cookie` con `HttpOnly`,
`SameSite=Lax`, `Path=/`, `Max-Age` positivo y sin `Secure`; `Content-Type:
application/json; charset=utf-8` en los cuerpos con contenido.

## Pruebas de regresion

- `npm test` (backend 47 tests / 10 suites + frontend Vitest 2 tests).
- `npm run lint`, `npm run typecheck`, `npm run build` en los dos workspaces.
- `GET /api/health` responde 200 con `{"status":"ok"}` y sin datos de configuracion.
- La migracion `20261114000000_init_users_sessions` sigue aplicada sin drift funcional
  (tablas `users`/`sessions`, indices unicos).
- La API accesible por la interfaz de red local (no solo loopback).
- No hay secretos en los artefactos generados ni en los documentos de QA.

## Entorno y datos

- API en `http://localhost:3010/api`; MariaDB/MySQL local en `localhost:3306`, base `habitude`.
- Se comprueba `GET /api/health` **antes** de probar; si no responde se reporta sin inventar
  resultados.
- Usuarios de prueba desechables con dominio `test.local`, contrasena de prueba no real
  (`Secreta-123`). Se borran al final (y con ellos sus sesiones en cascada).
- No se lee ni se imprime `.env`: los scripts auxiliares reciben `DATABASE_URL` mediante
  `node --env-file-if-exists` y solo imprimen conteos y campos no sensibles (email enmascarado).
- Si una prueba exige modificar el administrador (bloqueo), se restaura su estado
  (`failed_attempts = 0`, `locked_until = NULL`) al terminar.

## Riesgos

- **Estado compartido**: la base de datos local es la real del usuario; cualquier prueba con
  el administrador (bloqueo) debe restaurarse. Riesgo controlado con restauracion explicita.
- **Reloj**: el desbloqueo a los 15 minutos no se puede esperar en una sesion de QA; se
  simula adelantando `locked_until` (no se prueba el paso real del tiempo).
- **Concurrencia**: `failed_attempts` se lee y escribe en dos pasos (deuda declarada por el
  programador); no se prueba carrera de intentos simultaneos.
- **Contrato desalineado**: `servers` apunta a `localhost:3000` y la API escucha en 3010.
- **Entorno inestable**: la instancia de la API puede no estar levantada; se documentara
  cualquier arranque manual de QA.

---

# Plan de pruebas: Slice 3 — Tareas puntuales (CRUD, completado y pendientes)

> Plan de la revision del **Slice 3**. Cubre CA-02, CA-03, CA-09, CA-16 (parte de API), el orden
> P-16, la idempotencia del completado, la edicion de tareas completadas, el rechazo de campos
> extra y las guardas de acceso. Los criterios de Hoy, cambio de contrasena y administracion se
> marcan **NO VERIFICADO** por pertenecer a los slices 4 a 6 (y la UI al 7).

## Alcance

En alcance:

- CA-02: titulo obligatorio (1..120 tras recortar), fecha limite opcional `YYYY-MM-DD`, peso 1..5
  con 3 por defecto; rechazos con campo senalado.
- CA-03: completar guarda fecha y hora de cierre y sale de pendientes.
- CA-09: aislamiento entre usuarios por API (404 indistinguible en GET/PATCH/DELETE/complete).
- CA-16: ultima escritura gana, `version` se incrementa, no hay `409` (incluida concurrencia
  real con peticiones simultaneas).
- P-16: base de pendientes por fecha ascendente y sin fecha al final; `sort=weight`.
- Completado idempotente; `400 TASK_COMPLETED` al editar una completada.
- Campos extra en tareas y auth: `400` con `fieldErrors[].field` = propiedad extra.
- FP-13: `403 PASSWORD_CHANGE_REQUIRED` en rutas de tareas con temporal pendiente (se fuerza el
  flag en BD sobre un usuario desechable, porque el endpoint de administracion es Slice 6).
- Contrato `openapi.yaml` frente a las respuestas reales, incluidas las discrepancias conocidas.
- Regresion: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `/api/health` y
  estado limpio de la base al terminar.

Fuera de alcance (NO VERIFICADO en este plan):

- CA-04 a CA-08 y CA-15/CA-17 de UI, vista Hoy (Slice 4).
- CA-10 (responsive 360 px) y el aviso de refresco de CA-16 (UI, Slice 7).
- CA-12, CA-13 (invalidacion por cambio de contrasena) y CA-14 (slices 5 y 6).
- `403 TASK_ACCESS_FORBIDDEN` del administrador por API (no hay credenciales de administrador
  sin leer `.env`; cubierto por test unitario).

## Estrategia

1. **Estatica**: lectura de `routes/tasks.ts`, `tasks/*` (validacion, orden, servicio, repositorio
   Prisma), `auth/guard.ts`, `http/errors.ts`, `app.ts`, el esquema Prisma y la migracion.
2. **Automatizada**: suite del repositorio (79 tests backend + 2 frontend), lint, typecheck y
   build.
3. **API en vivo** contra `http://localhost:3010/api` con usuarios desechables
   `qa.slice3.*@test.local` y contrasena de prueba. Si `/api/health` no responde, se arranca la
   API desde el build (`npm run start --workspace backend`) y se detiene al final.
4. **Persistencia**: contraste de respuestas con la base (`tasks.completed_at`, `version`,
   `due_date`, conteos) mediante Prisma. No se lee ni imprime `.env`.
5. **Concurrencia**: 10 `PATCH` simultaneos sobre la misma tarea y 2 `complete` simultaneos para
   comprobar incremento atomico de `version` y ausencia de `409`.
6. **Contrato**: comparacion manual de cuerpos y codigos con `openapi.yaml`; se anotan los `400`
   no declarados y los codigos no documentados.
7. **Limpieza**: borrado de todos los usuarios de prueba (cascade de sesiones y tareas) y
   comprobacion de que solo queda el administrador.

## Casos de prueba (Slice 3)

| ID | Criterio | Escenario | Tipo | Resultado esperado |
| --- | --- | --- | --- | --- |
| TC-31 | CA-02 | Crear tarea solo con titulo | API | 201, `weight=3`, `dueDate=null`, `version=1`, `completedAt=null` |
| TC-32 | CA-02 | Crear con fecha `2026-11-20`, peso 5 y espacios laterales en el titulo | API | 201, titulo recortado, fecha y peso conservados |
| TC-33 | CA-02 / CL-02 | Titulo vacio y solo espacios | API | 400, `field=title`, mensaje "El titulo es obligatorio." |
| TC-34 | CA-02 / CA-15 / CL-16 | Titulo de 121 y de 120 caracteres | API | 121 -> 400 `field=title`; 120 -> 201 |
| TC-35 | CA-02 / CL-03 | Pesos 0, 6, 3.5 | API | 400 con `field=weight` y **mensaje que indique el rango 1..5** |
| TC-36 | CA-02 | Fecha limite invalida (`2026-02-30`, formato incorrecto) | API | 400 `field=dueDate` |
| TC-37 | P-16 | Pendientes con fechas 11-20, 11-10, 11-15 y sin fecha | API | Orden 11-10, 11-15, 11-20 y sin fecha al final |
| TC-38 | P-16 | `sort=weight` | API | Peso descendente, empates por fecha y creacion |
| TC-39 | P-16 | Paginacion `limit=3` y cursor opaco | API | Dos paginas sin repetir ni perder elementos; `nextCursor` al final `null` |
| TC-40 | Contrato | Cursor invalido, cursor de otro `sort`, `limit=501`, query no declarada | API | 400 `VALIDATION_ERROR` (anotar si el contrato lo declara) |
| TC-41 | CA-16 | Tres PATCH consecutivos | API + BD | 200, `version` 2, 3, 4; gana el ultimo |
| TC-42 | CA-16 | 10 PATCH simultaneos | API + BD | Todos 200, sin 409, `version` en BD = 1 + 10 |
| TC-43 | CA-03 | Completar tarea pendiente | API + BD | 200, `completedAt` con hora actual, `version` +1, fuera del listado de pendientes |
| TC-44 | Idempotencia / CL-11 | Completar dos veces | API | 200, mismo `completedAt` y `version` |
| TC-45 | Idempotencia / concurrencia | Dos `complete` simultaneos | API + BD | Ambos 200, una sola `completed_at`, `version` +1 |
| TC-46 | P-14 / S-27 | PATCH sobre tarea completada | API | 400 `TASK_COMPLETED`, sin cambios |
| TC-47 | CA-09 | GET/PATCH/DELETE/complete de una tarea ajena | API | 404 `TASK_NOT_FOUND` en los cuatro; tarea intacta |
| TC-48 | CA-09 / CL-09 | GET de id inexistente | API | 404 `TASK_NOT_FOUND` con el mismo mensaje que una ajena |
| TC-49 | Decision 2026-11-14 | Campo extra en `POST /tasks` (`completedAt`) y en `PATCH` (`version`) | API | 400 con `field` = propiedad extra |
| TC-50 | Decision 2026-11-14 | Campo extra en `register` (`isAdmin`) y `login` (`remember`) | API | 400 con `field` = propiedad extra; no crea cuenta |
| TC-51 | FP-13 | Rutas de tareas con `must_change_password` activo | API + BD | 403 `PASSWORD_CHANGE_REQUIRED`; `/auth/me` sigue 200 con la marca |
| TC-52 | FE-15 | Administrador en rutas de tareas | API | 403 `TASK_ACCESS_FORBIDDEN` (NO VERIFICADO por API; test unitario) |
| TC-53 | Contrato | Forma de `Task`, `TaskPage` y `Error` | Manual | Campos y tipos coinciden con `openapi.yaml` |
| TC-54 | Regresion | `GET /tasks` sin cookie | API | 401 `UNAUTHENTICATED` |
| TC-55 | Regresion | `DELETE` propio y repetido | API | 204 y 404 `TASK_NOT_FOUND` |
| TC-56 | CA-10 / CA-16 (UI) | Scroll horizontal a 360 px y aviso de refresco | Manual/Playwright | NO VERIFICADO (UI del Slice 7) |
| TC-57 | CA-04 a CA-08 | Vista Hoy y regla de 8 | API/UI | API VERIFICADA en Slice 4 (2026-11-30): PASS (ver `revision-qa.md` Slice 4). Parte UI sigue NO VERIFICADO (Slice 7) |
| TC-58 | CA-12 / CA-14 | Administracion y cambio de contrasena | API | NO VERIFICADO (slices 5 y 6) |

## Casos limite y errores (Slice 3)

| ID | Escenario | Esperado |
| --- | --- | --- |
| CE-12 | Titulo de 120 con espacios laterales | Se recorta y se acepta |
| CE-13 | `dueDate: null` en PATCH | Limpia la fecha y sube `version` |
| CE-14 | PATCH con cuerpo vacio | 400 (al menos un campo) |
| CE-15 | Id de ruta que no es UUID | 400 de validacion (anotar en contrato) |
| CE-16 | Cursor manipulado o de otro orden | 400 con `field=cursor` |
| CE-17 | Tarea completada editada desde otro dispositivo | 400 `TASK_COMPLETED` |
| CE-18 | Completar o borrar dos veces | Idempotente (completar) / 404 (borrar) |
| CE-19 | Cookie invalida o ausente | 401 `UNAUTHENTICATED` |
| CE-20 | `must_change_password` activo | 403 `PASSWORD_CHANGE_REQUIRED` en todas las rutas de tareas |

## Pruebas de regresion

- `npm test` (backend y frontend), `npm run lint`, `npm run typecheck`, `npm run build`.
- `GET /api/health` = 200 `{"status":"ok"}` y accesible por la interfaz de red local.
- Migracion `20261114020000_add_tasks` aplicada (`prisma migrate status` sin pendientes).
- Base limpia al terminar: 1 usuario (administrador), 0 sesiones, 0 tareas de prueba.
- Sin secretos en los artefactos ni en los informes.

## Entorno y datos (Slice 3)

- API en `http://localhost:3010/api`; MySQL/MariaDB local en `localhost:3306/habitude`.
- Usuarios desechables `qa.slice3.*@test.local` con contrasena de prueba; se borran al terminar.
- FP-13 se prueba forzando `must_change_password` en BD sobre el usuario desechable y
  restaurandolo despues (no se toca el administrador).
- No se lee ni imprime `.env`; los scripts cargan el entorno con `node --env-file-if-exists`.

## Riesgos (Slice 3)

- **Listado en dos tramos sin transaccion**: una pagina puede mezclar instantes bajo escrituras
  concurrentes (deuda declarada).
- **Cursor por offset**: no se prueba a 10.000 tareas (P-11).
- **Suite con repositorio en memoria**: la ruta Prisma se verifica manualmente contra MySQL.
- **Entorno no gestionado**: si la API no esta levantada, QA arranca y detiene su instancia.
- **Contrato desalineado** en los `400` de `GET /tasks` y de las rutas con id no UUID.

---

# Plan de pruebas: re-verificacion de D-04, D-05, D-06 y D-07 (2026-11-17)

Anade a la revision del Slice 3 los casos necesarios para cerrar los cuatro defectos abiertos,
sin repetir el alcance ya cubierto.

## Alcance

- D-04: mensajes claros en la validacion de peso (1..5), fecha limite y titulo (ausente y no
  textual), tanto en `POST /tasks` como en `PATCH /tasks/{id}`.
- D-05: `400` declarado y real en `GET /tasks` (cursor malformado, `limit` fuera de rango, query
  no declarada).
- D-06: `400` declarado y real en `/tasks/{id}` (GET, PATCH, DELETE) y
  `POST /tasks/{id}/complete` cuando el id no es UUID.
- D-07: `TASK_ACCESS_FORBIDDEN` documentado en `openapi.yaml`.
- Regresion: aislamiento entre usuarios, mutacion valida, suite/lint/typecheck/build y base
  limpia al terminar.

## Casos de prueba (re-verificacion)

| Caso | Criterio | Tipo | Esperado |
| --- | --- | --- | --- |
| RV-01 | CL-03/FE-08 (D-04) | API `POST /tasks` | `weight` 0, 6, 3.5 y `"tres"` -> 400 `VALIDATION_ERROR`, `field=weight`, mensaje con el rango 1..5 |
| RV-02 | CL-03/FE-08 (D-04) | API `PATCH /tasks/{id}` | `weight` 0 y 9 -> 400, `field=weight`, mensaje con el rango 1..5 |
| RV-03 | FE-04 (D-04) | API `POST /tasks` | `dueDate` `2026-13-40`, `no-fecha`, `2026-02-30` -> 400, `field=dueDate`, "La fecha limite no es valida." |
| RV-04 | P-06/FE-06 (D-04) | API `POST /tasks` | sin `title` -> 400 "El titulo es obligatorio."; `title` objeto -> 400 "El titulo debe ser un texto de 1 a 120 caracteres."; `title="   "` -> 400 titulo obligatorio |
| RV-05 | Contrato (D-05) | API + contrato | `GET /tasks?cursor=no-es-cursor`, `?limit=501`, `?foo=1` -> 400; `openapi.yaml` declara `400` en `GET /tasks` |
| RV-06 | Contrato (D-06) | API + contrato | `/tasks/abc` en GET/PATCH/complete/DELETE -> 400 `field=id`; `openapi.yaml` declara `400` en las cuatro operaciones |
| RV-07 | Contrato (D-07) | Estatica | `openapi.yaml` documenta `TASK_ACCESS_FORBIDDEN` y `PASSWORD_CHANGE_REQUIRED` en la respuesta de tareas |
| RV-08 | CA-09 / CA-16 | API (regresion) | tarea ajena -> 404 `TASK_NOT_FOUND`; `PATCH` valido -> 200 y `version` incrementada |

## Entorno y datos (re-verificacion)

- API arrancada desde el build (`npm run start --workspace backend`) en 3010; detenida al
  terminar. Usuarios desechables `qa.recheck.*@test.local`, borrados al terminar.
- Sin lectura ni impresion de `.env`; limpieza verificada por conteos (1 usuario, 0 tareas,
  0 sesiones).

---

# Plan de pruebas: cierre D-08 (Hoy) y Slice 5 — Cambio de contrasena propia (2026-11-30)

Complementa el plan del Slice 4 (Hoy) y anade el Slice 5 (cambio de contrasena). No repite el
alcance ya cubierto; solo verifica lo que estaba **NO VERIFICADO** y el defecto documental D-08.

## Alcance

- **D-08 (Hoy, documental)**: que `openapi.yaml` (`getToday`) declare el `400` y que el
  comportamiento en vivo coincida (date ausente, formato invalido, calendario invalido).
- **CA-13 (invalidacion)**: cambio de contrasena desde un dispositivo invalida las sesiones de
  los demas y mantiene viva la del dispositivo actual.
- **CA-14 (cambio propio)**: actual correcta -> cambio; actual incorrecta -> rechazo sin cambio
  y cuenta para bloqueo; nueva `< 6` -> rechazo; sin sesion -> 401; temporal -> se reemplaza,
  `must_change_password` pasa a `false` y desaparece el `403 PASSWORD_CHANGE_REQUIRED`.
- **CL-22 / FE-12**: la contrasena actual incorrecta cuenta como intento; 5 fallos bloquean.
- **Contrato** de `POST /api/auth/change-password`: `204/400/401/423` y forma `Error`.
- **Regresion**: login con la nueva funciona; con la antigua no.

Fuera de alcance: administracion (Slice 6), `403 TASK_ACCESS_FORBIDDEN` por API del
administrador (sigue NO VERIFICADO hasta el Slice 6), UI de cambio de contrasena (Slice 7).

## Casos de prueba (cierre D-08 / Slice 5)

| ID | Criterio | Escenario | Tipo | Resultado esperado |
| --- | --- | --- | --- | --- |
| TC-59 | D-08 | `openapi.yaml` `getToday` declara `400` | Manual (contrato) | La operacion declara `400` con `date` ausente/invalido |
| TC-60 | D-08 | `GET /today` sin `date`, `date=no-es-fecha`, `date=2026-02-30` | API | `400 VALIDATION_ERROR`, `field=date`, coincide con el contrato |
| TC-61 | CA-13 | Dos sesiones del mismo usuario (A y B); cambiar desde A | API + BD | A sigue 200; B pasa a 401 `UNAUTHENTICATED`; en BD queda 1 sesion |
| TC-62 | CA-14 | Cambio valido con actual correcta y nueva >= 6 | API | 204 sin cuerpo; login con la nueva 200; con la antigua 401 |
| TC-63 | CA-14 | Nueva de 5 caracteres | API | 400 `VALIDATION_ERROR`, `field=newPassword`; la contrasena no cambia |
| TC-64 | CA-14 | Sin cookie / sin sesion | API | 401 `UNAUTHENTICATED`; no cambia nada |
| TC-65 | CA-14 / FP-13 | Cuenta con temporal pendiente: cambiar sin `currentPassword` | API + BD | 204; `must_change_password=false`; `/tasks` deja de dar 403; login con la nueva 200 y con la temporal 401 |
| TC-66 | CL-22 / FE-12 | Actual incorrecta repetida 4 veces y quinta vez | API + BD | 400 `CURRENT_PASSWORD_INCORRECT` con contador creciente; 5.a = 423, contador 0, bloqueo activo |
| TC-67 | CA-11 / CL-22 | Actual correcta estando bloqueado | API | 423 `ACCOUNT_LOCKED`, mensaje sin tiempo |
| TC-68 | Contrato | Cambio con campo extra | API | 400 `VALIDATION_ERROR`, `field` = propiedad extra |

## Entorno y datos (cierre D-08 / Slice 5)

- API arrancada desde el build (`npm run start --workspace backend`) en 3010; detenida al
  terminar. `GET /api/health` = 200 al inicio.
- Usuarios desechables `qa.slice5.*@test.local` / `qa.d08.*@test.local`, borrados al terminar.
- Para la temporal se forzo `must_change_password = true` **directamente en BD** sobre un usuario
  desechable (no hay endpoint hasta el Slice 6) y el cambio posterior lo devolvio a `false`.
- Sin lectura ni impresion de `.env`; los scripts cargaron el entorno con
  `node --env-file-if-exists` y solo imprimieron estados HTTP, codigos, `fieldErrors` y conteos.
  Scripts temporales eliminados al terminar.

## Resultados

Los casos TC-59 a TC-68 quedaron **PASS**. Detalle y evidencia en
`revision-qa.md` (secciones "Slice 4 — cierre D-08" y "Slice 5 — Cambio de contrasena").
