---
owner: pm
estado: borrador
actualizado: 2026-11-11
---

# Vision del producto

## Proposito

Gestor de tareas personal y multiusuario para un circulo pequeno de confianza. Ayuda a decidir que hacer hoy sin abrumar al usuario, y permite compartir listas de tareas cuando hace falta.

## Usuarios objetivo

- El propietario del proyecto y su circulo cercano: familia, pareja y amigos.
- Usuarios invitados. No hay registro abierto al publico en esta fase.

## Problema

Las tareas personales se acumulan en notas y recordatorios dispersos. El usuario necesita una vista clara del dia, priorizada y limitada, y una forma sencilla de compartir ciertas listas (como la compra o un cumpleanos) con otras personas.

## Propuesta de valor

- Vista Hoy: tareas vencidas y de hoy, completada con pendientes por peso, con un maximo de 8 para no abrumar.
- Tipos de tareas adaptados a la vida real: puntuales, recurrentes, pagos, estudio, wish list y listas de compra.
- Listas compartidas: todos los miembros de una lista pueden anadir elementos y marcarlos, sin sistema de aprobacion.
- Diseno movil primero y API REST para soportar clientes web.

## Principios de producto

- Simplicidad antes que funcionalidad accidental.
- Contratos de API explicitos y versionados.
- Seguridad y privacidad por defecto.
- Cada funcionalidad debe poder verificarse.

## Metricas de exito

- El usuario abre la vista Hoy y sabe que hacer sin revisar todas sus listas.
- El flujo de crear y completar una tarea se hace en pocos toques desde el movil.
- Una lista compartida se puede usar por varios usuarios sin confusion ni permisos complejos.

## Fuera de alcance inicial

- Notificaciones push o email.
- Registro abierto al publico.
- Apps nativas.
- Reglas de recurrencia avanzadas (se afinaran en F-003).
- Comparticion de tareas sueltas fuera de una lista.
