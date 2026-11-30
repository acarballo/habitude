---
feature_id: F-001
owner: qa
estado: parcial
actualizado: 2026-11-30
---

# Revision QA: Tareas puntuales y vista Hoy

> Este informe acumula las revisiones parciales del feature F-001:
> **Slice 2 (usuarios y autenticacion)**, **Slice 3 (tareas puntuales)** y su
> **re-verificacion del 2026-11-17** (correcciones D-04 a D-07, al final del documento). Cada
> seccion incluye su propio veredicto. F-001 sigue **incompleto**:
> los slices 4 (Hoy), 5 (contrasenas), 6 (administracion) y la UI del Slice 7 no estan implementados.

## Slice 2 — Usuarios y autenticacion (revision del 2026-11-14)

## Resumen

Revision **parcial** del Slice 2 sobre la API en ejecucion y la base de datos local.

- Criterios en alcance del slice **PASS**: CA-01 completo; CA-11 completo; CA-13 en su parte
  de persistencia y logout; administrador unico; unicidad a nivel de base de datos; sesiones
  opacas y cookie correcta; preparacion de FP-13.
- **NO VERIFICADO** por no estar implementado en este slice: CA-12 (desbloqueo y
  restablecimiento por administrador), CA-14 (cambio de contrasena), CL-20, CL-22 y la
  invalidacion de sesiones al cambiar contrasena (CA-13).
- **Una discrepancia de contrato** (severidad baja): `/api/auth/login` puede responder
  `400` y `openapi.yaml` no lo declara; ademas `servers` apunta a `localhost:3000` mientras la
  API escucha en 3010 (ya reportado por el programador).
- Sin defectos de comportamiento detectados en el codigo de autenticacion.
- Suite, lint, typecheck y build en verde. Base de datos limpia al terminar (1 usuario: el
  administrador; 0 sesiones; sin datos de prueba).

## Resultado por criterio

> Convencion: `T01..T19` son bloques de la suite HTTP ejecutada por QA; `TC-xx` son casos del
> `plan-pruebas.md`.

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| CA-01 registro libre, login, email duplicado, credenciales incorrectas | PASS | T01 (201 + `isAdmin:false`), T02 (409 `EMAIL_ALREADY_REGISTERED` con email en mayusculas/espacios), T03 (400 email invalido), T04 (400 contrasena < 6), T05 (200), T10 y T11 (401 identico). Test `auth-register.test.ts` / `auth-login.test.ts` |
| CA-11 cinco fallos, bloqueo 15 min, rechazo con contrasena correcta, mensaje sin tiempo, desbloqueo, contador | PASS | T12 (secuencia 401,401,401,401,423; `failed_attempts=0`, `locked_until=+15 min`), T12 (contrasena correcta durante bloqueo = 423), T12 (mensaje `Cuenta bloqueada temporalmente.` sin tiempo), T14/T15 (desbloqueo y `failed_attempts=0`), T16 (admin se bloquea igual, restaurado). Tests `auth-login.test.ts` (5 casos) |
| CA-12 desbloqueo y restablecimiento por administrador | NO VERIFICADO | No implementado (Slice 6). No existen endpoints de administracion en `openapi.yaml` ni en `routes/` |
| CA-13 persistencia de sesion y logout por dispositivo | PASS | TC-24 (login, reinicio del proceso, `GET /auth/me` sigue 200), T09 (logout 204 y 401 posterior; sesion borrada), TC-27 (`Max-Age=34560000`, `HttpOnly`, `SameSite=Lax`, `Path=/`), TC-26 (en BD solo SHA-256 de 64 hex distinto del token) |
| CA-13 invalidacion de sesiones de otros dispositivos al cambiar contrasena | NO VERIFICADO | Depende de `change-password` (Slice 5), no implementado |
| CA-14 cambio de contrasena propia | NO VERIFICADO | No implementado (Slice 5); `/auth/change-password` esta en el contrato pero no en `routes/auth.ts` |
| CL-19 cinco fallos, bloqueo y reinicio del contador | PASS | T12, T14, T15, T16 |
| CL-20 desbloqueo por el administrador | NO VERIFICADO | Slice 6 |
| CL-21 email no registrado no bloquea nada y responde igual | PASS | T13 (5 intentos `401 INVALID_CREDENTIALS` identicos) y `cuentaCreada:false`; T11 confirma que el email inexistente da el mismo 401; el codigo ejecuta un argon2 ficticio para igualar tiempos (`service.ts`) |
| CL-22 contrasena actual incorrecta cuenta como intento | NO VERIFICADO | Depende de `change-password` (Slice 5) |
| FP-13 `must_change_password` visible en login y `/me` | PASS | TC-21: login 200 `mustChangePassword:true`, `/me` 200 `mustChangePassword:true` |
| FP-13 rechazo `403 PASSWORD_CHANGE_REQUIRED` en operaciones de tareas | NO VERIFICADO | La guarda existe (`guard.ts:45`) y esta probada con una ruta sonda en `auth-session.test.ts:139` (403 con temporal, deja pasar sin temporal), pero **no esta cableada a ninguna ruta real**: `GET /api/today` y `GET /api/tasks` devuelven 404 (T23 de la suite HTTP; TC-23 del plan). No hay forma de verificar el 403 por API hasta el Slice 3/4 |
| Administrador unico: existe uno creado | PASS | Consulta a BD: `total users: 1`, `admins: 1`, `mustChangePassword:false`, `sessions:0`; arranque registra `Administrador ya provisionado.` |
| No se puede crear un segundo administrador por registro | PASS | T01 y TC-20: `isAdmin:false` siempre; test `auth-register.test.ts` "nunca crea administradores por la via publica" |
| Unicidad del administrador a nivel de base de datos | PASS | `admin_slot` = `tinyint(4) STORED GENERATED`; indices unicos `users_admin_slot_key` y `users_email_key`; insertar un segundo admin en transaccion devuelve `P2002 users_admin_slot_key`; tras rollback 1 usuario/1 admin |
| Contrato de `/api/auth/*` (codigos y forma) | FAIL | Formas de cuerpo y codigos declarados coinciden (201/200/204/401/409/423), pero: (1) `/auth/login` responde 400 `VALIDATION_ERROR` y el contrato solo declara 200/401/423 (D-01); (2) `servers.url` = `http://localhost:3000/api` frente al 3010 real (D-02). Detalle en "Defectos" |
| RNF seguridad: sesiones opacas y cookie | PASS | TC-26 y TC-27 |

> Nota de alcance: dado que CA-03 a CA-10, CA-15 y la parte de tareas siguen sin implementar,
> **el feature F-001 no puede aprobarse** aunque este slice pase.

## Evidencia detallada (entorno)

- `GET http://localhost:3010/api/health` respondio `200 {"status":"ok"}` al inicio de la
  revision. En la siguiente comprobacion (pocos minutos despues) el puerto **dejo de estar a
  la escucha** (`curl` exit 7, `netstat` sin 3010). No se pudo determinar la causa (proceso
  ajeno detenido).
- Para no inventar resultados, QA levanto una instancia desde el build del repositorio:
  `npm run start` (workspace `backend`, `node --env-file-if-exists=../.env dist/server.js`).
  Salida: `[arranque] Conexion a la base de datos verificada (localhost:3306/habitude).`,
  `[arranque] Administrador ya provisionado.`, `API de Habitude escuchando` en 3010.
- Acceso por red local: `curl http://<IP_RED_LOCAL>:3010/api/health` → 200 (ademas de
  `0.0.0.0:3010` en `netstat`).
- Al terminar, QA **detuvo la instancia que arranco** (sin dejar procesos propios). El
  entorno queda sin API en 3010; el PM/usuario debe arrancarla con `npm run dev`.
- Habia ademas una instancia Fastify ajena en el puerto 3000 (responde 404 con formato de
  error distinto, no es este proyecto); no se toco.

## Comandos ejecutados

| Comando | Resultado exacto |
| --- | --- |
| `curl -s -i http://localhost:3010/api/health` | `HTTP/1.1 200 OK` + `{"status":"ok"}` |
| `npm test` | exit 0. Backend `tests 47 / suites 10 / pass 47 / fail 0 / duration_ms 565.35`; frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run lint` | exit 0. Backend sin salida; frontend `All files pass linting.` |
| `npm run typecheck` | exit 0. Backend y frontend sin salida |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`; frontend `Initial total 190.77 kB` (52.20 kB estimados) |
| Suite HTTP de QA (Node + `fetch` + Prisma, 20 comprobaciones: T01, T01b y T02..T19) | Todo conforme salvo las discrepancias D-01/D-03; ver evidencia por criterio |
| Consulta a BD (conteo de usuarios, `information_schema`, intento de segundo admin) | `total users: 1`, `admins: 1`, `sessions: 0`; `admin_slot` `tinyint(4) STORED GENERATED`; `users_admin_slot_key`/`users_email_key` `NON_UNIQUE=0`; segundo admin → `P2002 users_admin_slot_key`; tras rollback 1 usuario |
| Reinicio de la API y `GET /auth/me` con la cookie previa | 200 (persistencia) |
| Limpieza final | T19 `eliminados: 5`; comprobacion posterior `usuarios: 1`, `sesiones: 0` |

Salidas literales mas relevantes de la suite HTTP:

