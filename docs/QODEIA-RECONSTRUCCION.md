# QODEIA — Estado técnico de la reconstrucción

**Documento rector:** [QODEIA V1 — Especificación maestra](../QODEIA_V1_MASTER_PLAN.md)  
**Estado:** Fase 0 iniciada  
**Repositorio base:** `qodeia-monorepo`  
**Rama de trabajo:** `rebuild/qodeia-v1-foundation`

## Objetivo de esta ficha

Este documento registra el estado técnico de implementación. La visión, decisiones de producto, arquitectura objetivo y protocolo de continuidad se mantienen en `QODEIA_V1_MASTER_PLAN.md`, que debe leerse primero.

## Objetivo

Reconstruir QODEIA como una fábrica de software modular, verificable y local-first, aprovechando el código útil del monorepo y conservando intactos los repositorios históricos.

La prioridad es demostrar un ciclo funcional pequeño antes de recuperar la arquitectura completa descrita en los documentos históricos.

## Principios no negociables

1. **Evidencia antes que afirmaciones:** una tarea no se considera completada por una respuesta textual; requiere resultado observable y, cuando corresponda, pruebas.
2. **Gobernanza antes de ejecución:** la autorización se comprueba antes de cualquier operación con efectos externos.
3. **Fallos explícitos:** un plan inválido, una herramienta fallida o una prueba fallida nunca se presentan como éxito.
4. **Permisos mínimos:** cada especialista recibe únicamente las herramientas y permisos necesarios.
5. **Humano en el circuito:** cambios de seguridad, permisos, gobernanza, despliegues y publicación requieren aprobación humana explícita.
6. **Local-first:** el núcleo debe poder probarse sin exigir Supabase, Vercel ni servicios cloud. Los proveedores externos serán adaptadores opcionales.
7. **Trazabilidad:** cada ejecución registra identificador, petición, plan validado, permisos, acciones, pruebas, resultado y errores, evitando guardar secretos.
8. **Simplicidad:** monolito modular inicial; no introducir microservicios, Kubernetes ni infraestructura adicional sin necesidad demostrada.

## Arquitectura objetivo

- **Núcleo:** contratos, configuración, ciclo de vida de tareas y registro de eventos.
- **Orquestador:** convierte solicitudes en planes estructurados; no concede permisos.
- **AMA-G:** punto de decisión de políticas, permisos, aprobaciones y bloqueos.
- **Agentes especialistas:** capacidades funcionales invocadas mediante interfaces limitadas.
- **Verificación:** validadores deterministas, pruebas automatizadas y comprobación de evidencias.
- **Adaptadores:** modelos IA, almacenamiento, Git y proveedores externos.
- **Interfaz:** CLI primero; dashboard después de estabilizar los contratos.

AMA-G será la autoridad de gobernanza. Los validadores técnicos implementan comprobaciones concretas, pero no sustituyen la decisión de autorización. Ningún agente puede modificar ni desactivar las políticas de AMA-G.

## Fases

### Fase 0 — Contención y contratos
- Validar estrictamente los planes del LLM antes de delegar.
- Diferenciar fallo de planificación, plan vacío explícito y ejecución completada.
- Definir contratos tipados y pruebas unitarias.
- Mantener desactivadas las capacidades que no superen auditoría.

### Fase 1 — Núcleo local
- Ejecutor de tareas sin efectos externos por defecto.
- Registro estructurado local y reproducible.
- Estados: received, planned, awaiting_approval, running, verified, failed, blocked.
- CLI mínima y pruebas sin conexión.

### Fase 2 — AMA-G
- Evaluación de políticas antes de la ejecución.
- Matriz de permisos por herramienta y nivel de riesgo.
- Aprobación humana previa para acciones sensibles.
- Registro inmutable de decisiones y resultado de autorización.
- Pruebas contra bypass, errores y configuración insegura.

### Fase 3 — Fábrica de software
- Crear proyectos en directorios aislados o ramas.
- Generar cambios revisables.
- Ejecutar lint, typecheck, tests y build.
- Verificar artefactos y presentar un informe de evidencias.
- No fusionar ni desplegar automáticamente.

### Fase 4 — Integración de módulos históricos
- Evaluar metacognitive-ai-agent para supervisión.
- Evaluar proyecto-ama-intent para intención/memoria.
- Extraer componentes concretos de kos-governance-kernel tras corregir su orden de autorización.
- Integrar solo componentes que superen pruebas y revisión de dependencias.

### Fase 5 — Interfaz y operación
- Dashboard de proyectos, tareas, aprobaciones y auditoría.
- Adaptadores cloud opcionales.
- Empaquetado y despliegue bajo aprobación.

