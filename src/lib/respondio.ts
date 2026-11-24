/** Tipos compartidos entre el content script de Respond.io y el panel. */

export type MensajeChat = {
  id: string;
  direccion: 'entrante' | 'saliente';
  autor: 'cliente' | 'agente';
  texto: string;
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
  selectores: EstadoSelectores;
  /** Qué elemento no se encontró, en lenguaje para el panel. */
  problemas: string[];
};

export type ResultadoInsercion =
  | { ok: true; enviarHabilitado: boolean }
  | { ok: false; motivo: string };
