---
feature_id: F-001
owner: analista
estado: analisis-revisado
actualizado: 2026-11-12
---

# Analisis funcional: Tareas puntuales y vista Hoy

Fuente de verdad: `docs/features/F-001-tareas-y-vista-hoy/prd.md`, incluida la seccion "Decisiones de producto (2026-11-12)", y las decisiones finales del usuario del 2026-11-12 (P-08 ampliado, P-12 ampliado, P-11 actualizado) recogidas en este documento. Este documento no decide stack, arquitectura, modelo de datos ni mecanismo tecnico (almacenamiento de sesiones, cifrado, limitacion de intentos, generacion de contrasenas temporales, zona horaria en servidor, etc.); eso corresponde al arquitecto.

Convenciones:

- **Definido**: lo fija el PRD o una decision aprobada por el usuario (P-xx / PA-xx).
- **Supuesto**: interpretacion del analista (prefijo S-xx). Los supuestos no confirmados por el usuario deben validarse por el PM.
- **Pendiente**: unico punto abierto no bloqueante (seccion Preguntas abiertas).

Terminos de dominio (ver tambien `docs/producto/glosario.md`):

- **Pendiente**: tarea no completada.
- **Completada**: tarea con fecha y hora de cierre registradas.
- **Vencida**: tarea pendiente con fecha limite anterior al dia actual del dispositivo.
- **Vence hoy**: tarea pendiente con fecha limite igual al dia actual del dispositivo.
- **Dia actual**: fecha de calendario en la zona horaria del dispositivo en el momento de la consulta.
- **Contrasena temporal**: contrasena asignada por el administrador tras un restablecimiento. Solo permite entrar para cambiarla por una propia (S-30).

## Actores y roles

| Actor | Descripcion | Capacidades en F-001 |
| --- | --- | --- |
| Persona en la red local | Cualquier dispositivo de la red local que abre la aplicacion. | Ver el formulario de acceso y de registro. No accede a datos sin cuenta. |
| Usuario | Persona con cuenta propia (email y contrasena). | Crear, editar, completar y borrar sus tareas. Ver Hoy y la vista de todas las pendientes. Cambiar su contrasena. Cambiar una contrasena temporal al entrar. Cerrar sesion. |
| Administrador | Usuario distinto, designado en la configuracion inicial, con cuenta propia separada (P-08, S-24, S-25). | Ver el listado de cuentas con datos necesarios para su gestion (email, estado de bloqueo, si tiene contrasena temporal pendiente). Desbloquear cuentas bloqueadas (P-10). Restablecer la contrasena de una cuenta con una contrasena temporal (P-08). No ve tareas de ningun usuario ni gestiona usuarios (no crea, no borra, no cambia roles). |
| Sistema | Aplicacion y servidor. | Validar accesos, aplicar la regla de Hoy, registrar fecha y hora de cierre, aplicar la zona horaria del dispositivo, aplicar el bloqueo temporal, invalidar sesiones. |

Reglas transversales:

- Un usuario nunca ve ni modifica tareas de otro usuario (CA-09). Las tareas son privadas por defecto.
- El administrador no accede a las tareas de ningun usuario ni a su contenido (P-08, S-25).
- En F-001 no existe ningun concepto de tarea compartida ni de invitacion. Las invitaciones se usan solo para compartir listas en F-002 (P-05).
- Ninguna accion del administrador puede leer ni modificar tareas (CA-09, CA-12).

## Flujos principales

### FP-01 Registro

1. La persona abre la aplicacion desde la red local y elige registrarse.
2. Introduce email y contrasena (minimo 6 caracteres, sin requisitos de complejidad, P-04).
3. El sistema valida el formato del email y que no exista ya una cuenta con ese email (PA-01).
4. Se crea la cuenta y el usuario accede a la vista Hoy (vacia si no tiene tareas, con el estado vacio de FA-01).

### FP-02 Acceso (login)

1. El usuario introduce email y contrasena.
2. El sistema valida credenciales y, si son correctas, abre sesion.
3. Si la cuenta tiene una contrasena temporal pendiente de cambio (FP-12), el sistema pide cambiarla antes de mostrar cualquier tarea (S-30). Ver FP-13.
4. La sesion persiste hasta que el usuario cierra sesion (P-12), o hasta que se invalida por cambio o restablecimiento de contrasena (S-20, S-32).
5. El usuario llega a la vista Hoy.

### FP-03 Cerrar sesion

1. El usuario pulsa "cerrar sesion".
2. El sistema invalida la sesion de ese dispositivo y muestra el formulario de acceso.

### FP-04 Crear tarea

1. Desde Hoy o desde la vista de todas las pendientes, el usuario pulsa "nueva tarea".
2. Introduce titulo (obligatorio, maximo 120 caracteres, P-06), fecha limite (opcional) y peso (1 a 5). Si no indica peso, se guarda 3.
3. Confirma. La tarea aparece como pendiente y la vista Hoy se recalcula si corresponde.

### FP-05 Completar tarea

1. El usuario marca la tarea como completada desde Hoy o desde la vista de todas las pendientes.
2. El sistema guarda la fecha y hora de cierre del momento de completar (P-17).
3. La tarea deja de aparecer entre las pendientes y en Hoy. Se muestra solo la fecha de cierre (P-17).

### FP-06 Editar tarea pendiente

1. El usuario abre una tarea pendiente, cambia titulo, fecha limite y/o peso, y guarda.
2. El sistema aplica las mismas validaciones que en la creacion.
3. La vista Hoy se recalcula con los nuevos datos.

### FP-07 Borrar tarea

1. El usuario elige borrar una tarea.
2. El sistema pide confirmacion (S-12).
3. Tras confirmar, la tarea desaparece de todas las vistas.

### FP-08 Vista Hoy

