import { defineBackground } from 'wxt/utils/define-background';
import { browser } from 'wxt/browser';
import { cargarAjustes } from '@/lib/ajustes';
import { cargarPlanes } from '@/lib/almacenamiento';
import { enmascarar } from '@/lib/enmascarar';
import { cargarFaqs, faqsParaPrompt } from '@/lib/faqs';
import { PASO_INICIAL } from '@/lib/flujo';
import type { ResultadoCurp, ResultadoRecarga } from '@/lib/gobmx';
import { crearProveedorDesdeAjustes } from '@/lib/llm/crear';
import { pedirSugerencia, type ResultadoSugerencia } from '@/lib/llm/sugerencia';
import { construirPrompt } from '@/lib/prompt';
import {
  esEstadoRespondio,
  esMensajeContent,
  esMensajePanel,
  esResultadoCurp,
  esResultadoInsercion,
  type EstadoPanel,
  type ResultadoResumen,
} from '@/lib/protocolo';
import { construirPromptResumen, limitarResumen } from '@/lib/resumen';
import type { EstadoRespondio, MensajeChat, ResultadoInsercion } from '@/lib/respondio';
import type { DatosCapturados } from '@/lib/types';

const URL_RESPONDIO = 'https://app.respond.io/';
const CLAVE_HISTORIAL = 'respondio:historialPestanas:v1';
const MAXIMO_HISTORIAL = 10;

/** Último estado conocido de cada pestaña de Respond.io. */
const estadosPorPestana = new Map<number, EstadoRespondio>();

/**
 * Pestañas de Respond.io ordenadas por recencia. Permite que el panel siga
 * mostrando el último chat aunque la pestaña esté en otra ventana sin foco.
 * Vive en storage.session: los ids de pestaña solo valen dentro de la sesión.
 */
let historial: number[] = [];
let historialListo: Promise<void> | undefined;

type Resolucion = { tabId: number | null; esActiva: boolean };

export default defineBackground(() => {
  void asegurarHistorial();

  // Al hacer clic en el ícono de la extensión se abre el panel lateral.
  void browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => {
      console.error('[background] No se pudo configurar el panel lateral:', error);
    });

  // Enrutamiento entre el content script, el panel y la pestaña de Respond.io.
  browser.runtime.onMessage.addListener((mensaje: unknown, remitente, responder) => {
    if (esMensajeContent(mensaje)) {
      const tabId = remitente.tab?.id;
      if (typeof tabId === 'number') {
        estadosPorPestana.set(tabId, mensaje.estado);
        void difundirEstado(false);
      }
      return;
    }

    if (!esMensajePanel(mensaje)) return;

    if (mensaje.tipo === 'panel:pedirEstado') {
      void calcularEstadoPanel(true).then((estado) => responder(estado));
      return true;
    }

    if (mensaje.tipo === 'panel:enfocarPestana') {
      void enfocarPestanaRespondio().then((enfocada) => responder(enfocada));
      return true;
    }

    if (mensaje.tipo === 'panel:consultarCurp') {
      void consultarCurpEnGobmx(mensaje.curp).then((resultado) => responder(resultado));
      return true;
    }

    if (mensaje.tipo === 'panel:recargarCurp') {
      void recargarPaginaCurp().then((resultado) => responder(resultado));
      return true;
    }

    if (mensaje.tipo === 'panel:resumirPerfil') {
      void generarResumenPerfil(mensaje).then((resultado) => responder(resultado));
      return true;
    }

    if (mensaje.tipo === 'panel:sugerir') {
      void generarSugerencia(
        mensaje.mensajes,
        mensaje.sesion ?? 'sin-sesion',
        mensaje.solicitudId ?? 'sin-solicitud',
        mensaje.pasoActual,
        mensaje.datosCapturados,
        mensaje.fichaCliente,
      ).then((resultado) => responder(resultado));
      return true;
    }

    void insertarEnPestanaRespondio(mensaje.texto).then((resultado) =>
      responder(resultado),
    );
    return true;
  });

  // Al activar una pestaña de Respond.io (en cualquier ventana) se recuerda.
  browser.tabs.onActivated.addListener(() => {
    void recordarActivaEnfocada();
    void difundirEstado(false);
  });

  // Mover el foco a otra ventana también puede dejar una pestaña de Respond al frente.
  browser.windows.onFocusChanged.addListener(() => {
    void recordarActivaEnfocada();
    void difundirEstado(false);
  });

  browser.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status !== 'loading') return;
    estadosPorPestana.delete(tabId);
    void difundirEstado(false);
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    estadosPorPestana.delete(tabId);
    void olvidarPestana(tabId);
    void difundirEstado(false);
  });
});

