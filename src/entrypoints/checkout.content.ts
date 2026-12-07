import { defineContentScript } from 'wxt/utils/define-content-script';
import { montarBotonCheckout } from '@/content/checkout';

/**
 * Content script del checkout de datos personales de la tienda Movistar.
 *
 * Solo se inyecta en `/flujo-ventas/plan-sin-equipo/checkout/`, así que el
 * botón "Rellenar datos" no aparece en el resto de la tienda. El botón completa
 * el formulario con datos de prueba aleatorios.
 */
export default defineContentScript({
  matches: [
    'https://tienda.movistar.com.mx/flujo-ventas/plan-sin-equipo/checkout',
    'https://tienda.movistar.com.mx/flujo-ventas/plan-sin-equipo/checkout/*',
  ],
  runAt: 'document_idle',
  main(ctx) {
    const desmontar = montarBotonCheckout(document);
    ctx.onInvalidated(desmontar);
  },
});
