---
adr: 0003
titulo: Autenticacion con argon2id y sesiones opacas revocables
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0003: Autenticacion con argon2id y sesiones opacas revocables

## Contexto

Requisitos: contrasenas con hash adaptativo, sesion persistente sin caducidad, y **invalidacion de sesiones** (todas salvo la actual al cambiar contrasena; todas al restablecer). Bloqueo por cuenta de 5 fallos / 15 minutos.

## Decision

- Contrasenas: **argon2id** (m=19456 KiB, t=2, p=1), maximo tecnico 128 caracteres.
- Sesiones: **token opaco** de 256 bits (`crypto.randomBytes(32)`); en base de datos se guarda solo su SHA-256. Revocable borrando la fila. Sin caducidad.
- Cookie `HttpOnly`, `SameSite=Lax`, `Path=/`; `Secure` solo cuando se sirva por HTTPS.
- Bloqueo por cuenta almacenado en `users.failed_attempts` y `users.locked_until`.

## Consecuencias

### Positivas

- Revocar "todas las sesiones salvo la actual" es trivial borrando filas.
- Un robo de la base de datos no expone tokens validos (solo hashes).
- argon2id es la recomendacion OWASP para hash de contrasenas.

### Negativas

- Las sesiones requieren consulta a base de datos por peticion (aceptable a esta escala).
- HTTP en red local impide usar la flag `Secure` de forma general (ver Riesgos).

## Alternativas consideradas

- JWT: descartado por dificultad de revocacion inmediata y "salvo la actual".
- bcrypt: valido, pero argon2id se prefiere por recomendacion OWASP.

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
