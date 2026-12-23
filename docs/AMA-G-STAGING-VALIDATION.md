# AMA-G — Plan de validación en staging

> **Estado:** preparado; ejecución remota pendiente de disponer de un entorno staging activo y aislado.  
> **Rama:** `rebuild/qodeia-v1-foundation`  
> **Migraciones bajo prueba:** `0006_aislamiento_propietarios.sql` y `0007_ama_g_aprobaciones.sql`  
> **Regla de seguridad:** no aplicar estas migraciones a producción durante esta validación.

## 1. Objetivo

Demostrar con evidencia que:

1. Las migraciones 0006 y 0007 se aplican sobre un esquema compatible.
2. El aislamiento por propietario impide lecturas cruzadas.
3. AMA-G registra solicitudes pendientes y decisiones humanas.
4. La aprobación está ligada a una petición exacta.
5. Una aprobación caducada, rechazada, alterada o ya consumida nunca autoriza la acción.
6. La separación de funciones se aplica a riesgos altos y críticos.
7. Los fallos de base de datos o auditoría bloquean la ejecución.
8. Las decisiones relevantes dejan trazabilidad en `agent_audit_logs`.

Esta validación no habilita GitHub, Vercel, despliegues ni autonomía adicional.

## 2. Estado y precondiciones

Antes de empezar:

- Crear o identificar un proyecto Supabase **exclusivo de staging**, separado de producción y sin datos reales.
- Confirmar que está en estado `ACTIVE_HEALTHY`.
- Confirmar quién administra el proyecto y quién puede aprobar pruebas.
- Disponer de dos usuarios de prueba administradores distintos para probar separación de funciones.
- Configurar credenciales solo en secretos del entorno de pruebas; nunca en Git ni en el navegador.
- Verificar que la rama y los ficheros SQL revisados coinciden con el HEAD del PR.
- Confirmar que existen las tablas y columnas referenciadas por las migraciones: `agent_solutions`, `kb_sources`, `ama_g_approvals`, `agent_audit_logs` y `agent_state`.

**Bloqueo observado al preparar este plan:** la cuenta conectada solo muestra un proyecto Supabase, llamado `dgr198213@gmail.com`, cuyo estado es `INACTIVE`. No es un entorno válido para ejecutar pruebas. No se ha creado ni modificado ningún proyecto.

## 3. Preflight SQL — solo lectura

Ejecutar en staging antes de aplicar 0006/0007.

### 3.1 Comprobar objetos y columnas

```sql
select table_schema, table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'agent_solutions',
    'kb_sources',
    'agent_audit_logs',
    'agent_state',
    'ama_g_approvals'
  )
order by table_name;

select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in ('agent_solutions', 'kb_sources', 'agent_audit_logs', 'agent_state')
order by table_name, ordinal_position;
```

### 3.2 Detectar duplicados que impedirían crear los índices únicos de 0006

```sql
select user_id, error_signature, count(*) as rows
from public.agent_solutions
group by user_id, error_signature
having count(*) > 1;

select user_id, server, file_path, count(*) as rows
from public.kb_sources
group by user_id, server, file_path
having count(*) > 1;
```

**Esperado:** ambas consultas devuelven cero filas. Si aparecen duplicados, detenerse y analizar los registros; no borrarlos ni fusionarlos automáticamente.

### 3.3 Inventariar políticas RLS existentes

```sql
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('agent_solutions', 'kb_sources', 'ama_g_approvals')
order by tablename, policyname;
```

Revisar las políticas reales antes de aplicar la migración. PostgreSQL combina políticas permisivas mediante OR; una política de lectura compartida que sobreviva puede invalidar el aislamiento esperado.

### 3.4 Comprobar funciones y privilegios tras la migración 0007

```sql
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef as security_definer,
  pg_get_userbyid(p.proowner) as owner
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'consume_ama_g_approval',
    'decide_ama_g_approval',
    'consume_mcp_oauth_state'
  )
order by p.proname;

select
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where specific_schema = 'public'
  and routine_name in (
    'consume_ama_g_approval',
    'decide_ama_g_approval',
    'consume_mcp_oauth_state'
  )
order by routine_name, grantee, privilege_type;
```

**Esperado:** las funciones privilegiadas son `SECURITY DEFINER` solo donde se necesita; `anon`, `authenticated` y `PUBLIC` no tienen EXECUTE; `service_role` conserva EXECUTE. Revisar también el propietario y el `search_path` efectivo. Cualquier diferencia bloquea el avance.

**Hallazgo de revisión previo a staging:** la migración 0007 declara actualmente `SET search_path = public, pg_temp` en sus funciones `SECURITY DEFINER`. Antes de aplicarla, revisar y endurecer preferentemente a `SET search_path = ''` manteniendo todos los objetos de aplicación cualificados por esquema, o justificar formalmente la configuración alternativa. La prueba de staging no debe usarse para posponer esta revisión.

## 4. Aplicación controlada

1. Confirmar por escrito el identificador del proyecto staging y que no es producción.
2. Registrar el estado de migraciones previo.
3. Aplicar primero `0006_aislamiento_propietarios.sql` y verificar índices/políticas.
4. Aplicar después `0007_ama_g_aprobaciones.sql`.
5. Volver a consultar el historial de migraciones.
6. Ejecutar los preflight SQL de comprobación de funciones y privilegios.
7. Ejecutar los asesores de seguridad y revisar cada hallazgo.
8. Si cualquier paso falla, detener la prueba; no improvisar SQL correctivo sobre el entorno.

