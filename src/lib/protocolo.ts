import type { Producto } from './chat';
import { esDatosCurpPagina, type ResultadoCurp, type ResultadoRecarga } from './gobmx';
import type {
  EstadoRespondio,
  MensajeChat,
  ResultadoCampoProducto,
  ResultadoInsercion,
} from './respondio';
import type { DatosCapturados } from './types';
import type { ResultadoSugerencia } from './llm/sugerencia';

/** Mensajes entre pestañas. Cada tipo viaja por un canal distinto. */

/** Content script → service worker. */
export type MensajeContentABackground = {
  tipo: 'respondio:estado';
  estado: EstadoRespondio;
};

/** Panel → service worker. */
export type MensajePanelABackground =
  | { tipo: 'panel:pedirEstado' }
  | { tipo: 'panel:insertar'; texto: string }
  | { tipo: 'panel:escribirProducto'; texto: string }
  | {
      tipo: 'panel:sugerir';
      mensajes: MensajeChat[];
      sesion?: string;
      solicitudId?: string;
      pasoActual?: string;
      producto?: Producto | null;
      datosCapturados?: DatosCapturados;
      fichaCliente?: string;
      /** Instrucción libre del agente para esta sugerencia. */
      instruccion?: string;
    }
  | { tipo: 'panel:consultarCurp'; curp: string }
  | { tipo: 'panel:limpiarCurp' }
  | { tipo: 'panel:consultarCp'; cp: string }
  | { tipo: 'panel:recargarCurp' }
  | {
      tipo: 'panel:resumirPerfil';
      resumenAnterior: string;
      mensajes: MensajeChat[];
      pasoActual?: string;
      sesion?: string;
    };

/** Service worker → panel: avance del borrador mientras se genera. */
export type EstadoSugerenciaParcial = {
  tipo: 'panel:sugerenciaParcial';
  solicitudId: string;
  texto: string;
};

/** Resultado del resumen de ficha. */
export type ResultadoResumen =
  | { ok: true; resumen: string }
  | { ok: false; motivo: string };

/** Service worker → content script. */
export type MensajeBackgroundAContent =
  | { tipo: 'content:pedirEstado' }
  | { tipo: 'content:insertar'; texto: string }
  | { tipo: 'content:escribirProducto'; texto: string };

/** Service worker → content script de gob.mx. */
export type MensajeGobmx = {
  tipo: 'gobmx:rellenar';
  curp: string;
  presionarBuscar: boolean;
};

/** Service worker → content script de la tienda Movistar (CACs). */
export type MensajeCac = {
  tipo: 'cac:rellenar';
  cp: string;
};

/** Service worker → panel (difusión del estado de la pestaña activa). */
export type EstadoPanel = {
  tipo: 'panel:estado';
  tabId: number | null;
  esRespondio: boolean;
  /** Si la pestaña resuelta es la activa de la ventana enfocada. */
  esPestanaActiva: boolean;
  estado: EstadoRespondio | null;
};

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

export function esMensajeContent(valor: unknown): valor is MensajeContentABackground {
  return esObjeto(valor) && valor.tipo === 'respondio:estado';
}

export function esMensajePanel(valor: unknown): valor is MensajePanelABackground {
  if (!esObjeto(valor)) return false;
  return (
    valor.tipo === 'panel:pedirEstado' ||
    valor.tipo === 'panel:insertar' ||
    (valor.tipo === 'panel:escribirProducto' && typeof valor.texto === 'string') ||
    (valor.tipo === 'panel:sugerir' && Array.isArray(valor.mensajes)) ||
    (valor.tipo === 'panel:consultarCurp' && typeof valor.curp === 'string') ||
    valor.tipo === 'panel:limpiarCurp' ||
    (valor.tipo === 'panel:consultarCp' && typeof valor.cp === 'string') ||
    valor.tipo === 'panel:recargarCurp' ||
    (valor.tipo === 'panel:resumirPerfil' &&
      Array.isArray(valor.mensajes) &&
      typeof valor.resumenAnterior === 'string')
  );
}

