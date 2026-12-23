import type { Modalidad, Producto, Rama } from './chat';
import type { Deteccion, TipoDato } from './detecciones';
import type { DatosCapturados } from './types';

export type ClaveCapturada = keyof Pick<
  DatosCapturados,
  | 'curp'
  | 'nombreTitular'
  | 'nacionalidad'
  | 'fechaNacimiento'
  | 'planElegido'
  | 'correo'
  | 'dn'
  | 'dnContacto'
  | 'nip'
>;

/** Qué detecciones se pueden confirmar en `captured` (códigos SMS no). */
export const CLAVE_POR_TIPO: Partial<Record<TipoDato, ClaveCapturada>> = {
  curp: 'curp',
  nombre: 'nombreTitular',
  nacionalidad: 'nacionalidad',
  fechaNacimiento: 'fechaNacimiento',
  plan: 'planElegido',
  correo: 'correo',
  dn: 'dn',
  nip: 'nip',
  // Un código SMS de 4 dígitos con vigencia también se puede usar como NIP.
  codigo: 'nip',
};

export function claveDe(deteccion: Deteccion): ClaveCapturada | undefined {
  return CLAVE_POR_TIPO[deteccion.tipo];
}

/** Línea nueva no tiene NIP ni código SMS: la línea todavía no existe. */
export function esLineaNueva(
  producto: Producto | null,
  rama: Rama | null,
): boolean {
  return rama === 'linea_nueva' || producto === 'prepago_nueva_esim';
}

/**
 * El CP solo se pide cuando la entrega es con SIM física en CAC. En eSIM no se
 * pregunta (el CP de facturación se captura en su propio paso).
 */
export function pideCodigoPostal(
  _producto: Producto | null,
  modalidad: Modalidad | null,
): boolean {
  // Solo cuando la entrega ya es SIM física en CAC. En eSIM no se pide y en
  // Porta Prepago sin entrega confirmada tampoco (primero se intenta eSIM).
  return modalidad === 'cac';
}

function estaConfirmada(
  deteccion: Deteccion,
  capturados: DatosCapturados,
  producto: Producto | null,
  rama: Rama | null,
  modalidad: Modalidad | null,
): boolean {
  if (deteccion.tipo === 'dn') {
    return (
      capturados.dn === deteccion.valor ||
      capturados.dnContacto === deteccion.valor
    );
  }

  const clave = claveDe(deteccion);
  if (clave) return capturados[clave] === deteccion.valor;

  if (deteccion.tipo === 'prepago') {
    return producto === 'prepago_porta' || producto === 'prepago_nueva_esim';
  }
  if (deteccion.tipo === 'linea_nueva') return rama === 'linea_nueva';
  if (deteccion.tipo === 'esim') {
    return modalidad === 'esim' || producto === 'prepago_nueva_esim';
  }
  if (deteccion.tipo === 'cac') return modalidad === 'cac';

  return false;
}

/**
 * Detecciones que todavía necesitan confirmación o reemplazo. Las ya
 * confirmadas se ocultan para no ocupar espacio. La nacionalidad y la fecha de
 * nacimiento nunca se piden: se guardan solas para los avisos de extranjero y
 * de menor de edad.
 */
export function deteccionesVisibles(
  detecciones: Deteccion[],
  capturados: DatosCapturados,
  producto: Producto | null,
  rama: Rama | null,
  modalidad: Modalidad | null,
): Deteccion[] {
  // Un bloque de CURP nuevo reemplaza sus datos: solo el nombre se ofrece como
  // tarjeta aparte (nacionalidad y fecha se guardan sin preguntar).
  const nombresDelBloqueNuevo = new Set<string>();
  for (const deteccion of detecciones) {
    const bloque = deteccion.bloqueCurp;
    if (!bloque || deteccion.tipo !== 'curp') continue;
    if (!capturados.curp || capturados.curp === deteccion.valor) continue;

    nombresDelBloqueNuevo.add(`nombre:${bloque.nombreCompleto}`);
  }

  return detecciones.filter((deteccion) => {
    if (
      deteccion.tipo === 'nacionalidad' ||
      deteccion.tipo === 'fechaNacimiento'
    ) {
      return false;
    }
    if (deteccion.tipo === 'cp' && !pideCodigoPostal(producto, modalidad)) {
      return false;
    }
    if (
      (deteccion.tipo === 'nip' || deteccion.tipo === 'codigo') &&
      esLineaNueva(producto, rama)
    ) {
      return false;
    }
    if (estaConfirmada(deteccion, capturados, producto, rama, modalidad)) {
      return false;
    }
    if (
      deteccion.tipo !== 'curp' &&
      nombresDelBloqueNuevo.has(`${deteccion.tipo}:${deteccion.valor}`)
    ) {
      return false;
    }
    return true;
  });
}
