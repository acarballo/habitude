---
adr: 0005
titulo: PWA instalable diferida por contexto seguro
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0005: PWA instalable diferida por contexto seguro

## Contexto

El PRD deja la PWA instalable como decision tecnica pendiente. La aplicacion se sirve por HTTP en una IP de red local (no `localhost`), por lo que el navegador no considera el contexto "seguro": el service worker no se registra y la PWA no es instalable.

## Decision

- Incluir un **manifest** web basico (nombre, iconos, tema) sin bloquear F-001, como mejora progresiva inofensiva.
- **No** habilitar service worker ni instalabilidad en F-001. Diferir la PWA completa hasta que exista contexto seguro (HTTPS con certificado de confianza o un dominio local con DNS/mDNS).

## Consecuencias

### Positivas

- Evita una funcionalidad que no funcionaria en red local HTTP.
- La app sigue siendo usable como web responsive desde el movil.

### Negativas

- No hay modo offline ni instalacion en F-001.
- Queda una decision pendiente para una feature futura.

## Alternativas consideradas

- Habilitar service worker ya: descartado, no se registraria fuera de `localhost`/HTTPS.
- HTTPS con certificado autofirmado: descartado por friccion en moviles (avisos de certificado).

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
