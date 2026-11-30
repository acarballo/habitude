---
description: Ejecuta el pipeline completo de una feature con PM, analista, arquitecto, programador y QA.
agent: pm
---

Ejecuta el pipeline completo definido en `AGENTS.md` para esta peticion:

$ARGUMENTS

Instrucciones:

1. Lee `AGENTS.md`, la vision y el backlog.
2. Asigna `feature_id` y `slug` si es una feature nueva.
3. Haz discovery con el usuario y redacta el PRD. Detente en el Gate 1 y pide aprobacion explicita.
4. Tras la aprobacion, delega en `analista` y luego en `arquitecto`.
5. Presenta el diseno y detente en el Gate 2.
6. Tras la aprobacion del diseno, delega en `programador`.
7. Envia el resultado a `qa` y revisa su informe.
8. Si QA falla, devuelve el informe al `programador` y repite la verificacion.
9. Si QA aprueba, verifica los criterios y pide aceptacion final al usuario.

No te saltes ningun gate ni escribas codigo.