export function esMensajeGobmx(valor: unknown): valor is MensajeGobmx {
  return (
    esObjeto(valor) &&
    valor.tipo === 'gobmx:rellenar' &&
    typeof valor.curp === 'string' &&
    typeof valor.presionarBuscar === 'boolean'
  );
}

export function esMensajeCac(valor: unknown): valor is MensajeCac {
  return (
    esObjeto(valor) &&
    valor.tipo === 'cac:rellenar' &&
    typeof valor.cp === 'string'
  );
}

export function esMensajeBackground(valor: unknown): valor is MensajeBackgroundAContent {
  if (!esObjeto(valor)) return false;
  return (
    valor.tipo === 'content:pedirEstado' ||
    valor.tipo === 'content:insertar' ||
    (valor.tipo === 'content:escribirProducto' && typeof valor.texto === 'string')
  );
}

export function esEstadoRespondio(valor: unknown): valor is EstadoRespondio {
  return (
    esObjeto(valor) &&
    typeof valor.url === 'string' &&
    Array.isArray(valor.mensajes) &&
    (valor.comentarios === undefined || Array.isArray(valor.comentarios)) &&
    (valor.productoCampo === undefined ||
      valor.productoCampo === null ||
      typeof valor.productoCampo === 'string') &&
    esObjeto(valor.selectores) &&
    Array.isArray(valor.problemas)
  );
}

export function esEstadoPanel(valor: unknown): valor is EstadoPanel {
  return (
    esObjeto(valor) &&
    valor.tipo === 'panel:estado' &&
    typeof valor.esRespondio === 'boolean' &&
    typeof valor.esPestanaActiva === 'boolean' &&
    (valor.estado === null || esEstadoRespondio(valor.estado))
  );
}

export function esResultadoInsercion(valor: unknown): valor is ResultadoInsercion {
  if (!esObjeto(valor)) return false;
  if (valor.ok === true) return typeof valor.enviarHabilitado === 'boolean';
  return valor.ok === false && typeof valor.motivo === 'string';
}

export function esResultadoCampoProducto(
  valor: unknown,
): valor is ResultadoCampoProducto {
  if (!esObjeto(valor)) return false;
  if (valor.ok === true) {
    return typeof valor.valor === 'string' && typeof valor.sinCambios === 'boolean';
  }
  return valor.ok === false && typeof valor.motivo === 'string';
}

export function esResultadoSugerencia(valor: unknown): valor is ResultadoSugerencia {
  if (!esObjeto(valor)) return false;
  if (valor.ok === true) return esObjeto(valor.sugerencia);
  return valor.ok === false && typeof valor.motivo === 'string';
}

export function esSugerenciaParcial(valor: unknown): valor is EstadoSugerenciaParcial {
  return (
    esObjeto(valor) &&
    valor.tipo === 'panel:sugerenciaParcial' &&
    typeof valor.solicitudId === 'string' &&
    typeof valor.texto === 'string'
  );
}

export function esResultadoCurp(valor: unknown): valor is ResultadoCurp {
  if (!esObjeto(valor)) return false;
  if (valor.ok === true) {
    return (
      typeof valor.captcha === 'boolean' &&
      typeof valor.buscarPresionado === 'boolean' &&
      (valor.datos === undefined || esDatosCurpPagina(valor.datos)) &&
      (valor.motivoSinDatos === undefined ||
        typeof valor.motivoSinDatos === 'string')
    );
  }
  return valor.ok === false && typeof valor.motivo === 'string';
}

export function esResultadoResumen(valor: unknown): valor is ResultadoResumen {
  if (!esObjeto(valor)) return false;
  if (valor.ok === true) return typeof valor.resumen === 'string';
  return valor.ok === false && typeof valor.motivo === 'string';
}

export function esResultadoRecarga(valor: unknown): valor is ResultadoRecarga {
  if (!esObjeto(valor)) return false;
  if (valor.ok === true) return true;
  return valor.ok === false && typeof valor.motivo === 'string';
}