1. El sistema calcula el dia actual con la zona horaria del dispositivo.
2. Clasifica las tareas pendientes en vencidas, vence hoy y el resto (sin fecha o con fecha futura).
3. Solo considera vencidas y vence hoy. Las demas pendientes no entran en Hoy (P-02, P-03).
4. Si hay 8 o menos tareas entre vencidas y vence hoy, las muestra todas.
5. Si hay mas de 8, selecciona las 8 de mayor peso entre ambos grupos y muestra el aviso "hay mas tareas para hoy" (P-01).
6. Ordena la lista mostrada: primero vencidas, despues vence hoy; dentro de cada grupo, por peso de mayor a menor (desempates en S-02).
7. Ofrece la accion "ver todas las pendientes" (CA-08).

### FP-09 Vista de todas las pendientes

1. El usuario abre la vista de todas sus tareas pendientes.
2. Orden por defecto: fecha limite ascendente, sin fecha al final (P-16). Puede ordenar por peso o por fecha limite.
3. Desde esta vista puede completar, editar y borrar tareas (mismo comportamiento que FP-05, FP-06 y FP-07).

### FP-10 Cambiar contrasena propia

1. El usuario autenticado abre "cambiar contrasena".
2. Introduce la contrasena actual y la nueva (minimo 6 caracteres, P-04).
3. El sistema verifica la contrasena actual y guarda la nueva (P-08).
4. El sistema invalida las sesiones abiertas de esa cuenta en otros dispositivos. La sesion del dispositivo desde el que se hace el cambio se mantiene (P-12, S-20).
5. Confirma el cambio al usuario.

### FP-11 Desbloqueo de cuenta por el administrador

1. El administrador inicia sesion con su cuenta de administrador.
2. Ve el listado de cuentas con datos de cuenta y estado de bloqueo (sin tareas).
3. Selecciona una cuenta bloqueada y la desbloquea. La cuenta puede volver a acceder de inmediato (P-10).

### FP-12 Restablecimiento de contrasena por el administrador

1. El administrador inicia sesion con su cuenta de administrador.
2. Selecciona una cuenta y elige "restablecer contrasena".
3. El sistema genera o registra una contrasena temporal de al menos 6 caracteres y la muestra una sola vez al administrador (S-31).
4. El administrador comunica la temporal al usuario por un canal ajeno a la aplicacion (S-31). La aplicacion no envia ningun correo ni mensaje (PRD: sin email).
5. La cuenta queda con la contrasena temporal pendiente de cambio. Las sesiones abiertas de esa cuenta quedan invalidadas (S-32).
6. El restablecimiento no altera el bloqueo: si la cuenta esta bloqueada, el administrador debe desbloquearla por separado (FP-11) (S-32).

### FP-13 Cambio de contrasena temporal al entrar

1. El usuario entra con email y la contrasena temporal recibida del administrador.
2. El sistema le pide definir una contrasena propia (minimo 6 caracteres, P-04). No muestra tareas ni la vista Hoy hasta completar el cambio (S-30).
3. Tras el cambio, la temporal deja de ser valida y el usuario llega a la vista Hoy.

## Flujos alternativos

- **FA-01 Hoy vacio**: no hay pendientes vencidas ni de hoy. Se muestra un estado vacio con mensaje y la accion "nueva tarea". Redaccion en P-09 (propuesta en Requisitos no funcionales, Usabilidad).
- **FA-02 Cambio de dia con la app abierta**: Hoy se recalcula al volver a mostrarse la vista o al refrescarla. La forma tecnica es decision del arquitecto; el resultado funcional corresponde al dia actual en el momento de la consulta.
- **FA-03 Cambio de zona horaria del dispositivo**: la siguiente consulta usa la zona nueva. Las fechas limite son fechas de calendario sin hora (S-01, S-17).
- **FA-04 Completar desde la vista de todas las pendientes**: equivale a FP-05, sin pasar por Hoy.
- **FA-05 Editar la fecha limite de una vencida**: la tarea se reclasifica en la siguiente consulta (vencida, vence hoy o fuera de Hoy).
- **FA-06 Dejar la fecha limite vacia**: la tarea pasa a pendiente sin fecha. Sale de Hoy y aparece solo en la vista de todas las pendientes (P-03).
- **FA-07 Cambio de contrasena con sesion abierta en otro dispositivo**: el otro dispositivo pierde la sesion. Al volver a usarla, vuelve al formulario de acceso (FE-14). Confirmado (S-20).
- **FA-08 Restablecimiento con sesion abierta del usuario**: las sesiones de esa cuenta quedan invalidadas, en cualquier dispositivo (S-32).

## Flujos de error

