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
  /**
   * Mensaje real: los eventos y los comentarios no tienen `is-incoming`, y la
   * cita de una respuesta tampoco tiene `message-id`. Sin el `message-id` se
   * tomaba la cita y se invertía la dirección del mensaje.
   */
  burbuja: '[is-incoming][message-id]',
  /** Texto del mensaje (clase Tailwind con dos puntos, matcheada por token). */
  textoBurbuja: '[class~="dls:whitespace-pre-wrap"]',
  /** Editor Quill del cuadro de respuesta (no el de comentarios). */
  cuadroRedaccion: '[data-cw="div-message-composer"] .ql-editor[contenteditable="true"]',
  /** Botón de enviar: solo se usa para verificar que el editor aceptó el texto. */
  botonEnviar: '[data-pendo="messages-message-composer-send"]',
  /** Comentario interno dentro del hilo (burbuja amarilla, no es un mensaje). */
  comentario: '[data-pw="comment-bubble"]',
  /** Contenedor del texto del comentario (puede traer <br> en vez de \n). */
  textoComentario: '[class*="max-w-sm"]',
} as const;

/** Cuántos mensajes recientes se leen y se muestran. */
export const MAX_MENSAJES = 20;

/**
 * Selectores de la página de CACs de la tienda Movistar.
 * El input es Knockout y bloquea pegar/Delete: se escribe dígito por dígito.
 *
 * Ojo: el formulario del CP vive en `#camposmap`, pero el listado se pinta en
 * `#js_geo_option_cards`, que es su hermano (dentro de `.geo_cards__container`).
 */
export const SELECTORES_CAC = {
  campoCp: '#js_codigo_postal',
  botonBuscar: '#js_search_cacs_by_postal_code',
  botonBorrar: '#js_delete_postal_code',
  /** Formulario del CP; no contiene las tarjetas. */
  contenedor: '#camposmap',
  /** Contenedor de las tarjetas de CACs. */
  listado: '#js_geo_option_cards',
  tarjeta: '.geo-cac-elocker-option__container',
  nombre: '.geo-cac-elocker-option__place-title',
  direccion: '.geo-cac-elocker-option__place-address',
  radio: 'input.geo-cac-elocker-option__radio-input',
  /** Icono de advertencia del CP (se muestra si el CP no es válido). */
  iconoError: '#iconPostalCode',
} as const;
