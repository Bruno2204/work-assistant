import type { ChatState, Modalidad, Producto, Rama } from './chat';
import { esPrepagoPorta, esProducto, esProductoPrepago, pasoPorId } from './flujo';
import type { Tipificacion } from './tipificaciones';
import type { DatosCapturados, TipoOferta } from './types';

/** Máquina de estados del flujo único de venta (docs/flujo-venta.md). */

export type Transicion = {
  id: string;
  etiqueta: string;
  destino: string;
  /** Si la transición define la rama (portabilidad / línea nueva). */
  rama?: Rama;
  /** Si la transición cambia el producto (ej. prepago porta → prepago línea nueva). */
  producto?: Producto;
  /** Si la transición define la entrega (eSIM / SIM física). */
  modalidad?: Modalidad;
  /** Productos a los que aplica. Vacío = todos. */
  aplicaA?: Producto[];
};

/** Pasos de fase 1 que se omiten cuando el cliente es línea nueva. */
export const PASOS_OMITIDOS_LINEA_NUEVA = new Set([
  'p_dn',
  'p_linea_activa',
  'p_linea_no_activa',
  'p_nip',
]);

/** Pasos de la fase 1 de portabilidad (DN → línea activa → NIP). */
export const PASOS_FASE1 = new Set([
  'p_saludo',
  'p_confirmo_plan',
  'p_dn',
  'p_linea_activa',
  'p_nip',
]);

/** Pasos que no aplican a cada producto (hoy todos comparten el mismo flujo). */
const PASOS_OMITIDOS_POR_PRODUCTO: Record<Producto, Set<string>> = {
  pospago: new Set(),
  // Porta Prepago también intenta eSIM primero; si no acepta, sigue a CAC.
  prepago_porta: new Set(),
  prepago_nueva_esim: new Set(),
};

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
      aplicaA: ['pospago', 'prepago_porta'],
    },
    {
      id: 'linea-nueva',
      etiqueta: 'Es línea nueva',
      destino: 's_datos_personales',
      rama: 'linea_nueva',
      aplicaA: ['pospago', 'prepago_nueva_esim'],
    },
  ],
  p_dn: [{ id: 'continuar', etiqueta: 'DN recibido', destino: 'p_linea_activa' }],
  p_linea_activa: [
    { id: 'activa', etiqueta: 'Línea activa', destino: 'p_nip' },
    { id: 'no-activa', etiqueta: 'Línea no activa', destino: 'p_linea_no_activa' },
  ],
  p_linea_no_activa: [
    {
      id: 'acepta-linea-nueva-pospago',
      etiqueta: 'Acepta línea nueva',
      destino: 's_datos_personales',
      rama: 'linea_nueva',
      aplicaA: ['pospago'],
    },
    {
      id: 'acepta-linea-nueva-prepago',
      etiqueta: 'Acepta línea nueva prepago',
      destino: 'p_confirmo_plan',
      rama: 'linea_nueva',
      producto: 'prepago_nueva_esim',
      modalidad: 'esim',
      aplicaA: ['prepago_porta'],
    },
  ],
  p_nip: [
    {
      id: 'nip-recibido',
      etiqueta: 'NIP recibido',
      destino: 's_datos_personales',
    },
  ],
  s_datos_personales: [
    {
      id: 'datos-completos',
      etiqueta: 'Datos completos: validar equipo',
      destino: 's_valida_equipo',
      aplicaA: ['pospago', 'prepago_porta', 'prepago_nueva_esim'],
    },
  ],
  s_valida_equipo: [
    {
      id: 'compatible',
      etiqueta: 'Equipo compatible con eSIM',
      destino: 'c_facturacion',
      modalidad: 'esim',
    },
    {
      id: 'no-compatible',
      etiqueta: 'Equipo no compatible',
      destino: 'n_cac_entrega',
      modalidad: 'cac',
    },
  ],
  n_cac_entrega: [
    {
      id: 'acepta-cac',
      etiqueta: 'Acepta CAC: facturación y cierre',
      destino: 'c_facturacion',
      modalidad: 'cac',
    },
    {
      id: 'no-acepta',
      etiqueta: 'No acepta CAC',
      destino: 'n_cac_no_acepta',
      modalidad: 'cac',
    },
  ],
  c_facturacion: [
    { id: 'cierre', etiqueta: 'Cierre enviado (Venta)', destino: 'c_registro' },
  ],
};