## Componentes históricos: tratamiento

- LFPI, LSI, MIEM y DMD se conservan como especificaciones pendientes hasta definir variables, unidades, escalas, invariantes y pruebas.
- Los personajes históricos son perfiles de especialidad y revisión, no procesos autónomos obligatorios.
- RP-EDGE, QEC-EDGE, τ_ctrl y STT-OMNI permanecen en catálogo experimental.
- Se preservan las fuentes originales; esta reconstrucción no reescribe retroactivamente la documentación histórica.

## Criterios de aceptación de la primera versión

- Una respuesta de planificación inválida bloquea la delegación.
- Un especialista no permitido no se ejecuta.
- Un plan vacío explícito se distingue de un error de parseo.
- Una tarea fallida no se reporta como verificada.
- Las pruebas cubren rutas válidas y de rechazo.
- El estado de CI se comprueba en GitHub; no se presume por la documentación.

## Riesgos heredados pendientes de auditoría

- La implementación actual de CEOOrchestrator ha permitido que el fallo de parseo termine como lista vacía y éxito aparente.
- La integración con proveedores externos y Supabase impide considerar el núcleo actual como local-first.
- Los guardrails existentes deben revisarse por cada herramienta y ruta de ejecución; una aprobación en UI no es una barrera de seguridad suficiente.
- El validador de planes de esta fase valida estructura y lista de especialistas, no la seguridad semántica de la tarea ni la autorización de la acción.


## Avance adicional — puerta de autorización previa

Se ha añadido `ExecutionPolicy.ts` y su suite de pruebas.

- La autorización se evalúa antes de invocar cada especialista.
- GitHub y Vercel quedan bloqueados porque sus herramientas pueden producir cambios externos y todavía no existe autorización granular previa por herramienta/recurso.
- Lógica, revisión, análisis documental y generación de UI pueden ejecutarse como generación de modelo sin herramientas externas.
- Supabase permanece desactivado.
- El bloqueo no dispone de un interruptor de configuración para desactivarlo.
- El resultado bloqueado se marca como `success: false`.

**Límite importante:** esta puerta es una contención inicial en el orquestador, no AMA-G completo. No gestiona identidades, permisos por recurso ni aprobaciones persistidas. La respuesta de los modelos permitidos tampoco se considera verificación técnica.

## Barrera en todas las rutas de herramientas auditadas

Se ha añadido `ToolAuthorizationBroker.ts` y pruebas específicas. Las herramientas ejecutables de GitHub y Vercel pasan por esta barrera antes de ejecutar su función.

La auditoría de rutas ha detectado dos entradas antiguas que podían cargar herramientas directamente sin pasar por `CEOOrchestrator`: `agent/core/agent.ts` y `agent/core/EnhancedAgent.ts`. Ambas también cargan herramientas MCP. Se ha cerrado esa vía protegiendo las cuatro herramientas exportadas por `mcp_notebooklm.ts` en su propia definición, por lo que la protección se mantiene aunque se invoquen desde esos agentes antiguos.

- Cada herramienta declara actor, acción, recurso y riesgo.
- La política predeterminada deniega todas las llamadas.
- Si el servicio de políticas falla, no responde o no puede resolverse el recurso, la llamada se bloquea.
- La función original no se invoca cuando la autorización se deniega.
- No existe todavía un almacén persistente de aprobaciones ni una política AMA-G conectada. Por tanto, la política de producción sigue siendo denegar por defecto.
- Los ejecutores actuales de GitHub y Vercel continúan siendo simulados; no deben interpretarse como integraciones reales.

## Endurecimiento del planificador

El parser ahora exige que la salida completa sea un array JSON, permitiendo únicamente un bloque Markdown `json` que lo envuelva. Rechaza texto añadido antes o después del plan para evitar que contenido ambiguo se interprete como instrucciones ejecutables.

## Estado de validación

- CI de GitHub Actions para el commit `b95f47ceb42cbcef9e36fb12ae36cd66640470fd`: **correcto** (lint, typecheck, test y build).
- CI del commit `ebb935fd7fee55a8ec55f2c7d2f8cf70a8d504e5`: lint correcto; typecheck fallido por no conservar el segundo argumento `ToolExecutionOptions` de AI SDK al envolver herramientas MCP. Tests y build no se ejecutaron.
- Se corrigió el broker para preservar los argumentos de ejecución de AI SDK (`840ec2139fec1f7a10915d503afe55df29213e10`). Esta corrección requiere una nueva ejecución CI; no se considera validada hasta superar typecheck, tests y build.


