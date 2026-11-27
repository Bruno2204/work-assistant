import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { rellenarCodigoPostal } from '@/content/cac';
import { esMensajeCac } from '@/lib/protocolo';

/** Content script de la tienda Movistar: rellena el CP y presiona Buscar CACs. */
export default defineContentScript({
  matches: ['https://tienda.movistar.com.mx/*'],
  runAt: 'document_idle',
  main(ctx) {
    browser.runtime.onMessage.addListener((mensaje: unknown, _remitente, responder) => {
      if (!ctx.isValid || !esMensajeCac(mensaje)) return;

      void rellenarCodigoPostal(document, mensaje.cp).then((resultado) => {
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
