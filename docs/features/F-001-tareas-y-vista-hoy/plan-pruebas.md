---
feature_id: F-001
owner: qa
estado: parcial
actualizado: 2026-12-01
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

# Plan de pruebas: Slice 6 — Administracion de cuentas (backend, sin UI) (2026-11-30)

Complementa los planes anteriores. Verifica CA-12, CL-20, CL-28, CL-29, FE-15, FE-16, FE-17 y
S-30 a S-33, ademas de la guarda `403 TASK_ACCESS_FORBIDDEN` del administrador por API (CA-09),
el contrato de `/api/admin/*` y la no exposicion de tareas. No repite lo ya cubierto.

## Alcance

- Listado de cuentas (`GET /api/admin/accounts`), desbloqueo (`POST .../unlock`) y
  restablecimiento con temporal (`POST .../reset-password`) segun `docs/api/openapi.yaml`.
- Guarda de administracion: `401 UNAUTHENTICATED` sin sesion; `403 ADMIN_ACCESS_REQUIRED` para
  usuario no administrador.
- Desbloqueo antes de los 15 minutos (CL-20) y desbloqueo de la propia cuenta administradora (S-33).
- Temporal: mostrada una sola vez, guardada hasheada, `must_change_password = true`, obliga al
  cambio antes de tareas (S-30), invalida todas las sesiones de la cuenta objetivo (S-32).
- Restablecimiento que **no** altera el bloqueo (CL-28, P-20).
- `404 ACCOUNT_NOT_FOUND` para id desconocido sin crear nada (CL-29, FE-17).
- `403 TASK_ACCESS_FORBIDDEN` del administrador en `/tasks` y `/today` (CA-09, FE-15).
- Las respuestas de administracion no exponen tareas ni campos fuera de `AccountSummary`.
- La contrasena temporal no aparece en logs.
- Contrato: coincidencia de codigos HTTP; los codigos `ADMIN_ACCESS_REQUIRED` y
  `ACCOUNT_NOT_FOUND` **no** estan enumerados en `openapi.yaml` (se verifica su existencia en vivo).

Fuera de alcance: UI de administracion (Slice 7), helmet/rate-limit, PWA y E2E.

## Casos de prueba (Slice 6)

| ID | Criterio | Escenario | Tipo | Resultado esperado |
| --- | --- | --- | --- | --- |
| TC-69 | CA-12 / CL-20 | Cuenta bloqueada (5 fallos); admin la desbloquea antes de 15 min | API + BD | `204` vacio; `failed_attempts=0`, `locked_until=null`; el login vuelve a funcionar |
| TC-70 | CA-12 / S-31 | Restablecimiento de contrasena | API + BD | `200 { temporaryPassword }`, >= 6 caracteres, guardada **hasheada**, `must_change_password=true` |
| TC-71 | S-32 | Restablecer a una cuenta con 2 sesiones abiertas | API + BD | Ambas sesiones dejan de valer (`/me` 401); 0 sesiones de la cuenta |
| TC-72 | S-30 / FP-13 | Entrar con la temporal y llamar `/tasks` antes de cambiarla | API | `403 PASSWORD_CHANGE_REQUIRED`; tras cambiarla, `/tasks` pasa a 200 |
| TC-73 | CL-28 / P-20 | Restablecer una cuenta bloqueada | API | El bloqueo se conserva; la temporal da `423 ACCOUNT_LOCKED` hasta desbloquear; ya no al desbloquear |
| TC-74 | S-33 / P-21 | 5 fallos sobre la cuenta administrador y desbloqueo de si mismo | API + BD | Mismas reglas de bloqueo; el admin puede desbloquear su propia cuenta (204) |
| TC-75 | CL-29 / FE-17 | `unlock`/`reset-password` con id inexistente | API | `404 ACCOUNT_NOT_FOUND`; no se crea nada |
| TC-76 | FE-16 | Los tres endpoints sin cookie | API | `401 UNAUTHENTICATED` |
| TC-77 | FE-15 / FE-16 | Los tres endpoints con sesion de usuario normal | API | `403 ADMIN_ACCESS_REQUIRED`; no cambia nada |
| TC-78 | CA-09 / FE-15 | Administrador sobre `/tasks` y `/today` | API | `403 TASK_ACCESS_FORBIDDEN` |
| TC-79 | FE-15 / P-08 | Forma del listado de cuentas | API | Solo `id,email,locked,mustChangePassword`; sin tareas ni contadores |
| TC-80 | S-31 | Logs emitidos durante el restablecimiento | Logs | No contienen la temporal ni el hash |
| TC-81 | Contrato | Comparar `/api/admin/*` con `openapi.yaml` | Manual | `200/204/401/403/404` coinciden; `ADMIN_ACCESS_REQUIRED` y `ACCOUNT_NOT_FOUND` no enumerados |
| TC-82 | Regresion | `401/403` en vivo con API arrancada desde build | API | Conforme |

