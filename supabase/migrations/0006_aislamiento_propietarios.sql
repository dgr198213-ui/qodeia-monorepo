-- =============================================================
-- 0006 · Aislamiento por propietario en escrituras de conocimiento
-- Las rutas server-side usan service-role, por lo que deben fijar
-- user_id desde la identidad JWT y usar claves de conflicto por dueño.
-- =============================================================

-- Una misma firma de error puede existir para distintos propietarios.
ALTER TABLE public.agent_solutions
    DROP CONSTRAINT IF EXISTS agent_solutions_error_signature_key;

CREATE UNIQUE INDEX IF NOT EXISTS agent_solutions_user_error_signature_uidx
    ON public.agent_solutions (user_id, error_signature);

-- Una misma ruta de conocimiento puede ser sincronizada por usuarios
-- distintos sin sobrescribir el contenido ni la propiedad de otro usuario.
ALTER TABLE public.kb_sources
    DROP CONSTRAINT IF EXISTS kb_sources_server_file_path_key;

CREATE UNIQUE INDEX IF NOT EXISTS kb_sources_user_server_file_path_uidx
    ON public.kb_sources (user_id, server, file_path);

-- Elimina políticas de lectura compartida: PostgreSQL combina políticas
-- permisivas mediante OR, por lo que conservarlas rompería el aislamiento.
DROP POLICY IF EXISTS "soluciones legibles por autenticados" ON public.agent_solutions;
DROP POLICY IF EXISTS "agent_solutions por dueño" ON public.agent_solutions;
CREATE POLICY "agent_solutions por dueño"
    ON public.agent_solutions FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

-- La lectura de fuentes deja de ser global para todos los autenticados.
ALTER TABLE public.kb_sources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "kb legible por autenticados" ON public.kb_sources;
DROP POLICY IF EXISTS "kb_sources por dueño" ON public.kb_sources;
CREATE POLICY "kb_sources por dueño"
    ON public.kb_sources
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);
