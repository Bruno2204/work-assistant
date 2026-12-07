import type { EstadoRespondio, MensajeChat } from '@/lib/respondio';
import { leerProductoCampo } from './campoProducto';
import { MAX_MENSAJES, SELECTORES } from './selectores';

const CORREO_SUELTO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Respond.io recorta los correos largos en el texto visible del enlace
 * ("yesenia.ramos292302@gma…"), pero el `mailto:` del `href` (y del `title`)
 * guarda la dirección completa. Se cambia el enlace por el correo entero para
 * que los detectores lo vean tal cual y no se tenga que copiar a mano.
 */
function expandirCorreosDeEnlaces(elemento: Element): void {
  for (const enlace of Array.from(elemento.querySelectorAll('a'))) {
    const destino = (
      enlace.getAttribute('href') ??
      enlace.getAttribute('title') ??
      ''
    ).trim();
    const coincidencia = /^mailto:([^?\s]+)/i.exec(destino);
    if (!coincidencia) continue;

    let correo = coincidencia[1]!;
    try {
      correo = decodeURIComponent(correo);
    } catch {
      // Si el mailto trae un escape inválido, se deja tal cual.
    }

    if (!CORREO_SUELTO.test(correo)) continue;
    enlace.replaceWith(correo);
  }
}

/** Texto visible de un elemento, con los correos completos. */
function textoPlano(elemento: Element): string {
  const clon = elemento.cloneNode(true) as Element;
  expandirCorreosDeEnlaces(clon);
  return (clon.textContent ?? '').replace(/\u00a0/g, ' ').trim();
}

/** Nodo con el texto principal de la burbuja (no la cita de una respuesta). */
function nodoTextoDeBurbuja(burbuja: Element): Element | null {
  const hijos = Array.from(burbuja.children);
  return (
    hijos.find((hijo) => hijo.matches(SELECTORES.textoBurbuja)) ??
    burbuja.querySelector(SELECTORES.textoBurbuja)
  );
}

/** Texto visible de una burbuja, sin incluir la cita si es una respuesta. */
function textoDeBurbuja(burbuja: Element): string {
  const nodo = nodoTextoDeBurbuja(burbuja);
  const texto = nodo ? textoPlano(nodo) : '';
  if (texto) return texto;

  // Mensajes sin texto (imagen, audio, video…): se marcan para no perderlos.
  return burbuja.querySelector('img, video, audio') ? '(adjunto)' : '';
}

/**
 * Respond.io muestra la hora del mensaje con hora y minutos, sin segundos:
 * "10:45", "10:45 p. m.", o en el `datetime`/`title` del elemento. Se usa esa
 * hora como referencia para los 5 minutos del follow.
 */
const PATRON_HORA =
  /(?:^|\D)(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?(?:\s*hs\.?)?(?:\D|$)/i;

/** Convierte "10:45 p. m." a la hora local de hoy (o de ayer si aún no pasó). */
function resolverHora(
  horas: number,
  minutos: number,
  sufijo: string | undefined,
  ahora: number,
): number | undefined {
  if (horas > 23 || minutos > 59) return undefined;

  const esPm = sufijo?.toLowerCase() === 'p';
  const esAm = sufijo?.toLowerCase() === 'a';
  if (esPm && horas < 12) horas += 12;
  if (esAm && horas === 12) horas = 0;

  const base = new Date(ahora);
  const fecha = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    horas,
    minutos,
    0,
    0,
  );

  // Si la hora todavía no llegó, el mensaje es de ayer o de la madrugada.
  if (fecha.getTime() > ahora + 60_000) fecha.setDate(fecha.getDate() - 1);
  return fecha.getTime();
}

function horaDeTexto(
  texto: string,
  ahora: number,
  maximo = 40,
): number | undefined {
  const limpio = texto.replace(/\u00a0/g, ' ').trim();
  // Un mensaje puede mencionar una hora ("te espero a las 10:45"); solo se
  // aceptan textos cortos que sean la hora del mensaje, no el cuerpo entero.
  if (!limpio || limpio.length > maximo) return undefined;

  const coincidencia = PATRON_HORA.exec(limpio);
  if (!coincidencia) return undefined;

  return resolverHora(
    Number(coincidencia[1]),
    Number(coincidencia[2]),
    coincidencia[3],
    ahora,
  );
}

function horaDeAtributo(valor: string, ahora: number): number | undefined {
  // Solo se acepta un datetime con hora: una fecha sola daría medianoche y
  // haría creer que el mensaje es más viejo de lo que es.
  if (/\d{1,2}:\d{2}/.test(valor)) {
    const directo = Date.parse(valor);
    if (!Number.isNaN(directo)) return directo;
  }
  return horaDeTexto(valor, ahora);
}

