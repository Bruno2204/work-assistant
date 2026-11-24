const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** ISO → "23 nov 2026, 11:20". */
export function formatearFecha(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return FORMATO_FECHA.format(fecha);
}

/** Fecha para el nombre del archivo exportado: "2026-11-23". */
export function fechaParaArchivo(fecha: Date = new Date()): string {
  const dosDigitos = (valor: number) => String(valor).padStart(2, '0');
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}
