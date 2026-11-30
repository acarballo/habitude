# Equipo de agentes y forma de trabajo

## Proyecto

Aplicacion web cliente-servidor con API REST. El stack tecnologico esta pendiente de decision y sera responsabilidad del arquitecto, con aprobacion del usuario.

Este repositorio se trabaja como un equipo de agentes coordinado por un Product Manager. Ningun agente implementa codigo sin pasar por los gates definidos aqui.

## Principios

- Los requisitos se negocian con el usuario antes de escribir codigo.
- El contrato de la API se disena antes de implementar.
- Cada feature tiene trazabilidad documental en `docs/features/<feature_id>/`.
- Los subagentes no hablan directamente con el usuario: devuelven resultados al PM.
- No se inventan dependencias, tecnologias ni requisitos. Si falta informacion, se pregunta.
- No se commitea, hace push ni se reescribe historial sin peticion explicita del usuario.
- Nunca se escriben secretos en el repositorio.

## Equipo

| Agente | Modo | Rol | Escritura permitida |
| --- | --- | --- | --- |
| `pm` | primary | Product Manager. Negocia requisitos, mantiene vision, PRD y backlog, delega y valida la aceptacion final. | Proyecto, sin secretos ni `.env`. Su responsabilidad principal es `docs/producto/**` y los PRD. |
| `analista` | subagent | Analista funcional. Historias, criterios de aceptacion, casos limite y requisitos no funcionales. | Proyecto, sin secretos. Su responsabilidad principal es `analisis.md`. |
| `arquitecto` | subagent | Arquitecto / Tech Lead. Stack, arquitectura, modelo de datos, contrato OpenAPI y ADRs. | Proyecto, sin secretos. Su responsabilidad principal es `docs/arquitectura/**`, `docs/api/**` y `diseno.md`. |
| `programador` | subagent | Programador. Implementa codigo y tests segun el diseno aprobado. | Codigo del proyecto y `docs/features/**/implementacion.md`, sin secretos. |
| `qa` | subagent | QA / Reviewer. Verifica criterios, ejecuta pruebas y emite informe PASS/FAIL. | Proyecto, sin secretos. Su responsabilidad principal es `plan-pruebas.md` y `revision-qa.md`. |

El agente `build` sigue disponible como escape hatch para cambios rapidos fuera del proceso. Usarlo implica saltarse el flujo y debe evitarse en features del backlog.

## MCPs del proyecto

Los servidores MCP se configuran en `opencode.json` y estan disponibles a nivel de este proyecto.

| MCP | Tipo | Uso | Agentes |
| --- | --- | --- | --- |
| `context7` | remoto | Documentacion actualizada de librerias y APIs. | `pm`, `analista`, `arquitecto`, `programador`, `qa` |
| `trail` | local | Mapa del codigo y memoria del proyecto. | `pm`, `analista`, `arquitecto`, `programador`, `qa` |
| `playwright` | local | Automatizacion y verificacion de flujos de UI. | `programador`, `qa` |
| `angular-cli` | local | Herramientas oficiales de Angular CLI: generacion, documentacion y buenas practicas Angular. | `arquitecto`, `programador`, `qa` |

Reglas de uso:

- Usa `context7` antes de asumir el comportamiento o la API de una libreria.
- Usa `trail` para localizar codigo, simbolos y decisiones cuando el repositorio crezca.
- Usa `playwright` solo para verificar flujos de UI y pruebas E2E. No esta disponible para `pm`, `analista` ni `arquitecto`.
- Los MCPs no sustituyen los gates, el contrato OpenAPI ni la documentacion del repositorio.
- Context7 usa OAuth: si aparece como no autenticado, ejecutar `opencode mcp auth context7` una vez.
- No se guardan claves ni tokens de MCP en el repositorio.

## Modelos asignados

La asignacion busca controlar costes: modelos baratos para producto y verificacion, y modelos mas capaces solo donde aportan mas valor.

| Agente | Modelo | Variante | Uso previsto |
| --- | --- | --- | --- |
| `pm` | `opencode-go/claude-haiku-5-5` | `low` | Discovery, negociacion y documentacion de producto. |
| `analista` | `opencode-go/claude-haiku-5-5` | `low` | Analisis funcional y criterios de aceptacion. |
| `arquitecto` | `opencode-go/deepseek-v4-pro` | `high` | Decisiones tecnicas, diseno y contrato OpenAPI. |
| `programador` | `opencode-go/deepseek-v4.1-flash` | `high` | Implementacion y pruebas. |
| `qa` | `opencode-go/deepseek-v4.1-flash` | `low` | Verificacion y ejecucion de pruebas. |

Configuracion global:

- `model`: `opencode-go/deepseek-v4.1-flash`, modelo de reserva para `build` y agentes sin override.
- `small_model`: `opencode-go/gpt-6-luna`, para titulos, resumenes y compactacion.

Regla de escalado: si una tarea falla dos veces por limitaciones del modelo, el PM puede proponer al usuario escalar a `opencode-go/deepseek-v4-pro` o `opencode-go/kimi-k3.1-pro` solo para esa tarea. No se cambia el modelo de forma permanente sin acuerdo.

## Artefactos

