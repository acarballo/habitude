---
description: Ejecuta a QA para verificar una feature implementada y emitir un informe PASS/FAIL.
agent: qa
subtask: true
---

Feature a revisar: $ARGUMENTS

Lee `AGENTS.md`, el `prd.md`, el `analisis.md`, el `diseno.md`, `docs/api/openapi.yaml` y `implementacion.md`.

Verifica cada criterio de aceptacion con evidencia, ejecuta tests, lint, typecheck y build si existen, y escribe o actualiza `plan-pruebas.md` y `revision-qa.md`.

No corrijas codigo. Emite un veredicto PASS o FAIL con defectos, severidad y evidencia. Devuelve el retorno estructurado al PM.