No utilizar `reset`, `merge_branch` ni comandos destructivos sobre una base de datos compartida. La estrategia de vuelta atrás debe prepararse según el estado previo del staging y revisarse antes de ejecutar cambios.

## 5. Matriz de pruebas funcionales

| ID | Escenario | Acción | Resultado exigido |
|---|---|---|---|
| A01 | Solicitud de riesgo medio nueva | Ejecutar una operación protegida con identidad válida | HTTP 202, `approvalRequired=true`, aprobación `pending`; la escritura protegida no ocurre |
| A02 | Consulta de aprobaciones sin admin | Consultar la bandeja sin credenciales admin | 401/403; no se filtran aprobaciones |
| A03 | Aprobación por admin autorizado | Aprobar A01 desde otro usuario admin | Estado `approved`, identidad del aprobador registrada |
| A04 | Reintento exacto | Repetir con el mismo `requestId` y payload | La aprobación exacta se consume una sola vez y la operación se ejecuta una vez |
| A05 | Repetición/replay | Repetir de nuevo A04 | Denegación; no hay segunda ejecución |
| A06 | Payload alterado | Cambiar contenido/recurso/herramienta/acción/riesgo manteniendo la solicitud | Hash distinto o descriptor no coincidente; denegación |
| A07 | Riesgo alto, autoaprobación | El solicitante intenta aprobar su propia petición | 403 `separation_of_duties`; permanece sin autorizar |
| A08 | Riesgo alto, aprobador distinto | Un segundo admin aprueba | Aprobación registrada; consumo único permitido |
| A09 | Riesgo crítico | Repetir la separación de funciones para riesgo crítico | El solicitante no puede aprobarse a sí mismo |
| A10 | Rechazo | Admin rechaza una petición pendiente | Estado `rejected`; reintento denegado |
| A11 | Caducidad | Dejar caducar una aprobación o forzar caducidad solo en staging | No se consume; estado/resultado `expired` |
| A12 | Identidad ausente | Invocar herramienta sin contexto autenticado | Bloqueo antes de ejecutar la función original |
| A13 | Servicio AMA-G no disponible | Simular error del servicio en prueba automatizada | Denegación por defecto; función original no invocada |
| A14 | Fallo de auditoría | Simular error de escritura de auditoría en prueba automatizada | Denegación por defecto; no declarar operación autorizada |
| A15 | Concurrencia | Enviar dos consumos simultáneos de la misma aprobación | Exactamente uno devuelve `true`; el otro devuelve `false` |
| A16 | Aislamiento propietario | Usuario A y B consultan registros propios y ajenos | Cada usuario solo lee sus propios registros |
| A17 | Auditoría | Consultar los eventos de aprobación/consumo | Solicitante, aprobador, recurso, riesgo, acción y resultado trazables |

Las pruebas A13 y A14 deben cubrirse también con pruebas automatizadas de servicio/broker usando mocks de Supabase. No se deben provocar fallos artificiales de permisos en un entorno compartido para simularlas.

## 6. Consultas de verificación posteriores

### 6.1 Estados de aprobación

```sql
select status, risk, count(*) as total
from public.ama_g_approvals
group by status, risk
order by risk, status;
```

### 6.2 Auditoría AMA-G

```sql
select user_id, action, resource, approved, metadata, created_at
from public.agent_audit_logs
where action like 'ama_g.%'
order by created_at desc
limit 100;
```

### 6.3 RLS habilitado

```sql
select relname, relrowsecurity, relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('agent_solutions', 'kb_sources', 'ama_g_approvals');
```

No incluir tokens, cookies, claves, payloads privados completos ni contenido sensible en el informe de resultados.

## 7. Criterios de aceptación

La fase solo se considera superada si:

- Las migraciones se aplican en staging sin errores y quedan registradas.
- Los preflight y postflight SQL no muestran desviaciones no explicadas.
- Las pruebas A01–A17 tienen evidencia reproducible.
- Los tests unitarios y de integración del monorepo pasan.
- La auditoría refleja las decisiones y consumos.
- No existe ejecución cuando la autorización falta, falla o no coincide.
- Se confirma que una aprobación no puede reutilizarse ni aplicarse a otro recurso.
- Los asesores de Supabase no muestran hallazgos críticos o altos sin resolver relacionados con estas tablas/funciones.

Un resultado parcial se registra como **no validado**, nunca como aprobado.

## 8. Evidencias que deben conservarse

- Proyecto/entorno y fecha de prueba (sin credenciales).
- HEAD de Git y hashes de ambas migraciones.
- Historial de migraciones antes/después.
- Salida de preflight/postflight.
- Resultado de cada prueba A01–A17.
- Extracto de auditoría anonimizado.
- Resultado de asesores de seguridad.
- Incidencias, correcciones y re-ejecuciones.
- Responsable que revisa y acepta la validación.

## 9. Límites después de superar staging

Superar esta fase no autoriza automáticamente:

- Fusionar PR #19.
- Aplicar migraciones a producción.
- Habilitar GitHub o Vercel.
- Desplegar la aplicación.
- Activar autonomía de nivel 4 o 5.
- Modificar las políticas o el propio mecanismo AMA-G.

Cada una de esas operaciones requiere una decisión humana separada.