function esUrlRespondio(url: string | undefined): boolean {
  return Boolean(url?.startsWith(URL_RESPONDIO));
}

async function asegurarHistorial(): Promise<void> {
  historialListo ??= cargarHistorial();
  return historialListo;
}

async function cargarHistorial() {
  try {
    const datos = await browser.storage.session.get(CLAVE_HISTORIAL);
    const valor: unknown = datos[CLAVE_HISTORIAL];
    historial = Array.isArray(valor)
      ? valor.filter((item): item is number => typeof item === 'number')
      : [];
  } catch {
    historial = [];
  }
}

async function guardarHistorial() {
  try {
    await browser.storage.session.set({ [CLAVE_HISTORIAL]: historial });
  } catch {
    // Sin persistencia el panel igual funciona dentro de esta ejecución.
  }
}

async function recordarPestana(tabId: number) {
  await asegurarHistorial();
  if (historial[0] === tabId) return;

  historial = [tabId, ...historial.filter((id) => id !== tabId)].slice(0, MAXIMO_HISTORIAL);
  await guardarHistorial();
}

async function olvidarPestana(tabId: number) {
  await asegurarHistorial();
  const siguiente = historial.filter((id) => id !== tabId);
  if (siguiente.length === historial.length) return;

  historial = siguiente;
  await guardarHistorial();
}

async function obtenerPestana(tabId: number) {
  try {
    return await browser.tabs.get(tabId);
  } catch {
    return null;
  }
}

async function recordarActivaEnfocada() {
  const [activa] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (activa?.id !== undefined && esUrlRespondio(activa.url)) {
    await recordarPestana(activa.id);
  }
}

/**
 * Prioridad:
 * 1. la pestaña activa de la ventana enfocada, si es Respond.io;
 * 2. la última pestaña de Respond.io que estuvo activa (aunque esté en otra ventana);
 * 3. cualquier pestaña de Respond.io abierta.
 */
async function resolverPestanaRespondio(): Promise<Resolucion> {
  await asegurarHistorial();

  const [activa] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (activa?.id !== undefined && esUrlRespondio(activa.url)) {
    await recordarPestana(activa.id);
    return { tabId: activa.id, esActiva: true };
  }

  for (const tabId of historial) {
    const pestana = await obtenerPestana(tabId);
    if (pestana && esUrlRespondio(pestana.url)) {
      return { tabId, esActiva: false };
    }
  }

  const abiertas = await browser.tabs.query({});
  const candidatas = abiertas.filter(
    (pestana) => esUrlRespondio(pestana.url) && pestana.id !== undefined,
  );
  const candidata = candidatas.sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];

  if (candidata?.id !== undefined) {
    await recordarPestana(candidata.id);
    return { tabId: candidata.id, esActiva: false };
  }

  return { tabId: null, esActiva: false };
}

async function calcularEstadoPanel(refrescar: boolean): Promise<EstadoPanel> {
  const { tabId, esActiva } = await resolverPestanaRespondio();

  if (tabId === null) {
    return {
      tipo: 'panel:estado',
      tabId: null,
      esRespondio: false,
      esPestanaActiva: false,
      estado: null,
    };
  }

  let estado = estadosPorPestana.get(tabId) ?? null;

  // Si el service worker se reinició, la caché está vacía: se pide a la página.
  if (refrescar || estado === null) {
    const actualizado = await pedirEstadoAlContenido(tabId);
    if (actualizado) {
      estado = actualizado;
      estadosPorPestana.set(tabId, actualizado);
    }
  }

  return {
    tipo: 'panel:estado',
    tabId,
    esRespondio: true,
    esPestanaActiva: esActiva,
    estado,
  };
}

async function difundirEstado(refrescar: boolean) {
  const estado = await calcularEstadoPanel(refrescar);
  try {
    await browser.runtime.sendMessage(estado);
  } catch {
    // El panel está cerrado: no hay a quién avisar.
  }
}

async function pedirEstadoAlContenido(tabId: number): Promise<EstadoRespondio | null> {
  try {
    const respuesta = await browser.tabs.sendMessage(tabId, { tipo: 'content:pedirEstado' });
    return esEstadoRespondio(respuesta) ? respuesta : null;
  } catch {
    // Content script ausente (pestaña sin recargar tras instalar la extensión).
    return null;
  }
}

