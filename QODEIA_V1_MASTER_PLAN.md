# QODEIA V1 — Especificación maestra del proyecto

> **Documento rector de producto, arquitectura y ejecución.**  
> Este archivo conserva el objetivo de la reconstrucción y debe consultarse antes de planificar, implementar, revisar o delegar cambios en QODEIA.
>
> **Repositorio principal:** `dgr198213-ui/qodeia-monorepo`  
> **Rama inicial de reconstrucción:** `rebuild/qodeia-v1-foundation`  
> **Estado:** reconstrucción iniciada; no declarar V1 estable hasta superar los criterios de aceptación.  
> **Última actualización:** 2026-12-23.

---

## 1. Propósito: qué estamos construyendo

QODEIA V1 será una **fábrica de software asistida por IA, modular, gobernada, verificable y local-first**. Su función es transformar una necesidad expresada por una persona en un resultado de software trazable: comprender el requisito, analizarlo, diseñar una solución, preparar cambios, ejecutar comprobaciones, presentar evidencias y entregar un resultado revisable.

No buscamos un chatbot con muchos agentes ni una colección de automatizaciones inconexas. Buscamos un sistema de ingeniería que coordine capacidades especializadas bajo reglas explícitas y que pueda demostrar qué hizo, qué no pudo hacer, qué comprobó y qué queda pendiente.

### Misión

Convertir requisitos en software útil con el menor coste y complejidad razonables, manteniendo control humano sobre las decisiones sensibles y evitando que la IA confunda una propuesta con una ejecución verificada.

### Resultado que debe proporcionar

Ante una solicitud de desarrollo, QODEIA debe poder:

1. Registrar y aclarar el objetivo y sus restricciones.
2. Analizar el repositorio y el estado real del proyecto.
3. Proponer un plan técnico y dividirlo en tareas acotadas.
4. Comprobar permisos y riesgos antes de ejecutar acciones.
5. Delegar trabajo a capacidades especializadas permitidas.
6. Implementar cambios en un entorno aislado y revisable.
7. Ejecutar pruebas, análisis estático y compilación cuando corresponda.
8. Recopilar evidencias y distinguir resultados correctos, fallidos y no verificados.
9. Presentar un informe claro con cambios, pruebas, riesgos y decisiones pendientes.
10. Solicitar aprobación humana antes de fusionar, publicar, desplegar o alterar controles críticos.

**Definición de terminado:** no basta con generar código o responder que una tarea está completada. Deben existir artefactos inspeccionables y evidencias proporcionales al riesgo.

---

## 2. Principios rectores

1. **La perfección a través de la simplicidad.** No añadir capas, agentes, servicios ni dependencias sin una necesidad demostrada.
2. **Evidencia antes que afirmaciones.** Ningún resultado se marca como verificado sin una comprobación identificable.
3. **Gobernanza antes de ejecución.** La autorización precede a cualquier acción con efectos externos.
4. **Fallos explícitos.** Un error de planificación, herramienta, prueba o despliegue no puede convertirse en éxito aparente.
5. **Humano en el circuito.** Las acciones sensibles requieren aprobación humana previa y registrada.
6. **Permisos mínimos.** Cada componente recibe solo las capacidades necesarias para su función.
7. **Local-first y coste controlado.** El núcleo debe funcionar y probarse localmente sin exigir servicios cloud ni proveedores de pago.
8. **Modularidad sin fragmentación.** Empezar con un monolito modular y contratos internos claros; separar servicios solo cuando exista una razón medible.
9. **Trazabilidad y reproducibilidad.** Registrar entradas relevantes, decisiones, versiones, acciones, pruebas y resultados sin exponer secretos.
10. **Privacidad y protección de propiedad intelectual.** No enviar código, datos o documentos a proveedores externos sin configuración y autorización adecuadas.
11. **Incertidumbre visible.** Diferenciar hechos observados, inferencias, propuestas y datos pendientes.
12. **Fuentes preservadas.** Los repositorios y documentos históricos se conservan; se reutilizan componentes concretos después de auditarlos.

