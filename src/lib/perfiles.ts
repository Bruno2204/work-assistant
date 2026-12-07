import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  crearEstadoChat,
  type ChatState,
  type ClientProfile,
  type EntradaHistorial,
  type NotaCliente,
} from './chat';
import { pasoPorId } from './flujo';
import { esIdentificacion } from './identificacion';
import { normalizarEstado } from './maquinaEstados';

const NOMBRE_DB = 'asistente-movistar';
const ALMACEN = 'clients';
const VERSION = 1;

interface EsquemaFichas extends DBSchema {
  clients: {
    key: string;
    value: ClientProfile;
    indexes: { ultimoContactoEn: string };
  };
}

let conexion: Promise<IDBPDatabase<EsquemaFichas>> | null = null;

/**
 * Caché en memoria del panel: conserva los datos confirmados al cambiar de chat
 * aunque no se persistan en disco.
 */
const perfilesEnMemoria = new Map<string, ClientProfile>();

function abrirBase(): Promise<IDBPDatabase<EsquemaFichas>> {
  conexion ??= openDB<EsquemaFichas>(NOMBRE_DB, VERSION, {
    upgrade(base) {
      const almacen = base.createObjectStore(ALMACEN, { keyPath: 'contactId' });
      almacen.createIndex('ultimoContactoEn', 'ultimoContactoEn');
    },
  });

  return conexion;
}

/**
 * Si el ajuste está apagado, quita los datos sensibles (SPEC §4.5).
 * El NIP se conserva siempre: el agente lo necesita al volver al chat y es el
 * único dato que no se puede volver a detectar sin pedírselo al cliente.
 */
export function filtrarPerfil(
  perfil: ClientProfile,
  guardarDatosSensibles: boolean,
): ClientProfile {
  const capturados = { ...perfil.state.captured };

  if (guardarDatosSensibles) {
    return { ...perfil, state: { ...perfil.state, captured: capturados } };
  }

  const capturadosPermitidos: ClientProfile['state']['captured'] = {};
  if (capturados.planElegido) capturadosPermitidos.planElegido = capturados.planElegido;
  if (capturados.lineaActiva) capturadosPermitidos.lineaActiva = true;
  if (capturados.productoTexto) {
    capturadosPermitidos.productoTexto = capturados.productoTexto;
  }
  if (capturados.titularDistinto) {
    capturadosPermitidos.titularDistinto = true;
  }
  if (capturados.identificacion) {
    capturadosPermitidos.identificacion = capturados.identificacion;
  }
  if (capturados.nip) capturadosPermitidos.nip = capturados.nip;

  return {
    ...perfil,
    state: {
      ...perfil.state,
      captured: capturadosPermitidos,
    },
  };
}

export async function cargarPerfil(
  contactId: string,
  nombreContacto?: string,
): Promise<ClientProfile> {
  const base = await abrirBase();
  const existente = await base.get(ALMACEN, contactId);
  const enMemoria = perfilesEnMemoria.get(contactId);
  const ahora = new Date().toISOString();
  const extra = nombreContacto ? { nombreContacto } : {};

  if (existente) {
    // La memoria de la sesión conserva lo confirmado aunque no se haya guardado.
    const guardado = enMemoria ?? existente;
    const resultado: ClientProfile = {
      ...guardado,
      state: normalizarEstado(guardado.state),
      ultimoContactoEn: ahora,
      ...extra,
    };
    perfilesEnMemoria.set(contactId, resultado);

    // Con caché no se toca el disco acá: la próxima escritura lo hace con el
    // ajuste actual y sin pisar datos más nuevos.
    if (!enMemoria) {
      await base.put(ALMACEN, { ...existente, ultimoContactoEn: ahora, ...extra });
    }

    return resultado;
  }

  if (enMemoria) {
    // Sin registro en disco: la próxima escritura lo guarda con el ajuste actual.
    const resultado: ClientProfile = {
      ...enMemoria,
      state: normalizarEstado(enMemoria.state),
      ultimoContactoEn: ahora,
      ...extra,
    };
    perfilesEnMemoria.set(contactId, resultado);
    return resultado;
  }

  const nuevo: ClientProfile = {
    contactId,
    creadoEn: ahora,
    ultimoContactoEn: ahora,
    state: crearEstadoChat(contactId),
    notas: [],
    resumen: '',
    historial: [],
    ...(nombreContacto ? { nombreContacto } : {}),
  };

  perfilesEnMemoria.set(contactId, nuevo);
  await base.put(ALMACEN, nuevo);
  return nuevo;
}

export async function guardarPerfil(
  perfil: ClientProfile,
  opciones: { guardarDatosSensibles?: boolean } = {},
): Promise<void> {
  // La caché de la sesión mantiene los datos confirmados al cambiar de chat,
  // incluido el NIP.
  perfilesEnMemoria.set(perfil.contactId, perfil);

  const base = await abrirBase();
  await base.put(ALMACEN, filtrarPerfil(perfil, opciones.guardarDatosSensibles === true));
}