async function enfocarPestanaRespondio(): Promise<boolean> {
  const { tabId } = await resolverPestanaRespondio();
  if (tabId === null) return false;

  try {
    const pestana = await browser.tabs.update(tabId, { active: true });
    if (pestana?.windowId !== undefined) {
      await browser.windows.update(pestana.windowId, { focused: true });
    }
    return true;
  } catch {
    return false;
  }
}

async function insertarEnPestanaRespondio(texto: string): Promise<ResultadoInsercion> {
  const { tabId } = await resolverPestanaRespondio();

  if (tabId === null) {
    return { ok: false, motivo: 'No hay ninguna pestaña de Respond.io abierta.' };
  }

  try {
    const respuesta = await browser.tabs.sendMessage(tabId, {
      tipo: 'content:insertar',
      texto,
    });
    return esResultadoInsercion(respuesta)
      ? respuesta
      : { ok: false, motivo: 'Respuesta inesperada de la página de Respond.io.' };
  } catch {
    return {
      ok: false,
      motivo: 'No se pudo conectar con Respond.io. Recargá la pestaña e intentá de nuevo.',
    };
  }
}

function formatearCapturados(capturados: DatosCapturados | undefined): string {
  if (!capturados) return 'Ninguno.';

  const etiquetas: [keyof DatosCapturados, string][] = [
    ['curp', 'CURP'],
    ['correo', 'Correo'],
    ['cp', 'Código postal'],
    ['dn', 'Número a portar'],
    ['dnContacto', 'DN de contacto'],
    ['contactoAdicional', 'Contacto adicional'],
    ['nombreTitular', 'Nombre del titular'],
    ['planElegido', 'Plan elegido'],
  ];

  const lineas = etiquetas
    .map(([clave, etiqueta]) => {
      const valor = capturados[clave];
      return valor ? `${etiqueta}: ${valor}` : null;
    })
    .filter((linea): linea is string => Boolean(linea));

  return lineas.length > 0 ? lineas.join('\n') : 'Ninguno.';
}

async function generarSugerencia(
  mensajes: MensajeChat[],
  sesion: string,
  solicitudId: string,
  pasoActual?: string,
  datosCapturados?: DatosCapturados,
  fichaCliente?: string,
): Promise<ResultadoSugerencia> {
  if (mensajes.length === 0) {
    return { ok: false, motivo: 'No hay mensajes recientes para sugerir una respuesta.' };
  }

  const ajustes = await cargarAjustes();

  const planes = (await cargarPlanes()).filter((plan) => plan.activo);
  if (planes.length === 0) {
    return {
      ok: false,
      motivo: 'No hay planes activos. Activá alguno en Planes antes de sugerir.',
    };
  }

  const faqs = await cargarFaqs();

  const creado = crearProveedorDesdeAjustes(ajustes, sesion);
  if (!creado.ok) return { ok: false, motivo: creado.motivo };

  const { sistema, mensajeUsuario } = construirPrompt({
    pasoActual: pasoActual ?? PASO_INICIAL,
    planes,
    conversacion: mensajes,
    enviarDatosPersonales: ajustes.enviarDatosPersonales,
    datosCapturados: formatearCapturados(datosCapturados),
    fichaCliente,
    faq: faqsParaPrompt(faqs),
  });

  // Se manda como máximo cada 120 ms para no saturar el panel.
  let ultimoEnvio = 0;
  const alTrozo = (texto: string) => {
    const ahora = Date.now();
    if (texto !== '' && ahora - ultimoEnvio < 120) return;
    ultimoEnvio = ahora;

    void browser.runtime
      .sendMessage({ tipo: 'panel:sugerenciaParcial', solicitudId, texto })
      .catch(() => {
        // Panel cerrado o recargado.
      });
  };

  return pedirSugerencia(creado.proveedor, sistema, mensajeUsuario, alTrozo);
}

