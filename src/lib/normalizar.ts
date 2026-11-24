/**
 * Normalización de texto para los detectores de datos (SPEC §7).
 *
 * Regla general del documento: mayúsculas y sin espacios ni guiones.
 * Estos helpers son puros para poder probarlos sin el navegador.
 */

/**
 * Deja el texto en mayúsculas y quita espacios y guiones.
 * Se usa, por ejemplo, para comparar una CURP aunque venga con separadores.
 */
export function normalizarParaCurp(texto: string): string {
  return texto.toUpperCase().replace(/[\s-]/g, '');
}

/** Quita todo lo que no sea dígito. Se usa para DN, CP, NIP y códigos SMS. */
export function soloDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}
