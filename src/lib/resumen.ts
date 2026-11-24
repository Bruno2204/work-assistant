import { enmascarar } from './enmascarar';
import { nombrePaso } from './flujo';
import { formatearConversacion } from './prompt';
import type { MensajeChat } from './respondio';

export const MAX_PALABRAS_RESUMEN = 120;

const SISTEMA = `Eres un asistente que mantiene la ficha de un cliente para un agente de ventas de Movistar México (planes de línea pospago).

Escribí un resumen breve para que el agente recuerde el contexto en el próximo contacto.

REGLAS
1. Máximo 120 palabras, en español, texto plano (sin títulos, listas ni markdown).
2. Incluí: qué busca, plan de interés, objeciones, qué se le ofreció y qué falta.
3. No incluyas nombres, CURP, correos, teléfonos, NIP, códigos, direcciones ni otros datos personales. Si hace falta mencionarlos, usá marcadores como [CURP] o [CORREO].
4. No inventes información que no esté en la conversación o en el resumen anterior.
5. No repitas el resumen anterior tal cual: actualizalo con lo nuevo.

Devuelve solo el texto del resumen.`;

export type EntradaResumen = {
  resumenAnterior: string;
  mensajes: MensajeChat[];
  pasoActual?: string;
};

export function construirPromptResumen(entrada: EntradaResumen): {
  sistema: string;
  mensajeUsuario: string;
} {
  const anterior = enmascarar(
    entrada.resumenAnterior.trim() || 'Sin resumen previo.',
    { enviarDatosPersonales: false },
  );
  const paso = entrada.pasoActual ? nombrePaso(entrada.pasoActual) : 'Sin definir';

  const mensajeUsuario = [
    `RESUMEN ANTERIOR\n${anterior}`,
    `PASO ACTUAL\n${paso}`,
    `CONVERSACIÓN RECIENTE (más antiguo → más reciente)\n${formatearConversacion(
      entrada.mensajes,
      false,
    )}`,
  ].join('\n\n');

  return { sistema: SISTEMA, mensajeUsuario };
}

/** Recorta a las primeras `maximo` palabras como red de seguridad. */
export function limitarResumen(texto: string, maximo = MAX_PALABRAS_RESUMEN): string {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  return palabras.slice(0, maximo).join(' ');
}