---

## 3. Qué no debe ser QODEIA V1

- No será inicialmente un sistema autónomo que se modifica a sí mismo sin supervisión.
- No será un conjunto obligatorio de ocho o más procesos/agentes independientes.
- No dependerá de Kubernetes, microservicios, n8n, Flowise, Redis o una infraestructura pesada para demostrar el primer ciclo funcional.
- No considerará una respuesta de un LLM como prueba de corrección.
- No permitirá que un agente cambie, desactive o eluda AMA-G.
- No fusionará cambios en la rama estable ni desplegará a producción por iniciativa propia.
- No incorporará todos los repositorios históricos ni todos los motores matemáticos por el mero hecho de existir en la documentación.
- No confundirá una interfaz visual, un prototipo o una demo con una fábrica de software operativa.

---

## 4. Arquitectura lógica objetivo

La primera versión se implementará como un sistema modular con límites y contratos explícitos.

### 4.1 Núcleo QODEIA

Responsabilidades:
- Configuración y ciclo de vida.
- Identificadores de ejecución y correlación.
- Contratos tipados para solicitudes, planes, tareas, aprobaciones y resultados.
- Máquina de estados.
- Registro estructurado de eventos.
- Gestión de errores, cancelación y límites de tiempo.
- Selección de adaptadores disponibles.

El núcleo no debe contener lógica específica de cada proveedor ni conceder permisos por conveniencia.

### 4.2 Orquestador

Responsabilidades:
- Interpretar la solicitud.
- Proponer un plan estructurado.
- Dividir el trabajo en tareas limitadas.
- Seleccionar especialistas dentro de una lista permitida.
- Coordinar dependencias y recoger resultados.
- Consolidar el informe final.

Límite esencial: **el orquestador propone y coordina; no es la autoridad de permisos**. La salida del modelo se considera entrada no confiable y se valida antes de utilizarla.

### 4.3 AMA-G — autoridad de gobernanza

AMA-G será el punto de decisión para:
- Políticas y reglas operativas.
- Identidad y permisos.
- Clasificación de riesgo.
- Autorización o denegación de acciones.
- Solicitud y registro de aprobación humana.
- Límites de autonomía.
- Bloqueo, cancelación y auditoría.

AMA-G debe ejecutarse antes de la acción protegida. Una comprobación posterior no constituye autorización previa.

Reglas inviolables:
- Ningún agente puede cambiar sus políticas.
- Una configuración ordinaria no puede desactivar aprobaciones críticas.
- Si no se puede determinar la autorización, se deniega por defecto para acciones con efectos externos.
- Las decisiones deben registrar política aplicada, recurso, acción, actor, riesgo, resultado y motivo.
- La aprobación debe estar vinculada a la acción concreta, el alcance y la versión del plan; no debe ser una autorización genérica reutilizable.

### 4.4 Agentes especialistas

Los agentes son **perfiles/capacidades funcionales** que se invocan bajo contratos y permisos. No es necesario que cada perfil sea un proceso independiente.

| Perfil histórico | Función prevista | Contrapeso/revisión |
|---|---|---|
| Da Vinci MFAS | Arquitectura, síntesis y diseño de sistemas | Turing comprueba consistencia y viabilidad |
| Tesla MAD | Optimización, rendimiento y eficiencia | Carnegie comprueba coste y utilidad |
| Turing MIM | Lógica, pruebas, detección de errores | Newton revisa modelos y supuestos |
| Newton MVC | Matemáticas, modelos y consistencia técnica | Turing exige pruebas y definiciones |
| Lovelace GCA | Algoritmos, abstracción y automatización | Turing revisa casos límite |
| Carnegie MEM | Costes, recursos y priorización | Tesla contrasta eficiencia real |
| Gutenberg DXA | Documentación, trazabilidad y entrega | Da Vinci valida correspondencia con arquitectura |
| Jefferson MCRD | Normativa, estructura y restricciones | AMA-G conserva la autoridad de permisos |
| Jobs UXD | Experiencia de usuario y utilidad | Rams elimina complejidad innecesaria |
| Rams | Minimalismo, claridad y reducción | Jobs comprueba utilidad y experiencia |

