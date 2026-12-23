/// <reference types="vite/client" />
/**
 * Servicio de Interconexión MCP para Plataforma-qd
 * Conecta el IDE con el Agente y Howard OS
 */

import { agentSupabase } from '../lib/supabase';
import { getAgentHeaders, AGENT_BASE_URL } from './agentAuth';

// URL única del Agente (Fase 3A): helper compartido con el resto de módulos
const AGENT_URL = AGENT_BASE_URL;

export const mcpService = {
  /**
   * Consulta la base de conocimiento de Howard OS
   * Utiliza el scope 'knowledge' o 'howard-os'
   */
  async queryKnowledge(query: string) {
    try {
      const response = await fetch(`${AGENT_URL}/api/agent`, {
        method: 'POST',
        headers: await getAgentHeaders(),
        body: JSON.stringify({
          messages: [
            { role: 'user', content: query }
          ],
          use_mcp: true,
          mcp_scope: 'howard-os', // Base de conocimiento
          mode: 'retrieval'
        })
      });
      return await response.json();
    } catch (error) {
      console.error('Error consultando base de conocimiento:', error);
      throw error;
    }
  },

  /**
   * Consulta operativa al Agente
   * Utiliza el scope 'operational' para tareas de ejecución
   */
  async queryAgent(query: string, context = {}) {
    try {
      const response = await fetch(`${AGENT_URL}/api/agent`, {
        method: 'POST',
        headers: await getAgentHeaders(),
        body: JSON.stringify({
          messages: [
            { role: 'user', content: query }
          ],
          use_mcp: true,
          mcp_scope: 'operational', // Base operativa
          context
        })
      });
      return await response.json();
    } catch (error) {
      console.error('Error consultando agente operativo:', error);
      throw error;
    }
  },

  /**
   * Sincroniza una solución validada en el IDE con el Agente
   */
  async syncSolution(solution: any) {
    try {
      // La escritura se realiza exclusivamente en el servidor, donde AMA-G
      // exige aprobación previa y fija el propietario desde el JWT.
      const response = await fetch(`${AGENT_URL}/api/agent/sync-solution`, {
        method: 'POST',
        headers: await getAgentHeaders(),
        body: JSON.stringify(solution)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Error sincronizando solución');
      return result;
    } catch (error) {
      console.error('Error sincronizando solución:', error);
      throw error;
    }
  },

  /**
   * Sincroniza una fuente genérica con MCP (usado por hooks)
   */
  async syncSource(data: { server: string, file_path: string, content: string, metadata: any, requestId?: string }) {
    try {
      const response = await fetch(`${AGENT_URL}/api/mcp/sync`, {
        method: 'POST',
        headers: await getAgentHeaders(),
        body: JSON.stringify(data)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Error sincronizando fuente MCP');
      // HTTP 202 significa que la escritura quedó pendiente de aprobación AMA-G.
      return result;
    } catch (error) {
      console.error('Error sincronizando fuente MCP:', error);
      throw error;
    }
  },

  /**
   * Obtiene el estado del agente desde la DB operativa
   */
  async getAgentState(projectId: string) {
    // agentSupabase puede ser el cliente real o el mock JS de fallback definido
    // en lib/supabase.js; el mock no replica toda la cadena del query builder,
    // de ahí el cast. TODO: tipar el mock o eliminar el fallback.
    const { data, error } = await (agentSupabase as any)
      .from('agent_state')
      .select('*')
      .eq('project_id', projectId)
      .single();

    if (error) throw error;
    return data;
  }
};

// Para compatibilidad con hooks antiguos
export const getMCPClient = () => mcpService;

export default mcpService;
