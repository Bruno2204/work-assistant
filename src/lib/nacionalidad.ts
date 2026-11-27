/** Nacionalidad del bloque de CURP. */

function normalizar(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function esNacionalidadMexicana(valor: string): boolean {
  return normalizar(valor).startsWith('MEXIC');
}

/** true solo si hay una nacionalidad y no es mexicana. */
export function esExtranjero(valor: string | undefined | null): boolean {
  if (!valor || !valor.trim()) return false;
  return !esNacionalidadMexicana(valor);
}