Los nombres representan perspectivas de trabajo y revisión. No son prueba de que esos agentes estén implementados. Los perfiles adicionales se activarán solo cuando aporten valor demostrable.

### 4.5 Verificación

La verificación debe combinar:
- Validación de esquemas y contratos.
- Pruebas unitarias e integración.
- Lint, análisis estático y comprobación de tipos.
- Build y comprobación de artefactos.
- Pruebas de seguridad y permisos.
- Evidencias de ejecución.
- Revisión humana proporcional al riesgo.

Un validador basado en LLM puede aportar una segunda opinión, pero no sustituye pruebas deterministas ni demuestra la verdad general de una respuesta.

### 4.6 Adaptadores

Interfaces intercambiables para:
- Modelos locales y proveedores externos.
- Almacenamiento y memoria.
- Sistema de archivos.
- Git y plataformas de repositorios.
- Herramientas de desarrollo y pruebas.
- Notificaciones y servicios opcionales.

El proveedor de IA no debe quedar acoplado al núcleo. La disponibilidad de un proveedor cloud nunca debe ser requisito para ejecutar las pruebas básicas del núcleo.

### 4.7 Interfaces

Orden de construcción:
1. CLI funcional y documentada.
2. API local si simplifica la integración.
3. Dashboard cuando los contratos y estados sean estables.

El Dashboard visualizará proyectos, tareas, estados, aprobaciones, evidencias y auditoría. No será el lugar donde residan las reglas de seguridad.

---

## 5. Flujo operativo de extremo a extremo

Flujo de referencia:

1. **Recepción:** registrar solicitud, usuario, proyecto y restricciones.
2. **Análisis:** inspeccionar contexto disponible; identificar incertidumbres y riesgos.
3. **Planificación:** generar un plan estructurado y limitado.
4. **Validación del plan:** comprobar esquema, campos, límites, especialistas y dependencias.
5. **Autorización previa:** AMA-G evalúa cada acción y herramienta antes de ejecutarla.
6. **Aprobación:** detener y solicitar aprobación humana cuando la política lo exija.
7. **Preparación aislada:** crear rama, directorio de trabajo o entorno temporal.
8. **Ejecución:** realizar solo acciones autorizadas y registrar resultados.
9. **Verificación:** ejecutar comprobaciones adecuadas al cambio.
10. **Revisión:** presentar diff, pruebas, riesgos y elementos no verificados.
11. **Entrega:** generar informe y artefactos.
12. **Cierre:** conservar trazabilidad y estado final.

### Estados normalizados

- `received`
- `analyzing`
- `planned`
- `blocked`
- `awaiting_approval`
- `approved`
- `running`
- `verifying`
- `verified`
- `failed`
- `cancelled`

No utilizar `completed` como sinónimo de `verified`. Una tarea puede terminar su ejecución sin haber superado la verificación.

### Condiciones de éxito

- Plan inválido: no se delega.
- Plan explícitamente vacío: resultado válido de planificación sin tareas, no una ejecución de software completada.
- Herramienta fallida: tarea fallida.
- Tarea bloqueada: resultado bloqueado, no éxito.
- Prueba pendiente o no ejecutada: resultado no verificado.
- Verificación fallida: no se declara entrega verificada.
- Aprobación ausente: no se ejecuta la acción protegida.

---

## 6. Modelo de autonomía y control humano

