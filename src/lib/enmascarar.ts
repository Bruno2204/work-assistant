/**
 * Enmascarado mínimo antes de enviar texto al LLM (SPEC §10).
 *
 * - NIP y códigos SMS se reemplazan SIEMPRE por marcadores (el valor no sale).
 * - CURP, correo y DN se enmascaran salvo que el ajuste "Enviar datos
 *   personales al modelo" esté activo.
 */

import { enmascararCurps } from './curp';
import { PATRON_CORREO, PATRON_DN } from './patrones';

const RE_NIP_ETIQUETADO = /\bnip\s*:?\s*\d{4,8}\b/gi;
const RE_CODIGO_VERIFICACION =
  /\bc[oó]digo\s+de\s+verificaci[oó]n\s*:?\s*\d{4,8}\b/gi;
/** "6904 con vigencia 28/11/26" → "[CÓDIGO] con vigencia 28/11/26". */
const RE_CODIGO_CON_VIGENCIA = /\b\d{4}(?=\s*(?:con\s+)?vigencia\b)/gi;

export type OpcionesEnmascarado = {
  /** Si es true, CURP/correo/DN se dejan tal cual (NIP y códigos nunca). */
  enviarDatosPersonales?: boolean;
};

export function enmascarar(texto: string, opciones: OpcionesEnmascarado = {}): string {
  let resultado = texto
    .replace(RE_NIP_ETIQUETADO, '[NIP]')
    .replace(RE_CODIGO_VERIFICACION, '[NIP]')
    .replace(RE_CODIGO_CON_VIGENCIA, '[CÓDIGO]');

  if (!opciones.enviarDatosPersonales) {
    resultado = enmascararCurps(resultado)
      .replace(new RegExp(`\\b${PATRON_CORREO}\\b`, 'gi'), '[CORREO]')
      .replace(new RegExp(PATRON_DN, 'g'), '[DN]');
  }

  return resultado;
}
