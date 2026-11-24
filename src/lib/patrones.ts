/** Patrones compartidos entre los detectores y el enmascarado. */

const ESTADOS_CURP =
  'AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|NE|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS';

/** CURP de 18 caracteres, sin los `\b` exteriores. */
export const PATRON_CURP = `[A-Z][AEIOUX][A-Z]{2}\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])[HMX](?:${ESTADOS_CURP})[B-DF-HJ-NP-TV-Z]{3}[A-Z\\d]\\d`;

export const PATRON_CORREO = '[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}';

/** 10 dígitos con espacios o guiones, con lada +52 opcional. */
export const PATRON_DN = '(?<!\\d)(?:\\+?52[\\s-]*)?(?:\\d[\\s-]*){9}\\d(?!\\d)';
