---
adr: 0008
titulo: Backend con Node.js LTS + Fastify
owner: arquitecto
estado: propuesto
actualizado: 2026-11-12
---

# ADR 0008: Backend con Node.js LTS + Fastify

## Contexto

El usuario fijo Node.js LTS + TypeScript para el backend y pidio comparar Fastify y NestJS, con una recomendacion justificada. La aplicacion es un CRUD REST pequeno (~20 usuarios, red local, un solo mantenedor) que crecera en features posteriores (F-002/F-003). El frontend es Angular (ADR-0001), que comparte filosofia con NestJS (DI + decoradores).

## Decision

Usar **Node.js 24 LTS (o 22 LTS) + Fastify 5**.

Comparacion:

- **Fastify 5**: bajo overhead, validacion por JSON Schema nativa (alineada con el contrato OpenAPI y el flujo API-first), logging pino integrado, superficie minima de rutas + plugins. Ajustado al tamano del problema y a un unico mantenedor.
- **NestJS 12**: framework con modulos, inyeccion de dependencias, decoradores, guards e interceptores. Excelente estructura para equipos grandes y afinidad mental con Angular, pero anade ceremonia y superficie que no aportan a este CRUD de red local.

Razon de la eleccion: para esta escala, la validacion por JSON Schema de Fastify encaja directamente con `openapi.yaml` (el contrato se aprueba antes de implementar) y reduce el codigo de infraestructura; NestJS quedaria sobredimensionado. La afinidad Angular/NestJS se reconoce como ventaja real de NestJS, pero no compensa la mayor superficie operativa para un solo mantenedor.

## Consecuencias

### Positivas

- Validacion por JSON Schema = contrato OpenAPI como unica fuente de verdad.
- Menor superficie y dependencias que NestJS; pino integrado.
- Rendimiento alto y bajo consumo, adecuado para un host de red local.

### Negativas

- Menos "andamiaje" que NestJS: la estructura de carpetas y la inyeccion se definen de forma manual y convenida.
- Si el proyecto creciera a un equipo grande, NestJS ofreceria mas convencion (posible ADR futuro).

## Alternativas consideradas

- NestJS 12: alternativa valida, descartada por sobredimensionado para F-001.
- Express: descartado por ausencia de validacion por esquema integrada y rendimiento inferior.

## Referencias

- Diseno: `docs/features/F-001-tareas-y-vista-hoy/diseno.md`
- Stack: ADR-0001
