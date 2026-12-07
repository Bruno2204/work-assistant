import type { ChatState } from './chat';
import { soloDigitos } from './normalizar';
import type { DatosCapturados } from './types';

/** Los mensajes canónicos viven en `flujo.ts`; acá se reexportan por compatibilidad. */
export { MENSAJE_DIRECCION_FACTURACION, MENSAJE_ESIM } from './flujo';

/** Normaliza un número (DN): dígitos, sin lada 52 si vino con ella. */
export function normalizarNumero(valor: string): string {
  const digitos = soloDigitos(valor);
  return digitos.length === 12 && digitos.startsWith('52') ? digitos.slice(2) : digitos;
}

export function normalizarNip(valor: string): string {
  return soloDigitos(valor).slice(0, 4);
}

/** Solo los valores, en orden, sin etiquetas (para pegar en el sistema). */
export function formatearDatosLinea(
  datos: Pick<DatosCapturados, 'dn' | 'nip' | 'dnContacto' | 'correo'>,
): string {
  const lineas: string[] = [];

  if (datos.dn) lineas.push(datos.dn);
  if (datos.nip) lineas.push(datos.nip);
  if (datos.dnContacto) lineas.push(datos.dnContacto);
  if (datos.correo) lineas.push(datos.correo);

  return lineas.join('\n');
}

/**
 * Datos de línea que se copian según la rama: en línea nueva no hay DN a portar
 * ni NIP, así que solo se copian el DN de contacto y el correo si existen.
 */
export function datosLineaParaCopiar(estado: ChatState): string {
  const lineaNueva =
    estado.branch === 'linea_nueva' || estado.producto === 'prepago_nueva_esim';

  return formatearDatosLinea({
    dn: lineaNueva ? undefined : estado.captured.dn,
    nip: lineaNueva ? undefined : estado.captured.nip,
    dnContacto: estado.captured.dnContacto,
    correo: estado.captured.correo,
  });
}
