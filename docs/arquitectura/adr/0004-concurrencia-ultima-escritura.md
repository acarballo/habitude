---
adr: 0004
titulo: Concurrencia de ultima escritura con aviso de refresco por version
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0004: Concurrencia de ultima escritura con aviso de refresco por version

## Contexto

P-07: ante edicion concurrente gana la ultima escritura, con aviso de refresco, sin push (S-28). Dos dispositivos de la misma cuenta pueden editar la misma tarea.

## Decision

- Cada tarea tiene un `version` (entero) incrementado en cada escritura.
- Las escrituras (PATCH/complete/delete) aplican siempre (ultima escritura gana) y devuelven la tarea con su `version` nueva.
- El aviso de refresco es **pull**: el cliente compara la `version` recibida con la que tenia; si detecta un salto (otro dispositivo escribio), muestra aviso de refresco. No se usan WebSockets, SSE ni polling.

## Consecuencias

### Positivas

- Sin infraestructura de tiempo real; cumple "sin push".
- Simple de implementar y probar; evita conflictos 409 y logica de merge.

### Negativas

- Un cambio concurrente puede sobrescribir otro sin bloquear (aceptado por P-07).
- El aviso solo llega en la siguiente interaccion del dispositivo perdedor.

## Alternativas consideradas

- Optimistic locking con 409 (primera escritura gana): descartado porque el PRD pide "gana la ultima escritura".
- SSE/WebSocket/polling: descartados por requisito de "sin push".

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