export function transicionesDe(
  pasoId: string,
  producto?: Producto | null,
): Transicion[] {
  return (TRANSICIONES[pasoId] ?? []).filter(
    (transicion) =>
      !transicion.aplicaA || !producto || transicion.aplicaA.includes(producto),
  );
}

/**
 * Paso de la fase 1 de portabilidad que toca pedir ahora, según lo que ya se
 * capturó. Devuelve null si no aplica, si la línea activa ya se validó o si
 * ya se ofreció línea nueva.
 */
export function solicitudPortabilidadPendiente(
  estado: ChatState,
): 'p_dn' | 'p_linea_activa' | 'p_nip' | null {
  const esPorta = estado.branch === 'portabilidad' || esPrepagoPorta(estado.producto);

  if (!esPorta) return null;
  if (estado.stepId === 'p_linea_no_activa') return null;

  // Con datos de fases posteriores ya capturados, la línea activa y el NIP
  // quedaron atrás: no se vuelve a pedir la fase 1.
  if (hayDatosPersonalesCapturados(estado)) return null;

  // En p_nip ya se validó la línea activa: solo falta el código.
  if (estado.stepId === 'p_nip') return estado.captured.nip ? null : 'p_nip';

  if (!estado.captured.dn) return 'p_dn';
  if (estado.captured.nip || estado.captured.lineaActiva) return null;

  return 'p_linea_activa';
}

/** Datos que ya pertenecen a fases posteriores (no se vuelve a la fase 1). */
function hayDatosPersonalesCapturados(estado: ChatState): boolean {
  const { captured } = estado;
  return Boolean(
    captured.curp ||
      captured.correo ||
      captured.dnContacto ||
      captured.contactoAdicional ||
      captured.nombreTitular ||
      captured.nacionalidad ||
      captured.fechaNacimiento ||
      captured.identificacion,
  );
}

/**
 * Paso al que corresponden los datos ya confirmados de fases posteriores a la
 * fase 1. Devuelve null si todavía no hay datos personales capturados.
 */
export function pasoPorDatosCapturados(estado: ChatState): string | null {
  if (!hayDatosPersonalesCapturados(estado)) return null;

  const { captured } = estado;

  if (captured.curp) {
    return estado.modalidad === 'cac' ? 'n_cac_entrega' : 's_valida_equipo';
  }

  return 's_datos_personales';
}

export function esPasoOmitido(
  pasoId: string,
  rama: Rama | null,
  producto?: Producto | null,
): boolean {
  const esLineaNueva = rama === 'linea_nueva' || producto === 'prepago_nueva_esim';

  if (esLineaNueva && PASOS_OMITIDOS_LINEA_NUEVA.has(pasoId)) return true;
  if (producto && PASOS_OMITIDOS_POR_PRODUCTO[producto].has(pasoId)) return true;

  return false;
}

/** Primer paso válido del flujo cuando el actual quedó omitido. */
export function pasoDeEntrada(
  _producto: Producto | null,
  _rama: Rama | null,
): string {
  return 's_datos_personales';
}

/** Si se elige línea nueva no hay número que portar: el DN deja de aplicar. */
function capturedPorRama(
  captured: DatosCapturados,
  rama: Rama | null,
): DatosCapturados {
  if (rama !== 'linea_nueva' || !captured.dn) return captured;

  const resto = { ...captured };
  delete resto.dn;
  return resto;
}

export function aplicarTransicion(estado: ChatState, transicion: Transicion): ChatState {
  const branch = transicion.rama ?? estado.branch;

  // Al pasar de "línea activa" a "NIP" queda constancia de que ya se validó.
  const capturedBase =
    estado.stepId === 'p_linea_activa' && transicion.destino === 'p_nip'
      ? { ...estado.captured, lineaActiva: true }
      : estado.captured;
  const captured = capturedPorRama(capturedBase, branch);

  // La variante de prepago acompaña a la rama; confirmar una no pisa la otra.
  const producto =
    transicion.producto ?? productoParaRama(estado.producto, branch);

  return {
    ...estado,
    stepId: transicion.destino,
    branch,
    producto,
    modalidad: transicion.modalidad ?? estado.modalidad,
    captured,
  };
}

export function cambiarPaso(estado: ChatState, pasoId: string): ChatState {
  if (!pasoPorId(pasoId)) return estado;
  return { ...estado, stepId: pasoId };
}