## Endurecimiento de escrituras de conocimiento — 23/12/2026

Se ha auditado el flujo de identidad de las rutas HTTP y se han corregido dos escrituras que utilizaban `serviceClient` fuera del broker:

- `POST /api/mcp/sync`: ahora fija `user_id` exclusivamente desde el JWT validado y usa la clave de conflicto `user_id,server,file_path`.
- `POST /api/agent/sync-solution`: ignora el `user_id` del cuerpo, fija el propietario autenticado y usa `user_id,error_signature` como clave de conflicto.
- Nueva migración `0006_aislamiento_propietarios.sql`: sustituye las restricciones globales por índices únicos compuestos por propietario. La política de lectura de `kb_sources` queda limitada al propietario autenticado.
- Nuevas pruebas de rutas: rechazo sin autenticación y comprobación de que un `user_id` manipulado no altera el propietario persistido.

**Importante:** la migración está añadida al repositorio, pero no se ha aplicado a ninguna instancia de Supabase. La corrección de código y sus pruebas requieren CI sobre el nuevo HEAD. La persistencia de aprobaciones AMA-G, la identidad de actor por petición y la revisión de todas las rutas de efectos laterales siguen pendientes.

## Estado actual de la rama y límites

- PR #19 continúa abierto, en borrador y sin fusionar.
- No se ha modificado `main` ni ningún repositorio histórico.
- GitHub y Vercel siguen bloqueados por defecto.
- Los cambios de conocimiento están aislados por propietario en el esquema propuesto; no se ha ejecutado la migración remota.
- No se han habilitado acciones autónomas, aprobaciones persistentes ni despliegues.
- La CI anterior del commit `dbf2af355cf9582edeebefe3e6e0e93ab03b4113` superó lint, typecheck, tests y build. Los cambios posteriores descritos en esta sección aún deben validarse.


## AMA-G — identidad por petición y aprobaciones persistentes (fase en implementación)

Se ha incorporado una primera implementación del flujo de identidad y autorización:

### Identidad
- `withToolExecutionIdentity` usa `AsyncLocalStorage` para asociar cada ejecución a `requesterId` autenticado y `requestId`.
- Las rutas `/api/agent`, `/api/agent/chat` y `/api/agent/execute` establecen el contexto después de `requireAdmin`.
- Las rutas devuelven `requestId`; el cliente puede reutilizarlo al reintentar una operación pendiente de aprobación.
- El identificador del especialista (`agent:...`) sigue procediendo del descriptor de código confiable. El modelo no puede declarar ni sustituir identidades.
- Las llamadas a herramientas sin contexto autenticado se bloquean.

### Aprobaciones
- Nueva tabla `ama_g_approvals` con solicitante, ejecutor, herramienta, acción, recurso, riesgo, hash de vinculación, estado, caducidad y datos de decisión/consumo.
- El hash SHA-256 liga la aprobación al solicitante, petición, ejecutor, herramienta, acción, recurso y riesgo exactos.
- `consume_ama_g_approval` consume la aprobación mediante un UPDATE condicional atómico; no permite reutilización ni ejecución tras caducidad.
- `decide_ama_g_approval` serializa la decisión humana, aplica separación de funciones para riesgo alto/crítico y registra la decisión en auditoría dentro de la misma transacción.
- API de consulta: `GET /api/agent/approvals`.
- API de decisión: `POST /api/agent/approvals/decide`, con `approvalId` y `decision` (`approve` o `reject`).
- Las escrituras de `/api/mcp/sync` y `/api/agent/sync-solution` ahora requieren aprobación de riesgo medio antes de persistir. La respuesta inicial es HTTP 202 con `approvalRequired` y `requestId`; tras la aprobación, el cliente debe repetir la misma operación con el mismo `requestId` y el mismo contenido.
- Las escrituras del IDE ya no hacen un upsert directo de `agent_solutions`; pasan por la ruta server-side gobernada.

### Aislamiento y pruebas
- La migración 0006 elimina también la política de lectura compartida heredada de `agent_solutions`; las políticas permisivas de PostgreSQL se combinan mediante OR, por lo que conservarla habría invalidado el aislamiento.
- La migración 0007 crea el almacenamiento de aprobaciones y las funciones SQL de decisión/consumo atómico.
- Se han añadido pruebas para vinculación de identidad y hash de autorización.
- Las herramientas GitHub/Vercel siguen bloqueadas en la política del orquestador. Sus implementaciones continúan simuladas.

