import type { MensajeChat } from '@/lib/respondio';

/**
 * Marca cuándo se vio cada mensaje por primera vez.
 *
 * Es el respaldo para los 5 minutos del follow: la referencia principal es la
 * hora que muestra Respond.io (`enviadoEn`, en `leerMensajes`). Si el DOM no
 * trae hora, o la pestaña se recarga, el follow se puede demorar, pero nunca se
 * ofrece antes de tiempo.
 */
export function crearMarcadorDeMensajes(
  ahora: () => number = Date.now,
): (mensajes: MensajeChat[]) => MensajeChat[] {
  const vistos = new Map<string, number>();

  return (mensajes) => {
    const momento = ahora();
    const ids = new Set(mensajes.map((mensaje) => mensaje.id));

    // Los mensajes que salieron de la ventana leída ya no se necesitan.
    for (const id of vistos.keys()) {
      if (!ids.has(id)) vistos.delete(id);
    }

    return mensajes.map((mensaje) => {
      let recibidoEn = vistos.get(mensaje.id);
      if (recibidoEn === undefined) {
        recibidoEn = momento;
        vistos.set(mensaje.id, recibidoEn);
      }

      return { ...mensaje, recibidoEn };
    });
  };
}