```
T01 register 201 {"id":"fb8d545a-...","email":"qa.u1...@test.local","isAdmin":false,"mustChangePassword":false}
     Set-Cookie: session=...; Max-Age=34560000; Path=/; HttpOnly; SameSite=Lax
T02 register duplicado 409 {"code":"EMAIL_ALREADY_REGISTERED","message":"Ya existe una cuenta con este email."}
T07 me sin cookie 401 {"code":"UNAUTHENTICATED","message":"Sesion no valida."}
T10 login mala 401 {"code":"INVALID_CREDENTIALS","message":"Email o contrasena incorrectos."}
T11 login inexistente 401 {"code":"INVALID_CREDENTIALS","message":"Email o contrasena incorrectos."}
T12 secuencia: 401,401,401,401,423 {"code":"ACCOUNT_LOCKED"} ; correcta bloqueada: 423
     BD: failedAttempts 0, lockedUntil +15 min
T13 email inexistente x5: 401:INVALID_CREDENTIALS x5 ; cuentaCreada false
T14 fallos previos 3 -> login 200 -> contador 0
T15 locked_until en pasado -> login 200, contador 0, lockedUntil null
T16 admin: 401,401,401,401,423 ; bloqueadoTrasCinco true ; restaurado true
T17 login 200 mustChangePassword true ; me 200 true ; /today 404 ; /tasks 404
T18 login password 5 -> 400 VALIDATION_ERROR ; logout sin sesion 401 ; token invalido 401
T19 eliminados 5 ; usuariosRestantes 1 ; sesionesRestantes 0
```

## Defectos encontrados

| ID | Severidad | Descripcion | Pasos de reproduccion |
| --- | --- | --- | --- |
| D-01 | Baja (documental) | `/api/auth/login` puede responder `400 VALIDATION_ERROR` (contrasena < 6 o ausente) pero `openapi.yaml` solo declara 200/401/423 para login. Un cliente generado desde el contrato no contempla 400 | 1) `POST /api/auth/login` con `{"email":"x@test.local","password":"abc"}`. 2) Observado: 400 con `fieldErrors[0].field=password`. 3) Contrato: respuestas 200/401/423 |
| D-02 | Baja (documental) | `openapi.yaml` declara `servers[0].url = http://localhost:3000/api`, pero la API usa `PORT=3010`. Ya reportado por el programador; el arquitecto es el dueno del archivo | 1) Leer `docs/api/openapi.yaml` `servers`. 2) `netstat`/`curl` muestran la API en 3010 |
| D-03 | Informativa | El registro con un campo extra (`foo`) responde **201 descartando el campo** (comportamiento por defecto de validacion de Fastify, que elimina propiedades adicionales). El contrato no define `additionalProperties` en `Credentials`, por lo que no hay incumplimiento literal, pero el comportamiento no esta documentado | 1) `POST /api/auth/register` con `{"email":"...","password":"Secreta-123","foo":"bar"}`. 2) Observado: 201 y el campo no se guarda |

Ninguno de los tres defectos afecta al comportamiento funcional de `CA-01`, `CA-11` ni a la
seguridad de las sesiones. D-01 y D-02 son de contrato/documentacion.

## Cobertura y riesgos residuales

Cobertura:

- CA-01: cubierto por API en vivo y por tests automatizados.
- CA-11: cubierto por API en vivo (incluido el administrador) y por tests automatizados.
- FP-13: cubierto en `/me` y a nivel unitario; el 403 real no es verificable por API.
- Unicidad del administrador: cubierta en BD con intento real y rollback; **no automatizada**
  (el test de migracion solo comprueba el SQL, no el motor).
- No cubierto: CA-12, CA-14, CL-20, CL-22, invalidacion de sesiones por cambio de contrasena
  y todas las rutas de tareas/Hoy.

Riesgos residuales:

- **Bloqueo no atomico**: `failed_attempts` se lee y escribe en dos pasos; dos intentos
  simultaneos podrian perder una cuenta. Aceptado a esta escala por el programador; no
  probado.
- **Desbloqueo a los 15 minutos**: verificado simulando `locked_until` en el pasado, no
  esperando el tiempo real.
- **Sin rate-limit por IP**: el bloqueo es por cuenta, no por origen; pendiente del Slice 7.
- **Tests de auth con repositorios en memoria**: la suite no ejerce MySQL real; la
  verificacion contra el motor la hizo QA manualmente.
- **Entorno no gestionado**: la API puede estar caida/dejar de estar en marcha; QA arranco y
  detuvo su propia instancia, lo que debe tenerse en cuenta al reproducir.
- **Datos locales**: las pruebas tocaron la cuenta administrador (bloqueo) y se restauro su
  estado; no quedaron usuarios de prueba.

## Veredicto

**Veredicto del Slice 2: PASS** (sin defectos funcionales bloqueantes; dos discrepancias de
contrato de severidad baja).

**Veredicto de F-001: FAIL** (incompleto). No puede aprobarse el feature porque CA-03 a CA-10,
CA-12, CA-14 y CA-15 no tienen evidencia: los slices 3 a 6 no estan implementados.

## Que falta para PASS

Para el Slice 2 (si el PM quiere cerrar la discrepancia de contrato antes de aceptarlo):

1. Que el arquitecto declare `400` en `/auth/login` de `openapi.yaml` o que el programador
   limite el login a no devolver 400 (decision de contrato; no es cambio de QA).
2. Que el arquitecto corrija `servers.url` a `http://localhost:3010/api` (o documente el
   puerto real).
3. Opcional: documentar que los campos extra se descartan o activar rechazo explicito.

Para aprobar F-001 completo:

1. Slice 3 y 4: tareas y vista Hoy, con la guarda `requireTaskAccess` cableada y probada por
   API (FP-13) y evidencia de CA-02 a CA-10.
2. Slice 5: `change-password`, invalidacion de sesiones de otros dispositivos y CL-22 (CA-13
   completo y CA-14).
3. Slice 6: administracion (desbloqueo y restablecimiento), con evidencia de CA-12 y CL-20.
4. Repetir este informe con los criterios hoy NO VERIFICADO.

---

## Slice 3 — Tareas puntuales: CRUD, completado y pendientes (revision del 2026-11-14)

### Resumen

Revision **parcial** del Slice 3 sobre la API en ejecucion (`http://localhost:3010`), la base de
datos local y la suite automatizada.

- **PASS**: CA-02 en su parte funcional (crear con titulo obligatorio, fecha opcional y peso
  1..5 con 3 por defecto; rechazos correctos), CA-03, CA-09, CA-16 en su parte de API, orden
  P-16, completado idempotente, `400 TASK_COMPLETED` al editar una completada, rechazo de
  campos extra en tareas y auth, guarda FP-13 (`403 PASSWORD_CHANGE_REQUIRED`) y ausencia de
  regresiones (lint, typecheck, 79 tests de backend, 2 de frontend y build en verde).
