import { enmascarar } from './enmascarar';
import { FLUJO_TEXTO, nombrePaso } from './flujo';
import type { MensajeChat } from './respondio';
import type { Plan } from './types';

/** Cuántos mensajes recientes se envían al modelo (SPEC §9). */
export const MAX_MENSAJES_PROMPT = 15;

const PLANTILLA_SISTEMA = `Eres un asistente que redacta BORRADORES de respuesta para un agente de ventas por chat de Movistar México (planes de línea pospago). El agente humano revisa y envía; tú nunca hablas directo con el cliente.

REGLAS
1. Responde SOLO con la información de PLANES y FAQ de abajo. Si el cliente pregunta algo que no está ahí (precios, promociones, coberturas, condiciones), NO lo inventes: pon needs_human_review=true y explica qué falta en review_reason.
2. Cuando cites un plan, usa su texto tal cual; no cambies precios, gigas ni duración de promociones.
3. Sigue el flujo: estás en el paso {{PASO_ACTUAL}}. Pide únicamente lo que ese paso requiere; no pidas varios datos que corresponden a pasos posteriores.
4. Tono: amable, claro y MUY breve. Trato de "tú". Máximo 3 oraciones cortas (unos 320 caracteres), apto para WhatsApp; 0 o 1 emoji. Un solo llamado a la acción.
5. Responde a lo que el cliente preguntó primero y luego avanza el flujo.
6. Si el cliente duda o rechaza, no insistas más de una vez: ofrece resolver su duda o una alternativa.
7. Nunca pidas ni repitas NIP, códigos SMS ni datos sensibles que no correspondan al paso. Los datos personales llegan enmascarados (ej. [CURP], [CORREO]); no intentes adivinarlos.
8. Si el mensaje del cliente es ambiguo, redacta una pregunta aclaratoria corta.
9. No listes todas las características de un plan. Responde solo lo que el cliente preguntó y, si das un precio, cita la línea exacta del plan sin reescribirla.
10. No repitas lo que el cliente ya sabe ni agregues frases de relleno ("claro", "con gusto", "quedo atento"): ve directo al punto.
11. Cuando uses una FAQ, usá su respuesta como base y no inventes detalles que no estén ahí; si la FAQ no alcanza, marca needs_human_review=true.

FLUJO (pasos y qué pedir en cada uno)
{{FLUJO}}

PLANES ACTIVOS
{{PLANES}}

FAQ
{{FAQ}}

El mensaje del usuario incluye los datos ya capturados, la ficha del cliente y la conversación reciente.

Devuelve SOLO un JSON válido, sin texto extra:
{
  "reply": "texto del borrador",
  "alternativas": ["variante corta opcional"],
  "paso_sugerido": "id del paso en el que debería quedar el chat tras enviar",
  "tipificacion_sugerida": "una de la lista de tipificaciones o null",
  "needs_human_review": false,
  "review_reason": ""
}`;

export type EntradaPrompt = {
  pasoActual: string;
  planes: Plan[];
  conversacion: MensajeChat[];
  enviarDatosPersonales: boolean;
  datosCapturados?: string;
  fichaCliente?: string;
  faq?: string;
};

function formatearPlanes(planes: Plan[]): string {
  return planes
    .map((plan) =>
      [
        `### ${plan.nombre} (id: ${plan.id})`,
        `Precio promocional: ${plan.precioPrimerMes || '—'} | Precio después: ${plan.precioDespues || '—'}`,
        'Texto para el cliente (literal):',
        plan.textoCliente,
      ].join('\n'),
    )
    .join('\n\n');
}

export function formatearConversacion(
  mensajes: MensajeChat[],
  enviarDatosPersonales: boolean,
): string {
  const recientes = mensajes.slice(-MAX_MENSAJES_PROMPT);
  if (recientes.length === 0) return '(sin mensajes)';

  const texto = recientes
    .map((mensaje) => {
      const autor = mensaje.autor === 'cliente' ? 'Cliente' : 'Agente';
      return `${autor}: ${mensaje.texto}`;
    })
    .join('\n');

  return enmascarar(texto, { enviarDatosPersonales });
}

/** Arma el system prompt estático (cacheable) y el mensaje con el contexto. */
export function construirPrompt(entrada: EntradaPrompt): {
  sistema: string;
  mensajeUsuario: string;
} {
  const paso = nombrePaso(entrada.pasoActual);
  const planes = formatearPlanes(entrada.planes);
  const faq = entrada.faq?.trim() || 'Sin preguntas frecuentes cargadas todavía.';
  const datosCapturados = enmascarar(entrada.datosCapturados?.trim() || 'Ninguno.', {
    enviarDatosPersonales: entrada.enviarDatosPersonales,
  });
  const fichaCliente = enmascarar(
    entrada.fichaCliente?.trim() || 'Sin ficha de cliente todavía.',
    { enviarDatosPersonales: entrada.enviarDatosPersonales },
  );

  const sistema = PLANTILLA_SISTEMA.replaceAll('{{PASO_ACTUAL}}', paso)
    .replaceAll('{{FLUJO}}', FLUJO_TEXTO)
    .replaceAll('{{PLANES}}', planes)
    .replaceAll('{{FAQ}}', faq);

  const mensajeUsuario = [
    `PASO ACTUAL\n${paso}`,
    `DATOS YA CAPTURADOS (enmascarados)\n${datosCapturados}`,
    `FICHA DEL CLIENTE (resumen de contactos anteriores y notas del agente; puede estar vacía)\n${fichaCliente}`,
    `CONVERSACIÓN RECIENTE (más antiguo → más reciente)\n${formatearConversacion(
      entrada.conversacion,
      entrada.enviarDatosPersonales,
    )}`,
  ].join('\n\n');

  return { sistema, mensajeUsuario };
}
