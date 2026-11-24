import type { EstadoRespondio, MensajeChat } from '@/lib/respondio';
import { MAX_MENSAJES, SELECTORES } from './selectores';

/** Texto visible de una burbuja, sin incluir la cita si es una respuesta. */
function textoDeBurbuja(burbuja: Element): string {
  const hijos = Array.from(burbuja.children);
  const directo = hijos.find((hijo) => hijo.matches(SELECTORES.textoBurbuja));
  const nodo = directo ?? burbuja.querySelector(SELECTORES.textoBurbuja);

  const texto = (nodo?.textContent ?? '').replace(/\u00a0/g, ' ').trim();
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

/** Estado completo de la pestaña de Respond.io, para el panel. */
export function leerEstado(doc: Document): EstadoRespondio {
  const hilo = doc.querySelector(SELECTORES.hilo);
  const contenedorChat = doc.querySelector(SELECTORES.contenedorChat);
  const cuadro = doc.querySelector(SELECTORES.cuadroRedaccion);
  const boton = doc.querySelector(SELECTORES.botonEnviar);

  const contactId = idContacto(doc, hilo, contenedorChat);
  const mensajes = leerMensajes(hilo);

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
    selectores: {
      contacto: Boolean(contactId),
      mensajes: Boolean(hilo),
      cuadroRedaccion: Boolean(cuadro),
      botonEnviar: Boolean(boton),
    },
    problemas,
  };
}
