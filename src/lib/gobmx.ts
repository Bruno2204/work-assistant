/** Resultado de intentar rellenar la consulta de CURP en gob.mx. */
export type ResultadoCurp =
  | { ok: true; captcha: boolean; buscarPresionado: boolean }
  | { ok: false; motivo: string };

/** Resultado de recargar o abrir la página de CURP. */
export type ResultadoRecarga = { ok: true } | { ok: false; motivo: string };