/**
 * La variante de prepago sigue a la rama ya confirmada:
 * - línea nueva → Nueva Prepago eSIM;
 * - portabilidad → Porta Prepago (la entrega se confirma en el flujo: primero
 *   eSIM y, si el cliente no acepta o el equipo no es compatible, CAC).
 */
export function productoParaRama(
  producto: Producto | null,
  rama: Rama | null,
): Producto | null {
  if (!esProductoPrepago(producto) || !producto) return producto;

  if (rama === 'linea_nueva') return 'prepago_nueva_esim';
  if (rama === 'portabilidad') return 'prepago_porta';
  return producto;
}

/** Modalidad que implica el producto (undefined = no tocar la ya confirmada). */
function modalidadDePrepago(producto: Producto | null): Modalidad | undefined {
  if (producto === 'prepago_nueva_esim') return 'esim';
  return undefined;
}

/**
 * Producto de prepago que corresponde confirmar según la rama. La entrega no
 * se aclara acá: Porta Prepago arranca sin modalidad y el flujo intenta eSIM
 * primero.
 */
export function productoPrepagoParaEstado(estado: ChatState): Producto {
  if (estado.branch === 'linea_nueva') return 'prepago_nueva_esim';
  return 'prepago_porta';
}

/** Producto del chat que corresponde a una oferta comercial elegida. */
export function productoDeOferta(
  oferta: TipoOferta,
  estado: ChatState,
): Producto {
  if (oferta === 'pospago') return 'pospago';
  if (oferta === 'prepago_nueva_esim') return 'prepago_nueva_esim';
  return productoPrepagoParaEstado(estado);
}

/** Si se elige línea nueva desde fase 1, se salta a datos personales. */
export function cambiarRama(estado: ChatState, rama: Rama | null): ChatState {
  const producto = productoParaRama(estado.producto, rama);

  const stepId =
    rama === 'linea_nueva' && PASOS_OMITIDOS_LINEA_NUEVA.has(estado.stepId)
      ? 's_datos_personales'
      : estado.stepId;

  return {
    ...estado,
    branch: rama,
    producto,
    modalidad: modalidadDePrepago(producto) ?? estado.modalidad,
    stepId,
    captured: capturedPorRama(estado.captured, rama),
  };
}

/**
 * Un DN a portar manda sobre la rama: si el agente ya había marcado línea nueva
 * y después captura el número a portar, se corrige a portabilidad (y la
 * variante de prepago, si la había). Sin DN no se toca nada.
 */
export function corregirRamaPorDn(estado: ChatState): ChatState {
  if (!estado.captured.dn) return estado;
  if (estado.branch === 'portabilidad') return estado;
  return cambiarRama(estado, 'portabilidad');
}

/**
 * Cambia el producto sin pisar lo que ya se confirmó: si la rama ya está
 * marcada, la variante de prepago se ajusta a ella y un pospago no borra la
 * modalidad elegida.
 */
export function cambiarProducto(
  estado: ChatState,
  producto: Producto | null,
): ChatState {
  const ajustado = productoParaRama(producto, estado.branch);

  const branch =
    estado.branch ??
    (esPrepagoPorta(ajustado)
      ? 'portabilidad'
      : ajustado === 'prepago_nueva_esim'
        ? 'linea_nueva'
        : null);

  const stepId = esPasoOmitido(estado.stepId, branch, ajustado)
    ? pasoDeEntrada(ajustado, branch)
    : estado.stepId;

  const modalidad = modalidadDePrepago(ajustado) ?? estado.modalidad;

  return { ...estado, producto: ajustado, branch, modalidad, stepId };
}

/**
 * Migra productos guardados: los intermedios `prepago_porta_esim` y
 * `prepago_porta_cac` vuelven al producto único `prepago_porta`; la entrega
 * viaja en `modalidad`.
 */
export function normalizarProducto(
  producto: unknown,
  _modalidad?: Modalidad | null,
): Producto | null {
  if (producto === 'prepago_porta_esim' || producto === 'prepago_porta_cac') {
    return 'prepago_porta';
  }
  return esProducto(producto) ? producto : null;
}

/** Infiere la modalidad de productos guardados que la tenían en el nombre. */
export function normalizarModalidad(
  producto: unknown,
  modalidad: Modalidad | null,
): Modalidad | null {
  if (modalidad) return modalidad;
  if (producto === 'prepago_porta_esim' || producto === 'prepago_nueva_esim') {
    return 'esim';
  }
  if (producto === 'prepago_porta_cac') return 'cac';
  return null;
}

