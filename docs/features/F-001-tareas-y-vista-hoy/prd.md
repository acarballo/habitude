---
feature_id: F-001
titulo: Tareas puntuales y vista Hoy
owner: pm
estado: aprobado
actualizado: 2026-11-12
---

# PRD: Tareas puntuales y vista Hoy

## Objetivo

Permitir que cada usuario registre tareas puntuales y vea de un vistazo, en el movil, las tareas que tiene que atender hoy, sin verse abrumado por la cantidad.

## Contexto y problema

El usuario acumula tareas y necesita una pantalla que le diga que hacer hoy. La aplicacion es personal y de uso en un circulo pequeno (familia, pareja, amigos), con acceso libre desde la red local y formulario de login. Debe funcionar bien en movil.

## Usuarios

- Usuario del circulo con cuenta propia. Gestiona sus propias tareas. No ve las tareas de otros usuarios.

## Alcance

- Acceso restringido a la red local. La aplicacion no se expone a internet en esta fase.
- Formulario de login con email y contrasena. Cualquier dispositivo de la red local puede abrir la aplicacion y llegar al formulario.
- Registro libre desde la red local: cualquier dispositivo puede crear cuenta con email y contrasena.
- Crear, editar, completar y borrar tareas puntuales.
- Cada tarea tiene: titulo, fecha limite (opcional), peso de 1 a 5 y fecha de cierre cuando se completa.
- Vista "Hoy" con esta logica:
  1. Solo muestra las tareas pendientes vencidas y las que vencen hoy. No se rellena con tareas sin fecha ni con fechas futuras.
  2. Si hay mas de 8 tareas entre vencidas y de hoy, se muestran las 8 de mayor peso y un aviso "hay mas tareas para hoy".
  3. Orden: primero las vencidas, despues las de hoy; dentro de cada grupo, por peso de mayor a menor.
  4. El total mostrado nunca supera 8.
  5. Una accion permite ver el resto de pendientes.
- Vista de todas las tareas pendientes, ordenables por peso y fecha limite.
- Interfaz responsive, disenada primero para movil.
- El peso lo asigna siempre el usuario. Si no lo indica, se guarda 3.
- El dia se calcula con la zona horaria del dispositivo.
- Metodo de acceso: email y contrasena, con registro libre desde la red local.

## Fuera de alcance

- Tareas recurrentes (F-003).
- Pagos con importe, banco o establecimiento (F-004; se cierran igual que una tarea y guardan fecha de pago).
- Tareas de estudio y wish list (F-005).
- Listas compartidas y lista de la compra (F-002).
- Notificaciones push, email y zona de notificaciones dentro de la app (las invitaciones a listas van en F-002).
- Invitaciones entre usuarios (F-002).
- Instalacion como app nativa. La PWA instalable queda pendiente de decision tecnica.

## Criterios de aceptacion

- [ ] CA-01: Cualquier dispositivo de la red local puede registrarse con email y contrasena, y despues iniciar sesion. Un email ya registrado no permite una segunda cuenta. Credenciales incorrectas muestran un error claro.
- [ ] CA-02: El usuario puede crear una tarea con titulo obligatorio, fecha limite opcional y peso de 1 a 5. Si no indica peso, se guarda 3. Un titulo vacio o un peso fuera de rango se rechazan con un mensaje claro.
- [ ] CA-03: Al completar una tarea se guarda la fecha de cierre y deja de aparecer entre las pendientes.
- [ ] CA-04: La vista Hoy muestra primero las tareas pendientes vencidas y despues las que vencen hoy, usando la zona horaria del dispositivo.
- [ ] CA-05: La vista Hoy no muestra tareas sin fecha limite ni con fecha futura.
- [ ] CA-06: La vista Hoy nunca muestra mas de 8 tareas.
- [ ] CA-07: Si hay mas de 8 tareas entre vencidas y de hoy, se muestran las 8 de mayor peso y un aviso "hay mas tareas para hoy".
- [ ] CA-08: Una accion de la vista Hoy permite ver el resto de tareas pendientes.
- [ ] CA-09: Un usuario nunca ve ni modifica tareas de otro usuario, aunque conozca el identificador.
- [ ] CA-10: Las vistas Hoy y todas las tareas se usan sin scroll horizontal y con los controles accesibles desde un movil de 360 px de ancho.

## Requisitos no funcionales

- Seguridad: las tareas son privadas por defecto. Los accesos se validan en el servidor.
- Usabilidad: flujo de crear y completar tarea en pocos toques desde movil.
- Responsive: diseno movil primero; debe funcionar en escritorio sin degradarse.
- Privacidad: no se envian datos a terceros en esta feature.

