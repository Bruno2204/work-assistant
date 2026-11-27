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

/** Texto visible de una burbuja, sin incluir la cita si es una respuesta. */
function textoDeBurbuja(burbuja: Element): string {
  const hijos = Array.from(burbuja.children);
  const directo = hijos.find((hijo) => hijo.matches(SELECTORES.textoBurbuja));
  const nodo = directo ?? burbuja.querySelector(SELECTORES.textoBurbuja);

  const texto = nodo ? textoPlano(nodo) : '';
  if (texto) return texto;

  // Mensajes sin texto (imagen, audio, video…): se marcan para no perderlos.
  return burbuja.querySelector('img, video, audio') ? '(adjunto)' : '';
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
export function leerMensajes(hilo: Element | null): MensajeChat[] {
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
    mensajes.push({
      id,
      direccion: entrante ? 'entrante' : 'saliente',
      autor: entrante ? 'cliente' : 'agente',
      texto,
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
export function leerEstado(doc: Document): EstadoRespondio {
  const hilo = doc.querySelector(SELECTORES.hilo);
  const contenedorChat = doc.querySelector(SELECTORES.contenedorChat);
  const cuadro = doc.querySelector(SELECTORES.cuadroRedaccion);
  const boton = doc.querySelector(SELECTORES.botonEnviar);

  const contactId = idContacto(doc, hilo, contenedorChat);
  const mensajes = leerMensajes(hilo);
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