/**
 * Corrige estados guardados antes de que la variante de prepago siguiera a la
 * rama. También migra los productos intermedios de Porta Prepago.
 * No toca nada si el producto no es prepago.
 */
export function normalizarEstado(estado: ChatState): ChatState {
  const modalidad = normalizarModalidad(estado.producto, estado.modalidad);
  const producto = normalizarProducto(estado.producto, modalidad);
  const migrado: ChatState =
    producto === estado.producto && modalidad === estado.modalidad
      ? estado
      : { ...estado, producto, modalidad };

  const normalizado =
    migrado.producto && migrado.branch
      ? cambiarProducto(migrado, migrado.producto)
      : migrado;

  // Un DN capturado es una portabilidad: corrige fichas que quedaron en línea
  // nueva con el número a portar ya capturado.
  return corregirRamaPorDn(normalizado);
}

/** Override manual de la entrega (eSIM / SIM física). */
export function cambiarModalidad(
  estado: ChatState,
  modalidad: Modalidad | null,
): ChatState {
  return { ...estado, modalidad };
}

/**
 * Paso que conviene usar tras los datos capturados. Devuelve null si no hay
 * nada que sugerir (el paso actual ya es el correcto).
 */
export function sugerirPaso(
  estado: ChatState,
  opciones: { hayNip?: boolean } = {},
): string | null {
  const esPorta = estado.branch === 'portabilidad' || esPrepagoPorta(estado.producto);
  const esLineaNueva =
    estado.branch === 'linea_nueva' || estado.producto === 'prepago_nueva_esim';
  const enFase1 = PASOS_FASE1.has(estado.stepId);

  // La fase 1 manda: DN → línea activa → NIP. No se salta a datos personales.
  // Si ya hay datos personales capturados no se retrocede (el NIP no se persiste).
  const solicitud = solicitudPortabilidadPendiente(estado);
  if (
    solicitud &&
    solicitud !== estado.stepId &&
    !opciones.hayNip &&
    (enFase1 || !hayDatosPersonalesCapturados(estado))
  ) {
    return solicitud;
  }

  // Datos de fases posteriores ya confirmados: el paso sigue a los datos y no
  // se vuelve a pedir la línea activa ni el NIP.
  if (enFase1) {
    const porDatos = pasoPorDatosCapturados(estado);
    if (porDatos) return porDatos;
  }

  // Si el cliente ya eligió SIM física / CAC, sigue directo al CAC aunque el
  // paso actual haya quedado en validación de equipo.
  if (estado.stepId === 's_valida_equipo' && estado.modalidad === 'cac') {
    return 'n_cac_entrega';
  }

  if (esPasoOmitido(estado.stepId, estado.branch, estado.producto)) {
    return pasoDeEntrada(estado.producto, estado.branch);
  }

  // Equipo marcado como apto para eSIM: se salta la validación y va directo
  // a facturación (equivale a la transición "Equipo compatible con eSIM").
  if (estado.stepId === 's_valida_equipo' && estado.modalidad === 'esim') {
    return 'c_facturacion';
  }

  // El NIP es el último dato de la fase 1: si ya llegó, se salta a datos.
  if (opciones.hayNip && enFase1 && esPorta) {
    return 's_datos_personales';
  }

  // Con el DN ya no importa si el paso visible quedó atrás: sigue línea activa.
  if (
    estado.captured.dn &&
    ['p_saludo', 'p_confirmo_plan', 'p_dn'].includes(estado.stepId) &&
    (estado.stepId === 'p_dn' || esPorta)
  ) {
    return 'p_linea_activa';
  }

  // Con el plan confirmado, avanza al primer pedido.
  if (
    estado.captured.planElegido &&
    ['p_saludo', 'p_confirmo_plan'].includes(estado.stepId)
  ) {
    if (esLineaNueva) return 's_datos_personales';
    if (esPorta) return 'p_dn';
  }

  // Datos personales: con la CURP se valida el equipo (eSIM) salvo que la
  // entrega ya esté marcada como SIM física en CAC.
  if (estado.stepId === 's_datos_personales') {
    if (estado.captured.curp) {
      return estado.modalidad === 'cac' ? 'n_cac_entrega' : 's_valida_equipo';
    }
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

  // En prepago el paso de facturación solo lleva el cierre: ya es Venta.
  if (estado.stepId === 'c_facturacion' && esProductoPrepago(estado.producto)) {
    return 'Venta';
  }

  return pasoPorId(estado.stepId)?.tipificacion ?? null;
}