| Nivel | Capacidad | Condición |
|---|---|---|
| 0 | Analizar, explicar y documentar | Permitido dentro del contexto disponible |
| 1 | Proponer planes y mejoras | Revisión de resultados |
| 2 | Editar código en rama/entorno aislado | Límites de alcance y permisos |
| 3 | Ejecutar pruebas y comparar versiones | Sandbox y registro de evidencias |
| 4 | Fusionar, publicar o desplegar | Aprobación humana explícita |
| 5 | Modificar AMA-G, políticas, permisos o arquitectura de seguridad | Aprobación explícita del responsable; revisión reforzada |

Los niveles 4 y 5 no se conceden por inferencia, por prompt ni por decisión de otro agente. QODEIA no puede elevar su propio nivel de autonomía.

---

## 7. Reutilización de proyectos históricos

El repositorio principal es **`qodeia-monorepo`**. Los demás repositorios permanecen intactos y actúan como fuentes de componentes, ideas o antecedentes.

| Repositorio | Uso potencial | Condición antes de integrar |
|---|---|---|
| `kos-governance-kernel` | Base técnica para AMA-G/control plane | Corregir autorización posterior a ejecución, bypass de aprobación y executor simulado |
| `metacognitive-ai-agent` | Supervisión, detección de bucles y progreso | Revisar contratos, persistencia, límites y pruebas |
| `proyecto-ama-intent` | Interpretación de intención y memoria local | Separarlo claramente de AMA-G; revisar privacidad y almacenamiento |
| `Agent00` | Gestión/creación de agentes | Posponer hasta que el núcleo y los contratos estén estables |
| `Plataforma-qd` | Interfaz/IDE futura | Integrar solo cuando la API y el modelo de estados estén definidos |
| `Shared-QodeIA-` | Componentes compartidos | Revisar dependencias, licencias, seguridad y duplicidades |
| `QODEIA_FUSION` | Referencia histórica de integración | No usar como base directa; revisar credenciales por defecto y peso operativo |
| `qodeia-factory`, `QODEIA_OMNI_v6` y otros prototipos | Referencia histórica | Recuperar solo elementos concretos y comprobables |

No copiar repositorios completos sin auditoría. Cada componente incorporado debe tener una razón, propietario funcional, dependencias revisadas, pruebas y plan de mantenimiento.

---

## 8. Motores matemáticos y conceptos experimentales

LFPI, LSI, MIEM y DMD se conservan como líneas de investigación documentadas, no como motores validados.

Antes de implementarlos en decisiones reales deben disponer de:
- Definición inequívoca del fenómeno que modelan.
- Variables, unidades, dominios y escalas.
- Supuestos y restricciones.
- Fórmula canónica y tratamiento de valores extremos.
- Datos de prueba y resultados esperados.
- Análisis de sensibilidad y límites de uso.
- Comparación con un método de referencia.
- Revisión técnica independiente.

Las formulaciones históricas que midan fenómenos diferentes no deben fusionarse por compartir nombre. RP-EDGE, QEC-EDGE, `τ_ctrl` y STT-OMNI permanecen en catálogo experimental hasta tener especificación reproducible.

---

## 9. Seguridad, privacidad y propiedad intelectual

- No almacenar secretos, tokens ni claves en el repositorio.
- Usar variables de entorno y gestores de secretos adecuados.
- No introducir credenciales por defecto conocidas.
- Revisar permisos y alcance de cada herramienta.
- Tratar contenido del usuario, repositorios, archivos y respuestas de LLM como datos no confiables.
- Evitar que instrucciones presentes en archivos o salidas de herramientas puedan modificar políticas del sistema.
- Separar datos de ejecución, memoria y registros.
- Definir retención y minimización de datos.
- Revisar licencias y dependencias de componentes históricos.
- Documentar contribuciones humanas, generación asistida por IA y dependencias de terceros en el expediente de propiedad intelectual.
- No afirmar que una auditoría de código garantiza ausencia total de vulnerabilidades.

---

## 10. Arquitectura técnica inicial