- **FE-01 Email ya registrado**: el registro se rechaza con mensaje claro que indica que ya existe una cuenta con ese email (P-04, PA-01). No se crea segunda cuenta.
- **FE-02 Email con formato invalido**: el registro o el acceso se rechaza con mensaje junto al campo.
- **FE-03 Contrasena menor de 6 caracteres**: se rechaza con mensaje claro que indica el minimo (P-04). Aplica tambien a la contrasena temporal al cambiarla (FP-13) y a la que el sistema genera o registra (S-31).
- **FE-04 Credenciales incorrectas**: mensaje generico ("email o contrasena incorrectos") sin indicar cual de los dos falla. Cuenta como intento fallido solo si la cuenta existe (CL-19, S-21).
- **FE-05 Cuenta bloqueada temporalmente**: se rechaza el acceso aunque la contrasena sea correcta, con mensaje de bloqueo temporal que no revela el tiempo restante (CL-19, S-22).
- **FE-06 Titulo vacio o solo espacios**: se rechaza con mensaje junto al campo titulo (CA-02, CL-02).
- **FE-07 Titulo de mas de 120 caracteres**: se rechaza con mensaje junto al campo que indica el maximo (P-06, CL-16).
- **FE-08 Peso fuera de rango o no entero**: se rechaza con mensaje que indica el rango 1 a 5 (CA-02, CL-03).
- **FE-09 Acceso a tarea ajena o inexistente**: la respuesta es la misma para ambos casos y no revela que la tarea existe (CA-09, CL-09).
- **FE-10 Tarea ya borrada o completada desde otro dispositivo**: al operar sobre ella, se informa de que ya no esta disponible y la vista se refresca (CL-11).
- **FE-11 Edicion concurrente**: el dispositivo que pierde la carrera recibe aviso de refresco (CL-10, P-07).
- **FE-12 Contrasena actual incorrecta al cambiarla**: se rechaza con mensaje claro; la contrasena no cambia. Cuenta como intento fallido si la cuenta existe (FP-10, S-21).
- **FE-13 Perdida de conexion durante una accion**: la accion no se muestra como guardada hasta que el servidor la confirma. Mensaje claro y posibilidad de reintentar.
- **FE-14 Sesion no valida** (p. ej. tras cerrar sesion en ese dispositivo, o tras cambio o restablecimiento de contrasena desde otro dispositivo): se vuelve al formulario de acceso sin perder datos ya introducidos en un formulario en curso, cuando sea posible.
- **FE-15 Acceso del administrador a tareas**: no existe ninguna vista ni accion de administracion sobre tareas. Cualquier intento de consultarlas se rechaza como si la tarea no existiera (CA-09, S-25).
- **FE-16 Usuario sin privilegios de administrador intenta desbloquear o restablecer**: la operacion se rechaza y no cambia nada (CA-12).
- **FE-17 Restablecimiento sobre cuenta inexistente**: se informa al administrador de que la cuenta no existe. No se crea ninguna cuenta ni credencial.
- **FE-18 Contrasena temporal no cambiada**: el usuario que entra con la temporal y no completa el cambio no accede a Hoy ni a sus tareas (FP-13, S-30). Su cuenta no se modifica por el hecho de no cambiarla.

## Historias de usuario

- Como persona de la red local, quiero registrarme con mi email y una contrasena, para tener mis propias tareas.
- Como usuario, quiero iniciar sesion con mi email y contrasena, para acceder a mis tareas desde mi movil.
- Como usuario, quiero que la sesion se mantenga abierta hasta que cierre sesion, para no tener que entrar cada vez.
- Como usuario, quiero cerrar sesion, para dejar la aplicacion cerrada en un dispositivo compartido.
- Como usuario, quiero crear una tarea con titulo, fecha limite opcional y peso de 1 a 5, para registrar lo que tengo que hacer y su importancia.
- Como usuario, quiero que el peso sea 3 si no lo indico, para no tener que pensar en el peso en cada tarea.
- Como usuario, quiero editar el titulo, la fecha limite y el peso de una tarea pendiente, para corregirla cuando cambien las circunstancias.
- Como usuario, quiero completar una tarea con un toque, para quitarla de mis pendientes con el minimo esfuerzo.
- Como usuario, quiero que quede registrada la fecha en que completo una tarea, para saber cuando la cerre.
- Como usuario, quiero borrar una tarea, para eliminar lo que ya no aplica.
- Como usuario, quiero ver en Hoy primero las tareas vencidas y despues las que vencen hoy, para saber que atender primero.
- Como usuario, quiero que Hoy me muestre como maximo 8 tareas, las de mayor peso, para no sentirme abrumado.
- Como usuario, quiero un aviso cuando hay mas tareas para hoy de las que se muestran, para saber que no he visto todo.
- Como usuario, quiero ver todas mis tareas pendientes ordenadas por fecha limite o por peso, para planificar con mas detalle.
- Como usuario, quiero que mis tareas sean solo mias, para tener privacidad.
- Como usuario, quiero cambiar mi contrasena indicando la actual, para mantener mi cuenta segura.
- Como usuario, quiero que al cambiar mi contrasena se cierren las sesiones abiertas en mis otros dispositivos, para que nadie que tuviera acceso siga dentro.
- Como usuario que ha recibido una contrasena temporal, quiero definir una contrasena propia al entrar, para que solo yo conozca mi acceso.
- Como usuario de movil, quiero usar Hoy y la lista de pendientes sin desplazarme horizontalmente, para usar la app comodamente con una mano.
- Como administrador, quiero desbloquear una cuenta bloqueada por intentos fallidos, para que su usuario pueda entrar antes de que pasen 15 minutos.
- Como administrador, quiero restablecer la contrasena de una cuenta con una temporal, para que su usuario pueda recuperar el acceso sin que yo vea sus tareas.

## Criterios de aceptacion

### CA-01 Registro y acceso desde la red local

- **Dado** un dispositivo de la red local y un email que no esta registrado, **cuando** la persona completa el registro con email valido y contrasena de al menos 6 caracteres, **entonces** se crea la cuenta, se abre sesion y se muestra la vista Hoy.
- **Dado** un email ya registrado, **cuando** alguien intenta registrarse con ese email (sin distinguir mayusculas), **entonces** el registro se rechaza con un mensaje claro que indica que ya existe una cuenta con ese email, y no se crea ninguna cuenta nueva (CL-08, S-08).
- **Dado** un usuario registrado, **cuando** introduce email y contrasena correctos en el formulario de acceso, **entonces** accede a la aplicacion.
- **Dado** un formulario de acceso, **cuando** se introduce un email o una contrasena incorrectos, **entonces** se muestra "email o contrasena incorrectos" sin indicar cual de los dos falla (FE-04).

### CA-02 Crear tarea y validaciones

- **Dado** un usuario autenticado, **cuando** crea una tarea con titulo "Pagar seguro" sin fecha limite y sin peso, **entonces** la tarea se guarda como pendiente, sin fecha limite y con peso 3.
- **Dado** un usuario autenticado, **cuando** crea una tarea con titulo, fecha limite y peso 5, **entonces** la tarea se guarda con esos valores.
- **Dado** un usuario autenticado, **cuando** intenta guardar una tarea con titulo vacio o compuesto solo de espacios, **entonces** no se guarda y se muestra un mensaje claro junto al campo titulo (CL-02).
- **Dado** un usuario autenticado, **cuando** intenta guardar una tarea con peso 0, 6, un decimal o un texto, **entonces** no se guarda y se muestra un mensaje que indica el rango 1 a 5 (CL-03).

