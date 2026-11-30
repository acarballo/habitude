---
owner: pm
estado: activo
actualizado: 2026-11-11
---

# Backlog

Fuente de verdad del estado de las features. Solo el PM modifica este documento.

## Estados

`idea` -> `discovery` -> `analisis` -> `diseno` -> `aprobado` -> `en-curso` -> `revision` -> `done`

Estados alternativos: `bloqueado`, `descartado`.

## Features

| ID | Nombre | Estado | Prioridad | PRD | Ultima actualizacion |
| --- | --- | --- | --- | --- | --- |
| F-001 | Tareas puntuales y vista Hoy | en-curso | Alta | `docs/features/F-001-tareas-y-vista-hoy/prd.md` | 2026-11-11 |
| F-002 | Listas compartidas y lista de la compra | idea | Alta | - | 2026-11-11 |
| F-003 | Tareas recurrentes | idea | Media | - | 2026-11-11 |
| F-004 | Pagos pendientes | idea | Media | - | 2026-11-11 |
| F-005 | Temas de estudio y wish list | idea | Baja | - | 2026-11-11 |

## Notas

- Circulo pequeno (familia, pareja, amigos). Acceso restringido a la red local, con registro libre y formulario de login.
- Sin notificaciones push ni email en esta fase.
- Diseno movil primero (responsive).
- F-002 depende de F-001 (cuentas y tareas).
- El stack tecnologico lo decide el arquitecto dentro de F-001, con aprobacion del usuario.
- Decisiones aprobadas por el usuario el 2026-11-11: peso por defecto 3, tareas vencidas primero en Hoy, maximo 8 con aviso, acceso con email y contrasena, dia segun zona horaria del dispositivo.
- Decisiones del 2026-11-12 (P-01 a P-17) registradas en el PRD. Hoy no se rellena con tareas sin fecha. Invitaciones de listas en F-002, sin email. Registro libre en la red local. Contrasena minimo 6, 5 intentos y bloqueo de 15 minutos, con administrador separado para desbloquear y restablecer contrasenas. Sesion persistente hasta cerrar sesion; cambiar contrasena invalida otras sesiones. Rendimiento: API p95 < 500 ms, primera carga < 2 s, 20 usuarios y 10.000 tareas por usuario. El administrador restablece contrasenas con temporal; si el administrador olvida la suya, se restablece manualmente desde el servidor (riesgo asumido).