### Límites pendientes — no considerar producción
- Las migraciones 0006 y 0007 están en GitHub, pero **no se han aplicado a Supabase**.
- CI de GitHub Actions sobre `0a5421eb327b0276015cf3b48adc12447cb10adb`: **correcto** (lint, typecheck, tests y build). Esto valida el código de ese commit, no la migración remota ni la ejecución conectada a Supabase.
- Falta una interfaz de aprobaciones en el Dashboard; por ahora el contrato es API.
- Falta una revisión completa de todos los endpoints y adaptadores históricos que puedan producir efectos laterales.
- Los flujos de aprobación requieren que el cliente conserve el `requestId` devuelto y reenvíe exactamente el mismo payload. Si cambia contenido, recurso, herramienta o riesgo, la aprobación no coincide y se deniega.
- Las aprobaciones de riesgo alto/crítico requieren un administrador distinto del solicitante. Riesgo medio puede ser aprobado por un administrador autenticado, quedando registrado quién solicita y quién aprueba.
- El sistema sigue en modo de contención: no se habilitan despliegues, merges ni cambios de políticas de AMA-G.


## Integración IDE y rutas de escritura adicionales — 23/12/2026

Se ha extendido la puerta AMA-G a la sincronización de proyectos:

- `POST /api/agent/sync` ahora exige administrador, valida que el proyecto pertenece al usuario autenticado, limita el índice de archivos a 500 elementos y solicita autorización de riesgo medio antes de escribir.
- La clave de `agent_state` incluye propietario y proyecto (`project_sync:<userId>:<projectId>`) para evitar colisiones globales.
- `AgentApiClient` conserva el `requestId` en reintentos de `executeTask`, `chat` y `syncProject`.
- El componente `AITaskRunner` ya no considera sincronizado un proyecto si la API devuelve una aprobación pendiente. Muestra la solicitud y ofrece aprobar/rechazar y reintentar mediante los endpoints AMA-G.
- Los hooks MCP del IDE devuelven el estado de aprobación en vez de comunicar falsamente que la sincronización terminó. Se han eliminado metadatos temporales que cambiaban entre reintentos y rompían la vinculación exacta del hash.

**Alcance de la auditoría de escrituras:** las rutas identificadas de sincronización de proyecto, soluciones y fuentes de conocimiento pasan ahora por AMA-G. La herramienta de Supabase continúa desactivada en contención. Los registros de conversación y tareas se mantienen como persistencia operativa/historial, no como acciones externas ejecutadas por el agente.

**No validado todavía:** la migración remota y la ejecución real del flujo de aprobación en una instancia Supabase. El CI del monorepo (incluido `pnpm build`) pasó para el commit `0a5421e`; no se ha verificado un despliegue Vercel. No habilitar producción basándose solo en la presencia de estos archivos.


## Cierre de auditoría de rutas y propiedad — 23/12/2026

Se ha ampliado la revisión a las rutas MCP históricas y a las rutas principales del agente:

- `POST /api/mcp/auth/google`: exige administrador y crea un estado OAuth vinculado al usuario, con caducidad de 10 minutos.
- `GET /api/mcp/auth/callback`: consume el estado mediante RPC atómico de un solo uso; valida el usuario asociado y solo envía la cookie al origen exacto configurado. El panel verifica también `event.origin` y `event.source`.
- `GET /api/mcp/stats` y `POST /api/mcp/test`: exigen administrador.
- `POST /api/agent/memory`: verifica propiedad del proyecto antes de inicializar o consultar memoria; limita longitud de consulta y resultados.
- `POST /api/agent`, `/api/agent/chat` y `/api/agent/execute`: verifican propiedad de `projectId` antes de usarlo como contexto. Se han corregido las escrituras de historial/tareas para usar columnas existentes en las tablas `messages` y `tasks`; no se persiste historial/tarea sin proyecto propio.
- Nuevo helper `lib/projectAccess.ts` con pruebas para IDs inválidos, proyecto ajeno, fallo de base de datos y propietario válido.
- Los paneles MCP envían JWT en las peticiones protegidas, validan el origen de mensajes OAuth y ya no incluyen secretos en el objeto `mcp_config` guardado en `agent_state`. Las escrituras directas de configuración siguen bloqueadas por RLS; `/api/mcp/update-env` continúa devolviendo 501. No se afirma que la gestión de credenciales esté terminada.

### CI de la revisión actual
- Commit: `f2ad87b9cab6bb3ddc1b583328b314c76b3d12f5`.
- GitHub Actions run: `51364457212`.
- Resultado: **success** — lint, typecheck, tests y build.
- Migraciones 0006/0007 aún no aplicadas a Supabase; no se ha probado OAuth ni el ciclo AMA-G contra servicios remotos reales.
