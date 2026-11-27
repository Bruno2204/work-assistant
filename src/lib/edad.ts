/** Edad a partir de la fecha de nacimiento del bloque de CURP (dd/mm/aaaa). */

export function parsearFechaNacimiento(valor: string): Date | null {
  const coincidencia = valor.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!coincidencia) return null;

  const dia = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const anio = Number(coincidencia[3]);
  const fecha = new Date(anio, mes - 1, dia);

  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() !== mes - 1 ||
    fecha.getDate() !== dia
  ) {
    return null;
  }

  return fecha;
}

export function edadEnAnios(fechaNacimiento: Date, hoy: Date = new Date()): number {
  let edad = hoy.getFullYear() - fechaNacimiento.getFullYear();
  const diferenciaMes = hoy.getMonth() - fechaNacimiento.getMonth();

  if (
    diferenciaMes < 0 ||
    (diferenciaMes === 0 && hoy.getDate() < fechaNacimiento.getDate())
  ) {
    edad -= 1;
  }

  return edad;
}

export function edadDesdeTexto(valor: string, hoy: Date = new Date()): number | null {
  const fecha = parsearFechaNacimiento(valor);
  return fecha ? edadEnAnios(fecha, hoy) : null;
}

/** null si la fecha no es válida. */
export function esMenorDeEdad(
  valor: string,
  hoy: Date = new Date(),
): boolean | null {
  const edad = edadDesdeTexto(valor, hoy);
  return edad === null ? null : edad < 18;
}
