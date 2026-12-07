/** Tipos compartidos entre el content script de Respond.io y el panel. */

export type MensajeChat = {
  id: string;
  direccion: 'entrante' | 'saliente';
  autor: 'cliente' | 'agente';
  texto: string;
  /**
   * Hora que muestra Respond.io para el mensaje (hora y minuto), convertida a
   * ms epoch. Es la referencia para medir los 5 minutos sin respuesta.
   */
  enviadoEn?: number;
  /**
   * Respaldo: momento (ms epoch) en que la extensión vio el mensaje por
   * primera vez, para cuando el DOM no trae la hora.
   */
  recibidoEn?: number;
};

export type EstadoSelectores = {
  contacto: boolean;
  mensajes: boolean;
  cuadroRedaccion: boolean;
  botonEnviar: boolean;
};

export type EstadoRespondio = {
  url: string;
  chat: { contactId: string; nombre: string } | null;
  mensajes: MensajeChat[];
  /** Bloques de datos pegados fuera del hilo (comentarios/notas). */
  comentarios: string[];
  /** Valor actual del campo Producto, leído sin escribir (null si no está). */
  productoCampo?: string | null;
  selectores: EstadoSelectores;
  /** Qué elemento no se encontró, en lenguaje para el panel. */
  problemas: string[];
};

export type ResultadoInsercion =
  | { ok: true; enviarHabilitado: boolean }
  | { ok: false; motivo: string };

export type ResultadoCampoProducto =
  | { ok: true; valor: string; sinCambios: boolean }
  | { ok: false; motivo: string };