/**
 * Hora visible o en atributos de la fila del mensaje. Se busca primero fuera
 * de la burbuja (donde suele ir la hora) y después dentro, para no confundir
 * una hora escrita en el texto del mensaje con la hora de envío.
 */
function leerHoraMensaje(
  item: Element,
  burbuja: Element,
  ahora: number,
): number | undefined {
  const nodoTexto = nodoTextoDeBurbuja(burbuja);

  for (const elemento of item.querySelectorAll('time[datetime], [datetime]')) {
    const valor = elemento.getAttribute('datetime')?.trim();
    if (!valor) continue;
    const hora = horaDeAtributo(valor, ahora);
    if (hora !== undefined) return hora;
  }

  for (const elemento of item.querySelectorAll('[title]')) {
    // El título de un enlace dentro del mensaje no es la hora del envío.
    if (nodoTexto && (elemento === nodoTexto || nodoTexto.contains(elemento))) {
      continue;
    }

    const valor = elemento.getAttribute('title')?.trim();
    if (!valor) continue;
    // Un tooltip suele traer la fecha completa: se permite un texto más largo.
    const hora = horaDeTexto(valor, ahora, 120);
    if (hora !== undefined) return hora;
  }

  const candidatos = Array.from(item.querySelectorAll('span, div, p, small'));

  for (const fuera of [true, false]) {
    for (const elemento of candidatos) {
      const dentro = burbuja.contains(elemento);
      if (fuera ? dentro : !dentro) continue;

      // El cuerpo del mensaje no cuenta como hora del envío.
      if (
        nodoTexto &&
        (elemento === nodoTexto ||
          nodoTexto.contains(elemento) ||
          elemento.contains(nodoTexto))
      ) {
        continue;
      }

      const hora = horaDeTexto(elemento.textContent ?? '', ahora);
      if (hora !== undefined) return hora;
    }
  }

  return undefined;
}

/**
 * Hora del último mensaje que muestra la lista de conversaciones. Solo vale
 * para el chat seleccionado: el ítem tiene que apuntar al mismo contacto.
 */
function horaConversacionSeleccionada(
  doc: Document,
  contactId: string,
  ahora: number,
): number | undefined {
  if (!contactId) return undefined;

  for (const item of doc.querySelectorAll(SELECTORES.conversacionSeleccionada)) {
    const id =
      item.getAttribute('data-id')?.trim() ||
      item.querySelector('[data-id]')?.getAttribute('data-id')?.trim();
    if (id && id !== contactId) continue;

    for (const texto of item.querySelectorAll(SELECTORES.textoItemConversacion)) {
      const hora = horaDeTexto(texto.textContent ?? '', ahora);
      if (hora !== undefined) return hora;
    }
  }

  return undefined;
}

function idContacto(
  doc: Document,
  hilo: Element | null,
  contenedorChat: Element | null,
): string {
  const desdeMensajes = hilo
    ?.querySelector('[contact-id]')
    ?.getAttribute('contact-id')
    ?.trim();
  if (desdeMensajes) return desdeMensajes;

  const desdeContenedor = contenedorChat?.getAttribute('contactid')?.trim();
  if (desdeContenedor) return desdeContenedor;

  return (
    doc.querySelector('[contact-id]')?.getAttribute('contact-id')?.trim() ?? ''
  );
}

function nombreContacto(doc: Document, hilo: Element | null): string {
  const conNombre = hilo
    ? Array.from(hilo.querySelectorAll('[contact-full-name]'))
    : [];

  for (const elemento of conNombre) {
    const nombre = elemento.getAttribute('contact-full-name')?.trim();
    if (nombre) return nombre;
  }

  return (
    doc.querySelector('.v-toolbar-title .text-truncate')?.textContent?.trim() ?? ''
  );
}

/**
 * Lee los mensajes reales del hilo, en orden cronológico.
 * Descarta los eventos de workflow y los duplicados.
 */
export function leerMensajes(
  hilo: Element | null,
  ahora: number = Date.now(),
): MensajeChat[] {
  if (!hilo) return [];

  const mensajes: MensajeChat[] = [];
  const vistos = new Set<string>();

  hilo.querySelectorAll(SELECTORES.itemMensaje).forEach((item, indice) => {
    const burbuja = item.querySelector(SELECTORES.burbuja);
    // Sin burbuja es un evento (workflow, lifecycle, asignación…).
    if (!burbuja) return;

    const id =
      burbuja.getAttribute('message-id')?.trim() ||
      item.getAttribute('data-id')?.trim() ||
      `sin-id-${indice}`;
    if (vistos.has(id)) return;

    const texto = textoDeBurbuja(burbuja);
    if (!texto) return;

    const entrante = burbuja.getAttribute('is-incoming') === 'true';
    const enviadoEn = leerHoraMensaje(item, burbuja, ahora);

    mensajes.push({
      id,
      direccion: entrante ? 'entrante' : 'saliente',
      autor: entrante ? 'cliente' : 'agente',
      texto,
      ...(enviadoEn !== undefined ? { enviadoEn } : {}),
    });
    vistos.add(id);
  });

  return mensajes.slice(-MAX_MENSAJES);
}