### CA-03 Completar tarea

- **Dado** una tarea pendiente, **cuando** el usuario la completa el 2026-11-11 a las 18:20 (hora del dispositivo), **entonces** la tarea queda completada con fecha y hora de cierre registradas, deja de aparecer en Hoy y en la vista de pendientes, y se muestra solo la fecha de cierre 2026-11-11 (P-17).
- **Dado** una tarea ya completada, **cuando** se intenta completar de nuevo (por ejemplo desde otro dispositivo), **entonces** la fecha y hora de cierre originales no cambian (CL-11).

### CA-04 Orden de vencidas y de hoy con zona horaria del dispositivo

- **Dado** pendientes vencidas y pendientes que vencen hoy, **cuando** el usuario abre Hoy, **entonces** las vencidas aparecen antes que las que vencen hoy.
- **Dado** que el dispositivo esta en la zona horaria Europe/Madrid y son las 00:30 del 2026-11-11, **cuando** el usuario abre Hoy, **entonces** se consideran "vence hoy" las tareas con fecha limite 2026-11-11 (CL-06).
- **Dado** que el usuario cambia la zona horaria del dispositivo a otra en la que el dia es distinto, **cuando** abre Hoy, **entonces** la clasificacion se recalcula con el dia de la nueva zona (CL-06).

### CA-05 Hoy solo con vencidas y de hoy

- **Dado** una tarea sin fecha limite y pendiente, **cuando** el usuario abre Hoy, **entonces** la tarea no aparece en Hoy, aunque haya menos de 8 tareas mostradas (P-02, P-03).
- **Dado** una tarea pendiente con fecha futura, **cuando** el usuario abre Hoy, **entonces** la tarea no aparece en Hoy.
- **Dado** 2 tareas vencidas o de hoy y 4 pendientes sin fecha o con fecha futura, **cuando** el usuario abre Hoy, **entonces** Hoy muestra solo las 2 tareas vencidas o de hoy.
- **Dado** que no hay tareas vencidas ni de hoy, **cuando** el usuario abre Hoy, **entonces** se muestra el estado vacio de FA-01, aunque existan pendientes sin fecha o con fecha futura.

### CA-06 Tope de 8 tareas en Hoy

- **Dado** cualquier combinacion de pendientes, **cuando** el usuario abre Hoy, **entonces** la vista muestra como maximo 8 tareas.

### CA-07 Mas de 8 tareas y aviso

- **Dado** 10 tareas entre vencidas y de hoy con pesos 5, 5, 4, 4, 4, 3, 3, 3, 2, 1, **cuando** el usuario abre Hoy, **entonces** se muestran 8 tareas (las de mayor peso), las de peso 2 y 1 quedan fuera, las vencidas aparecen antes que las de hoy, y aparece el aviso "hay mas tareas para hoy".
- **Dado** 8 tareas entre vencidas y de hoy, **cuando** el usuario abre Hoy, **entonces** se muestran las 8 y no aparece el aviso (S-04).
- **Dado** que el aviso se muestra, **cuando** el usuario usa un lector de pantalla, **entonces** el aviso se anuncia sin que el usuario tenga que buscarlo.

### CA-08 Ver el resto de pendientes

- **Dado** la vista Hoy, **cuando** el usuario pulsa la accion "ver todas las pendientes", **entonces** se abre la vista de todas sus tareas pendientes, incluidas las que no se muestran en Hoy.

### CA-09 Privacidad entre usuarios y frente al administrador

- **Dado** el usuario A y el usuario B, **cuando** A intenta leer, editar, completar o borrar una tarea de B conociendo su identificador, **entonces** la operacion se rechaza con la misma respuesta que si la tarea no existiera, y no se modifica nada (CL-09).
- **Dado** el usuario A, **cuando** consulta Hoy o la vista de pendientes, **entonces** no aparece ninguna tarea de otro usuario.
- **Dado** el administrador, **cuando** usa la aplicacion, **entonces** no tiene acceso a la lista ni al contenido de las tareas de ningun usuario, ni a sus contadores de tareas.
- **Dado** el administrador, **cuando** realiza cualquier accion de administracion (desbloquear o restablecer), **entonces** la accion no lee ni modifica ninguna tarea.

### CA-10 Usable en 360 px sin scroll horizontal

- **Dado** un movil de 360 px de ancho, **cuando** el usuario abre Hoy o la vista de todas las pendientes, **entonces** no aparece scroll horizontal y todos los controles son alcanzables y utilizables.
- **Dado** el mismo movil con el texto al 200 % de tamano, **cuando** el usuario navega por las dos vistas, **entonces** el contenido se reorganiza sin perder acciones.

### CA-11 Cinco intentos fallidos y bloqueo temporal (P-10, S-21, S-22)

- **Dado** una cuenta existente con 4 intentos fallidos consecutivos de acceso, **cuando** se produce un quinto intento fallido, **entonces** la cuenta queda bloqueada temporalmente durante 15 minutos y se informa al usuario.
- **Dado** una cuenta bloqueada, **cuando** alguien intenta acceder con la contrasena correcta antes de que pasen 15 minutos, **entonces** el acceso se rechaza con mensaje de bloqueo temporal.
- **Dado** una cuenta bloqueada, **cuando** se muestra el mensaje de bloqueo, **entonces** no se revela cuanto tiempo falta exacto (S-22).
- **Dado** una cuenta bloqueada, **cuando** pasan 15 minutos desde el bloqueo, **entonces** la cuenta vuelve a aceptar accesos sin intervencion del administrador y el contador de fallos se reinicia.
- **Dado** una cuenta con 3 fallos consecutivos, **cuando** el usuario accede correctamente, **entonces** el contador de fallos se reinicia a cero.
- **Dado** un email no registrado con 5 intentos fallidos, **cuando** se producen esos intentos, **entonces** no se bloquea ninguna cuenta y la respuesta es identica a la de credenciales incorrectas (CL-21, S-21).
- **Dado** un usuario autenticado con una contrasena actual incorrecta en el cambio de contrasena, **cuando** se produce el fallo, **entonces** cuenta como intento fallido de la cuenta (CL-22, S-21).

