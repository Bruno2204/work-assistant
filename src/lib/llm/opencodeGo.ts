import type { AlTrozo, LLMProvider, PeticionLLM } from './tipos';

const BASE_URL = 'https://opencode.ai/inference/go';
const MAX_TOKENS = 3000;

type ParteContenido = { type?: string; text?: string };

type MensajeChat = {
  content?: string | ParteContenido[] | null;
  reasoning_content?: string | null;
};

type CuerpoChat = {
  choices?: { message?: MensajeChat }[];
  error?: { message?: string; type?: string };
};

type EventoStream = {
  choices?: { delta?: MensajeChat }[];
  error?: { message?: string; type?: string };
};

export type ConfigOpenCodeGo = {
  apiKey: string;
  modelo: string;
  /** Id estable de la conversación (`x-opencode-session`). */
  sesion: string;
  /** Pide `reasoning_effort: low` (más rápido) y reintenta sin él si lo rechazan. */
  esfuerzoBajo?: boolean;
};

function mensajeDeError(estado: number, detalle: string): string {
  if (estado === 401) {
    return 'La clave de OpenCode no es válida. Creá una nueva en Console › Account › Personal API keys.';
  }
  if (estado === 403) {
    return `OpenCode rechazó la consulta. Verificá que tu plan Go esté activo y que el modelo esté permitido (${detalle.slice(0, 200)}).`;
  }
  if (estado === 404) {
    return `No se encontró el modelo en OpenCode Go. Revisá el id del modelo en Ajustes (${detalle}).`;
  }
  if (estado === 429) {
    return 'Llegaste al límite de uso de OpenCode Go. Esperá a que se reinicie o activá Extra Usage.';
  }
  if (estado >= 500) {
    return 'OpenCode Go está teniendo problemas. Reintentá en un momento.';
  }
  return `Error al consultar OpenCode Go (HTTP ${estado}): ${detalle.slice(0, 300)}`;
}

function normalizarSesion(sesion: string): string {
  const limpia = sesion.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return limpia ? `ses_${limpia}` : 'ses_asistente_movistar';
}

/** Sin recortar: los deltas necesitan conservar espacios entre palabras. */
function trozoDeContenido(
  contenido: string | ParteContenido[] | null | undefined,
): string {
  if (typeof contenido === 'string') return contenido;
  if (!Array.isArray(contenido)) return '';
  return contenido.map((parte) => parte.text ?? '').join('');
}

function textoFinal(contenido: string | ParteContenido[] | null | undefined): string {
  return trozoDeContenido(contenido).trim();
}