**Dirección preferida:** TypeScript para el núcleo existente del monorepo, conservando compatibilidad con sus herramientas actuales mientras se reduce gradualmente el acoplamiento.

- Monolito modular.
- Contratos tipados.
- Pruebas automatizadas.
- Persistencia local intercambiable.
- CLI primero.
- Adaptadores para proveedores externos.
- Integración Git basada en ramas y cambios revisables.
- CI como comprobación reproducible.

Python puede utilizarse para módulos especializados o experimentos matemáticos si existe una ventaja clara. PowerShell puede apoyar tareas específicas de Windows. No deben convertirse en dos orquestadores principales compitiendo con el núcleo TypeScript.

La arquitectura local-first debe demostrarse con una prueba de funcionamiento sin credenciales cloud, no solo declararse en la documentación.

---

## 11. Hoja de ruta y puertas de aceptación

### Fase 0 — Contención y contratos
- [x] Crear rama de reconstrucción.
- [x] Añadir validador estructural del plan.
- [x] Añadir pruebas unitarias del validador.
- [x] Evitar convertir errores de planificación en planes vacíos.
- [x] Empezar a propagar resultados reales de especialistas.
- [ ] Confirmar CI y corregir cualquier fallo.
- [ ] Revisar cobertura y rutas de ejecución no cubiertas.

**Puerta de salida:** no hay delegación ante planes inválidos; los errores no se presentan como éxito; las pruebas pasan.

### Fase 1 — Núcleo local y ciclo de tareas
- [ ] Definir contratos canónicos.
- [ ] Implementar máquina de estados.
- [ ] Implementar registro estructurado y redacción de secretos.
- [ ] Crear ejecutor local aislado y seguro por defecto.
- [ ] Crear CLI mínima.
- [ ] Probar operación básica sin servicios cloud.

**Puerta de salida:** una tarea simple puede recibirse, planificarse, ejecutarse en entorno aislado, verificarse y generar un informe reproducible.

### Fase 2 — AMA-G real
- [ ] Formalizar modelo de políticas y recursos.
- [ ] Autorizar antes de cada acción con efectos externos.
- [ ] Crear matriz de permisos por agente/herramienta.
- [ ] Implementar aprobación humana vinculada a acción y plan.
- [ ] Impedir bypass mediante configuración ordinaria.
- [ ] Añadir pruebas de denegación, bypass, repetición y fallo seguro.

**Puerta de salida:** ninguna herramienta protegida puede ejecutarse sin autorización previa válida.

### Fase 3 — Fábrica de software
- [ ] Crear proyectos y ramas aisladas.
- [ ] Generar cambios pequeños y revisables.
- [ ] Ejecutar lint, typecheck, tests y build.
- [ ] Verificar artefactos y dependencias.
- [ ] Producir informe de cambios y evidencias.
- [ ] Mantener fusión y despliegue bajo aprobación.

**Puerta de salida:** QODEIA completa un ciclo real de cambio de software con pruebas y revisión reproducibles.

### Fase 4 — Integración selectiva
- [ ] Auditar e integrar, si aportan valor, módulos de metacognición.
- [ ] Evaluar intención/memoria local separada de gobernanza.
- [ ] Extraer componentes corregidos de kos-governance-kernel.
- [ ] Evaluar agentes adicionales y perfiles históricos.
- [ ] Revisar dependencias, licencias, seguridad y mantenimiento.

**Puerta de salida:** cada módulo añadido aporta una capacidad medible y no duplica funciones del núcleo.

### Fase 5 — Dashboard y operación
- [ ] Dashboard de proyectos, tareas y estados.
- [ ] Centro de aprobaciones.
- [ ] Visor de auditoría y evidencias.
- [ ] Configuración de proveedores locales/cloud.
- [ ] Empaquetado y despliegue controlado.

**Puerta de salida:** interfaz estable sobre contratos ya probados; la UI no sustituye los controles del backend.

---

## 12. Criterios globales de calidad

