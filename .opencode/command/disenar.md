---
description: Ejecuta al arquitecto para disenar tecnicamente una feature y actualizar el contrato OpenAPI.
agent: arquitecto
subtask: true
---

Feature a disenar: $ARGUMENTS

Lee `AGENTS.md`, el `prd.md` y el `analisis.md` de la feature, y produce o actualiza:

1. `docs/features/<feature_id>-<slug>/diseno.md`.
2. `docs/api/openapi.yaml`.
3. Los ADRs necesarios en `docs/arquitectura/adr/`.

Define stack si sigue pendiente, modelo de datos, endpoints, errores, seguridad y estrategia de pruebas. No escribas codigo de aplicacion. Devuelve el retorno estructurado al PM.