- **FAIL**: el mensaje de rechazo del **peso** fuera de rango es generico ("El valor no es
  valido.") y no indica el rango 1..5 que exige CL-03/FE-08 (D-04, severidad baja); y el
  contrato no declara varios `400` que la API devuelve de forma reproducible (D-05, D-06) ni
  documenta `TASK_ACCESS_FORBIDDEN` (D-07, informativa).
- **NO VERIFICADO**: CA-10 (UI sin pantallas de tareas), CA-04 a CA-08 y CA-15 en UI (Slice 4),
  CA-12 y CA-14 (slices 5 y 6), el `403 TASK_ACCESS_FORBIDDEN` del administrador por API (no hay
  credenciales de administrador sin leer `.env`; existe test unitario) y el aviso de refresco
  de CA-16 en cliente (UI, Slice 7).
- **Regresiones documentales resueltas** respecto del informe del Slice 2: D-01 (`/auth/login`
  ya declara 400 en `openapi.yaml`), D-02 (`servers.url` ya es `http://localhost:3010/api`) y
  D-03 (los campos extra ya se rechazan con 400).

### Entorno de la revision

- `GET http://localhost:3010/api/health` **no respondia** al inicio (curl exit 7; nada en
  escucha). QA levanto una instancia desde el build del repositorio:
  `npm run start --workspace backend` (`node --env-file-if-exists=../.env dist/server.js`).
  Salida: `[arranque] Conexion a la base de datos verificada (localhost:3306/habitude).`,
  `[arranque] Administrador ya provisionado.`, `API de Habitude escuchando` en 3010.
- `GET http://localhost:3010/api/health` = `200 {"status":"ok"}`; acceso por red local
  `http://<IP_RED_LOCAL>:3010/api/health` = `200`.
- Al terminar, QA **detuvo la instancia que arranco** (`taskkill` sobre el PID en escucha en
  3010). El puerto queda libre; lo arranca el PM/usuario con `npm run dev`.
- No se leyo ni se imprimio `.env`: los scripts auxiliares cargaron el entorno con
  `node --env-file-if-exists=.env` y solo imprimieron conteos, codigos HTTP y campos no
  sensibles. Usuarios de prueba desechables `qa.slice3.*@test.local`, borrados al terminar.

### Resultado por criterio

> Convencion: `S3-xx` son bloques de la suite HTTP/BD ejecutada por QA en esta revision.

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| CA-02 crear con titulo obligatorio, fecha limite opcional y peso 1..5 (3 por defecto) | PASS | S3-01 (registro de usuarios desechables `201`), S3-02 (`{title:"Pagar seguro"}` -> `201`, `weight=3`, `dueDate=null`, `version=1`, `completedAt=null`), S3-03 (`title:"  Renovar DNI  ", dueDate:"2026-11-20", weight:5` -> `201`, `title="Renovar DNI"` recortado, `dueDate="2026-11-20"`, `weight=5`), S3-04a (titulo vacio/solo espacios -> `400`, `field=title`, "El titulo es obligatorio."), S3-04b (121 caracteres -> `400`, `field=title`, "No puede superar 120 caracteres."; 120 exactos -> `201`). Tests `tasks-crud.test.ts` (5 casos) |
| CA-02 mensaje de rechazo del peso "claro" con el rango (CL-03, FE-08) | FAIL | S3-05: pesos `0`, `6` y `3.5` responden `400 VALIDATION_ERROR` con `field=weight`, pero el mensaje es **"El valor no es valido."** (mensaje generico del `error-handler` para `minimum`/`maximum`/`type`). La validacion de dominio, que si emite "El peso debe ser un numero entero entre 1 y 5.", nunca llega al cliente por API porque Ajv la corta antes. Defecto D-04 |
| CA-03 completar guarda fecha y hora de cierre y sale de pendientes | PASS | S3-10: `POST /tasks/{id}/complete` -> `200`, `completedAt=2026-11-14T12:31:10.116Z` (dentro del intervalo de la peticion), `version` incrementada; `GET /tasks` ya no lo incluye; `GET /tasks/{id}` lo devuelve completado. S3-18: en BD `completed_at` coincide con la respuesta y el conteo de pendientes coincide con la API |
| CA-09 un usuario no ve ni modifica tareas ajenas (404) | PASS | S3-13: con la cookie de B sobre una tarea de A -> `GET 404/TASK_NOT_FOUND`, `PATCH 404/TASK_NOT_FOUND`, `DELETE 404/TASK_NOT_FOUND`, `POST /complete 404/TASK_NOT_FOUND`; la tarea sigue intacta (`title="Editada C"`); el listado de B queda vacio. S3-13b: id inexistente -> `404/TASK_NOT_FOUND` con el **mismo** mensaje "La tarea no existe o ya no esta disponible." (indistinguible). Tests `tasks-crud.test.ts` (3 casos) |
| CA-10 sin scroll horizontal en movil 360 px | NO VERIFICADO | El frontend sigue siendo el shell (`frontend/src/app` sin pantallas de tareas); la vista de pendientes es del Slice 4/7. No hay UI que medir |
| CA-16 concurrencia de ultima escritura: gana la ultima, sube `version`, no hay 409 | PASS | S3-09: tres `PATCH` consecutivos -> `200/200/200` con `version` 2, 3 y 4, titulo final "Editada C" y sin `409`. S3-19: 10 `PATCH` simultaneos -> todos `200`, ningun `409`, `version` en BD = 11 (una por escritura); 2 `complete` simultaneos -> ambos `200`, `version` = 12 y una sola `completed_at` (atomico). El "aviso de refresco al dispositivo que pierde" es de UI y queda NO VERIFICADO |
| Orden de pendientes P-16 (fecha ascendente, sin fecha al final) | PASS | S3-06: orden observado `[Vence 10 (11-10) | Vence 15 (11-15) | Renovar DNI (11-20) | Vence 20 (11-20) | Pagar seguro | <titulo 120> | Sin fecha]`; las dos tareas del 11-20 se desempatan por fecha de creacion (S-02) y la sin fecha queda al final. S3-07: `sort=weight` -> `[Renovar DNI:5 | resto:3 ...]` descendente. Tests `tasks-crud.test.ts` |
| Completar es idempotente (`completed_at` no cambia en la segunda llamada) | PASS | S3-11: segunda `POST /complete` -> `200`, `completedAt` y `version` identicos a la primera. Test `tasks-crud.test.ts` |
| Editar tarea completada -> `400 TASK_COMPLETED` | PASS | S3-12: `PATCH` sobre tarea completada -> `400`, `code=TASK_COMPLETED`, "La tarea ya esta completada y no se puede editar."; el titulo no cambia. Test `tasks-crud.test.ts` |
| Campos extra en cuerpos de tareas -> `400` con el campo senalado | PASS | S3-14: `POST /tasks` con `completedAt` -> `400`, `field=completedAt`; `PATCH /tasks/{id}` con `version` -> `400`, `field=version`; `PATCH {}` -> `400`. Tests `tasks-crud.test.ts` |
| Campos extra en auth -> `400` con el campo senalado | PASS | S3-14b: `POST /auth/register` con `isAdmin:true` -> `400 VALIDATION_ERROR`, `field=isAdmin`, cuenta no creada; `POST /auth/login` con `remember:true` -> `400`, `field=remember`. Tests `auth-extra-fields.test.ts` |
| FP-13 guarda: con contrasena temporal pendiente, rutas de tareas dan 403 | PASS | S3-17: sobre un usuario desechable se forzo `must_change_password=1` **directamente en BD** (no hay endpoint de administracion hasta el Slice 6); con su cookie `GET /tasks` -> `403/PASSWORD_CHANGE_REQUIRED` y `POST /tasks` -> `403/PASSWORD_CHANGE_REQUIRED`, mientras `GET /auth/me` -> `200` con `mustChangePassword=true`; restaurado a `0`, `GET /tasks` -> `200`. Test `tasks-crud.test.ts` |
| Guarda del administrador: `403 TASK_ACCESS_FORBIDDEN` en rutas de tareas | NO VERIFICADO | No se puede autenticar al administrador sin disponer de su credencial (no se lee `.env` ni se provoca un restablecimiento, que es Slice 6). El codigo existe (`guard.ts:58`, `errors.ts:78`) y hay test unitario (`tasks-crud.test.ts` "el administrador no accede a tareas (403, CA-09)"); falta evidencia por API en vivo |
| Contrato `openapi.yaml` frente a las respuestas reales | FAIL | Formas de cuerpo correctas (`Task`, `TaskPage`, `Error`; campos y tipos coinciden; `nextCursor` null/string; `completedAt` ISO). Discrepancias: D-05 (`GET /tasks` devuelve `400` por cursor invalido, `limit` fuera de rango o query no declarada, y el contrato no declara `400` en esa operacion especifica), D-06 (`/tasks/{id}` y `/tasks/{id}/complete`/`DELETE` devuelven `400` si el id no es UUID y el contrato no lo declara), D-07 (`TASK_ACCESS_FORBIDDEN` no aparece documentado) |
| Regresion: sesion requerida en tareas | PASS | S3-15: `GET /tasks` sin cookie -> `401/UNAUTHENTICATED`. Test `tasks-crud.test.ts` |

> Nota de alcance: los slices 4 a 6 siguen pendientes, por lo que **F-001 no puede aprobarse**,
> aunque el Slice 3 no tuviera defectos.

### Evidencia literal de la suite HTTP/BD (S3)

```
S3-01 register A 201 isAdmin=false mustChangePassword=false ; register B 201
S3-02 create sin peso 201 weight=3 dueDate=null version=1 completedAt=null
S3-03 create con fecha+peso 201 title="Renovar DNI" dueDate=2026-11-20 weight=5
S3-04a titulo "   " 400 VALIDATION_ERROR field=title "El titulo es obligatorio."
S3-04b titulo 121 400 field=title "No puede superar 120 caracteres." ; titulo 120 201 len=120
S3-05 peso 0 -> 400 field=weight "El valor no es valido." ; peso 6 -> idem ; peso 3.5 -> idem
S3-06 GET /tasks orden=[Vence 10 | Vence 15 | Renovar DNI | Vence 20 | Pagar seguro | bbb... | Sin fecha]
S3-07 sort=weight orden=[Renovar DNI:5 | Vence 10:3 | Vence 15:3 | Vence 20:3 | Pagar seguro:3 | bbb...:3 | Sin fecha:3]
S3-08 paginacion limit=3 -> 3 items + nextCursor; pagina 2 -> 3 items; cursor invalido -> 400 field=cursor;
      cursor de otro sort -> 400 field=cursor; limit=501 -> 400; query extra "foo" -> 400 field=foo
S3-09 PATCH x3 -> v=2, v=3, v=4, sin 409
S3-10 complete 200 completedAt=2026-11-14T12:31:10.116Z version=5; fuera del listado de pendientes
S3-11 segunda complete 200 completedAtIgual=true versionIgual=true
S3-12 PATCH de completada 400 TASK_COMPLETED "La tarea ya esta completada y no se puede editar."
S3-13 ajena GET/PATCH/DELETE/COMPLETE = 404/TASK_NOT_FOUND ; intacta ; listado B items=0 ;
      inexistente 404/TASK_NOT_FOUND
S3-14 POST extra completedAt -> 400 field=completedAt ; PATCH extra version -> 400 field=version ;
      register extra isAdmin -> 400 field=isAdmin ; login extra remember -> 400 field=remember
S3-15 sin cookie 401 UNAUTHENTICATED ; id no uuid 400 field=id ; dueDate 2026-02-30 400 field=dueDate ;
      PATCH {} 400 ; PATCH dueDate:null 200 dueDate=null
S3-16 DELETE 204 body vacio ; segundo DELETE 404 TASK_NOT_FOUND
S3-17 must_change_password=1 (BD) -> GET /tasks 403/PASSWORD_CHANGE_REQUIRED ; POST /tasks 403/PASSWORD_CHANGE_REQUIRED ;
      /auth/me 200 mustChangePassword=true ; restaurado -> GET /tasks 200
S3-18 BD fila tarea: title="Editada C" weight=4 version=5 completed_at=2026-11-14T12:31:10.116Z
S3-19 10 PATCH paralelos statuses=[200 x10] algun409=false ; versionBD=11 ;
      2 complete paralelos statuses=[200,200] versionBD=12 completedAt unico
S3-20 /api/today?date=... -> 404 NOT_FOUND (Slice 4); health LAN <IP_RED_LOCAL>:3010 -> 200
Limpieza: usuarios borrados, qa.slice3 restantes=0, totalUsers=1 (administrador), totalSessions=0, totalTasks=0
```

### Comandos ejecutados

| Comando | Resultado exacto |
| --- | --- |
| `curl -s -i http://localhost:3010/api/health` (antes de arrancar) | exit 7 (sin escucha). Se arranco la API con `npm run start --workspace backend` y se detuvo al terminar |
| `npm run lint` | exit 0. Backend `eslint .` sin salida; frontend `Linting "habitude-frontend"... All files pass linting.` |
| `npm run typecheck` | exit 0. Backend y frontend sin salida |
| `npm test` | exit 0. Backend `tests 79 / suites 14 / pass 79 / fail 0 / cancelled 0 / duration_ms 1399.95`; frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`; frontend `Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |
| Suite HTTP/BD de QA (2 scripts Node + `fetch` + Prisma, bloques S3-01 a S3-20) | Todo conforme salvo D-04, D-05, D-06 y D-07; ver evidencia por criterio |
| Limpieza | `usuarios borrados=2` (y 1 del test de carrera), `qa.slice3 restantes=0`, `totalUsers=1`, `totalSessions=0`, `totalTasks=0` |

### Defectos encontrados (Slice 3)

| ID | Severidad | Descripcion | Pasos de reproduccion |
| --- | --- | --- | --- |
| D-04 | Baja (funcional, usabilidad) | El rechazo del peso fuera de rango no indica el rango 1..5: responde "El valor no es valido." (mensaje generico del schema) en lugar de "El peso debe ser un numero entero entre 1 y 5.". El campo si se senala (`fieldErrors[0].field = "weight"`). Incumple CL-03/FE-08 ("mensaje que indica el rango 1 a 5") | 1) `POST /api/tasks` con `{"title":"Tarea","weight":6}` (cookie de sesion valida). 2) Observado: `400 {"code":"VALIDATION_ERROR","fieldErrors":[{"field":"weight","message":"El valor no es valido."}]}`. 3) Esperado: mensaje con el rango 1..5 |
| D-05 | Baja (documental) | `GET /tasks` devuelve `400 VALIDATION_ERROR` por cursor invalido, `limit` fuera de 1..500 o parametro de query no declarado, y `openapi.yaml` solo declara 200/401/403 para esa operacion. Un cliente generado desde el contrato no contempla el 400 | 1) `GET /api/tasks?cursor=no-es-cursor`, `GET /api/tasks?limit=501` o `GET /api/tasks?foo=1` con cookie valida. 2) Observado: `400` en los tres casos. 3) Contrato: `GET /tasks` sin respuesta 400 |
| D-06 | Baja (documental) | `/tasks/{id}` (GET y PATCH), `/tasks/{id}/complete` y `DELETE /tasks/{id}` responden `400 VALIDATION_ERROR` (`field=id`) cuando el id no es UUID; el contrato no declara `400` en esas operaciones (solo 200/204, 401, 403, 404) | 1) `GET /api/tasks/no-es-uuid` con cookie valida. 2) Observado: `400 {"code":"VALIDATION_ERROR","fieldErrors":[{"field":"id",...}]}`. 3) Contrato: sin 400 para esas rutas |
| D-07 | Informativa (documental) | El `403` del administrador en rutas de tareas usa el codigo `TASK_ACCESS_FORBIDDEN`, que no esta documentado en `openapi.yaml`. El esquema `Error` es libre, por lo que no hay incumplimiento literal, pero el codigo no se puede descubrir desde el contrato | 1) Autenticarse como administrador. 2) `GET /api/tasks`. 3) Esperado/observado por test unitario: `403 {"code":"TASK_ACCESS_FORBIDDEN",...}`; el contrato solo describe `403 Forbidden` generico |

