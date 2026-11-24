import { PATRON_CURP } from './patrones';

export type CoincidenciaCurp = {
  valor: string;
  /** Índices en el texto original (fin exclusivo). */
  inicio: number;
  fin: number;
};

/**
 * Busca CURPs aunque vengan con espacios o guiones (SPEC §7: normalizar
 * mayúsculas y quitar espacios/guiones). Devuelve las posiciones originales
 * para poder enmascararlas sin tocar el resto del texto.
 */
export function buscarCurps(texto: string): CoincidenciaCurp[] {
  const compacto: string[] = [];
  const mapa: number[] = [];

  for (let indice = 0; indice < texto.length; indice += 1) {
    const caracter = texto[indice]!;
    if (/[\s-]/.test(caracter)) continue;
    compacto.push(caracter.toUpperCase());
    mapa.push(indice);
  }

  const cadena = compacto.join('');
  const expresion = new RegExp(PATRON_CURP, 'g');
  const resultados: CoincidenciaCurp[] = [];

  for (const coincidencia of cadena.matchAll(expresion)) {
    const desde = coincidencia.index;
    if (desde === undefined) continue;

    const inicio = mapa[desde];
    const ultimo = mapa[desde + coincidencia[0].length - 1];
    if (inicio === undefined || ultimo === undefined) continue;

    // Evita tomar una CURP pegada a otras letras o números en el original.
    const antes = texto[inicio - 1];
    const despues = texto[ultimo + 1];
    if (antes && /[A-Za-z0-9]/.test(antes)) continue;
    if (despues && /[A-Za-z0-9]/.test(despues)) continue;

    resultados.push({
      valor: coincidencia[0],
      inicio,
      fin: ultimo + 1,
    });
  }

  return resultados;
}

/** Reemplaza las CURP (aunque tengan separadores) por `[CURP]`. */
export function enmascararCurps(texto: string): string {
  const coincidencias = buscarCurps(texto);
  let resultado = texto;

  for (const coincidencia of [...coincidencias].reverse()) {
    resultado =
      resultado.slice(0, coincidencia.inicio) +
      '[CURP]' +
      resultado.slice(coincidencia.fin);
  }

  return resultado;
}
