/**
 * Bloque de "Datos CAC" para las plantillas internas: CAC, CP y FVC en tres
 * líneas.
 *
 * El agente pega el CAC como se lo comparte el cliente (nombre, dirección y,
 * si quiere, la fecha) y el panel arma:
 *
 *   CAC Hermosillo
 *   83170
 *   03/11/2026
 *
 * El CP son los últimos 4-5 dígitos de la línea de dirección. Si no escribe
 * fecha se usa la FVC de `fechaEntrega.ts` (día siguiente; +2 si hoy es sábado
 * o domingo) y se saltan los días sin FVC.
 */
import { siguienteDiaEntrega } from './fechaEntrega';

/** CP al final de la línea de dirección: 4 o 5 dígitos, sin dígito antes. */
const CP_AL_FINAL = /(?:^|\D)(\d{4,5})\s*$/;

/** Línea que solo trae una fecha: dd/mm, dd/mm/aa o dd/mm/aaaa (solo "/"). */
const LINEA_FECHA = /^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/;

/**
 * Días sin FVC (feriados y puentes) en YYYY-MM-DD y hora local. Es dato, no
 * lógica: para mover una fecha alcanza con editar esta lista.
 */
export const DIAS_SIN_FVC = new Set([
  '2026-11-16',
  '2026-11-17',
  '2026-11-18',
]);

export type OrigenFechaCac = 'input' | 'default';

export type BloqueCac = {
  /** Nombre del CAC tal cual la primera línea (con o sin el prefijo "CAC"). */
  cac: string;
  /** CP de la línea de dirección; '' si no se encontró. */
  cp: string;
  /** FVC en dd/mm/aaaa. */
  fecha: string;
  /** 'input' = la escribió el agente; 'default' = la calculó el panel. */
  origenFecha: OrigenFechaCac;
  /** Problemas para mostrar junto al resultado. */
  avisos: string[];
};

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

/** Líneas con contenido, ya recortadas. */
export function lineasConContenido(texto: string): string[] {
  return String(texto ?? '')
    .split('\n')
    .map((linea) => linea.trim())
    .filter(Boolean);
}

/**
 * Clave YYYY-MM-DD en hora local. No usar `toISOString()`: pasa a UTC y de
 * noche corre la fecha un día.
 */
export function claveDia(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

/** Fecha en dd/mm/aaaa con ceros a la izquierda. */
export function formatearFechaCac(fecha: Date): string {
  return `${dosDigitos(fecha.getDate())}/${dosDigitos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
}

/**
 * Interpreta dd/mm/aaaa, dd/mm/aa o dd/mm (año actual si falta). Devuelve null
 * si la fecha no existe (31/02) o no se puede interpretar ("03/26").
 */
export function parsearFechaCac(
  texto: string,
  ahora: Date = new Date(),
): Date | null {
  const partes = String(texto ?? '')
    .trim()
    .split('/')
    .map((parte) => parte.trim());

  if (partes.length < 2 || partes.length > 3) return null;

  const dia = Number(partes[0]);
  const mes = Number(partes[1]);
  let anio: number;

  if (partes.length === 3) {
    const anioTexto = partes[2] ?? '';
    // Un año de 3 dígitos ("026") no es una fecha válida.
    if (!/^\d{1,4}$/.test(anioTexto) || anioTexto.length === 3) return null;
    anio = Number(anioTexto);
    if (anioTexto.length <= 2) anio += 2000;
  } else {
    // Sin año: el actual. Si el 2º número no puede ser mes ("03/26"), no es fecha.
    if (mes > 12) return null;
    anio = ahora.getFullYear();
  }

  if (
    !Number.isInteger(dia) ||
    !Number.isInteger(mes) ||
    !Number.isInteger(anio)
  ) {
    return null;
  }
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;

  const fecha = new Date(anio, mes - 1, dia);
  // Rechaza fechas que no existen (31/02 se convertiría en 03/03).
  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() !== mes - 1 ||
    fecha.getDate() !== dia
  ) {
    return null;
  }

  return fecha;
}

/**
 * FVC cuando el agente no escribe fecha: la regla de entrega (día siguiente y
 * +2 si hoy es sábado o domingo) y, si cae en un día sin FVC, se corre al
 * siguiente día hábil.
 */
export function fechaFvc(ahora: Date = new Date()): Date {
  const fecha = new Date(siguienteDiaEntrega(ahora).fecha);

  let vueltas = 0;
  while (DIAS_SIN_FVC.has(claveDia(fecha)) && vueltas < 31) {
    vueltas += 1;
    fecha.setDate(fecha.getDate() + 1);
    // Sábado → lunes, domingo → martes.
    if (fecha.getDay() === 0 || fecha.getDay() === 6) {
      fecha.setDate(fecha.getDate() + 2);
    }
  }

  return fecha;
}

/**
 * Descompone el texto pegado:
 *
 *   CAC Hermosillo                                  ← 1ª línea: el CAC
 *   Calle: Blvd. Solidaridad …, Cp: 83170           ← línea con el CP
 *   03/11/2026                                      ← fecha (opcional)
 *
 * No se parsea la dirección: solo se buscan los 4-5 dígitos del final. La
 * primera línea nunca se escanea buscando CP ni fecha.
 */
export function parsearBloqueCac(
  texto: string,
  ahora: Date = new Date(),
): BloqueCac {
  const lineas = lineasConContenido(texto);
  if (lineas.length === 0) {
    return { cac: '', cp: '', fecha: '', origenFecha: 'default', avisos: [] };
  }

  const cac = lineas[0] ?? '';
  const avisos: string[] = [];

  // La fecha tiene que estar sola en su línea (no cuentan "-" ni ".").
  let indiceFecha = -1;
  for (let i = 1; i < lineas.length; i += 1) {
    if (LINEA_FECHA.test(lineas[i] ?? '')) {
      indiceFecha = i;
      break;
    }
  }

  // La dirección es la primera línea que no es la fecha y termina en CP.
  let cp = '';
  let hayDireccion = false;
  for (let i = 1; i < lineas.length; i += 1) {
    if (i === indiceFecha) continue;

    const encontrado = CP_AL_FINAL.exec(lineas[i] ?? '');
    if (encontrado) {
      cp = encontrado[1] ?? '';
      hayDireccion = true;
      break;
    }
  }

  if (!hayDireccion) {
    avisos.push('No se encontró el código postal en la dirección.');
  }

  let fecha = '';
  let origenFecha: OrigenFechaCac = 'default';

  if (indiceFecha >= 0) {
    const linea = lineas[indiceFecha] ?? '';
    const escrita = parsearFechaCac(linea, ahora);

    if (escrita) {
      fecha = formatearFechaCac(escrita);
      origenFecha = 'input';
    } else {
      avisos.push(`Fecha inválida: "${linea}". Se usa la fecha por defecto.`);
    }
  }

  if (!fecha) fecha = formatearFechaCac(fechaFvc(ahora));

  return { cac, cp, fecha, origenFecha, avisos };
}

/** Bloque listo para pegar: CAC, CP y FVC en tres líneas, sin etiquetas. */
export function formatearBloqueCac(bloque: BloqueCac): string {
  return [bloque.cac, bloque.cp, bloque.fecha].join('\n');
}