D-04 es el unico defecto funcional (bajo, corregible en un unico punto del `error-handler` o
dejando pasar el mensaje de dominio) y es lo unico que separa este slice de un PASS pleno.
D-05, D-06 y D-07 son de contrato/documentacion y su dueno es el arquitecto.

### Cobertura y riesgos residuales (Slice 3)

Cobertura:

- CA-02, CA-03, CA-09 y CA-16 (API) cubiertos por API en vivo **y** por tests automatizados.
- P-16, idempotencia de completado, edicion de completada, campos extra y FP-13 cubiertos por API
  en vivo; los cuatro primeros tambien por tests.
- Persistencia real verificada en MySQL (`completed_at`, `version`, `due_date`, conteos) con
  usuarios desechables.

No cubierto:

- Slices 4 a 6 (Hoy, contrasenas, administracion) y toda la UI (CA-10 y aviso de refresco).
- `403 TASK_ACCESS_FORBIDDEN` por API (solo test unitario).
- Carga y rendimiento (P-11) y concurrencia multi-proceso (se probo concurrencia en un solo
  proceso Node contra MySQL real).

Riesgos residuales:

- **Listado en dos tramos fuera de transaccion** (declarado por el programador): una pagina
  puede mezclar instantes bajo escrituras concurrentes. No reproducido; aceptado para red local.
- **Cursor por offset**: la pagina se degrada con offsets grandes; no probado a 10.000 tareas.
- **Tests de tareas con repositorio en memoria**: la ruta Prisma se valido con esta suite manual
  contra MySQL, no en la suite automatizada.
- **FP-13** se verifico forzando el flag en BD (no hay endpoint que lo produzca hasta el Slice 6);
  repetir la prueba por API cuando exista `reset-password`.
- **Entorno no gestionado**: la API no estaba en marcha; QA arranco y detuvo su propia instancia.

### Veredicto (Slice 3)

**Veredicto del Slice 3: FAIL.** Todo el comportamiento verificado es correcto salvo D-04
(mensaje de rechazo del peso sin el rango 1..5) y las discrepancias documentales D-05/D-06/D-07.
No hay fallos funcionales de gravedad: CRUD, completado idempotente, aislamiento entre usuarios,
concurrencia, orden y guardas se comportan como exige el PRD y el diseno.

**Veredicto de F-001: FAIL** (incompleto). Faltan los slices 4 a 6 y la UI.

### Que falta para PASS (Slice 3)

1. Corregir D-04 para que el rechazo del peso indique el rango 1 a 5 (CL-03, FE-08); con eso,
   CA-02 y el slice pasarian a PASS.
2. Que el arquitecto declare en `openapi.yaml` los `400` de `GET /tasks` (cursor/limit/query) y
   de las rutas `/tasks/{id}` con id no UUID (D-05, D-06), y documente el codigo
   `TASK_ACCESS_FORBIDDEN` (D-07). Es decision de contrato, no de QA.
3. Cuando exista administracion (Slice 6), repetir por API el `403 TASK_ACCESS_FORBIDDEN` con la
   cuenta administradora.
4. Para F-001 completo: slices 4 (Hoy), 5 (contrasenas) y 6 (administracion), y la UI del
   Slice 7 con CA-10 y el aviso de refresco de CA-16.

---

## Slice 3 — Re-verificacion de las correcciones D-04, D-05, D-06 y D-07 (revision del 2026-11-17)

### Resumen

Re-verificacion del Slice 3 **solo de los cuatro defectos abiertos** en el informe anterior,
con la API arrancada desde el build actual (`npm run start --workspace backend`), la base local
y la suite automatizada. No se reviso de nuevo el resto del alcance del Slice 3 (coincide con
lo ya registrado y con la suite en verde).

- **D-04 (mensaje del peso sin rango) -> CERRADO.** Los pesos `0`, `6`, `3.5` y `"tres"` (POST y
  PATCH) responden `400 VALIDATION_ERROR` con `field=weight` y el mensaje
  **"El peso debe ser un numero entero entre 1 y 5."**. Tambien se comprobo fecha limite
  invalida (`La fecha limite no es valida.`) y titulo ausente / no textual
  (`El titulo es obligatorio.` / `El titulo debe ser un texto de 1 a 120 caracteres.`), todos con
  el campo correcto.
- **D-05 (400 no declarado en `GET /tasks`) -> CERRADO (documental).** `openapi.yaml` declara
  ahora `400` en `GET /tasks` (cursor malformado, `limit` fuera de 1..500 o query no declarada),
  y el comportamiento en vivo coincide (400 en los tres casos).
- **D-06 (400 no declarado en rutas con id no UUID) -> CERRADO (documental).** `GET /tasks/{id}`,
  `PATCH /tasks/{id}`, `POST /tasks/{id}/complete` y `DELETE /tasks/{id}` declaran `400` con la
  descripcion "El id no es un UUID valido."; en vivo `GET /tasks/abc` devuelve 400.
- **D-07 (`TASK_ACCESS_FORBIDDEN` no documentado) -> CERRADO (documental).** El contrato incorpora
  la respuesta reutilizable `TaskForbidden` con ejemplos `TASK_ACCESS_FORBIDDEN` y
  `PASSWORD_CHANGE_REQUIRED`, y las seis operaciones de tareas la referencian.
- **Regresion**: 82 tests de backend y 2 de frontend en verde; lint, typecheck y build en verde;
  aislamiento entre usuarios y mutaciones validas siguen correctas. Datos de prueba eliminados
  (1 usuario administrador, 0 tareas, 0 sesiones al terminar).

**Veredicto del Slice 3: PASS.** Los cuatro defectos quedan cerrados y no se detectaron
regresiones. **Veredicto de F-001: FAIL (incompleto)** porque siguen sin implementarse los
slices 4 (Hoy), 5 (contrasenas), 6 (administracion) y la UI del Slice 7 (CA-10, aviso de
refresco de CA-16, CA-04 a CA-08 y CA-15 en cliente).

### Entorno de la re-verificacion

- `GET http://localhost:3010/api/health` **no respondia** al inicio (curl exit 7). QA ejecuto
  `npm run build` (para que `dist/` reflejase el codigo corregido) y arranco la API con
  `npm run start --workspace backend` (`node --env-file-if-exists=../.env dist/server.js`).
  Salida: `[arranque] Conexion a la base de datos verificada (localhost:3306/habitude).`,
  `[arranque] Administrador ya provisionado.`, `API de Habitude escuchando` en 3010;
  `GET /api/health` = `200 {"status":"ok"}`.
- Al terminar, QA **detuvo la instancia que arranco** (`taskkill` sobre el PID en escucha en
  3010): `curl` posterior exit 7 y `netstat` sin 3010. El puerto queda libre.
- No se leyo ni se imprimio `.env`: los scripts cargaron el entorno con
  `node --env-file-if-exists=../.env` y solo imprimieron estados HTTP, codigos, `fieldErrors` y
  conteos. Usuarios desechables `qa.recheck.*@test.local`, borrados al terminar. El script
  temporal de QA se elimino (no queda codigo muerto).

### Resultado por defecto

> Convencion: `S3R-xx` son los bloques de la suite HTTP/BD de esta re-verificacion.

