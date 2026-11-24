import { soloDigitos } from './normalizar';
import type { DatosCapturados } from './types';

/** Mensajes fijos del flujo que se insertan sin enviar. */

export const MENSAJE_ESIM = `¿Te gustaría realizar el proceso en modalidad eSIM? Así podrás activar tu línea de forma digital y sin necesidad de acudir a una sucursal.

📱 Para verificar si tu equipo es compatible con nuestra eSIM, por favor sigue estos pasos:

1️⃣ Abre la aplicación de llamadas de tu teléfono.

2️⃣ Marca *#06# como si fueras a realizar una llamada.

3️⃣ Envíame una captura de pantalla de la información que aparezca para verificar la compatibilidad de tu equipo.`;

export const MENSAJE_DIRECCION_FACTURACION = `Ahora para continuar, nos podria brindar los siguientes datos en el siguiente orden:

➡️ CALLE:
➡️ NUMERO EXTERIOR:
➡️ NÚMERO INTERIOR:
➡️ CÓDIGO POSTAL:
➡️ COLONIA:`;

/** Normaliza un número (DN): dígitos, sin lada 52 si vino con ella. */
export function normalizarNumero(valor: string): string {
  const digitos = soloDigitos(valor);
  return digitos.length === 12 && digitos.startsWith('52') ? digitos.slice(2) : digitos;
}

export function normalizarNip(valor: string): string {
  return soloDigitos(valor).slice(0, 4);
}

export function formatearDatosLinea(
  datos: Pick<DatosCapturados, 'dn' | 'nip' | 'dnContacto' | 'correo'>,
): string {
  const lineas: string[] = [];

  if (datos.dn) lineas.push(`DN A PORTAR: ${datos.dn}`);
  if (datos.nip) lineas.push(`NIP: ${datos.nip}`);
  if (datos.dnContacto) lineas.push(`DN CONTACTO: ${datos.dnContacto}`);
  if (datos.correo) lineas.push(`CORREO: ${datos.correo}`);

  return lineas.join('\n');
}