### CA-12 Desbloqueo y restablecimiento por el administrador (P-08, P-10, S-29)

- **Dado** una cuenta bloqueada y el administrador autenticado, **cuando** el administrador la desbloquea, **entonces** la cuenta vuelve a aceptar accesos de inmediato y el contador de fallos se reinicia.
- **Dado** una cuenta cualquiera y el administrador autenticado, **cuando** el administrador restablece su contrasena, **entonces** la aplicacion muestra la contrasena temporal una sola vez al administrador y la cuenta queda con la temporal pendiente de cambio (FP-12, S-31).
- **Dado** una cuenta que ha sido restablecida, **cuando** el usuario entra con la contrasena temporal correcta, **entonces** no accede a Hoy ni a sus tareas hasta que define una contrasena propia de al menos 6 caracteres (FP-13, S-30).
- **Dado** una cuenta restablecida, **cuando** el usuario completa el cambio de la temporal, **entonces** la temporal deja de ser valida y el usuario accede a Hoy.
- **Dado** una cuenta con sesiones abiertas en uno o varios dispositivos, **cuando** el administrador restablece su contrasena, **entonces** esas sesiones quedan invalidadas (S-32).
- **Dado** una cuenta bloqueada, **cuando** el administrador restablece su contrasena, **entonces** el bloqueo sigue vigente hasta que el administrador lo desbloquee o pasen 15 minutos (S-32).
- **Dado** un usuario no administrador, **cuando** intenta desbloquear o restablecer la contrasena de una cuenta, **entonces** la operacion se rechaza y no cambia nada (FE-16).
- **Dado** el administrador, **cuando** consulta el listado de cuentas, **entonces** ve solo email, estado de bloqueo y si tiene contrasena temporal pendiente. No ve tareas ni contadores de tareas.
- **Dado** el administrador, **cuando** intenta restablecer la contrasena de una cuenta inexistente, **entonces** la operacion se rechaza con mensaje claro y no se crea nada (FE-17).

### CA-13 Sesion persistente e invalidacion (P-12, S-20)

- **Dado** un usuario que ha iniciado sesion, **cuando** cierra la aplicacion o el navegador y la vuelve a abrir en el mismo dispositivo, **entonces** sigue con la sesion abierta y ve la vista Hoy sin volver a introducir credenciales.
- **Dado** un usuario con sesion abierta sin actividad durante un periodo prolongado, **cuando** vuelve a usar la aplicacion, **entonces** la sesion sigue abierta (no hay caducidad automatica).
- **Dado** un usuario con sesion abierta, **cuando** pulsa "cerrar sesion", **entonces** la sesion de ese dispositivo queda invalidada y se muestra el formulario de acceso.
- **Dado** un usuario con sesion abierta en dos dispositivos (A y B), **cuando** cambia su contrasena desde A, **entonces** la sesion de B queda invalidada y, al volver a usarla, B muestra el formulario de acceso (FE-14, S-20).
- **Dado** el usuario del punto anterior, **cuando** cambia su contrasena desde A, **entonces** la sesion de A se mantiene abierta.

### CA-14 Cambio de contrasena propia (P-08, P-12)

- **Dado** un usuario autenticado, **cuando** introduce la contrasena actual correcta y una nueva de al menos 6 caracteres, **entonces** la contrasena se cambia, la siguiente vez debe usar la nueva y las sesiones de otros dispositivos se invalidan (CA-13).
- **Dado** un usuario autenticado, **cuando** introduce una contrasena actual incorrecta, **entonces** el cambio se rechaza con mensaje claro, la contrasena no cambia y el fallo cuenta como intento (FE-12, S-21).
- **Dado** un usuario autenticado, **cuando** introduce una nueva contrasena de menos de 6 caracteres, **entonces** el cambio se rechaza con mensaje que indica el minimo.
- **Dado** un usuario que no esta autenticado, **cuando** intenta cambiar una contrasena, **entonces** la operacion se rechaza y no cambia nada.
- **Dado** un usuario con contrasena temporal pendiente, **cuando** cambia la temporal por una propia, **entonces** la temporal queda sin efecto y la nueva contrasena es la unica valida (FP-13).

### CA-15 Titulo de maximo 120 caracteres (P-06)

- **Dado** un usuario autenticado, **cuando** guarda una tarea con un titulo de exactamente 120 caracteres, **entonces** la tarea se guarda.
- **Dado** un usuario autenticado, **cuando** guarda una tarea con un titulo de 121 caracteres, **entonces** no se guarda y se muestra un mensaje claro junto al campo que indica el maximo de 120.

### CA-16 Edicion concurrente (P-07)

- **Dado** que el usuario A y el usuario B (la misma cuenta en dos dispositivos) abren la misma tarea pendiente, **cuando** A guarda un cambio y despues B guarda otro cambio sobre la misma tarea, **entonces** prevalece el ultimo cambio guardado (el de B) y el dispositivo de A recibe un aviso de refresco de la tarea.
- **Dado** que la tarea ya no existe o ya esta completada cuando un dispositivo intenta guardar cambios, **cuando** se intenta guardar, **entonces** se informa de que la tarea ya no esta disponible y la vista se refresca (CL-11).

## Casos limite y validaciones