| Defecto | Resultado | Evidencia |
| --- | --- | --- |
| D-04 peso fuera de rango con mensaje que indica 1..5 | CERRADO (PASS) | S3R-02: POST `weight=0/6/3.5/"tres"` -> `400 VALIDATION_ERROR`, `field=weight`, "El peso debe ser un numero entero entre 1 y 5." en los cuatro. S3R-03: PATCH `weight=0` y `9` -> mismo 400 y mismo mensaje. Tests `tasks-crud.test.ts` "el rechazo del peso indica el rango 1 a 5..." |
| D-04 fecha limite con mensaje claro | CERRADO (PASS) | S3R-04: `2026-13-40`, `no-fecha` y `2026-02-30` -> `400`, `field=dueDate`, "La fecha limite no es valida.". Test "el rechazo de la fecha limite indica el campo y que no es valida" |
| D-04 titulo ausente y titulo no textual | CERRADO (PASS) | S3R-05a sin `title` -> `400 field=title` "El titulo es obligatorio."; S3R-05b `title` objeto -> `400 field=title` "El titulo debe ser un texto de 1 a 120 caracteres."; S3R-05c `"   "` -> "El titulo es obligatorio.". Test "el rechazo del titulo indica el campo con un mensaje claro" |
| D-05 `400` en `GET /tasks` | CERRADO (PASS) | `openapi.yaml` (linea 267) declara `400` con cursor malformado, `limit` fuera de 1..500 o query no declarada. En vivo: S3R-06a cursor invalido 400 `field=cursor`; S3R-06b `limit=501` 400 `field=limit`; S3R-06c `foo=1` 400 `field=foo` |
| D-06 `400` con id no UUID | CERRADO (PASS) | `openapi.yaml` declara `400` en `GET /tasks/{id}` (327), `PATCH` (359), `DELETE` (375) y `POST /tasks/{id}/complete` (411). En vivo: GET/PATCH/complete/DELETE con `/tasks/abc` -> `400 field=id` "El formato no es valido." en los cuatro (S3R-07a..d) |
| D-07 codigo `TASK_ACCESS_FORBIDDEN` en el contrato | CERRADO (PASS) | `openapi.yaml` define la respuesta `TaskForbidden` (linea 716) con ejemplos `TASK_ACCESS_FORBIDDEN` y `PASSWORD_CHANGE_REQUIRED`, referenciada por las seis operaciones de tareas (278, 305, 336, 364, 384, 420) |
| Regresion: aislamiento y mutaciones validas | PASS | S3R-08 tarea ajena (B) -> `404 TASK_NOT_FOUND`; S3R-09 `PATCH` valido (`weight=5`, `dueDate=2026-12-01`) -> `200`, `version` 1 -> 2 |

### Evidencia literal de la suite HTTP/BD (S3R)

```
S3R-00 register A 201 / B 201
S3R-01 create base 201 id=5c51c930-... weight=3
S3R-02.0   POST weight=0     -> 400 VALIDATION_ERROR field=weight "El peso debe ser un numero entero entre 1 y 5."
S3R-02.6   POST weight=6     -> 400 VALIDATION_ERROR field=weight "El peso debe ser un numero entero entre 1 y 5."
S3R-02.3.5 POST weight=3.5   -> 400 VALIDATION_ERROR field=weight "El peso debe ser un numero entero entre 1 y 5."
S3R-02."tres" POST weight="tres" -> 400 VALIDATION_ERROR field=weight "El peso debe ser un numero entero entre 1 y 5."
S3R-03.0 PATCH weight=0 -> 400 field=weight "El peso debe ser un numero entero entre 1 y 5."
S3R-03.9 PATCH weight=9 -> 400 field=weight "El peso debe ser un numero entero entre 1 y 5."
S3R-04.2026-13-40 POST dueDate=2026-13-40 -> 400 field=dueDate "La fecha limite no es valida."
S3R-04.no-fecha   POST dueDate=no-fecha   -> 400 field=dueDate "La fecha limite no es valida."
S3R-04.2026-02-30 POST dueDate=2026-02-30 -> 400 field=dueDate "La fecha limite no es valida."
S3R-05a POST sin title     -> 400 field=title "El titulo es obligatorio."
S3R-05b POST title objeto  -> 400 field=title "El titulo debe ser un texto de 1 a 120 caracteres."
S3R-05c POST title "   "   -> 400 field=title "El titulo es obligatorio."
S3R-06a GET /tasks?cursor=no-es-cursor -> 400 field=cursor "El cursor de paginacion no es valido."
S3R-06b GET /tasks?limit=501 -> 400 field=limit "El valor no es valido."
S3R-06c GET /tasks?foo=1 -> 400 field=foo "El campo no esta permitido."
S3R-07a GET /tasks/abc -> 400 field=id "El formato no es valido."
S3R-07b PATCH /tasks/abc -> 400 field=id "El formato no es valido."
S3R-07c POST /tasks/abc/complete -> 400 field=id "El formato no es valido."
S3R-07d DELETE /tasks/abc -> 400 field=id "El formato no es valido."
S3R-08 GET tarea ajena (B) -> 404 TASK_NOT_FOUND
S3R-09 PATCH valido weight=5 dueDate=2026-12-01 -> 200 version=2
Limpieza: tareas=1 sesiones=2 usuarios=2 qaRestantes=0 totalUsers=1 totalTasks=0 totalSessions=0
```

### Comandos ejecutados (re-verificacion)

| Comando | Resultado exacto |
| --- | --- |
| `curl -s -i http://localhost:3010/api/health` (antes de arrancar) | exit 7 (sin escucha). Se arranco la API desde el build y se detuvo al terminar |
| `npm test` | exit 0. Backend `tests 82 / suites 14 / pass 82 / fail 0 / cancelled 0 / duration_ms 1399.42`; frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run lint` | exit 0. Backend `eslint .` sin salida; frontend `All files pass linting.` |
| `npm run typecheck` | exit 0. Backend y frontend sin salida |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`; frontend `Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |
| Suite HTTP/BD de QA (script Node + `fetch` + Prisma, bloques S3R-00 a S3R-09) | Todo conforme; D-04/D-05/D-06/D-07 cerrados |
| Limpieza | `qa.recheck` restantes=0, `totalUsers=1` (administrador), `totalTasks=0`, `totalSessions=0`; script temporal eliminado |

### Defectos

No se detectaron defectos nuevos ni persistencia de los anteriores. D-04, D-05, D-06 y D-07
quedan **cerrados**.

Observacion informativa (sin defecto, fuera de alcance de D-04): el rechazo de `limit` fuera de
rango conserva el mensaje generico "El valor no es valido."; el contrato solo describe el `400`
de `GET /tasks` como "Parametros de consulta invalidos", por lo que no se considera
incumplimiento. Si el PM quiere homogeneizar mensajes de query, seria una mejora nueva.

### Cobertura y riesgos residuales (re-verificacion)

Cobertura anadida:

- D-04 cubierto en vivo (POST y PATCH, peso / fecha / titulo) y por tests automatizados.
- D-05 y D-06 cubiertos en vivo y por lectura del contrato; D-07 solo por lectura del contrato
  (el 403 real del administrador sigue sin evidencia por API hasta el Slice 6).

Riesgos residuales (sin cambios respecto del informe del Slice 3):

- `403 TASK_ACCESS_FORBIDDEN` solo con test unitario; repetir por API cuando exista la cuenta
  administradora en el Slice 6.
- FP-13 se verifico forzando el flag en BD (sin endpoint hasta el Slice 6).
- Listado en dos tramos fuera de transaccion y cursor por offset (deuda declarada, no
  reproducida).
- Sin tests de tareas contra base real en la suite; la ruta Prisma se valida con suites manuales.

### Veredicto (Slice 3, re-verificacion)

**Veredicto del Slice 3: PASS.** Los cuatro defectos abiertos estan cerrados, el comportamiento
verificado en vivo coincide con el contrato y la suite, lint, typecheck y build estan en verde.

**Veredicto de F-001: FAIL (incompleto).** El Slice 3 se aprueba, pero el feature no puede
aprobarse: faltan los slices 4 (Hoy), 5 (contrasenas), 6 (administracion) y la UI del Slice 7
(CA-10, aviso de refresco de CA-16, CA-04 a CA-08 y CA-15 en cliente).

### Que falta para que F-001 pase a PASS

1. Slice 4: `GET /api/today` y su evidencia (CA-04 a CA-08 y CA-10 en la parte de API).
2. Slice 5: `change-password`, invalidacion de sesiones de otros dispositivos y CL-22.
3. Slice 6: administracion (desbloqueo y restablecimiento) con CA-12 y CL-20, y repetir por API
   el `403 TASK_ACCESS_FORBIDDEN`.
4. Slice 7: UI con CA-10 (360 px sin scroll horizontal) y el aviso de refresco de CA-16; E2E con
   `playwright`.
5. Repetir este informe con los criterios hoy NO VERIFICADO.

---

## Slice 4 — Vista Hoy `GET /api/today` (solo backend) (revision del 2026-11-30)

### Resumen

Revision del Slice 4 sobre la **API en ejecucion** (`http://localhost:3010`, arrancada desde el
build), la base de datos local y la suite automatizada. Sin interfaz de usuario (la pantalla Hoy
y la navegacion son del Slice 7).

- **PASS** (comportamiento funcional): CA-04, CA-05, CA-06, CA-07, CA-08, CA-09, P-01, P-02, la
  guarda FP-13 (`403 PASSWORD_CHANGE_REQUIRED`) y la validacion de `date` (ausente, formato
  invalido y fecha inexistente `2026-02-30`, todas `400`). Orden (vencidas primero y, dentro de
  cada grupo, peso descendente), tope de 8, `hasMore`, exclusiones, aislamiento y utilidad del
  listado para "ver el resto" verificados por HTTP en vivo contra MySQL real.
