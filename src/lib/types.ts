/** Plan comercial. El texto para el cliente se conserva literal (SPEC §8.1). */
export type Plan = {
  id: string;
  nombre: string;
  /** Texto tal cual, ej. "$105 primer mes". */
  precioPrimerMes: string;
  /** Texto tal cual, ej. "$209/mes". */
  precioDespues: string;
  activo: boolean;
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
  contactoAdicional?: string;
  nombreTitular?: string;
  planElegido?: string;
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
