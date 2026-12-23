import type { Identificacion } from './identificacion';

/**
 * Producto del chat: pospago, Porta Prepago (eSIM o SIM física, según
 * `modalidad`) o Nueva Prepago eSIM.
 */
export type Producto = 'pospago' | 'prepago_porta' | 'prepago_nueva_esim';

/** Tipo de oferta comercial (la misma lista que el producto del chat). */
export type TipoOferta = Producto;

/** Plan u oferta comercial. El texto para el cliente se conserva literal (SPEC §8.1). */
export type Plan = {
  id: string;
  nombre: string;
  /**
   * Tipo de oferta. Si falta (datos viejos), se asume `pospago`.
   * Las recargas viven acá porque se editan y cambian igual que los planes.
   */
  tipo?: TipoOferta;
  /** Texto tal cual, ej. "$105 primer mes". */
  precioPrimerMes: string;
  /** Texto tal cual, ej. "$209/mes". */
  precioDespues: string;
  activo: boolean;
  /** El plan solo se ofrece a líneas nuevas (no aplica en portabilidad). */
  soloLineaNueva?: boolean;
  /** Mensaje listo para enviar, TAL CUAL (con emojis). */
  textoCliente: string;
  notasInternas?: string;
  /** ISO. */
  actualizadoEn: string;
};

/** Datos capturados de un chat (SPEC §4.2). */
export type DatosCapturados = {
  curp?: string;
  correo?: string;
  cp?: string;
  dn?: string;
  dnContacto?: string;
  /** Solo en memoria: nunca se persiste ni se envía al modelo (SPEC §10). */
  nip?: string;
  /** El cliente confirmó que la línea a portar recibe llamadas y SMS. */
  lineaActiva?: boolean;
  contactoAdicional?: string;
  nombreTitular?: string;
  /** Del bloque de CURP: determina si es extranjero. */
  nacionalidad?: string;
  /** Del bloque de CURP: dd/mm/aaaa; sirve para detectar menores de edad. */
  fechaNacimiento?: string;
  /** Documentos del titular; define si puede eSIM o solo CAC. */
  identificacion?: Identificacion;
  planElegido?: string;
  /** Datos de facturación (solo pospago). */
  calle?: string;
  numeroExterior?: string;
  numeroInterior?: string;
  colonia?: string;
  /** CAC elegido para recoger la SIM. */
  cac?: string;
  /** FVC: fecha de entrega de la SIM, como texto ("lunes 30/11/2026"). */
  fechaEntrega?: string;
  /** Etiqueta para el campo Producto de Respond.io ("porta 30 eSIM"). */
  productoTexto?: string;
  /** La línea queda a nombre de otra persona (tutor o tercero). */
  titularDistinto?: boolean;
};

/** Pregunta frecuente / respuesta guardada. */
export type FaqItem = {
  id: string;
  /** Variantes de la pregunta o descripción de cuándo usarla. */
  preguntas: string[];
  respuesta: string;
  tags?: string[];
  categoria?: string;
  pasoFlujo?: string;
  /** Situación en la que conviene usarla (lo que lee la IA). */
  cuandoUsar?: string;
  /** mensaje = listo para enviar; fragmento = hay que completarlo. */
  tipo?: string;
  estado?: 'activo' | 'inactivo';
  trigger?: string;
  textoPlantilla?: string;
  variables?: string[];
  /** Aviso de revisión del archivo original. */
  revisar?: string;
  /** Si ya se revisó desde el panel (las no revisadas no se usan en el prompt). */
  revisado?: boolean;
  varianteDe?: string;
};
