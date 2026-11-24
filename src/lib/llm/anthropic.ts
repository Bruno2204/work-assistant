import type { LLMProvider, PeticionLLM } from './tipos';

const URL_API = 'https://api.anthropic.com/v1/messages';
const VERSION_API = '2023-06-01';
const MAX_TOKENS = 3000;

type BloqueRespuesta = { type?: string; text?: string };
type CuerpoRespuesta = {
  content?: BloqueRespuesta[];
  error?: { message?: string };
};

export type ConfigAnthropic = {
  apiKey: string;
  modelo: string;
};

function mensajeDeError(estado: number, detalle: string): string {
  if (estado === 401 || estado === 403) {
    return 'La clave de API de Anthropic no es válida o no tiene permisos. Revisala en Ajustes.';
  }
  if (estado === 404) {
    return `No se encontró el modelo configurado. Revisá el nombre del modelo en Ajustes (${detalle}).`;
  }
  if (estado === 429) {
    return 'El proveedor rechazó la consulta por límite de uso o créditos insuficientes.';
  }
  if (estado >= 500) {
    return 'El proveedor de IA está teniendo problemas. Reintentá en un momento.';
  }
  return `Error al consultar el modelo (HTTP ${estado}): ${detalle.slice(0, 300)}`;
}

export function crearProveedorAnthropic(config: ConfigAnthropic): LLMProvider {
  return {
    nombre: `anthropic:${config.modelo}`,

    async generar({ sistema, mensajeUsuario, maxTokens }: PeticionLLM): Promise<string> {
      const respuesta = await fetch(URL_API, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': VERSION_API,
          // Necesario para llamar a la API desde una extensión (navegador).
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: config.modelo,
          max_tokens: maxTokens ?? MAX_TOKENS,
          temperature: 0.4,
          system: [
            {
              type: 'text',
              text: sistema,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: [{ role: 'user', content: mensajeUsuario }],
        }),
      });

      const cuerpo = (await respuesta.json().catch(() => null)) as CuerpoRespuesta | null;

      if (!respuesta.ok) {
        const detalle = cuerpo?.error?.message ?? `HTTP ${respuesta.status}`;
        throw new Error(mensajeDeError(respuesta.status, detalle));
      }

      const texto = (cuerpo?.content ?? [])
        .filter((bloque) => bloque.type === 'text')
        .map((bloque) => bloque.text ?? '')
        .join('\n')
        .trim();

      if (!texto) throw new Error('El modelo devolvió una respuesta vacía.');

      return texto;
    },
  };
}