| ID | Caso | Comportamiento esperado | Estado |
| --- | --- | --- | --- |
| CL-01 | Tarea sin fecha limite | Se guarda pendiente sin fecha. No aparece en vencidas, en "vence hoy" ni en Hoy. Aparece en la vista de todas las pendientes al final de la ordenacion por fecha. | Definido (PRD, P-03) |
| CL-02 | Titulo vacio o solo espacios | Se rechaza. Se eliminan espacios al inicio y al final antes de validar. Mensaje junto al campo. | Definido (CA-02) |
| CL-03 | Peso fuera de 1 a 5, cero, negativo, decimal, texto | Se rechaza con mensaje de rango. Si el campo peso no se rellena, se guarda 3 (no es un error). | Definido (CA-02) |
| CL-04 | Mas de 8 tareas entre vencidas y de hoy | Se muestran las 8 de mayor peso del conjunto, con vencidas primero, y el aviso. | Definido (P-01) |
| CL-05 | Exactamente 8 entre vencidas y de hoy | Se muestran 8 sin aviso. | Supuesto S-04 |
| CL-06 | Cambio de zona horaria o cambio de dia | La clasificacion se recalcula con el dia del dispositivo en la consulta siguiente. Una tarea que vence hoy pasa a vencida al dia siguiente sin accion del usuario. | Definido (PRD); momento tecnico de recalculo a decidir por el arquitecto |
| CL-07 | Tarea vencida completada | Se marca completada con fecha y hora de cierre del momento actual (no la fecha limite). Sale de Hoy y de pendientes. La fecha limite original se conserva en el registro. | Supuesto S-05 |
| CL-08 | Email ya registrado | El registro se rechaza con mensaje claro. No se crea cuenta. La comparacion no distingue mayusculas. | Definido (P-04, PA-01) |
| CL-09 | Acceso con identificador de tarea ajena | Misma respuesta que para una tarea inexistente. No se revela que existe. | Definido (CA-09) |
| CL-10 | Edicion concurrente desde dos dispositivos | Gana la ultima escritura confirmada. El otro dispositivo recibe aviso de refresco. | Definido (P-07) |
| CL-11 | Completar o borrar desde dos dispositivos | Completar es idempotente: se conserva la primera fecha y hora de cierre. Borrar una tarea ya borrada informa de que ya no existe y refresca la vista. | Supuesto S-06 |
| CL-12 | Tarea con fecha limite pasada al crearla o editarla | Se permite. La tarea aparece como vencida en Hoy. | Supuesto S-07 |
| CL-13 | Hoy sin tareas vencidas ni de hoy | Estado vacio con mensaje y accion "nueva tarea". Redaccion en P-09 (propuesta en Requisitos no funcionales). | Definido (regla); texto pendiente no bloqueante (P-09) |
| CL-14 | Mas de 8 vencidas | Se muestran las 8 de mayor peso, vencidas primero; aparece el aviso; "ver todas" lista el resto. | Definido (P-01) |
| CL-15 | Peso igual entre dos tareas | Desempate por fecha limite (la mas antigua primero, sin fecha al final) y luego por fecha de creacion. | Supuesto S-02 |
| CL-16 | Titulo de mas de 120 caracteres | Se rechaza con mensaje junto al campo que indica el maximo de 120. El titulo de 120 exactos se acepta. | Definido (P-06) |
| CL-17 | Email con formato invalido o con mayusculas | Se rechaza si el formato no es valido. Se compara sin distinguir mayusculas. | Supuesto S-08 |
| CL-18 | Contrasena de menos de 6 caracteres | Se rechaza con mensaje claro que indica el minimo. Sin requisitos de complejidad. Aplica al registro, al cambio propio, al cambio de temporal y a la temporal generada. | Definido (P-04) |
| CL-19 | Cinco intentos fallidos de acceso | Al quinto fallo, la cuenta queda bloqueada 15 minutos. Los fallos cuentan solo si la cuenta existe. Durante el bloqueo se rechaza el acceso aunque la contrasena sea correcta, con mensaje sin tiempo exacto. Expira sola a los 15 minutos o la desbloquea el administrador antes. El contador se reinicia tras un acceso correcto o al pasar el bloqueo. | Definido (P-10); S-21 y S-22 confirmados |
| CL-20 | Desbloqueo por el administrador | La cuenta vuelve a aceptar accesos de inmediato y el contador se reinicia. El administrador no puede ver tareas. | Definido (P-08, P-10) |
| CL-21 | Intentos de acceso con email no registrado | No se bloquea nada (no hay cuenta). La respuesta es identica a credenciales incorrectas. | Confirmado (S-21) |
| CL-22 | Cambio de contrasena con contrasena actual incorrecta | Se rechaza y la contrasena no cambia. Cuenta como intento fallido de la cuenta existente. | Confirmado (S-21) |
| CL-23 | Sesion persistente tras reinicio del dispositivo o del navegador | La sesion sigue abierta hasta cierre manual o invalidacion por cambio o restablecimiento de contrasena. | Definido (P-12); invalidacion confirmada (S-20, S-32) |
| CL-24 | Borrado de tarea sin confirmacion | No se borra; se pide confirmacion (S-12). | Supuesto S-12 |
| CL-25 | Titulo con espacios al inicio o al final de 120 caracteres | Se eliminan los espacios antes de contar. | Supuesto S-23 |
| CL-26 | Restablecimiento de contrasena por el administrador | La cuenta queda con la temporal pendiente de cambio. Las sesiones abiertas se invalidan. El bloqueo no se altera. La temporal solo sirve para entrar y cambiarla. | Confirmado (P-08); detalles en S-30 a S-32 |
| CL-27 | Usuario que no cambia la contrasena temporal | No accede a Hoy ni a tareas. La temporal sigue siendo la unica credencial valida hasta el cambio. No caduca en F-001 (S-30). | Confirmado (S-30) |
| CL-28 | Restablecimiento de una cuenta bloqueada | Se acepta la operacion. El bloqueo sigue vigente hasta el desbloqueo o los 15 minutos. | Confirmado (S-32) |
| CL-29 | Restablecimiento de cuenta inexistente | Se rechaza con mensaje claro al administrador. No se crea nada. | Confirmado (S-31) |
| CL-30 | Volumen de tareas por usuario | Dimensionado para 10.000 tareas por usuario (P-11, S-09). No es un tope funcional que impida crear tareas. Comportamiento al superarlo: pendiente no bloqueante (Q-01). | Definido (P-11); comportamiento al superar pendiente |

