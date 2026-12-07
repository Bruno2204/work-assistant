import { defineBackground } from 'wxt/utils/define-background';
import { browser } from 'wxt/browser';
import { cargarAjustes } from '@/lib/ajustes';
import { cargarPlanes, cargarReglas } from '@/lib/almacenamiento';
import { esResultadoCp, esUrlCac, URL_CAC, type ResultadoCp } from '@/lib/cac';
import { enmascarar } from '@/lib/enmascarar';
import { cargarFaqs, faqsParaPrompt } from '@/lib/faqs';
import { siguienteDiaEntrega } from '@/lib/fechaEntrega';
import { PASO_INICIAL, type Producto } from '@/lib/flujo';
import type { ResultadoCurp, ResultadoRecarga } from '@/lib/gobmx';
import { crearProveedorDesdeAjustes } from '@/lib/llm/crear';
import { pedirSugerencia, type ResultadoSugerencia } from '@/lib/llm/sugerencia';
import { construirPrompt } from '@/lib/prompt';
import {
  esEstadoRespondio,
  esMensajeContent,
  esMensajePanel,
  esResultadoCampoProducto,
  esResultadoCurp,
  esResultadoInsercion,
  type EstadoPanel,
  type ResultadoResumen,
} from '@/lib/protocolo';
import { reglasParaPrompt } from '@/lib/reglas';
import { construirPromptResumen, limitarResumen } from '@/lib/resumen';
import type {
  EstadoRespondio,
  MensajeChat,
  ResultadoCampoProducto,
  ResultadoInsercion,
} from '@/lib/respondio';
import { ETIQUETAS_IDENTIFICACION } from '@/lib/identificacion';
import type { DatosCapturados, Plan } from '@/lib/types';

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

    if (mensaje.tipo === 'panel:escribirProducto') {
      void escribirProductoEnPestanaRespondio(mensaje.texto).then((resultado) =>
        responder(resultado),
      );
      return true;
    }

    if (mensaje.tipo === 'panel:consultarCurp') {
      void consultarCurpEnGobmx(mensaje.curp).then((resultado) => responder(resultado));
      return true;
    }

    if (mensaje.tipo === 'panel:limpiarCurp') {
      void limpiarPaginaCurp().then((resultado) => responder(resultado));
      return true;
    }

    if (mensaje.tipo === 'panel:consultarCp') {
      void consultarCpEnCac(mensaje.cp).then((resultado) => responder(resultado));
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
        mensaje.producto,
        mensaje.instruccion,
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

async function escribirProductoEnPestanaRespondio(
  texto: string,
): Promise<ResultadoCampoProducto> {
  const { tabId } = await resolverPestanaRespondio();

  if (tabId === null) {
    return { ok: false, motivo: 'No hay ninguna pestaña de Respond.io abierta.' };
  }

  try {
    const respuesta = await browser.tabs.sendMessage(tabId, {
      tipo: 'content:escribirProducto',
      texto,
    });
    return esResultadoCampoProducto(respuesta)
      ? respuesta
      : { ok: false, motivo: 'Respuesta inesperada de la página de Respond.io.' };
  } catch {
    return {
      ok: false,
      motivo:
        'No se pudo conectar con Respond.io. Recargá la pestaña e intentá de nuevo.',
    };
  }
}

function ofertasParaProducto(
  planes: Plan[],
  producto?: Producto | null,
): Plan[] {
  if (!producto) return planes;

  if (producto === 'pospago') {
    return planes.filter((plan) => (plan.tipo ?? 'pospago') === 'pospago');
  }

  if (producto === 'prepago_porta') {
    return planes.filter((plan) => {
      const tipo = plan.tipo ?? 'pospago';
      return tipo === 'prepago_porta' || tipo === 'prepago_nueva_esim';
    });
  }

  return planes.filter(
    (plan) => (plan.tipo ?? 'pospago') === 'prepago_nueva_esim',
  );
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
    ['nacionalidad', 'Nacionalidad'],
    ['fechaNacimiento', 'Fecha de nacimiento'],
    ['planElegido', 'Plan elegido'],
    ['productoTexto', 'Producto (Respond.io)'],
    ['calle', 'Calle'],
    ['numeroExterior', 'Número exterior'],
    ['numeroInterior', 'Número interior'],
    ['colonia', 'Colonia'],
    ['cac', 'CAC'],
    ['fechaEntrega', 'Fecha de entrega (FVC)'],
  ];

  const lineas = etiquetas
    .map(([clave, etiqueta]) => {
      const valor = capturados[clave];
      return valor ? `${etiqueta}: ${valor}` : null;
    })
    .filter((linea): linea is string => Boolean(linea));

  if (capturados.titularDistinto) {
    lineas.push('Titular distinto / tutor: sí');
  }

  if (capturados.identificacion) {
    lineas.push(
      `Identificación: ${ETIQUETAS_IDENTIFICACION[capturados.identificacion]}`,
    );
  }

  return lineas.length > 0 ? lineas.join('\n') : 'Ninguno.';
}

