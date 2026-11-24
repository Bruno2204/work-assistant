import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { rellenarCurp } from '@/content/gobmx';
import { esMensajeGobmx } from '@/lib/protocolo';

/** Content script de gob.mx: rellena el CURP y presiona Buscar. */
export default defineContentScript({
  matches: ['https://www.gob.mx/curp*'],
  runAt: 'document_idle',
  main(ctx) {
    browser.runtime.onMessage.addListener((mensaje: unknown, _remitente, responder) => {
      if (!ctx.isValid || !esMensajeGobmx(mensaje)) return;

      void rellenarCurp(document, mensaje.curp, mensaje.presionarBuscar).then((resultado) => {
        if (!ctx.isValid) return;
        try {
          responder(resultado);
        } catch {
          // "Extension context invalidated": la extensión se recargó.
        }
      });
      return true;
    });
  },
});
