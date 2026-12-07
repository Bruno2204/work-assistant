import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { escribirProductoCampo } from '@/content/campoProducto';
import { insertarTextoEnCompositor } from '@/content/insertar';
import { leerEstado } from '@/content/leerEstado';
import { crearMarcadorDeMensajes } from '@/content/seguimientoMensajes';
import { esMensajeBackground } from '@/lib/protocolo';
import type { EstadoRespondio } from '@/lib/respondio';

type ContextoContent = {
  readonly isValid: boolean;
  onInvalidated: (callback: () => void) => () => void;
};

/** Content script de Respond.io: lee el chat activo e inserta borradores. */
export default defineContentScript({
  matches: ['https://app.respond.io/*'],
  runAt: 'document_idle',
  main(ctx) {
    iniciar(ctx);
  },
});

function iniciar(ctx: ContextoContent) {
  let ultimoEnviado = '';
  let temporizador: number | undefined;
  let observador: MutationObserver | undefined;
  const marcarMensajes = crearMarcadorDeMensajes();

  /** Estado leído de la página, con la hora en que se vio cada mensaje. */
  function leerEstadoActual(): EstadoRespondio {
    const estado = leerEstado(document);
    return { ...estado, mensajes: marcarMensajes(estado.mensajes) };
  }

  function publicar(forzado = false) {
    // Tras recargar la extensión este contexto queda huérfano: se apaga solo.
    if (!ctx.isValid) return;

    const estado = leerEstadoActual();
    const serializado = JSON.stringify(estado);
    if (!forzado && serializado === ultimoEnviado) return;

    ultimoEnviado = serializado;

    try {
      void browser.runtime
        .sendMessage({ tipo: 'respondio:estado', estado })
        .catch(() => {
          // El service worker puede estar arrancando; el próximo cambio reintenta.
        });
    } catch {
      // "Extension context invalidated": la extensión se recargó.
    }
  }

  function programarPublicacion() {
    if (!ctx.isValid) return;
    window.clearTimeout(temporizador);
    temporizador = window.setTimeout(() => publicar(), 200);
  }

  // Respond.io es una SPA: cambios de chat, mensajes nuevos y estado del botón
  // de enviar se detectan observando el DOM.
  observador = new MutationObserver(programarPublicacion);
  observador.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['contactid', 'is-incoming', 'disabled', 'data-disabled'],
  });

  browser.runtime.onMessage.addListener((mensaje: unknown, _remitente, responder) => {
    if (!ctx.isValid || !esMensajeBackground(mensaje)) return;

    if (mensaje.tipo === 'content:pedirEstado') {
      const estado = leerEstadoActual();
      publicar(true);
      responder(estado);
      return;
    }

    if (mensaje.tipo === 'content:escribirProducto') {
      void escribirProductoCampo(document, mensaje.texto).then((resultado) => {
        if (!ctx.isValid) return;
        responder(resultado);
        publicar(true);
        window.setTimeout(() => publicar(true), 400);
      });
      return true;
    }

    void insertarTextoEnCompositor(document, mensaje.texto).then((resultado) => {
      if (!ctx.isValid) return;
      responder(resultado);
      publicar(true);
      // Quill/Vue actualizan el botón de enviar en el siguiente tick.
      window.setTimeout(() => publicar(true), 400);
    });
    return true;
  });

  ctx.onInvalidated(() => {
    observador?.disconnect();
    window.clearTimeout(temporizador);
  });

  publicar(true);
  // El hilo y el compositor pueden montarse después del document_idle.
  const publicacionInicial = window.setTimeout(() => publicar(true), 1500);
  ctx.onInvalidated(() => window.clearTimeout(publicacionInicial));
}