## Requisitos no funcionales

### Rendimiento (P-11)

- Latencia de la API: p95 menor de 500 ms en red local.
- Primera carga de la aplicacion y de la vista Hoy: menor de 2 segundos.
- Volumen soportado: hasta 20 usuarios y 10.000 tareas por usuario (P-11, S-09 confirmado).

### Seguridad

- Las tareas son privadas por defecto. Todos los accesos se validan en el servidor, no solo en la interfaz.
- Ninguna respuesta debe revelar la existencia de tareas ajenas (CA-09, CL-09).
- Las contrasenas, incluidas las temporales, se almacenan de forma no reversible. Minimo 6 caracteres, sin complejidad (P-04).
- El registro revela la existencia de un email ya registrado, por decision de producto (P-04). El resto de respuestas de acceso son genericas.
- Limitar los intentos fallidos de acceso: 5 intentos, bloqueo de 15 minutos, desbloqueo por administrador (P-10). La forma tecnica es del arquitecto.
- Sesion persistente sin caducidad automatica, con cierre manual que invalida la sesion del dispositivo (P-12).
- Al cambiar la contrasena propia o al restablecerla, se invalidan las sesiones abiertas de esa cuenta en otros dispositivos (P-12, S-20, S-32).
- La contrasena temporal solo permite entrar para cambiarla; no da acceso a tareas (S-30).
- Longitud maxima de contrasena: sin maximo funcional (S-26). El arquitecto fija un limite tecnico razonable e informa al PM.
- Acceso solo desde la red local. La aplicacion no se expone a internet en esta fase (PRD).
- El administrador no accede a tareas (P-08).
- La cuenta de administrador queda sujeta a las mismas reglas de bloqueo que cualquier cuenta (S-33, confirmado).

### Privacidad

- No se envian datos a terceros en F-001 (PRD). No se admiten analiticas ni servicios externos que reciban titulos de tareas o emails sin decision explicita del PM.
- Datos minimos del registro: email y contrasena (S-10).
- La contrasena temporal se comunica al usuario fuera de la aplicacion (S-31). La aplicacion no la envia por email ni por otro canal.

### Usabilidad

- Crear y completar una tarea en pocos toques desde movil (S-11).
- Mensajes de error claros, en espanol, junto al campo afectado.
- Confirmacion previa al borrado (S-12).
- Estado vacio de Hoy (FA-01). Propuesta del analista para P-09, pendiente de aprobacion: titulo "No tienes tareas para hoy"; texto "Puedes crear una tarea o ver todas tus pendientes."; accion principal "Nueva tarea" y secundaria "Ver todas las pendientes".
- El cambio de contrasena temporal indica claramente que la temporal debe reemplazarse antes de continuar (FP-13).

### Responsive y movil primero

- Disenado primero para 360 px de ancho, sin scroll horizontal (CA-10).
- En escritorio puede usar mas ancho, sin cambiar el orden ni la regla de 8 tareas.
- La PWA instalable queda fuera de F-001 hasta decision tecnica (PRD).

### Accesibilidad movil

- Objetivo WCAG 2.2 nivel AA aplicado a las dos vistas, formularios y pantalla de acceso (S-13).
- Areas tactiles de al menos 44 x 44 px en controles principales (S-14).
- Todos los campos con etiqueta visible, no solo placeholder. Los errores se anuncian a lectores de pantalla.
- El aviso "hay mas tareas para hoy", el mensaje de bloqueo y los mensajes de estado se anuncian a lectores de pantalla.
- Soporte de zoom al 200 % y de texto del sistema sin perder acciones.
- Orden de lectura y foco coherentes con el orden visual de Hoy.
- Ningun contenido depende solo del color: el peso y el estado vencida/vence hoy se indican tambien con texto.

### Observabilidad

- Registrar eventos de acceso (exito, fallo, registro, bloqueo, desbloqueo por administrador, cambio de contrasena, restablecimiento por administrador e invalidacion de sesiones) y errores de servidor, sin contrasenas, temporales, tokens ni titulos de tareas (S-15).
- No debe existir ningun registro que permita reconstruir el contenido de las tareas.

### Idioma y formato

- Interfaz en espanol. Formato de fechas segun la localizacion del dispositivo (S-16).

## Dependencias

| Feature | Relacion | Implicacion para F-001 |
| --- | --- | --- |
| F-002 Listas compartidas y lista de la compra | Depende de F-001 (cuentas, identidad y propiedad de tareas). Las invitaciones se usan alli para compartir listas. | F-001 debe dejar cuentas, identidad de usuario, reglas de privacidad (CA-09) y el rol de administrador estables. F-001 no tiene invitaciones. |
| F-003 Tareas recurrentes | Generara tareas que entran en Hoy con las mismas reglas. | Las reglas de Hoy deben ser independientes del origen de la tarea. |
| F-004 Pagos pendientes | Se cierran igual que una tarea y guardan fecha de pago (PRD). | No entran en Hoy en F-001 (P-13). La decision se toma en F-004. La regla de cierre debe poder ampliarse. |
| F-005 Temas de estudio y wish list | Tipos de elemento distintos. | No entran en Hoy en F-001 (P-13). La decision se toma en F-005. |
| PWA instalable | Decision tecnica pendiente del arquitecto (PRD). | No bloquea el analisis funcional. |

## Preguntas abiertas

Ninguna pregunta bloqueante para el arquitecto. Puntos abiertos no bloqueantes:

- **P-09 (no bloqueante)**: textos del estado vacio de Hoy. La propuesta del analista esta en Requisitos no funcionales, Usabilidad. Pendiente de aprobacion del PM o del usuario. No afecta al alcance ni a las reglas de Hoy.
- **Q-01 (no bloqueante, para el PM)**: comportamiento de la aplicacion al alcanzar 10.000 tareas de un usuario (CL-30). Hoy no hay regla definida; el arquitecto dimensiona para ese volumen.
- **Q-02 (cerrada 2026-11-12)**: si el administrador olvida su contrasena, se restablece manualmente desde el servidor. Riesgo asumido por el usuario (R-02). No bloquea el diseno.