Una versión no se considera estable si:
- Un error puede producir un estado de éxito falso.
- Un agente puede saltarse AMA-G.
- Una acción sensible puede ejecutarse antes de pedir aprobación.
- No se puede reconstruir qué ocurrió en una ejecución.
- Las pruebas no cubren las rutas de rechazo.
- Se afirma que una función está implementada cuando solo existe documentación o una demo.
- La operación básica exige servicios externos sin justificación.
- Hay secretos o credenciales por defecto en código o artefactos.

Toda entrega debe indicar explícitamente:
1. Qué se cambió.
2. Qué archivos y módulos afecta.
3. Qué pruebas se ejecutaron y su resultado real.
4. Qué no se pudo comprobar.
5. Qué riesgos permanecen.
6. Qué aprobación se necesita para el siguiente paso.

---

## 13. Protocolo de continuidad para futuras sesiones y agentes

**Antes de modificar el proyecto:**

1. Leer este documento completo.
2. Leer `docs/QODEIA-RECONSTRUCCION.md` para conocer el estado técnico de la fase actual.
3. Inspeccionar el estado real del repositorio, rama, cambios y CI.
4. Revisar el código afectado y sus pruebas; no asumir que la documentación coincide con la implementación.
5. Identificar fase, puerta de aceptación y alcance de la tarea.
6. Preparar cambios pequeños en una rama de trabajo.
7. No modificar repositorios históricos salvo autorización explícita.
8. No fusionar ni desplegar sin aprobación explícita.
9. Actualizar este documento solo cuando cambie una decisión de producto/arquitectura; registrar el cambio y su motivo.
10. Actualizar el documento de estado técnico cuando cambien implementación, pruebas o fase.

**Si existe contradicción:** prevalece el estado observado del código para describir qué está implementado; este documento define la dirección aprobada del producto. Registrar la discrepancia y proponer resolución, sin reescribir silenciosamente el historial.

**Regla de honestidad:** distinguir siempre `implementado`, `probado`, `verificado`, `propuesto` y `pendiente`.

---

## 14. Registro inicial de decisiones

| ID | Decisión | Motivo |
|---|---|---|
| D-001 | Usar `qodeia-monorepo` como repositorio principal | Aprovechar una base existente y evitar fragmentación |
| D-002 | Reconstruir en rama independiente | Proteger la rama estable |
| D-003 | AMA-G será autoridad de gobernanza | Separar coordinación de autorización |
| D-004 | CLI y núcleo antes del Dashboard | Validar funcionamiento antes de invertir en interfaz |
| D-005 | Local-first y proveedores cloud opcionales | Control de coste, privacidad y disponibilidad |
| D-006 | Agentes como perfiles funcionales al inicio | Reducir complejidad y duplicidad |
| D-007 | Motores matemáticos en especificación pendiente | Evitar utilizar fórmulas ambiguas como si estuvieran validadas |
| D-008 | Aprobación humana para cambios sensibles | Evitar auto-modificación de controles y acciones irreversibles |

Las decisiones futuras deben añadirse con identificador, fecha, motivo e impacto, sin borrar decisiones anteriores. Si una decisión se revoca, marcarla como sustituida y enlazar la nueva.

---

## 15. Definición de éxito de QODEIA V1

QODEIA V1 habrá demostrado su valor cuando pueda recibir una solicitud real de software, analizar un repositorio, producir un plan validado, obtener autorización antes de actuar, realizar un cambio aislado, ejecutar las comprobaciones pertinentes y entregar un resultado trazable que un responsable humano pueda revisar y aprobar.

**La meta no es que QODEIA haga todo de forma autónoma. La meta es que haga de forma fiable aquello que está autorizada a hacer, y que sepa detenerse y explicar aquello que no puede verificar o no debe ejecutar.**

> **Lema operativo:** Simplificamos lo complejo. Mejoramos eliminando lo innecesario. La evidencia decide cuándo algo está terminado.