async function generarSugerencia(
  mensajes: MensajeChat[],
  sesion: string,
  solicitudId: string,
  pasoActual?: string,
  datosCapturados?: DatosCapturados,
  fichaCliente?: string,
  producto?: Producto | null,
  instruccion?: string,
): Promise<ResultadoSugerencia> {
  if (mensajes.length === 0) {
    return { ok: false, motivo: 'No hay mensajes recientes para sugerir una respuesta.' };
  }

  const ajustes = await cargarAjustes();

  const planes = ofertasParaProducto(
    (await cargarPlanes()).filter((plan) => plan.activo),
    producto,
  );
  if (planes.length === 0) {
    return {
      ok: false,
      motivo:
        'No hay ofertas activas para este producto. Activá alguna en Planes antes de sugerir.',
    };
  }

  const faqs = await cargarFaqs();
  const reglas = await cargarReglas();

  const creado = crearProveedorDesdeAjustes(ajustes, sesion);
  if (!creado.ok) return { ok: false, motivo: creado.motivo };

  const { sistema, mensajeUsuario } = construirPrompt({
    pasoActual: pasoActual ?? PASO_INICIAL,
    producto,
    planes,
    conversacion: mensajes,
    enviarDatosPersonales: ajustes.enviarDatosPersonales,
    datosCapturados: formatearCapturados(datosCapturados),
    fichaCliente,
    faq: faqsParaPrompt(faqs),
    reglas: reglasParaPrompt(reglas),
    instruccion,
    cuandoEntrega: siguienteDiaEntrega().cuandoEntrega,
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

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => {
    // El service worker no tiene `window`; `setTimeout` sí existe en globalThis.
    setTimeout(resolver, ms);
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

/** Recarga gob.mx solo si la pestaña está abierta; no abre una nueva. */
async function limpiarPaginaCurp(): Promise<ResultadoRecarga> {
  const pestanas = await browser.tabs.query({});
  const existente = pestanas.find(
    (pestana) => pestana.url?.startsWith('https://www.gob.mx/curp') && pestana.id !== undefined,
  );

  if (existente?.id === undefined) return { ok: true };

  try {
    await browser.tabs.reload(existente.id);
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'No se pudo recargar la página de CURP.' };
  }
}

/** Abre o reutiliza la pestaña de gob.mx y pide al content script que rellene el CURP. */
async function consultarCurpEnGobmx(curp: string): Promise<ResultadoCurp> {
  const ajustes = await cargarAjustes();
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

      // Si la pestaña ya muestra un resultado anterior, el formulario no está
      // en el DOM. Se recarga para consultar desde cero.
      await recargarYEsperar(tabId);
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

  let resultado = await pedirRelleno(tabId, mensaje, existente ? 12 : 30);

  // Si la pestaña quedó en la vista de resultados, el formulario no está en el
  // DOM: se recarga y se reintenta una vez.
  if (
    existente &&
    resultado &&
    resultado.ok === false &&
    /campo CURP/i.test(resultado.motivo)
  ) {
    await recargarYEsperar(tabId);
    resultado = await pedirRelleno(tabId, mensaje, 30);
  }

  // Si la pestaña ya estaba abierta antes de instalar la extensión, el content
  // script puede faltar: se recarga una vez y se reintenta.
  if (!resultado && existente) {
    try {
      await browser.tabs.reload(tabId);
    } catch {
      // Se informa el error de conexión igual.
    }
    resultado = await pedirRelleno(tabId, mensaje, 30);
  }

  return (
    resultado ?? {
      ok: false,
      motivo:
        'Se abrió gob.mx, pero no se pudo conectar con la página. Recargala e intentá de nuevo.',
    }
  );
}

/** Recarga la pestaña y espera a que la página termine de cargar. */
async function recargarYEsperar(tabId: number): Promise<void> {
  const carga = esperarCargaCompleta(tabId);

  try {
    await browser.tabs.reload(tabId);
  } catch {
    return;
  }

  await carga;
}

function esperarCargaCompleta(tabId: number, tiempoMaximo = 15000): Promise<void> {
  return new Promise((resolver) => {
    let terminado = false;
    let vioCarga = false;

    const terminar = () => {
      if (terminado) return;
      terminado = true;
      browser.tabs.onUpdated.removeListener(alActualizar);
      browser.tabs.onRemoved.removeListener(alEliminar);
      clearTimeout(temporizador);
      resolver();
    };

    const alActualizar = (id: number, info: { status?: string }) => {
      if (id !== tabId) return;

      // Se exige ver el 'loading' del reload antes de aceptar un 'complete':
      // así no se confunde con la carga anterior de la página.
      if (info.status === 'loading') vioCarga = true;
      if (info.status === 'complete' && vioCarga) terminar();
    };

    const alEliminar = (id: number) => {
      if (id === tabId) terminar();
    };

    const temporizador = setTimeout(terminar, tiempoMaximo);

    browser.tabs.onUpdated.addListener(alActualizar);
    browser.tabs.onRemoved.addListener(alEliminar);
  });
}

/** Abre o reutiliza la tienda Movistar y pide al content script que busque los CACs. */
async function consultarCpEnCac(cp: string): Promise<ResultadoCp> {
  const pestanas = await browser.tabs.query({});
  const existente = pestanas.find(
    (pestana) => esUrlCac(pestana.url) && pestana.id !== undefined,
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
      const creada = await browser.tabs.create({ url: URL_CAC, active: true });
      if (creada.id === undefined) {
        return { ok: false, motivo: 'No se pudo abrir la página de CACs.' };
      }
      tabId = creada.id;
    }
  } catch {
    return { ok: false, motivo: 'No se pudo abrir la página de CACs.' };
  }

  const mensaje = { tipo: 'cac:rellenar' as const, cp };
  let resultado = await pedirRellenoCp(tabId, mensaje, existente ? 8 : 24);

  if (!resultado && existente) {
    try {
      await browser.tabs.reload(tabId);
    } catch {
      // Se informa el error de conexión igual.
    }
    resultado = await pedirRellenoCp(tabId, mensaje, 24);
  }

  return (
    resultado ?? {
      ok: false,
      motivo:
        'Se abrió la tienda Movistar, pero no se pudo conectar con la página. Recargala e intentá de nuevo.',
    }
  );
}

async function pedirRellenoCp(
  tabId: number,
  mensaje: { tipo: 'cac:rellenar'; cp: string },
  intentos: number,
): Promise<ResultadoCp | null> {
  for (let intento = 0; intento < intentos; intento += 1) {
    try {
      const respuesta = await browser.tabs.sendMessage(tabId, mensaje);
      if (esResultadoCp(respuesta)) return respuesta;
    } catch {
      // Content script todavía no disponible.
    }
    await esperar(500);
  }

  return null;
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