- **NO VERIFICADO**: `403 TASK_ACCESS_FORBIDDEN` del administrador por API en vivo (no se dispone
  de la credencial del administrador sin leer `.env`, y el endpoint de restablecimiento es del
  Slice 6). Existe test unitario (`today.test.ts` "el administrador recibe 403
  TASK_ACCESS_FORBIDDEN") y el codigo (`guard.ts:58`).
- **FAIL (documental, severidad baja)**: `openapi.yaml` **no declara `400`** en `GET /today`, pero
  la API devuelve `400 VALIDATION_ERROR` de forma reproducible ante `date` ausente o invalido
  (D-08). Ya senalado por el programador; el dueno del archivo es el arquitecto.
- Suite (`npm test`: backend 97/97, frontend 2/2), lint, typecheck y build en verde. Datos de
  prueba eliminados (1 usuario administrador, 0 tareas, 0 sesiones al terminar).

### Entorno de la revision

- `GET http://localhost:3010/api/health` **no respondia** al inicio (curl exit 7; nada en
  escucha). QA ejecuto `npm run build` (para que `dist/` reflejase el codigo actual) y arranco la
  API con `npm run start --workspace backend` (`node --env-file-if-exists=../.env dist/server.js`).
  Salida: `[arranque] Conexion a la base de datos verificada (localhost:3306/habitude).`,
  `[arranque] Administrador ya provisionado.`, `API de Habitude escuchando` en 3010;
  `GET /api/health` = `200 {"status":"ok"}`.
- Al terminar, QA **detuvo la instancia que arranco** (`taskkill` sobre el PID 118868 en escucha
  en 3010): `curl` posterior exit 7 y sin 3010 en escucha. El puerto queda libre.
- No se leyo ni se imprimio `.env`: el script de QA cargo el entorno con
  `node --env-file-if-exists=../.env` y solo imprimio estados HTTP, codigos, `fieldErrors`, titulos
  de tarea de prueba y conteos. Usuarios desechables `qa.slice4.*@test.local`, borrados al
  terminar. El script temporal de QA se elimino (no queda codigo muerto).

### Resultado por criterio

> Convencion: `S4-xx` son bloques de la suite HTTP/BD ejecutada por QA en esta revision. Fecha de
> dispositivo usada: `2026-11-30` (calculada en el sistema; `ayer=2026-11-29`,
> `anteayer=2026-11-28`, `futura=2026-12-10`).

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| CA-04 Hoy muestra primero las vencidas y despues las de hoy, con la fecha del dispositivo (`date`) | PASS | S4-04 orden en vivo: `[Vencida ayer:2026-11-29\|Vencida hace3:2026-11-27\|Vencida anteayer:2026-11-28\|Vencida hace4:2026-11-26]` y despues `[Hoy x4:2026-11-30]`. S4-05 categorias = `vencida,vencida,vencida,vencida,hoy,hoy,hoy,hoy`. La fecha usada es la del parametro `date` enviado por el cliente (S-17). Test `today.test.ts` "ordena primero las vencidas y despues las de hoy..." |
| CA-05 Hoy no muestra tareas sin fecha ni con fecha futura | PASS | S4-07: ni `Sin fecha w5` ni `Futura w5` (ambas peso 5, se notarian) aparecen; el conjunto solo tiene `dueDate <= date`. Tambien excluye la completada. Test "incluye vencidas y de hoy y excluye sin fecha y futuras (CA-05)" |
| CA-06 nunca mas de 8 tareas | PASS | S4-03: con 10 pendientes vencidas/de hoy, `GET /today` devuelve `count=8`. Test "muestra como maximo 8..." y "con exactamente 8 no avisa..." |
| CA-07 con mas de 8, muestra las 8 de mayor peso y el indicador | PASS | S4-03 `hasMore=true` (total 10 > 8). S4-06 pesos presentados `[5,4,3,2,5,4,3,2]` = exactamente los 8 de mayor peso entre vencidas y de hoy. S4-07 las dos de peso 1 (`Vencida ayer w1`, `Hoy w1`) quedan fuera del top-8. Test homonimo (S-04: exactamente 8 -> `hasMore=false`) |
| CA-08 existe forma de ver el resto de pendientes (`GET /api/tasks`) | PASS | S4-08: `GET /tasks?limit=500` -> `200`, `pending=12`, incluye `Sin fecha w5`, `Futura w5` y las que no entraron en Hoy (`Hoy w1`); excluye la completada. El listado sirve para ver el resto de pendientes que no caben en Hoy |
| CA-09 aislamiento: un usuario no ve tareas ajenas en Hoy | PASS | S4-09: B crea su tarea de hoy; `A.today` no la incluye (`A.veB=false`), `B.today` tiene `count=1` con su tarea y no cruza con las de A (`B.veA=false`). Test "aisla las tareas por usuario (CA-09)" |
| P-01/P-02 8 de mayor peso entre vencidas y de hoy, sin relleno | PASS | S4-03/S4-06: solo hay 8 por seleccion de peso, sin rellenar con tareas sin fecha ni futuras (esas se excluyen antes de la seleccion). `hasMore` avisa que hay mas. Tests "muestra como maximo 8..." y "con exactamente 8 no avisa (S-04)" |
| Validacion de `date`: ausente | PASS | S4-10a: `GET /today` sin `date` -> `400 VALIDATION_ERROR`, `fieldErrors=[{field:"date"}]`. Test "valida que date sea obligatorio (400)" |
| Validacion de `date`: formato incorrecto | PASS | S4-10b: `date=20-11-2026`, `date=abc`, `date=2026-13-01` -> `400 VALIDATION_ERROR` "La fecha no es valida.". Test "rechaza fechas con formato o calendario invalidos (400)" |
| Validacion de `date`: fecha inexistente `2026-02-30` | PASS | S4-10c: `date=2026-02-30` -> `400 VALIDATION_ERROR`, `field=date`, "La fecha no es valida." (revalidacion de calendario en el servicio). Test homonimo + test de defensa en dominio |
| Guarda: `403 PASSWORD_CHANGE_REQUIRED` con contrasena temporal pendiente | PASS | S4-11a: con `must_change_password=1` forzado **en BD** (no hay endpoint hasta Slice 6) sobre usuario desechable, `GET /today` -> `403 PASSWORD_CHANGE_REQUIRED`; S4-11b restaurado a 0 -> `200`. Test "rechaza con 403 si hay contrasena temporal pendiente (FP-13)" |
| Guarda: `403 TASK_ACCESS_FORBIDDEN` para el administrador | NO VERIFICADO | No se puede autenticar al administrador sin leer `.env` ni provocar un restablecimiento (Slice 6). El codigo existe (`guard.ts:58`, `errors.ts`) y hay test unitario; falta evidencia por API en vivo. Se repetira por API cuando exista la cuenta administradora en el Slice 6 |
| Regresion: sesion requerida en `/today` | PASS | S4-12: `GET /today` sin cookie -> `401 UNAUTHENTICATED`. Test "exige sesion valida (401)" |
| Contrato `openapi.yaml` frente a `/today` | FAIL | Formas correctas (`TodayView` `{date,tasks,hasMore}`, `Task` reutilizado; `date` `format: date`). **Discrepancia D-08**: `getToday` declara solo `200/401/403` y la API devuelve `400 VALIDATION_ERROR` ante `date` ausente o invalido. Un cliente generado desde el contrato no contempla el 400 |

> Nota de alcance: siguen pendientes los slices 5 (contrasenas), 6 (administracion) y 7 (UI), de
> modo que **F-001 no puede aprobarse** aunque el Slice 4 quedara limpio.

### Evidencia literal de la suite HTTP/BD (S4)

```
S4-00 today=2026-11-30 ayer=2026-11-29 anteayer=2026-11-28 futura=2026-12-10
S4-01a register A -> 201 isAdmin=false
S4-01b register B -> 201
S4-02 creadas candidatas=10 excluibles=2 completada=ok complete->200
S4-03 GET /today -> 200 count=8 hasMore=true
S4-04 orden=Vencida ayer w5:[2026-11-29]w5 | Vencida hace3 w4:[2026-11-27]w4 |
      Vencida anteayer w3:[2026-11-28]w3 | Vencida hace4 w2:[2026-11-26]w2 |
      Hoy w5:[2026-11-30]w5 | Hoy w4:[2026-11-30]w4 | Hoy w3:[2026-11-30]w3 | Hoy w2:[2026-11-30]w2
S4-05 categorias=vencida,vencida,vencida,vencida,hoy,hoy,hoy,hoy
S4-06 pesos=[5,4,3,2,5,4,3,2] esperado=[5,4,3,2,5,4,3,2]
S4-07 excluidos(sinFecha/futura/completada)=false/false/false ; top8 excluye w1(hoy/ayer)=false/false
S4-08 GET /tasks -> 200 pending=12 incluyeSinFecha=true incluyeFutura=true incluyeCompletada=false incluyeHoyW1=true
S4-09 CA-09 A.veB=false B.count=1 B.veA=false B.incluyeSuya=true
S4-10a date ausente -> 400 code=VALIDATION_ERROR fields=["date"]
S4-10b date=20-11-2026 -> 400 code=VALIDATION_ERROR msg=La fecha no es valida.
S4-10b date=abc -> 400 code=VALIDATION_ERROR msg=La fecha no es valida.
S4-10b date=2026-13-01 -> 400 code=VALIDATION_ERROR msg=La fecha no es valida.
S4-10c date=2026-02-30 -> 400 code=VALIDATION_ERROR field=date msg=La fecha no es valida.
S4-11a must_change_password=true -> /today 403 code=PASSWORD_CHANGE_REQUIRED
S4-11b must_change_password=false -> /today 200
S4-12 sin cookie -> 401 code=UNAUTHENTICATED
S4-99 limpieza: usuarios de prueba borrados; totalUsers=1 admins=1 tasks=0 sessions=0
```

### Comandos ejecutados

| Comando | Resultado exacto |
| --- | --- |
| `curl -s http://localhost:3010/api/health` (antes de arrancar) | exit 7 (sin escucha). Se arranco la API desde el build (`npm run start --workspace backend`) y se detuvo al terminar |
| `npm test` | exit 0. Backend `tests 97 / suites 15 / pass 97 / fail 0 / cancelled 0 / skipped 0 / duration_ms 1049.99`; frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run lint` | exit 0. Backend `eslint .` sin salida; frontend `Linting "habitude-frontend"... All files pass linting.` |
| `npm run typecheck` | exit 0. Backend y frontend sin salida |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`; frontend `Initial chunk files ... Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |
| Suite HTTP/BD de QA (script Node + `fetch` + Prisma, bloques S4-00 a S4-99) | Todo conforme salvo D-08; ver evidencia por criterio |
| Comprobacion final en BD | `totalUsers=1 admins=1 tasks=0 sessions=0` (base limpia; solo el administrador) |

### Defectos encontrados (Slice 4)

| ID | Severidad | Descripcion | Pasos de reproduccion |
| --- | --- | --- | --- |
| D-08 | Baja (documental) | `openapi.yaml` (`GET /today`, `getToday`) declara solo `200/401/403` y no declara `400`, pero la API devuelve `400 VALIDATION_ERROR` ante `date` ausente o invalido (formato o calendario inexistente como `2026-02-30`). Un cliente generado desde el contrato no contempla el 400 | 1) `GET /api/today` sin `date` o con `?date=no-es-fecha` (cookie de sesion valida). 2) Observado: `400 {"code":"VALIDATION_ERROR","fieldErrors":[{"field":"date","message":"La fecha no es valida."}]}`. 3) Contrato: `GET /today` sin respuesta `400` |

D-08 es el unico defecto y es de contrato/documentacion (dueno: arquitecto). No hay defectos
funcionales: todos los criterios del slice se comportan como exige el PRD, el diseno y el
contrato (salvo la mencion del `400`).

### Cobertura y riesgos residuales (Slice 4)

Cobertura:

- CA-04, CA-05, CA-06, CA-07, CA-08, CA-09, P-01, P-02, validacion de `date` y guarda FP-13
  cubiertos por **API en vivo contra MySQL real** y por tests automatizados (`today.test.ts`, 15
  casos).
- Seleccion en base de datos (`findMany` con `take=8` + `count`) y presentacion en dominio
  ejercitados con datos reales; `hasMore` verificado con 10 y con exactamente 8.

No cubierto:

- `403 TASK_ACCESS_FORBIDDEN` por API en vivo (solo test unitario); repetir en el Slice 6.
- UI de Hoy: pantalla, estado vacio, accion "ver todas las pendientes" y CA-10 (360 px) son del
  Slice 7; aqui solo se verifico la parte de API de CA-08.
- Carga y rendimiento (P-11) y concurrencia multi-proceso.

Riesgos residuales:

- **`/today` sin base real en la suite**: como en slices anteriores, la logica se prueba con el
  repositorio en memoria; la ruta Prisma se valido con esta suite manual, no automatizada.
- **FP-13 verificado forzando el flag en BD** (no hay endpoint que lo produzca hasta el Slice 6).
- **Entorno no gestionado**: la API no estaba en marcha; QA arranco y detuvo su propia instancia.
- **Desempate S-02** en empates de peso y fecha: cubierto por test automatizado; en la suite en
  vivo los empates no se provocaron intencionadamente (no afecta a los criterios verificados).

### Veredicto (Slice 4)

**Veredicto del Slice 4: FAIL (parcial — solo por D-08 documental).** Todo el comportamiento
funcional de la vista Hoy (CA-04 a CA-09, P-01, P-02, validacion de `date` y guarda de contrasena
temporal) es conforme y esta verificado por API en vivo y tests. La unica razon del FAIL formal es
D-08 (el contrato no declara el `400` que la API devuelve). Funcionalmente, el Slice 4 es
**aceptable** para el PM; el defecto es de documentacion y su correccion corresponde al arquitecto.

**Veredicto de F-001: FAIL (incompleto).** Faltan los slices 5 (contrasenas), 6 (administracion) y
7 (UI), por lo que el feature no puede aprobarse.

### Que falta para PASS (Slice 4)

1. Que el arquitecto declare el `400` en `GET /today` de `openapi.yaml` (D-08). Es decision de
   contrato; con eso el Slice 4 pasa a PASS pleno.
2. Cuando exista administracion (Slice 6), repetir por API el `403 TASK_ACCESS_FORBIDDEN` con la
   cuenta administradora.
3. Para F-001 completo: slices 5, 6 y 7 (UI con CA-10 y aviso de refresco de CA-16; E2E con
   `playwright`).

---

## Slice 4 — Cierre de D-08 (contrato de `GET /today`) (revision del 2026-11-30)

### Resumen

Re-verificacion **solo del defecto documental D-08** dejado abierto en la revision del Slice 4.
No se reviso de nuevo el comportamiento funcional de Hoy (sigue siendo PASS segun el informe
anterior, y la suite automatizada permanece en verde: ver comandos en el Slice 5).

- **D-08 -> CERRADO.** `openapi.yaml`, operacion `getToday`, declara ahora la respuesta **`400`**
  ("Parametro de consulta `date` invalido: ausente, con formato incorrecto o con fecha de
  calendario no valida") con esquema `Error` (lineas 222-230). El comportamiento en vivo coincide
  en los tres casos.
- Al no cambiar codigo de aplicacion, el resto de la evidencia del Slice 4 no se repite.

### Resultado

| Defecto | Resultado | Evidencia |
| --- | --- | --- |
| D-08 `400` no declarado en `GET /today` | CERRADO (PASS) | Contrato: `openapi.yaml` `getToday` declara `400` (222-230). En vivo: `D08 (sin date) 400 VALIDATION_ERROR field=date`; `D08 ?date=no-es-fecha 400 VALIDATION_ERROR field=date`; `D08 ?date=2026-02-30 400 VALIDATION_ERROR field=date` |

### Veredicto (cierre D-08)

Con D-08 cerrado, el **Slice 4 pasa a PASS pleno** (funcional ya era conforme; el unico motivo
del FAIL formal era el `400` no declarado). El `403 TASK_ACCESS_FORBIDDEN` del administrador por
API sigue **NO VERIFICADO** (se repetira en el Slice 6).

---

## Slice 5 — Cambio de contrasena propia (revision del 2026-11-30)

### Resumen

Revision del Slice 5 sobre la **API en ejecucion** (`http://localhost:3010`, arrancada desde el
build), la base de datos local y la suite automatizada. Sin interfaz de usuario (el formulario y
el flujo de temporal en pantalla son del Slice 7).

