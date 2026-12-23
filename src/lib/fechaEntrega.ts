/**
 * Fecha de entrega de la SIM (docs/flujo-venta.md §8).
 *
 * Regla: la entrega es para el día siguiente. Si HOY es sábado o domingo,
 * se corre dos días (sábado → lunes, domingo → martes). Si la fecha cae en
 * un día sin FVC (feriado o puente), se corre al siguiente día con entrega.
 */

const DIAS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
] as const;

/**
 * Días sin FVC (feriados y puentes) en YYYY-MM-DD y hora local. Es dato, no
 * lógica: para mover una fecha alcanza con editar esta lista.
 */
export const DIAS_SIN_FVC = new Set([
  '2026-11-16',
  '2026-11-17',
  '2026-11-18',
  '2026-12-25',
]);

export type EntregaSim = {
  fecha: Date;
  /** Ej. "lunes 30/11/2026". */
  texto: string;
  /** Ej. "mañana lunes 30/11/2026" o "el día lunes 30/11/2026". */
  cuandoEntrega: string;
  /** true solo si la entrega es al día siguiente. */
  esManana: boolean;
};

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

/** Fecha local a medianoche, para comparar solo días. */
function soloDia(fecha: Date): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

/**
 * Clave YYYY-MM-DD en hora local. No usar `toISOString()`: pasa a UTC y de
 * noche corre la fecha un día.
 */
export function claveDia(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

export function formatearFechaEntrega(fecha: Date): string {
  const dia = DIAS[fecha.getDay()];
  return `${dia} ${dosDigitos(fecha.getDate())}/${dosDigitos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
}

export function siguienteDiaEntrega(hoy: Date = new Date()): EntregaSim {
  const base = soloDia(hoy);
  const diaSemana = base.getDay();
  const offset = diaSemana === 6 || diaSemana === 0 ? 2 : 1;

  const fecha = new Date(base);
  fecha.setDate(base.getDate() + offset);

  // Días sin FVC: se corre al siguiente día con entrega. El sábado sí tiene
  // entrega (viernes → sábado); el domingo no.
  let vueltas = 0;
  while (DIAS_SIN_FVC.has(claveDia(fecha)) && vueltas < 31) {
    vueltas += 1;
    fecha.setDate(fecha.getDate() + 1);
    if (fecha.getDay() === 0) fecha.setDate(fecha.getDate() + 1);
  }

  const manana = new Date(base);
  manana.setDate(base.getDate() + 1);
  const esManana = claveDia(fecha) === claveDia(manana);

  const texto = formatearFechaEntrega(fecha);

  return {
    fecha,
    texto,
    cuandoEntrega: esManana ? `mañana ${texto}` : `el día ${texto}`,
    esManana,
  };
}
