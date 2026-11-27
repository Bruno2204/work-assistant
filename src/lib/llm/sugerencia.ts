import { z } from 'zod';
import { TIPIFICACIONES } from '../tipificaciones';
import type { AlTrozo, LLMProvider } from './tipos';

/** Esquema de salida del modelo (SPEC §9). */
export const esquemaSugerencia = z.object({
  reply: z.string().trim().min(1),
  alternativas: z.array(z.string()).default([]),
  paso_sugerido: z.string().trim().min(1),
  tipificacion_sugerida: z.enum(TIPIFICACIONES).nullable().default(null),
  needs_human_review: z.boolean().default(false),
  review_reason: z.string().default(''),
});

export type SugerenciaLLM = z.infer<typeof esquemaSugerencia>;

export type ResultadoSugerencia =
  | { ok: true; sugerencia: SugerenciaLLM }
  | { ok: false; motivo: string };

const EMOJIS = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

/** Quita emojis decorativos del borrador; el agente puede agregarlos a mano. */
export function quitarEmojis(texto: string): string {
  return texto
    .replace(EMOJIS, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

function sinEmojis(sugerencia: SugerenciaLLM): SugerenciaLLM {
  const reply = quitarEmojis(sugerencia.reply);

  return {
    ...sugerencia,
    reply: reply || sugerencia.reply,
    alternativas: sugerencia.alternativas
      .map((alternativa) => quitarEmojis(alternativa))
      .filter(Boolean),
  };
}

function extraerJson(texto: string): string | null {
  const limpio = texto.trim();

  const bloque = limpio.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (bloque?.[1]) return bloque[1].trim();

  const inicio = limpio.indexOf('{');
  const fin = limpio.lastIndexOf('}');
  return inicio >= 0 && fin > inicio ? limpio.slice(inicio, fin + 1) : null;
}

/** Acepta JSON puro o en bloque markdown; descarta texto alrededor. */
export function parsearSugerencia(texto: string): SugerenciaLLM | null {
  const json = extraerJson(texto);
  if (!json) return null;

  try {
    const datos: unknown = JSON.parse(json);
    const resultado = esquemaSugerencia.safeParse(datos);
    return resultado.success ? resultado.data : null;
  } catch {
    return null;
  }
}

function mensajeDeError(error: unknown): string {
  if (error instanceof TypeError) {
    return 'No se pudo conectar con el proveedor de IA. Revisá la conexión a internet.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Error al consultar el modelo.';
}

/**
 * Pide la sugerencia y, si el JSON viene malformado, reintenta una sola vez
 * con una instrucción extra (SPEC §9).
 */
export async function pedirSugerencia(
  proveedor: LLMProvider,
  sistema: string,
  mensajeUsuario: string,
  alTrozo?: AlTrozo,
): Promise<ResultadoSugerencia> {
  let mensaje = mensajeUsuario;

  try {
    for (let intento = 1; intento <= 2; intento += 1) {
      if (alTrozo) alTrozo('');

      const peticion = { sistema, mensajeUsuario: mensaje };
      const texto =
        alTrozo && proveedor.generarConStreaming
          ? await proveedor.generarConStreaming(peticion, alTrozo)
          : await proveedor.generar(peticion);

      const sugerencia = parsearSugerencia(texto);
      if (sugerencia) return { ok: true, sugerencia: sinEmojis(sugerencia) };

      mensaje = `${mensajeUsuario}\n\nAVISO: la respuesta anterior no fue un JSON válido según el esquema pedido. Devolvé SOLO el objeto JSON, sin markdown ni texto adicional.`;
    }
  } catch (error) {
    return { ok: false, motivo: mensajeDeError(error) };
  }

  return {
    ok: false,
    motivo: 'El modelo devolvió una respuesta inválida dos veces. Probá de nuevo.',
  };
}