```
docs/
  producto/
    vision.md          Vision del producto (PM)
    backlog.md         Fuente de verdad del estado de features (PM)
    glosario.md        Terminologia compartida (PM)
  arquitectura/
    arquitectura.md    Vision tecnica global (arquitecto)
    adr/               Decisiones de arquitectura (arquitecto)
  api/
    openapi.yaml       Contrato REST vigente (arquitecto)
  features/
    F-001-<slug>/
      prd.md           Requisitos y criterios (PM)
      analisis.md      Analisis funcional (analista)
      diseno.md        Diseno tecnico (arquitecto)
      implementacion.md Notas de implementacion (programador)
      plan-pruebas.md  Plan de pruebas (QA)
      revision-qa.md   Informe de revision (QA)
  _plantillas/         Plantillas de cada artefacto
```

Reglas de nomenclatura:

- `feature_id`: `F-001`, `F-002`, ... correlativo.
- `slug`: minusculas, guiones, sin acentos. Ejemplo: `F-001-gestion-de-habitos`.
- Carpetas y documentos en espanol.
- Cada artefacto incluye frontmatter con `feature_id`, `owner`, `estado` y `actualizado`.

## Estados del backlog

`idea` -> `discovery` -> `analisis` -> `diseno` -> `aprobado` -> `en-curso` -> `revision` -> `done`

Tambien existen `bloqueado` y `descartado`. Solo el PM cambia el estado.

## Flujo de trabajo

### Gate 0: Intake

El PM recibe la peticion, identifica si es una feature nueva o un cambio, y asigna `feature_id`.

### Gate 1: Requisitos

1. El PM hace discovery con el usuario usando preguntas concretas.
2. El PM crea `prd.md` a partir de la plantilla con objetivo, alcance, fuera de alcance y criterios de aceptacion.
3. El PM se detiene y pide aprobacion explicita del usuario.
4. Sin aprobacion no se delega al analista.

### Gate 2: Analisis y diseno

1. El PM delega en `analista` con un brief completo.
2. El analista produce `analisis.md` y devuelve resumen, dudas y riesgos.
3. El PM resuelve dudas con el usuario o las traslada al brief del arquitecto.
4. El PM delega en `arquitecto`.
5. El arquitecto produce `diseno.md`, actualiza `openapi.yaml` y registra ADRs relevantes.
6. El PM presenta el diseno al usuario y pide aprobacion explicita.

### Gate 3: Implementacion

1. El PM delega en `programador` con el diseno aprobado.
2. El programador implementa por slices verticales, escribe tests y ejecuta lint, typecheck y pruebas.
3. El programador actualiza `implementacion.md` con decisiones y comandos ejecutados.
4. El PM cambia el estado a `revision` y delega en `qa`.

### Gate 4: Verificacion y aceptacion

1. QA verifica cada criterio de aceptacion con evidencia, ejecuta la suite y escribe `revision-qa.md`.
2. Si hay fallos, el PM devuelve la feature al programador con el informe.
3. Si QA aprueba, el PM comprueba el resultado y pide aceptacion final al usuario.
4. Solo entonces el estado pasa a `done`.

## Contrato de handoff

### Brief del PM a un subagente

```
feature_id:
objetivo:
alcance:
fuera_de_alcance:
criterios_de_aceptacion:
artefactos_de_entrada:
restricciones:
preguntas_abiertas:
resultado_esperado:
```

### Retorno de un subagente al PM

```
resumen:
artefactos_creados_o_modificados:
decisiones:
riesgos:
pendientes:
siguiente_paso_recomendado:
```

El PM debe rechazar un retorno incompleto y volver a pedirlo.

## Definition of Ready

Una feature puede pasar a implementacion cuando:

- El PRD esta aprobado por el usuario.
- Los criterios de aceptacion son verificables.
- El analisis funcional cubre flujos principales, errores y casos limite.
- El diseno tecnico esta aprobado.
- El contrato OpenAPI refleja los endpoints necesarios.
- No hay preguntas bloqueantes sin respuesta.

## Definition of Done

Una feature esta terminada cuando:

- Todos los criterios de aceptacion tienen evidencia.
- Tests, lint y typecheck pasan.
- El contrato OpenAPI y la documentacion estan actualizados.
- QA emitio un informe PASS.
- El usuario acepto el resultado.
- No se introdujeron secretos ni dependencias injustificadas.

## Reglas de codigo

- Antes de escribir codigo, inspeccionar el repositorio y seguir las convenciones existentes.
- No cambiar el contrato de la API sin pasar por el arquitecto.
- Toda funcionalidad nueva requiere tests.
- Usar variables de entorno para configuracion sensible y mantener `.env.example` actualizado.
- No dejar codigo muerto, TODOs sin dueno ni logs de datos sensibles.
- Ejecutar los comandos de verificacion disponibles y reportar el resultado exacto.

## Como arrancar

- Hablar con el PM es la via principal: describe la idea y el PM conducira el discovery.
- `/feature <descripcion>` ejecuta el pipeline completo.
- `/descubrir <idea>`, `/analizar <feature_id>`, `/disenar <feature_id>`, `/implementar <feature_id>` y `/revisar <feature_id>` son atajos por rol.
- Tras modificar configuracion o agentes, reiniciar opencode para cargar los cambios.
