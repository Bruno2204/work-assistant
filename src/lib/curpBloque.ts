import { buscarCurps } from './curp';

/**
 * Bloque de CURP que el agente pega en Respond.io (mensaje o comentario):
 *
 * CURP: AOGN990212MMCRRN08
 * Nombre(s): NANCY PAOLA
 * Primer apellido: ARROYO
 * Segundo apellido: GUERRERO
 * Sexo: MUJER
 * Fecha de nacimiento: 12/02/1999
 * Nacionalidad: MEXICO
 * Entidad de nacimiento: MEXICO
 */
export type DatosCurpBloque = {
  curp: string;
  nombres: string;
  primerApellido: string;
  segundoApellido: string;
  /** "NANCY PAOLA ARROYO GUERRERO". */
  nombreCompleto: string;
  sexo?: string;
  fechaNacimiento?: string;
  nacionalidad?: string;
  entidadNacimiento?: string;
};

type Campo =
  | 'curp'
  | 'nombres'
  | 'primerApellido'
  | 'segundoApellido'
  | 'sexo'
  | 'fechaNacimiento'
  | 'nacionalidad'
  | 'entidadNacimiento';

const CAMPOS: Record<string, Campo> = {
  curp: 'curp',
  nombre: 'nombres',
  nombres: 'nombres',
  'nombre(s)': 'nombres',
  'nombre (s)': 'nombres',
  'primer apellido': 'primerApellido',
  'segundo apellido': 'segundoApellido',
  sexo: 'sexo',
  'fecha de nacimiento': 'fechaNacimiento',
  nacionalidad: 'nacionalidad',
  'entidad de nacimiento': 'entidadNacimiento',
};

function normalizarEtiqueta(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/:$/, '')
    .trim();
}

function limpiar(valor: string): string {
  return valor.replace(/\s+/g, ' ').trim();
}

/**
 * Devuelve `null` si el texto no tiene el bloque completo (CURP + nombre).
 * No exige el resto de los campos: con CURP y nombre ya sirve para el cierre.
 */
export function parsearBloqueCurp(texto: string): DatosCurpBloque | null {
  const campos: Partial<Record<Campo, string>> = {};

  for (const linea of texto.split(/\r?\n/)) {
    const coincidencia = linea.match(/^\s*([^:]+):\s*(.*)$/);
    if (!coincidencia) continue;

    const clave = CAMPOS[normalizarEtiqueta(coincidencia[1]!)];
    if (!clave) continue;

    const valor = limpiar(coincidencia[2]!);
    if (valor) campos[clave] = valor;
  }

  const curp = (campos.curp ?? '').toUpperCase().replace(/[\s-]/g, '');
  const curpValida =
    curp.length === 18 ? buscarCurps(curp).some((item) => item.valor === curp) : false;
  if (!curpValida || !campos.nombres) return null;

  const nombreCompleto = [campos.nombres, campos.primerApellido, campos.segundoApellido]
    .filter((parte): parte is string => Boolean(parte))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  if (!nombreCompleto) return null;

  return {
    curp,
    nombres: campos.nombres ?? '',
    primerApellido: campos.primerApellido ?? '',
    segundoApellido: campos.segundoApellido ?? '',
    nombreCompleto,
    ...(campos.sexo ? { sexo: campos.sexo } : {}),
    ...(campos.fechaNacimiento ? { fechaNacimiento: campos.fechaNacimiento } : {}),
    ...(campos.nacionalidad ? { nacionalidad: campos.nacionalidad } : {}),
    ...(campos.entidadNacimiento
      ? { entidadNacimiento: campos.entidadNacimiento }
      : {}),
  };
}