async function enviarSolicitud(
  config: ConfigOpenCodeGo,
  peticion: PeticionLLM,
  opciones: { stream: boolean; esfuerzo: boolean },
): Promise<Response> {
  const cuerpo: Record<string, unknown> = {
    model: config.modelo,
    max_tokens: peticion.maxTokens ?? MAX_TOKENS,
    messages: [
      { role: 'system', content: peticion.sistema },
      { role: 'user', content: peticion.mensajeUsuario },
    ],
  };

  if (opciones.esfuerzo) cuerpo.reasoning_effort = 'low';
  if (opciones.stream) cuerpo.stream = true;

  return fetch(`${BASE_URL}/openai/v1/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      'content-type': 'application/json',
      accept: opciones.stream ? 'text/event-stream' : 'application/json',
      'x-opencode-session': normalizarSesion(config.sesion),
    },
    body: JSON.stringify(cuerpo),
  });
}

/** Recuerda si el gateway aceptó `reasoning_effort` para no reintentar en cada llamada. */
const soporteEsfuerzo = new Map<string, boolean>();

/** Intenta con `reasoning_effort` y, si el gateway no lo acepta, reintenta sin él. */
async function obtenerRespuesta(
  config: ConfigOpenCodeGo,
  peticion: PeticionLLM,
  stream: boolean,
): Promise<Response> {
  const conEsfuerzo =
    config.esfuerzoBajo === true && soporteEsfuerzo.get(config.modelo) !== false;

  if (!conEsfuerzo) {
    return enviarSolicitud(config, peticion, { stream, esfuerzo: false });
  }

  const respuesta = await enviarSolicitud(config, peticion, { stream, esfuerzo: true });

  if (respuesta.status === 400 || respuesta.status === 422) {
    soporteEsfuerzo.set(config.modelo, false);
    return enviarSolicitud(config, peticion, { stream, esfuerzo: false });
  }

  if (respuesta.ok) soporteEsfuerzo.set(config.modelo, true);
  return respuesta;
}

async function leerError(respuesta: Response): Promise<never> {
  const cuerpo = (await respuesta.json().catch(() => null)) as CuerpoChat | null;
  const detalle = cuerpo?.error?.message ?? `HTTP ${respuesta.status}`;
  throw new Error(mensajeDeError(respuesta.status, detalle));
}

async function generarStreaming(
  alTrozo: AlTrozo,
  respuesta: Response,
): Promise<string> {
  const lector = respuesta.body?.getReader();
  if (!lector) throw new Error('El proveedor no devolvió un stream.');

  const decodificador = new TextDecoder();
  let buffer = '';
  let acumulado = '';
  let terminado = false;

  while (!terminado) {
    const { value, done } = await lector.read();
    if (done) break;

    buffer += decodificador.decode(value, { stream: true });

    let salto = buffer.indexOf('\n');
    while (salto !== -1) {
      const linea = buffer.slice(0, salto).replace(/\r$/, '').trim();
      buffer = buffer.slice(salto + 1);

      if (linea.startsWith('data:')) {
        const dato = linea.slice(5).trim();

        if (dato === '[DONE]') {
          terminado = true;
          break;
        }

        if (dato) {
          let evento: EventoStream | null = null;
          try {
            evento = JSON.parse(dato) as EventoStream;
          } catch {
            // Línea incompleta: se descarta y se sigue con el resto del stream.
          }

          if (evento?.error?.message) throw new Error(evento.error.message);

          const trozo = trozoDeContenido(evento?.choices?.[0]?.delta?.content);
          if (trozo) {
            acumulado += trozo;
            alTrozo(acumulado);
          }
        }
      }

      salto = buffer.indexOf('\n');
    }
  }

  if (!acumulado.trim()) {
    throw new Error('El modelo devolvió una respuesta vacía.');
  }

  return acumulado;
}

export function crearProveedorOpenCodeGo(config: ConfigOpenCodeGo): LLMProvider {
  return {
    nombre: `opencode-go:${config.modelo}`,

    async generar(peticion: PeticionLLM): Promise<string> {
      const respuesta = await obtenerRespuesta(config, peticion, false);
      if (!respuesta.ok) await leerError(respuesta);

      const cuerpo = (await respuesta.json().catch(() => null)) as CuerpoChat | null;
      const texto = textoFinal(cuerpo?.choices?.[0]?.message?.content);

      if (!texto) throw new Error('El modelo devolvió una respuesta vacía.');
      return texto;
    },

    async generarConStreaming(peticion: PeticionLLM, alTrozo: AlTrozo): Promise<string> {
      const respuesta = await obtenerRespuesta(config, peticion, true);
      if (!respuesta.ok) await leerError(respuesta);

      return generarStreaming(alTrozo, respuesta);
    },
  };
}

type CuerpoModelos = {
  data?: { id?: string; type?: string; object?: string }[];
  error?: { message?: string };
};

/** Lista los modelos disponibles para el plan Go (para el selector de Ajustes). */
export async function listarModelosOpenCode(apiKey: string): Promise<string[]> {
  const respuesta = await fetch(`${BASE_URL}/v1/models`, {
    headers: { authorization: `Bearer ${apiKey}` },
  });

  const cuerpo = (await respuesta.json().catch(() => null)) as CuerpoModelos | null;

  if (!respuesta.ok) {
    const detalle = cuerpo?.error?.message ?? `HTTP ${respuesta.status}`;
    throw new Error(mensajeDeError(respuesta.status, detalle));
  }

  return (cuerpo?.data ?? [])
    .filter((modelo) => typeof modelo.id === 'string')
    .filter((modelo) => !modelo.type || modelo.type === 'chat')
    .map((modelo) => modelo.id as string)
    .sort((a, b) => a.localeCompare(b));
}
