/**
 * Selectores del DOM de Respond.io.
 *
 * Único archivo donde viven los selectores (SPEC §4.3). Se descubrieron con el
 * HTML real del panel (M2). Si Respond.io cambia el DOM, se actualizan acá y el
 * panel avisa qué elemento no se encontró.
 */
export const SELECTORES = {
  /** Contenedor del chat activo; lleva el id del contacto en `contactid`. */
  contenedorChat: '[contactid]',
  /** Scroll con los mensajes. */
  hilo: '[data-pw="messages-thread-scroll"]',
  /** Cada fila del hilo (mensajes, eventos de workflow, etc.). */
  itemMensaje: '.message--item',
  /** Solo los mensajes reales: los eventos no tienen `is-incoming`. */
  burbuja: '[is-incoming]',
  /** Texto del mensaje (clase Tailwind con dos puntos, matcheada por token). */
  textoBurbuja: '[class~="dls:whitespace-pre-wrap"]',
  /** Editor Quill del cuadro de respuesta (no el de comentarios). */
  cuadroRedaccion: '[data-cw="div-message-composer"] .ql-editor[contenteditable="true"]',
  /** Botón de enviar: solo se usa para verificar que el editor aceptó el texto. */
  botonEnviar: '[data-pendo="messages-message-composer-send"]',
} as const;

/** Cuántos mensajes recientes se leen y se muestran. */
export const MAX_MENSAJES = 20;