## Dependencias

- Ninguna. Es la primera feature. Es base para F-002 y para las siguientes.

## Riesgos

- Ambiguedad en el peso de las tareas: si el usuario no lo asigna, la vista Hoy pierde sentido. Mitigacion: peso por defecto 3, editable.
- Sobrecarga de la vista Hoy si hay muchas tareas vencidas o de hoy. Mitigacion: tope de 8 y acceso a "ver mas".
- Acceso desde la red local: sin cifrado extremo a extremo ni dominio publico, las contrasenas y sesiones deben protegerse en el servidor. Se recomienda no exponer el servicio a internet.
- Registro libre en la red local: cualquier persona de la red puede crear cuenta. Mitigacion: solo red local, sin exposicion a internet; 5 intentos fallidos y bloqueo temporal de 15 minutos.
- Sesion persistente sin caducidad: un dispositivo desatendido mantiene la sesion abierta. Mitigacion: cierre de sesion manual, uso en red local e invalidacion de sesiones al cambiar la contrasena.
- Administrador con capacidad de restablecer contrasenas: puede tomar una cuenta. Mitigacion: cuenta separada, sin acceso a tareas, designada en la configuracion inicial y de confianza.
- R-02 asumido: si el administrador olvida su contrasena, se restablece manualmente desde el servidor. No hay recuperacion automatica para el administrador en F-001.

## Decisiones de producto (2026-11-12)

- P-01: Hoy muestra las 8 tareas de mayor peso entre vencidas y de hoy, con las vencidas primero.
- P-02: Hoy se limita a esas tareas; no se rellena hasta 5.
- P-03: Las tareas sin fecha no entran en Hoy ("cuando se pueda"). Si aparecen en la vista de todas las pendientes.
- P-04: contrasena de minimo 6 caracteres, sin requisitos de complejidad. Si el email ya esta registrado, se informa claramente.
- P-05 (actualizada): acceso libre desde la red local con login. Las invitaciones entre usuarios se usan para compartir listas en F-002, no para dar acceso. Sin email.
- PA-01: registro libre desde la red local. Un email ya registrado no permite segunda cuenta.
- P-06: titulo de tarea de maximo 120 caracteres.
- P-07: Ante edicion concurrente, gana la ultima escritura con aviso de refresco.
- P-08: los usuarios cambian su propia contrasena con la contrasena actual. Existe un usuario administrador separado, designado en la configuracion inicial, que puede desbloquear cuentas y restablecer contrasenas con una temporal; no ve tareas ni gestiona usuarios.
- P-10: 5 intentos fallidos producen un bloqueo temporal de 15 minutos. El administrador puede desbloquear antes.
- P-11: rendimiento: API p95 < 500 ms en red local, primera carga < 2 s, hasta 20 usuarios y 10.000 tareas por usuario.
- P-12: sesion persistente hasta que el usuario cierre sesion. Sin caducidad automatica. Al cambiar la contrasena se invalidan las sesiones abiertas en otros dispositivos.
- P-13: pagos, estudio y wish list no entran en Hoy; se decidira en F-004 y F-005.
- P-14/P-15: F-001 no incluye reapertura de tareas completadas, historial ni papelera.
- P-16: orden por defecto de pendientes: fecha limite ascendente, sin fecha al final.
- P-17: se guarda fecha y hora de cierre; se muestra solo la fecha.
- P-18: la contrasena temporal obliga a cambiarla antes de acceder a Hoy o a las tareas. No caduca en F-001.
- P-19: la aplicacion genera la contrasena temporal y la muestra una sola vez al administrador. El administrador la comunica fuera de la app.
- P-20: el restablecimiento por administrador invalida las sesiones abiertas, pero no altera el estado de bloqueo.
- P-21: la cuenta del administrador sigue las mismas reglas de bloqueo que las demas.
- P-09: los textos de estado vacio los propone el analista.

## Preguntas abiertas

- Sin preguntas bloqueantes. Los textos de estado vacio (P-09) son propuesta del analista y no afectan al alcance.

## Aprobacion

- Usuario: aprobado el 2026-11-11.
- Fecha: 2026-11-11
- Diseno tecnico (Gate 2): aprobado el 2026-11-12. Stack: TypeScript, Angular 22, Fastify 5, MariaDB 11.4 LTS, Prisma 6, argon2id. Angular CLI MCP instalado.
- Revision 2026-11-12: ajustes de alcance por decisiones del usuario (acceso en red local, registro libre, Hoy sin relleno, bloqueo de cuenta, sesion persistente, recuperacion por administrador e invalidacion de sesiones). Reconfirmado por el usuario el 2026-11-12.
