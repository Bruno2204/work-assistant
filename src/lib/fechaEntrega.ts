/**
 * Fecha de entrega de la SIM (docs/flujo-venta.md §8).
 *
 * Regla: la entrega es para el día siguiente. Si HOY es sábado o domingo,
 * se corre dos días (sábado → lunes, domingo → martes).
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

  const texto = formatearFechaEntrega(fecha);
  const esManana = offset === 1;

  return {
    fecha,
    texto,
    cuandoEntrega: esManana ? `mañana ${texto}` : `el día ${texto}`,
    esManana,
  };
}
