/** Tipificaciones exactas del SPEC §6. No agregar ni renombrar sin preguntar. */
export const TIPIFICACIONES = [
  'Lead Calificado',
  'Prospecto confirmación de plan',
  'Prospecto – validación línea activa',
  'Prospecto – NIP',
  'Prospecto – datos personales',
  'Prospecto – Validación eSIM',
  'Prospecto – datos facturación',
  'Prospecto – CAC',
  'Prospecto domicilio',
  'Prospecto caído equipo no apto',
  'Prospecto caído domicilio sin cobertura',
  'Venta',
] as const;

export type Tipificacion = (typeof TIPIFICACIONES)[number];

export function esTipificacion(valor: unknown): valor is Tipificacion {
  return (
    typeof valor === 'string' &&
    (TIPIFICACIONES as readonly string[]).includes(valor)
  );
}