async function generarResumenPerfil(solicitud: {
  resumenAnterior: string;
  mensajes: MensajeChat[];
  pasoActual?: string;
  sesion?: string;
}): Promise<ResultadoResumen> {
  if (solicitud.mensajes.length === 0) {
    return { ok: false, motivo: 'No hay mensajes para resumir.' };
  }

  const ajustes = await cargarAjustes();
  const creado = crearProveedorDesdeAjustes(ajustes, solicitud.sesion ?? 'resumen');
  if (!creado.ok) return { ok: false, motivo: creado.motivo };

  const { sistema, mensajeUsuario } = construirPromptResumen({
    resumenAnterior: solicitud.resumenAnterior,
    mensajes: solicitud.mensajes,
    pasoActual: solicitud.pasoActual,
  });

  try {
    const crudo = await creado.proveedor.generar({
      sistema,
      mensajeUsuario,
      maxTokens: 500,
    });
    const resumen = limitarResumen(
      enmascarar(crudo, { enviarDatosPersonales: false }),
    );

    if (!resumen) {
      return { ok: false, motivo: 'El modelo devolvió un resumen vacío.' };
    }

    return { ok: true, resumen };
  } catch (error) {
    return {
      ok: false,
      motivo:
        error instanceof Error ? error.message : 'No se pudo actualizar el resumen.',
    };
  }
}

function esperar(ms: number): Promise<void> {  return new Promise((resolver) => {
    window.setTimeout(resolver, ms);
  });
}

async function recargarPaginaCurp(): Promise<ResultadoRecarga> {
  const pestanas = await browser.tabs.query({});
  const existente = pestanas.find(
    (pestana) => pestana.url?.startsWith('https://www.gob.mx/curp') && pestana.id !== undefined,
  );

  try {
    if (existente?.id !== undefined) {
      await browser.tabs.update(existente.id, { active: true });
      if (existente.windowId !== undefined) {
        await browser.windows.update(existente.windowId, { focused: true });
      }
      await browser.tabs.reload(existente.id);
      return { ok: true };
    }

    const creada = await browser.tabs.create({
      url: 'https://www.gob.mx/curp/',
      active: true,
    });

    return creada.id !== undefined
      ? { ok: true }
      : { ok: false, motivo: 'No se pudo abrir la página de CURP.' };
  } catch {
    return { ok: false, motivo: 'No se pudo recargar la página de CURP.' };
  }
}

/** Abre o reutiliza la pestaña de gob.mx y pide al content script que rellene el CURP. */
async function consultarCurpEnGobmx(curp: string): Promise<ResultadoCurp> {  const ajustes = await cargarAjustes();
  const pestanas = await browser.tabs.query({});
  const existente = pestanas.find(
    (pestana) => pestana.url?.startsWith('https://www.gob.mx/curp') && pestana.id !== undefined,
  );

  let tabId: number;

  try {
    if (existente?.id !== undefined) {
      tabId = existente.id;
      await browser.tabs.update(tabId, { active: true });
      if (existente.windowId !== undefined) {
        await browser.windows.update(existente.windowId, { focused: true });
      }
    } else {
      const creada = await browser.tabs.create({
        url: 'https://www.gob.mx/curp/',
        active: true,
      });
      if (creada.id === undefined) {
        return { ok: false, motivo: 'No se pudo abrir la pestaña de gob.mx.' };
      }
      tabId = creada.id;
    }
  } catch {
    return { ok: false, motivo: 'No se pudo abrir la pestaña de gob.mx.' };
  }

  const mensaje = {
    tipo: 'gobmx:rellenar' as const,
    curp,
    presionarBuscar: ajustes.presionarBuscar,
  };

  let resultado = await pedirRelleno(tabId, mensaje, existente ? 8 : 24);

  // Si la pestaña ya estaba abierta antes de instalar la extensión, el content
  // script puede faltar: se recarga una vez y se reintenta.
  if (!resultado && existente) {
    try {
      await browser.tabs.reload(tabId);
    } catch {
      // Se informa el error de conexión igual.
    }
    resultado = await pedirRelleno(tabId, mensaje, 24);
  }

  return (
    resultado ?? {
      ok: false,
      motivo:
        'Se abrió gob.mx, pero no se pudo conectar con la página. Recargala e intentá de nuevo.',
    }
  );
}

async function pedirRelleno(
  tabId: number,
  mensaje: { tipo: 'gobmx:rellenar'; curp: string; presionarBuscar: boolean },
  intentos: number,
): Promise<ResultadoCurp | null> {
  for (let intento = 0; intento < intentos; intento += 1) {
    try {
      const respuesta = await browser.tabs.sendMessage(tabId, mensaje);
      if (esResultadoCurp(respuesta)) return respuesta;
    } catch {
      // Content script todavía no disponible.
    }
    await esperar(500);
  }

  return null;
}