## Entorno y datos (Slice 6)

- API arrancada desde el build (`npm run start --workspace backend`) en 3010; `GET /api/health` =
  200; detenida al terminar. El arranque cargo `.env` internamente; QA no leyo `.env`.
- Usuario desechable `qa.slice6.<ts>@test.local`, borrado al terminar (usuario + sesiones).
- **Sin credencial de administrador**: no se leyo `.env` ni se adivino la contrasena. Las rutas
  admin autenticadas y la guarda CA-09 quedan para repeticion cuando el PM facilite la credencial.
- Scripts temporales de smoke/limpieza en `backend/scripts/` eliminados al terminar.

## Resultados

Los casos con sesion de administrador se cubren por tests de integracion (Fastify `inject` +
repositorios en memoria). TC-76 a TC-79 y TC-82 se verificaron ademas por API en vivo. TC-78,
y la parte en vivo de TC-69 a TC-75, quedan **NO VERIFICADO** por falta de credencial. Detalle en
`revision-qa.md` (seccion "Slice 6 — Administracion de cuentas").

---

# Plan de pruebas: Slice 7 — Interfaz Angular E2E contra API y MySQL reales (2026-12-01)

Complementa los planes anteriores con la verificacion **en navegador** (Playwright) de la SPA
Angular contra el backend y MySQL reales. No repite la logica ya cubierta por API en slices previos;
verifica la interfaz y los flujos de extremo a extremo.

## Alcance

- Arranque de API (build, 3010) y frontend (`ng serve`, 4200, proxy `/api` -> 3010); `GET
  /api/health` 200 en ambos.
- CA-01 (registro y login desde navegador, error generico), CA-02 (formulario de tarea: titulo
  obligatorio junto al campo, peso por defecto 3), CA-03 (completar y salir de pendientes).
