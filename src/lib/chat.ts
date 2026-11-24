import { PASO_INICIAL } from './flujo';
import type { DatosCapturados } from './types';

export type Rama = 'portabilidad' | 'linea_nueva';

/** Estado liviano por chat (SPEC §4.2). */
export type ChatState = {
  contactId: string;
  stepId: string;
  branch: Rama | null;
  captured: DatosCapturados;
  lastSuggestionAt?: number;
  tipificacionSugerida?: string;
};

export function crearEstadoChat(contactId: string): ChatState {
  return {
    contactId,
    stepId: PASO_INICIAL,
    branch: null,
    captured: {},
  };
}

export type NotaCliente = {
  id: string;
  texto: string;
  creadaEn: string;
};

export type EntradaHistorial = {
  en: string;
  stepId: string;
  tipificacion?: string;
};

/** Ficha persistente por contacto (SPEC §4.2b). */
export type ClientProfile = {
  contactId: string;
  creadoEn: string;
  ultimoContactoEn: string;
  state: ChatState;
  notas: NotaCliente[];
  resumen: string;
  resumenActualizadoEn?: string;
  historial: EntradaHistorial[];
  etiquetas?: string[];
  /** Nombre visible de Respond.io, para la búsqueda. */
  nombreContacto?: string;
};