Las preguntas P-01 a P-08 y P-10 a P-17 estan resueltas por las decisiones de producto del 2026-11-11 y 2026-11-12. Los supuestos S-09, S-20 a S-26, S-29 y S-30 a S-33 quedan confirmados por el usuario el 2026-11-12 (ver seccion Supuestos). Los supuestos S-23, S-27 y S-28 y los supuestos S-01 a S-19 no tienen confirmacion explicita del usuario y siguen pendientes de validacion por el PM (no bloqueantes). No hay preguntas bloqueantes.

## Supuestos

- **S-01**: la fecha limite es fecha de calendario sin hora.
- **S-02**: en empates de peso se ordena por fecha limite (la mas antigua primero, sin fecha al final) y despues por fecha de creacion.
- **S-04**: exactamente 8 tareas entre vencidas y de hoy se muestran sin aviso.
- **S-05**: completar una tarea vencida registra como cierre el momento en que se completa, no su fecha limite.
- **S-06**: completar una tarea ya completada no altera su cierre. Borrar una tarea ya borrada muestra que ya no existe.
- **S-07**: se permite crear o editar tareas con fecha limite pasada; aparecen como vencidas.
- **S-08**: el email se normaliza a minusculas para comparar y comprobar unicidad. El formato se valida en cliente y servidor.
- **S-09 (confirmado)**: el limite de 10.000 tareas es por usuario, no total. Es volumen de dimensionamiento (P-11), no tope funcional de creacion. Ver CL-30 y Q-01.
- **S-10**: el registro pide solo email y contrasena. No se pide nombre para mostrar.
- **S-11**: crear tarea en pocos toques equivale a 2 toques hasta confirmar; completar en 1 toque.
- **S-12**: el borrado de tarea pide confirmacion.
- **S-13**: accesibilidad objetivo WCAG 2.2 AA.
- **S-14**: area tactil minima de 44 x 44 px.
- **S-15**: observabilidad limitada a eventos de acceso, administracion de cuentas y errores de servidor, sin datos sensibles.
- **S-16**: interfaz en espanol; formatos de fecha segun el dispositivo.
- **S-17**: el dia actual se determina en el dispositivo; las fechas limite se comparan como fechas de calendario.
- **S-18**: F-001 no incluye edicion de tareas completadas, reapertura, historial ni papelera (P-14, P-15).
- **S-19**: las tareas tienen un unico propietario. No hay comparticion en F-001.
- **S-20 (confirmado)**: al cambiar la contrasena propia, las sesiones abiertas en otros dispositivos se invalidan. La sesion del dispositivo que hace el cambio se mantiene.
- **S-21 (confirmado)**: los fallos de acceso (incluido el cambio de contrasena con contrasena actual incorrecta) cuentan para el bloqueo solo cuando la cuenta existe. El contador se reinicia tras un acceso correcto o tras pasar el bloqueo. El bloqueo es por cuenta, no por dispositivo ni por red.
- **S-22 (confirmado)**: durante el bloqueo, el mensaje informa de que la cuenta esta bloqueada temporalmente, sin revelar cuanto falta exactamente, y se rechaza tambien la contrasena correcta.
- **S-23**: la longitud del titulo se cuenta tras eliminar espacios laterales, en caracteres Unicode.
- **S-24 (confirmado)**: existe un unico administrador, designado en la configuracion inicial. Como se designa es decision del arquitecto.
- **S-25 (confirmado)**: el administrador usa una cuenta propia separada sin vista de tareas.
- **S-26 (confirmado)**: no hay maximo funcional de contrasena. El arquitecto puede fijar un limite tecnico razonable e informarlo al PM.
- **S-27**: editar una tarea completada no esta permitido en F-001 (S-18).
- **S-28**: con edicion concurrente, el aviso de refresco llega al dispositivo que pierde la carrera cuando interactua de nuevo con la tarea o al refrescar la vista. El mecanismo exacto (sin push) es del arquitecto.
- **S-29 (confirmado, resuelve R-01)**: el administrador puede restablecer la contrasena de una cuenta con una contrasena temporal (FP-12) ademas de desbloquear cuentas (P-08). No hay recuperacion por email en F-001.
- **S-30 (confirmado)**: tras un restablecimiento, el usuario entra con la temporal y debe cambiarla antes de ver Hoy o cualquier tarea. La temporal no caduca en F-001 hasta que el usuario la cambia.
- **S-31 (confirmado)**: la temporal la genera o registra la aplicacion, la muestra una sola vez al administrador y la comunica el administrador fuera de la aplicacion. Cumple el minimo de 6 caracteres. El mecanismo concreto de generacion es decision del arquitecto.
- **S-32 (confirmado)**: el restablecimiento invalida las sesiones abiertas de la cuenta, igual que el cambio propio (S-20). No altera el bloqueo: si la cuenta esta bloqueada, sigue bloqueada hasta el desbloqueo o los 15 minutos.
- **S-33 (confirmado)**: la cuenta del administrador sigue las mismas reglas de bloqueo que cualquier cuenta. Si se bloquea, espera 15 minutos; no hay otro administrador que la desbloquee. Ver Q-02 (cerrada).

## Riesgos (resumen para el PM)

- **R-01 (resuelto)**: la contrasena olvidada tenia recuperacion nula. Queda cubierta por el restablecimiento del administrador (FP-12, S-29).
- **R-02 (aceptado por el usuario, 2026-11-12)**: el administrador unico no tiene recuperacion de su propia contrasena en F-001 (Q-02). Si la pierde, se restablece manualmente desde el servidor. Riesgo asumido.
- **R-03 (mitigado por diseno del arquitecto)**: el restablecimiento por administrador permite tomar una cuenta. Mitigacion: cuenta separada sin acceso a tareas, invalidacion de sesiones (S-32), temporal de uso propio al entrar (S-30), y eventos de observabilidad (S-15).
