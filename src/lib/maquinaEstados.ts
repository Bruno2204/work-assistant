import type { ChatState, Rama } from './chat';
import { pasoPorId } from './flujo';
import type { Tipificacion } from './tipificaciones';

/** Máquina de estados del flujo de venta (SPEC §5). */

export type Transicion = {
  id: string;
  etiqueta: string;
  destino: string;
  /** Si la transición define la rama (portabilidad / línea nueva). */
  rama?: Rama;
};

/** Pasos de fase 1 que se omiten cuando el cliente es línea nueva. */
export const PASOS_OMITIDOS_LINEA_NUEVA = new Set([
  'p_dn',
  'p_linea_activa',
  'p_nip',
]);

export const TRANSICIONES: Record<string, Transicion[]> = {
  p_saludo: [
    { id: 'interesado', etiqueta: 'Cliente interesado', destino: 'p_confirmo_plan' },
  ],
  p_confirmo_plan: [
    {
      id: 'portabilidad',
      etiqueta: 'Sigue por portabilidad',
      destino: 'p_dn',
      rama: 'portabilidad',
    },
    {
      id: 'linea-nueva',
      etiqueta: 'Es línea nueva',
      destino: 's_datos_personales',
      rama: 'linea_nueva',
    },
  ],
  p_dn: [{ id: 'continuar', etiqueta: 'DN recibido', destino: 'p_linea_activa' }],
  p_linea_activa: [
    { id: 'activa', etiqueta: 'Línea activa', destino: 'p_nip' },
  ],
  p_nip: [{ id: 'nip', etiqueta: 'NIP recibido', destino: 's_datos_personales' }],
  s_saludo: [
    { id: 'continuar', etiqueta: 'Continuar', destino: 's_datos_personales' },
  ],
  s_datos_personales: [
    { id: 'datos-completos', etiqueta: 'Datos completos', destino: 's_valida_equipo' },
  ],
  s_valida_equipo: [
    {
      id: 'compatible',
      etiqueta: 'Equipo compatible con eSIM',
      destino: 'c_esim_mx',
    },
    {
      id: 'no-compatible',
      etiqueta: 'Equipo no compatible',
      destino: 'n_ofrece_cac',
    },
  ],
  c_esim_mx: [{ id: 'continuar', etiqueta: 'Cliente en México', destino: 'c_facturacion' }],
  c_facturacion: [
    { id: 'continuar', etiqueta: 'Datos de facturación listos', destino: 'c_titular_plan' },
  ],
  c_titular_plan: [
    { id: 'continuar', etiqueta: 'Titular y plan confirmados', destino: 'c_registro' },
  ],
  n_ofrece_cac: [
    { id: 'acepta', etiqueta: 'Acepta CAC', destino: 'n_cac_acepta' },
    { id: 'no-acepta', etiqueta: 'No acepta CAC', destino: 'n_cac_no_acepta' },
    { id: 'domicilio', etiqueta: 'Pide domicilio', destino: 'n_pide_domicilio' },
  ],
  n_cac_acepta: [
    { id: 'acepta', etiqueta: 'Acepta el CAC', destino: 'c_facturacion' },
    {
      id: 'no-acepta',
      etiqueta: 'No acepta / pide domicilio',
      destino: 'n_pide_domicilio',
    },
  ],
  n_pide_domicilio: [
    { id: 'cobertura', etiqueta: 'Hay cobertura', destino: 'n_ofrece_domicilio' },
    { id: 'sin-cobertura', etiqueta: 'Sin cobertura', destino: 'n_sin_cobertura' },
  ],
  n_ofrece_domicilio: [
    { id: 'acepta', etiqueta: 'Acepta entrega', destino: 'c_titular_plan' },
  ],
};

export function transicionesDe(pasoId: string): Transicion[] {
  return TRANSICIONES[pasoId] ?? [];
}

export function esPasoOmitido(pasoId: string, rama: Rama | null): boolean {
  return rama === 'linea_nueva' && PASOS_OMITIDOS_LINEA_NUEVA.has(pasoId);
}

export function aplicarTransicion(estado: ChatState, transicion: Transicion): ChatState {
  return {
    ...estado,
    stepId: transicion.destino,
    branch: transicion.rama ?? estado.branch,
  };
}

export function cambiarPaso(estado: ChatState, pasoId: string): ChatState {
  if (!pasoPorId(pasoId)) return estado;
  return { ...estado, stepId: pasoId };
}

/** Si se elige línea nueva desde fase 1, se salta a datos personales. */
export function cambiarRama(estado: ChatState, rama: Rama | null): ChatState {
  const stepId = esPasoOmitido(estado.stepId, rama) ? 's_datos_personales' : estado.stepId;
  return { ...estado, branch: rama, stepId };
}

/**
 * Paso que conviene usar tras los datos capturados. Devuelve null si no hay
 * nada que sugerir (el paso actual ya es el correcto).
 */
export function sugerirPaso(
  estado: ChatState,
  opciones: { hayNip?: boolean } = {},
): string | null {
  if (esPasoOmitido(estado.stepId, estado.branch)) return 's_datos_personales';

  if (estado.stepId === 'p_dn' && estado.captured.dn) {
    return 'p_linea_activa';
  }

  if (estado.stepId === 'n_ofrece_cac' && estado.captured.cp) {
    return 'n_cac_acepta';
  }

  if (estado.stepId === 's_datos_personales' && estado.captured.curp) {
    return 's_valida_equipo';
  }

  if (estado.stepId === 'p_nip' && opciones.hayNip) {
    return 's_datos_personales';
  }

  return null;
}

/** Tipificación del paso, con el caso especial de DN antes de confirmar plan. */
export function tipificacionSugerida(estado: ChatState): Tipificacion | null {
  if (estado.stepId === 'p_confirmo_plan' && estado.captured.dn) {
    return 'Prospecto confirmación de plan';
  }

  return pasoPorId(estado.stepId)?.tipificacion ?? null;
}