/** Texto de un elemento conservando los <br> como saltos de línea. */
function textoConSaltos(elemento: Element): string {
  const clon = elemento.cloneNode(true) as Element;
  expandirCorreosDeEnlaces(clon);
  for (const br of Array.from(clon.querySelectorAll('br'))) {
    br.replaceWith('\n');
  }

  return (clon.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .trim();
}

/** Comentarios internos del hilo, con el selector real de Respond.io. */
export function leerComentarios(hilo: Element | null): string[] {
  if (!hilo) return [];

  const comentarios: string[] = [];
  const vistos = new Set<string>();

  hilo.querySelectorAll(SELECTORES.comentario).forEach((burbuja) => {
    const nodo =
      burbuja.querySelector(SELECTORES.textoComentario) ?? burbuja;
    const texto = textoConSaltos(nodo);
    if (!texto || vistos.has(texto)) return;
    vistos.add(texto);
    comentarios.push(texto);
  });

  return comentarios;
}

/**
 * Respaldo por contenido: si no hay burbujas de comentario (por ejemplo, un
 * panel colapsado), busca bloques de CURP o plantillas con etiquetas.
 */
function leerComentariosPorContenido(doc: Document): string[] {
  const texto = doc.body?.innerText ?? doc.body?.textContent ?? '';
  const coincidencias = texto.matchAll(
    /CURP:\s*[A-Z0-9]{18}[\s\S]*?(?:Entidad de nacimiento|Nacionalidad):\s*[^\n]*/gi,
  );

  const bloques = Array.from(coincidencias)
    .map((coincidencia) => coincidencia[0].trim())
    .filter(Boolean);

  // Plantillas internas pegadas en comentarios (DN A PORTAR, NIP, CORREO…):
  // se juntan líneas consecutivas con etiqueta en mayúsculas y dos puntos.
  const lineas = texto.split(/\r?\n/);
  const runs: string[] = [];
  let actual: string[] = [];

  for (const linea of lineas) {
    if (/^\s*[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9 ()./]{2,}\s*:/.test(linea)) {
      actual.push(linea.trim());
    } else {
      if (actual.length >= 2) runs.push(actual.join('\n'));
      actual = [];
    }
  }
  if (actual.length >= 2) runs.push(actual.join('\n'));

  return [...new Set([...bloques, ...runs])];
}

/** Estado completo de la pestaña de Respond.io, para el panel. */
export function leerEstado(doc: Document, ahora: number = Date.now()): EstadoRespondio {
  const hilo = doc.querySelector(SELECTORES.hilo);
  const contenedorChat = doc.querySelector(SELECTORES.contenedorChat);
  const cuadro = doc.querySelector(SELECTORES.cuadroRedaccion);
  const boton = doc.querySelector(SELECTORES.botonEnviar);

  const contactId = idContacto(doc, hilo, contenedorChat);
  const mensajes = leerMensajes(hilo, ahora);

  // La lista de conversaciones muestra la hora del último mensaje del chat
  // seleccionado. Es la referencia más confiable para los 5 minutos del follow.
  const ultimo = mensajes[mensajes.length - 1];
  const horaLista = horaConversacionSeleccionada(doc, contactId, ahora);
  if (ultimo && horaLista !== undefined) {
    mensajes[mensajes.length - 1] = { ...ultimo, enviadoEn: horaLista };
  }

  const comentariosDelHilo = leerComentarios(hilo);
  const comentarios =
    comentariosDelHilo.length > 0
      ? comentariosDelHilo
      : leerComentariosPorContenido(doc);

  const problemas: string[] = [];
  if (!contactId) {
    problemas.push('No se detectó el chat activo (atributo contactid).');
  }
  if (contactId && !hilo) {
    problemas.push('No se encontró el hilo de mensajes en la página.');
  }
  if (!cuadro) {
    problemas.push('No se encontró el cuadro de redacción del mensaje.');
  }
  if (!boton) {
    problemas.push('No se encontró el botón de enviar (solo se usa para verificar).');
  }

  return {
    url: doc.location?.href ?? '',
    chat: contactId
      ? { contactId, nombre: nombreContacto(doc, hilo) || `Contacto ${contactId}` }
      : null,
    mensajes,
    comentarios,
    productoCampo: leerProductoCampo(doc),
    selectores: {
      contacto: Boolean(contactId),
      mensajes: Boolean(hilo),
      cuadroRedaccion: Boolean(cuadro),
      botonEnviar: Boolean(boton),
    },
    problemas,
  };
}