export async function listarPerfiles(): Promise<ClientProfile[]> {
  const base = await abrirBase();
  const perfiles = await base.getAllFromIndex(ALMACEN, 'ultimoContactoEn');
  return perfiles.reverse();
}

export async function olvidarPerfil(contactId: string): Promise<void> {
  perfilesEnMemoria.delete(contactId);
  const base = await abrirBase();
  await base.delete(ALMACEN, contactId);
}

/** Borra fichas sin actividad en `dias` días. 0 = nunca. Devuelve cuántas borró. */
export async function aplicarRetencion(dias: number): Promise<number> {
  if (!Number.isFinite(dias) || dias <= 0) return 0;

  const base = await abrirBase();
  const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
  const viejas = await base.getAllFromIndex(
    ALMACEN,
    'ultimoContactoEn',
    IDBKeyRange.upperBound(corte),
  );

  const transaccion = base.transaction(ALMACEN, 'readwrite');
  for (const perfil of viejas) {
    perfilesEnMemoria.delete(perfil.contactId);
    await transaccion.store.delete(perfil.contactId);
  }
  await transaccion.done;

  return viejas.length;
}

/** Texto de la ficha para el prompt de sugerencias (resumen + notas). */
export function textoFichaParaPrompt(perfil: ClientProfile, maximo = 3000): string {
  const partes: string[] = [];

  if (perfil.resumen.trim()) partes.push(`Resumen: ${perfil.resumen.trim()}`);
  if (perfil.notas.length > 0) {
    partes.push(
      `Notas del agente:\n${perfil.notas.map((nota) => `- ${nota.texto}`).join('\n')}`,
    );
  }

  return partes.join('\n\n').slice(0, maximo);
}

export type ArchivoPerfiles = {
  version: 1;
  exportadoEn: string;
  perfiles: ClientProfile[];
};