- **PASS**: CA-13 (invalidacion de las otras sesiones, la actual se mantiene), CA-14 completo
  (cambio con actual correcta, nueva `< 6` rechazada, sin sesion 401, temporal reemplazada y
  `must_change_password=false`), CL-22/FE-12 (la actual incorrecta cuenta como intento y el 5.o
  bloquea), FP-13 (desaparece el `403 PASSWORD_CHANGE_REQUIRED` tras el cambio), contrato y
  regresion (login con la nueva funciona; con la antigua y con la temporal no).
- **NO VERIFICADO**: `403 TASK_ACCESS_FORBIDDEN` del administrador por API en vivo (sin
  credencial del administrador sin leer `.env`; endpoint de restablecimiento es del Slice 6).
  Existe test unitario y el codigo (`guard.ts`).
- Sin defectos nuevos. Suite (`npm test`: backend 106/106, frontend 2/2), lint, typecheck y
  build en verde. Datos de prueba eliminados (1 usuario administrador, 0 sesiones al terminar).

### Entorno de la revision

- `GET http://localhost:3010/api/health` **no respondia** al inicio (curl exit 7). QA ejecuto
  `npm run build` (para que `dist/` reflejase el codigo actual) y arranco la API con
  `npm run start --workspace backend` (`node --env-file-if-exists=../.env dist/server.js`).
  Salida: `[arranque] Conexion a la base de datos verificada (localhost:3306/habitude).`,
  `[arranque] Administrador ya provisionado.`, `API de Habitude escuchando` en 3010;
  `GET /api/health` = `200 {"status":"ok"}`.
- Al terminar, QA **detuvo la instancia que arranco** (PID en escucha en 3010, `taskkill`):
  `curl` posterior exit 7 y sin 3010 en escucha. El puerto queda libre.
- No se leyo ni se imprimio `.env`: los scripts cargaron el entorno con
  `node --env-file-if-exists=../.env` y solo imprimieron estados HTTP, codigos, `fieldErrors` y
  conteos. Usuarios desechables `qa.slice5.*@test.local`, borrados al terminar. Scripts
  temporales eliminados (no queda codigo muerto).

### Resultado por criterio