- CA-04 a CA-08 (Hoy en UI: vencidas primero, sin relleno, maximo 8, aviso "Hay mas tareas para
  hoy", accion "Ver todas las pendientes"; listado completo en `/pending`).
- CA-09 (aislamiento entre dos usuarios en navegador), CA-10 (360 px sin scroll horizontal en
  login/Hoy/pendientes/formulario/administracion y zoom/texto 200 % en Hoy), CA-11 (bloqueo en UI),
  CA-13/CA-14 (cambio de contrasena e invalidacion de la otra sesion), FP-13 (temporal obligatoria),
  CA-16 (aviso de refresco por version).
- Administracion en UI (listado, desbloqueo, restablecimiento temporal mostrada una vez/no
  persistida, admin sin botones de tareas) y cierre en vivo del Slice 6
  (`403 TASK_ACCESS_FORBIDDEN`).
- Accesibilidad basica: etiquetas visibles y asociadas, foco, anuncios `alert`/`status`, areas
  tactiles de 44 px.

Fuera de alcance: helmet/rate-limit, servido estatico de la SPA por Fastify, PWA instalable.

## Estrategia

1. **Automatizada**: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` en verde.
2. **E2E en navegador (Playwright)**: un contexto de navegador aislado por sesion (usuario A,
   usuario B, invitado, segundo dispositivo de A) para no mezclar cookies. Datos sembrados por API
   desde el propio contexto para controlar fechas/pesos.
3. **Persistencia**: contraste con MySQL (tareas, `completed_at`, `version`, `must_change_password`)
   mediante script temporal de lectura/limpieza con Prisma (sin imprimir `.env`).
4. **Accesibilidad/responsive**: medicion de `scrollWidth` vs `innerWidth` a 360 px y con
   zoom/texto al 200 %; alturas de controles (44 px); `label[for]` = `id`; roles de anuncio.
5. **Administracion**: requiere credencial. Si no se dispone de ella sin leer `.env`, se marca
   **NO VERIFICADO** (no se usa una pestana con `/api` simulado como evidencia).
6. **Limpieza**: borrado de usuarios `qa.slice7.*` (cascade de tareas y sesiones), comprobacion de
   base limpia y detencion de los servidores arrancados por QA.

## Casos de prueba (Slice 7)

| ID | Criterio | Escenario | Tipo | Resultado esperado |
| --- | --- | --- | --- | --- |
| TC-83 | CA-01 | Registro de usuario nuevo desde `/register` (navegador) | E2E | 201 y aterriza en Hoy vacio (FA-01) |
| TC-84 | CA-01 | Login desde navegador con credenciales correctas | E2E | 200 y aterriza en Hoy |
| TC-85 | CA-01 | Login con contrasena incorrecta | E2E | Mensaje generico `role=alert` "Email o contrasena incorrectos." |
| TC-86 | CA-01 | Registro con email ya existente | E2E/API | Error junto al campo email; no crea segunda cuenta |
| TC-87 | CA-02 | Formulario de tarea: peso por defecto y titulo vacio | E2E | Peso 3 preseleccionado; error de titulo junto al campo |
| TC-88 | CA-02 | Crear tarea valida (peso/fecha) | E2E | 201 y vuelve a Hoy/pendientes con la tarea |
| TC-89 | CA-03 | Completar tarea desde pendientes | E2E + BD | Sale de pendientes; `completedAt` con hora; `version` +1 |
| TC-90 | CA-04 | Hoy: vencidas antes que las de hoy | E2E | Orden vencidas -> hoy; subtitulo con dia local |
| TC-91 | CA-05 | Hoy excluye sin fecha y futuras | E2E | No aparecen aun con peso alto |
| TC-92 | CA-06 | Hoy con 10 candidatas | E2E | Muestra como maximo 8 |
| TC-93 | CA-07 | Mas de 8: top por peso + aviso | E2E | 8 de mayor peso; aviso `role=status` |
| TC-94 | CA-08 | "Ver todas las pendientes" | E2E | Abre `/pending` con las excluidas de Hoy |
| TC-95 | CA-09 | Usuario B opera sobre tarea de A | E2E/API | 404 `TASK_NOT_FOUND`; B no ve tareas de A |
| TC-96 | CA-10 | 360 px en login/Hoy/pendientes/formulario | E2E | `scrollWidth == innerWidth`; controles 44 px |
| TC-97 | CA-10 | 360 px en `/admin` | E2E | Sin scroll horizontal (requiere credencial) |
| TC-98 | CA-10 | Zoom/texto 200 % en Hoy | E2E | Sin scroll horizontal, acciones presentes |
| TC-99 | CA-11 | 5 intentos fallidos en UI | E2E | 4 genericos + 5.o "Cuenta bloqueada temporalmente." sin tiempo |
| TC-100 | CA-13 | Cambio desde A invalida otra sesion (B) | E2E/API | A sigue; B -> 401 |
| TC-101 | CA-14 | Nueva corta, cambio valido, sin sesion | E2E/API | Mensaje minimo 6; cambia; antigua 401 / nueva 200; sin sesion 401 |
| TC-102 | FP-13 | Estado con temporal pendiente | E2E/API | Redirige a cambio; sin tareas (403); tras cambiar, acceso |
| TC-103 | CA-16 | Escritura remota y "Actualizar" en Hoy | E2E | Banner de refresco; ultima escritura gana; sin 409 |
| TC-104 | CA-12 | Listado, desbloqueo y restablecimiento (admin) | E2E | Temporal mostrada una vez, no persistida; sin botones de tareas |
| TC-105 | Slice 6 | `403 TASK_ACCESS_FORBIDDEN` del admin en `/tasks` y `/today` | E2E/API | 403 con sesion de administrador |
| TC-106 | Accesibilidad | Etiquetas, foco, anuncios y 44 px | E2E | Conforme |
| TC-107 | Accesibilidad/UX | Navegacion directa a `/register` | E2E | Muestra el registro (si redirige a `/login`, defecto) |

## Entorno y datos (Slice 7)

- API desde build en 3010 y frontend `ng serve` en 4200 (proxy `/api` -> 3010); `GET /api/health`
  200 en ambos; detenidos al terminar.
- Usuarios desechables `qa.slice7.*@test.local`, contrasenas no reales
  (`Secreta-123`, `NuevaClave-456`, `B-Nueva-789`); borrados al terminar (cascade de tareas y
  sesiones).
- Sin lectura ni impresion de `.env`; scripts temporales de lectura/limpieza eliminados.
- **Administracion**: sin credencial no se leyo `.env`; los casos `TC-97`, `TC-104` y `TC-105`
  quedan **NO VERIFICADO** en vivo hasta que el PM facilite el acceso por un canal seguro.
- No se usa como evidencia una pestana `/admin` con `/api` simulado (sesion residual de Playwright).

## Resultados

Ver `revision-qa.md` (seccion "Slice 7 — Interfaz Angular"). Los criterios de usuario (TC-83 a
TC-102, TC-103 y TC-106) quedaron **PASS**; TC-97, TC-104 y TC-105 (administracion) quedaron
**NO VERIFICADO**; TC-107 destapo el defecto **D-09** (navegar/refrescar `/register` redirige a
`/login`). El 360 px de login/Hoy/pendientes/formulario y la accesibilidad basica se verificaron.
