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
  /**
   * Ítem de la lista de conversaciones. El chat actual es el `<a>` con
   * `selected="true"` y/o `aria-current="page"`; su `data-id` es el contacto.
   * El `data-pw="link-convo-item"` vive en el div interno, no en el `<a>`.
   */
  conversacionSeleccionada:
    'a.conversation-list--item[selected="true"], a.conversation-list--item[aria-current="page"]',
  /** Textos del ítem; la hora del último mensaje es un "HH:MM AM/PM" corto. */
  textoItemConversacion: '[data-ui-component="text"]',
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
 * Selectores de la consulta de CURP en gob.mx (Ember + tabla HTML).
 * El resultado se pinta en `section.results`; la primera tabla es
 * "Datos del solicitante" y la segunda "Datos del documento probatorio".
 */
export const SELECTORES_CURP = {
  campoCurp: '#curpinput',
  botonBuscar: '#searchButton',
  resultados: 'section.results',
  panelResultado: 'section.results .panel',
  tituloPanel: 'h4',
  filaTabla: 'table tr',
  /** Contenedores donde la página agrega los avisos de error. */
  contenedorError: '#errorLog, #errorLogResult',
  alertaError: '.alert-danger, .alert-warning',
  /** Modal de avisos de RENAPO (CURP no localizada, etc.). */
  modalAviso: '#modalMessage',
} as const;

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

/**
 * Selectores del paso "Datos personales" del checkout de la tienda Movistar
 * (`/flujo-ventas/plan-sin-equipo/checkout/`).
 *
 * El campo de la fecha es `readonly` y abre un calendario propio: la fecha se
 * elige con los `<select>` de año y mes y con los días que pinta la página
 * (`#days-container`), no escribiendo en el input. Ver `content/checkout.ts`.
 */
export const SELECTORES_CHECKOUT = {
  /** Contenedor del paso 1; se oculta al avanzar. */
  pasoDatos: '#userData',
  nombre: '#nombre',
  apellidoPaterno: '#apellido-paterno',
  apellidoMaterno: '#apellido-materno',
  correo: '#correo',
  telefono: '#telefono',
  fechaNacimiento: '#fecha-nacimiento',
  sexo: '#select-gender',
  estadoNacimiento: '#select-state',
  aceptaPrivacidad: '#acceptPrivacy',
  /** Calendario de escritorio (el mismo DOM se usa en mobile). */
  calendario: '#calendar-desktop',
  calendarioAnio: '#year-select',
  calendarioMes: '#month-select',
  calendarioDias: '#days-container',
  /** Días seleccionables: los que superan la edad mínima quedan `inactive`. */
  calendarioDia: '.day:not(.inactive)',
} as const;