> Convencion: `S5-xx` son bloques de la suite HTTP/BD ejecutada por QA en esta revision.
> Contrasenas de prueba no reales (`Secreta-123`, `NuevaClave-456` en los scripts; no se
> registran credenciales reales en el informe).

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| CA-13 al cambiar la contrasena se invalidan las sesiones de otros dispositivos y la actual sigue valida | PASS | S5-01/02: registro (cookie A) + segundo login (cookie B) del mismo usuario -> `sessionsBefore=2`; S5-04/05 ambas `/auth/me` 200; S5-09 cambio desde A -> 204; S5-10 `me A` sigue 200; S5-11 `me B` -> 401 `UNAUTHENTICATED`; S5-12 `sessionsAfter=1`. Tests `auth-change-password.test.ts` |
| CA-14 cambio valido con actual correcta y nueva >= 6 (la siguiente vez usa la nueva) | PASS | S5-09 204 sin cuerpo; S5-13 login nueva 200; S5-14 login antigua 401 `INVALID_CREDENTIALS` |
| CA-14 nueva de menos de 6 caracteres se rechaza e indica el minimo | PASS | S5-06 `newPassword="abc"` -> 400 `VALIDATION_ERROR`, `field=newPassword` (la contrasena no cambia: S5-13/14 siguen coherentes) |
| CA-14 sin sesion responde 401 y no cambia nada | PASS | S5-08 sin cookie -> 401 `UNAUTHENTICATED`. Test "exige sesion (401)" |
| CA-14/FP-13 la temporal se reemplaza, `must_change_password=false` y desaparece el 403 | PASS | S5-19 `mustChangePassword` forzado en BD; S5-20 `/tasks` -> 403 `PASSWORD_CHANGE_REQUIRED`; S5-21 `/me` 200 `mustChangePassword=true`; S5-22 cambio SIN `currentPassword` -> 204; S5-23 `mustChangePassword=false`; S5-24 `/tasks` -> 200; S5-25 login nueva 200; S5-26 login temporal 401 |
| CL-22/FE-12 la actual incorrecta cuenta como fallo; 5 fallos bloquean | PASS | S5-15.1..4: 400 `CURRENT_PASSWORD_INCORRECT` con `failedAttempts` 1,2,3,4; S5-16 quinto -> 423 `ACCOUNT_LOCKED`, `failedAttempts=0`, `lockedUntil` fijado; S5-18 actual correcta estando bloqueado -> 423 |
| CA-11/S-22 mensaje de bloqueo sin tiempo restante | PASS | S5-17 `"Cuenta bloqueada temporalmente."`, sin minutos/horas/segundos |
| Contrato `POST /api/auth/change-password` (204/400/401/423, forma `Error`) | PASS | 204 (S5-09/22), 400 `VALIDATION_ERROR`/`CURRENT_PASSWORD_INCORRECT` con `{code,message,fieldErrors}` (S5-06/07/15), 401 `UNAUTHENTICATED` (S5-08/11), 423 `ACCOUNT_LOCKED` (S5-16/18); `openapi.yaml` declara las cuatro respuestas (164-196) |
| Rechazo de campos extra en `change-password` -> 400 | PASS | S5-07 `foo` -> 400 `VALIDATION_ERROR`, `field=foo` |
| Guarda del administrador `403 TASK_ACCESS_FORBIDDEN` por API en vivo | NO VERIFICADO | Sigue sin credencial del administrador sin leer `.env` y el restablecimiento es del Slice 6. Codigo `guard.ts` y test unitario |
| Regresion: login con la nueva funciona; con la antigua no | PASS | S5-13/14 y S5-25/26 |

### Evidencia literal de la suite HTTP/BD (S5)

```
S5-01 register U {"status":201,"isAdmin":false,"must":false}
S5-02 login B (segundo dispositivo) {"status":200,"tieneCookieB":true}
S5-03 sesiones antes {"sessionsBefore":2}
S5-04 me A 200
S5-05 me B 200
S5-06 nueva <6 {"status":400,"code":"VALIDATION_ERROR","field":"newPassword"}
S5-07 campo extra {"status":400,"code":"VALIDATION_ERROR","field":"foo"}
S5-08 sin sesion {"status":401,"code":"UNAUTHENTICATED"}
S5-09 change-password valido {"status":204,"bodyVacio":true}
S5-10 me A tras cambio 200
S5-11 me B tras cambio {"status":401,"code":"UNAUTHENTICATED"}
S5-12 sesiones despues {"sessionsAfter":1}
S5-13 login nueva {"status":200}
S5-14 login antigua {"status":401,"code":"INVALID_CREDENTIALS"}
S5-15.1 actual incorrecta {"status":400,"code":"CURRENT_PASSWORD_INCORRECT","failedAttempts":1,"locked":false}
S5-15.2 actual incorrecta {"status":400,"code":"CURRENT_PASSWORD_INCORRECT","failedAttempts":2,"locked":false}
S5-15.3 actual incorrecta {"status":400,"code":"CURRENT_PASSWORD_INCORRECT","failedAttempts":3,"locked":false}
S5-15.4 actual incorrecta {"status":400,"code":"CURRENT_PASSWORD_INCORRECT","failedAttempts":4,"locked":false}
S5-16 quinto fallo {"status":423,"code":"ACCOUNT_LOCKED","failedAttempts":0,"lockedUntilSet":true}
S5-17 mensaje bloqueo {"message":"Cuenta bloqueada temporalmente.","sinTiempo":true}
S5-18 correcta estando bloqueado {"status":423,"code":"ACCOUNT_LOCKED"}
S5-19 must_change_password forzado en BD {"mustChangePassword":true}
S5-20 /tasks con temporal {"status":403,"code":"PASSWORD_CHANGE_REQUIRED"}
S5-21 /me con temporal {"status":200,"must":true}
S5-22 change sin currentPassword (temporal) {"status":204}
S5-23 must_change_password tras cambio {"mustChangePassword":false}
S5-24 /tasks tras cambio {"status":200}
S5-25 login nueva (W) {"status":200}
S5-26 login antigua/temporal (W) {"status":401,"code":"INVALID_CREDENTIALS"}
S5-99 limpieza: qaSlice5Restantes=0 totalUsers=1 totalSessions=0
D08 (sin date) 400 VALIDATION_ERROR field=date
D08 ?date=no-es-fecha 400 VALIDATION_ERROR field=date
D08 ?date=2026-02-30 400 VALIDATION_ERROR field=date
D08 limpieza: restantes=0 totalUsers=1
```

### Comandos ejecutados

| Comando | Resultado exacto |
| --- | --- |
| `curl -s -i http://localhost:3010/api/health` (antes de arrancar) | exit 7 (sin escucha). Se arranco la API desde el build (`npm run start --workspace backend`) y se detuvo al terminar |
| `npm test` | exit 0. Backend `tests 106 / suites 16 / pass 106 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 1367.7864`; frontend Vitest `Test Files 1 passed`, `Tests 2 passed` |
| `npm run lint` | exit 0. Backend `eslint .` sin salida; frontend `All files pass linting.` |
| `npm run typecheck` | exit 0. Backend `tsc -p tsconfig.json --noEmit`; frontend `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.spec.json --noEmit`, sin salida |
| `npm run build` | exit 0. Backend `tsc -p tsconfig.build.json`; frontend `Initial total 190.77 kB` (52.20 kB estimados), salida `frontend/dist/habitude-frontend` |
| Suite HTTP/BD de QA (script Node + `fetch` + Prisma, bloques S5-01 a S5-99 + D08) | Todo conforme; ver evidencia por criterio |
| Limpieza | `qaSlice5Restantes=0`, `qa.d08 restantes=0`, `totalUsers=1` (administrador), `totalSessions=0`; scripts temporales eliminados |

### Defectos encontrados (Slice 5)

No se detectaron defectos nuevos. El contrato de `change-password` coincide con el comportamiento
en vivo (204/400/401/423) y D-08 queda cerrado.

Observacion informativa (sin defecto): el rechazo de `newPassword` fuera de rango (p. ej. 5
caracteres) lo corta Ajv/JSON Schema con `400 VALIDATION_ERROR` y `field=newPassword`; el contrato
solo describe `400` como "Contrasena actual incorrecta o nueva invalida", por lo que no hay
incumplimiento. Si producto quiere el mensaje "minimo 6" explicito en el schema, seria una mejora
nueva (el servicio ya valida en dominio con 6..128).

### Cobertura y riesgos residuales (Slice 5)

Cobertura:

- CA-13 (invalidacion + supervivencia de la sesion actual), CA-14 completo, CL-22/FE-12,
  FP-13 (reemplazo de temporal y fin del 403) verificados por **API en vivo contra MySQL real** y
  por tests automatizados (`auth-change-password.test.ts`, 9 casos).
- Contrato comparado con la respuesta real; sin defectos.

No cubierto / riesgos residuales:

- **`403 TASK_ACCESS_FORBIDDEN` del administrador por API**: NO VERIFICADO; repetir en el Slice 6.
- **Suite sin base real**: `updatePassword` y `deleteAllForUserExcept` de Prisma no tienen test
  automatizado contra MySQL; se validaron aqui manualmente con usuarios reales.
- **Cambio + revocacion no atomicos**: `updatePassword` y `deleteAllForUserExcept` son dos
  sentencias; si la segunda fallara, la contrasena ya seria la nueva pero otras sesiones seguirian
  vivas hasta su siguiente uso. Deuda declarada por el programador; no reproducida.
- **Temporal forzada en BD**: no hay endpoint que la produzca hasta el Slice 6; la prueba usa
  `must_change_password=1` directo en BD.
- **Entorno no gestionado**: la API no estaba en marcha; QA arranco y detuvo su propia instancia.

### Veredicto (Slice 5)

**Veredicto del Slice 5: PASS.** Todos los criterios en alcance (CA-13, CA-14, CL-22/FE-12,
FP-13, contrato y regresion) tienen evidencia; la suite, lint, typecheck y build estan en verde y
no hay defectos. El Slice 5 queda **aceptado para el PM** (a falta de la aceptacion final del
usuario y de la UI del Slice 7).

**Veredicto de F-001: FAIL (incompleto).** El feature no puede aprobarse: siguen pendientes el
Slice 6 (administracion: CA-12 y CL-20, y el `403 TASK_ACCESS_FORBIDDEN` por API) y el Slice 7
(UI: CA-10, aviso de refresco de CA-16, formulario de cambio de contrasena, E2E con `playwright`).

### Que falta para que F-001 pase a PASS

1. Slice 6: administracion (desbloqueo y restablecimiento) con CA-12 y CL-20, y repetir por API
   el `403 TASK_ACCESS_FORBIDDEN` con la cuenta administradora.
2. Slice 7: UI con CA-10 (360 px sin scroll horizontal), el aviso de refresco de CA-16 y el
   formulario de cambio de contrasena; E2E con `playwright`.
3. Repetir este informe con los criterios que sigan NO VERIFICADO.