export function serializarPerfiles(
  perfiles: ClientProfile[],
  ahora: string = new Date().toISOString(),
): string {
  const archivo: ArchivoPerfiles = { version: 1, exportadoEn: ahora, perfiles };
  return JSON.stringify(archivo, null, 2);
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function texto(valor: unknown, maximo = 20000): string {
  return typeof valor === 'string' ? valor.slice(0, maximo) : '';
}

function fecha(valor: unknown, respaldo: string): string {
  if (typeof valor !== 'string') return respaldo;
  const fechaValida = new Date(valor);
  return Number.isNaN(fechaValida.getTime()) ? respaldo : fechaValida.toISOString();
}

function normalizarNotas(valor: unknown, ahora: string): NotaCliente[] {
  if (!Array.isArray(valor)) return [];

  return valor
    .map((nota, indice) => {
      if (!esObjeto(nota)) return null;
      const contenido = texto(nota.texto);
      if (!contenido.trim()) return null;
      return {
        id: texto(nota.id) || `importada-${indice}-${ahora}`,
        texto: contenido,
        creadaEn: fecha(nota.creadaEn, ahora),
      };
    })
    .filter((nota): nota is NotaCliente => nota !== null);
}

/** Ids de pasos que cambiaron de nombre en el flujo nuevo (unificado). */
const PASOS_LEGACY: Record<string, string> = {
  s_saludo: 'p_saludo',
  c_esim_mx: 's_valida_equipo',
  c_esim_compatible: 's_valida_equipo',
  c_titular_plan: 'c_facturacion',
  c_cierre: 'c_facturacion',
  c_cierre_prepago: 'c_facturacion',
  c_cierre_prepago_esim: 'c_facturacion',
  n_ofrece_cac: 'n_cac_entrega',
  n_cac_acepta: 'n_cac_entrega',
  n_esim_incompatible: 'n_cac_entrega',
  // La rama de envío a domicilio se retiró (2026-11-28): vuelve al paso CAC.
  n_pide_domicilio: 'n_cac_entrega',
  n_ofrece_domicilio: 'n_cac_entrega',
  n_sin_cobertura: 'n_cac_entrega',
  s_datos_personales_linea_nueva: 's_datos_personales',
  s_datos_personales_prepago: 's_datos_personales',
};

function normalizarPasoId(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const id = PASOS_LEGACY[valor] ?? valor;
  return pasoPorId(id) ? id : null;
}

function normalizarHistorial(valor: unknown): EntradaHistorial[] {
  if (!Array.isArray(valor)) return [];

  return valor
    .map((entrada) => {
      if (!esObjeto(entrada)) return null;
      const stepId = normalizarPasoId(entrada.stepId);
      if (!stepId) return null;
      return {
        en: fecha(entrada.en, new Date().toISOString()),
        stepId,
        ...(typeof entrada.tipificacion === 'string'
          ? { tipificacion: entrada.tipificacion }
          : {}),
      };
    })
    .filter((entrada): entrada is EntradaHistorial => entrada !== null);
}

function normalizarEstadoImportado(
  valor: unknown,
  contactId: string,
): ChatState {
  const base = crearEstadoChat(contactId);
  if (!esObjeto(valor)) return base;

  const stepId = normalizarPasoId(valor.stepId) ?? base.stepId;
  const branch =
    valor.branch === 'portabilidad' || valor.branch === 'linea_nueva'
      ? valor.branch
      : null;
  const producto =
    valor.producto === 'pospago' ||
    valor.producto === 'prepago_porta' ||
    valor.producto === 'prepago_nueva_esim'
      ? valor.producto
      : null;
  const modalidad =
    valor.modalidad === 'esim' || valor.modalidad === 'cac'
      ? valor.modalidad
      : null;

  const captured: ChatState['captured'] = {};
  if (esObjeto(valor.captured)) {
    for (const clave of [
      'curp',
      'correo',
      'cp',
      'dn',
      'dnContacto',
      'contactoAdicional',
      'nombreTitular',
      'nacionalidad',
      'fechaNacimiento',
      'planElegido',
      'calle',
      'numeroExterior',
      'numeroInterior',
      'colonia',
      'cac',
      'fechaEntrega',
      'productoTexto',
    ] as const) {
      const dato = valor.captured[clave];
      if (typeof dato === 'string' && dato) captured[clave] = dato;
    }

    if (valor.captured.titularDistinto === true) {
      captured.titularDistinto = true;
    }

    if (valor.captured.lineaActiva === true) {
      captured.lineaActiva = true;
    }

    if (esIdentificacion(valor.captured.identificacion)) {
      captured.identificacion = valor.captured.identificacion;
    }
  }

  return { ...base, stepId, branch, producto, modalidad, captured };
}

/** Importador tolerante de respaldos de fichas. */
export function parsearPerfiles(
  contenido: string,
  ahora: string = new Date().toISOString(),
): { perfiles: ClientProfile[]; errores: string[]; advertencias: string[] } {
  const errores: string[] = [];
  const advertencias: string[] = [];

  let crudo: unknown;
  try {
    crudo = JSON.parse(contenido);
  } catch {
    return { perfiles: [], errores: ['El archivo no es JSON válido.'], advertencias };
  }

  const lista = Array.isArray(crudo)
    ? crudo
    : esObjeto(crudo) && Array.isArray(crudo.perfiles)
      ? crudo.perfiles
      : null;

  if (!lista) {
    return {
      perfiles: [],
      errores: ['Se esperaba un arreglo de fichas o un objeto con la propiedad "perfiles".'],
      advertencias,
    };
  }

  const porId = new Map<string, ClientProfile>();

  lista.forEach((item, indice) => {
    if (!esObjeto(item)) {
      errores.push(`La ficha ${indice + 1} no es un objeto.`);
      return;
    }

    const contactId = texto(item.contactId, 120).trim();
    if (!contactId) {
      errores.push(`La ficha ${indice + 1} no tiene "contactId".`);
      return;
    }

    if (porId.has(contactId)) {
      advertencias.push(`El contacto "${contactId}" está repetido; se usa el último.`);
    }

    porId.set(contactId, {
      contactId,
      creadoEn: fecha(item.creadoEn, ahora),
      ultimoContactoEn: fecha(item.ultimoContactoEn, ahora),
      state: normalizarEstadoImportado(item.state, contactId),
      notas: normalizarNotas(item.notas, ahora),
      resumen: texto(item.resumen),
      ...(typeof item.resumenActualizadoEn === 'string'
        ? { resumenActualizadoEn: fecha(item.resumenActualizadoEn, ahora) }
        : {}),
      historial: normalizarHistorial(item.historial),
      ...(Array.isArray(item.etiquetas)
        ? {
            etiquetas: item.etiquetas.filter(
              (etiqueta): etiqueta is string => typeof etiqueta === 'string',
            ),
          }
        : {}),
      ...(typeof item.nombreContacto === 'string' && item.nombreContacto.trim()
        ? { nombreContacto: item.nombreContacto.trim() }
        : {}),
    });
  });

  return { perfiles: [...porId.values()], errores, advertencias };
}

export async function importarPerfiles(
  contenido: string,
  opciones: { guardarDatosSensibles?: boolean } = {},
): Promise<{ importados: number; errores: string[]; advertencias: string[] }> {
  const resultado = parsearPerfiles(contenido);
  if (resultado.perfiles.length === 0) {
    return {
      importados: 0,
      errores: resultado.errores,
      advertencias: resultado.advertencias,
    };
  }

  const base = await abrirBase();
  const transaccion = base.transaction(ALMACEN, 'readwrite');
  for (const perfil of resultado.perfiles) {
    const guardado = filtrarPerfil(perfil, opciones.guardarDatosSensibles === true);
    await transaccion.store.put(guardado);
    perfilesEnMemoria.set(perfil.contactId, guardado);
  }
  await transaccion.done;

  return {
    importados: resultado.perfiles.length,
    errores: resultado.errores,
    advertencias: resultado.advertencias,
  };
}
