---
description: Ejecuta al programador para implementar una feature con diseno aprobado.
agent: programador
subtask: true
---

Feature a implementar: $ARGUMENTS

Lee `AGENTS.md`, el `diseno.md` aprobado, el `analisis.md` y `docs/api/openapi.yaml`.

Implementa por slices verticales, escribe tests y ejecuta lint, typecheck y pruebas. Actualiza `implementacion.md` con decisiones, comandos y resultados.

No modifiques documentacion de producto, arquitectura ni el contrato API. Si el diseno es ambiguo, detente y reportalo. Devuelve el retorno estructurado al PM.
