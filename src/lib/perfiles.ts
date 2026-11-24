import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  crearEstadoChat,
  type ChatState,
  type ClientProfile,
  type EntradaHistorial,
  type NotaCliente,
} from './chat';
import { pasoPorId } from './flujo';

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

function abrirBase(): Promise<IDBPDatabase<EsquemaFichas>> {
  conexion ??= openDB<EsquemaFichas>(NOMBRE_DB, VERSION, {
    upgrade(base) {
      const almacen = base.createObjectStore(ALMACEN, { keyPath: 'contactId' });
      almacen.createIndex('ultimoContactoEn', 'ultimoContactoEn');
    },
  });

  return conexion;
}

/** Solo se guarda el plan si los datos sensibles están desactivados (SPEC §4.5). */
export function filtrarPerfil(
  perfil: ClientProfile,
  guardarDatosSensibles: boolean,
): ClientProfile {
  const capturados = { ...perfil.state.captured };
  // El NIP nunca se persiste, con ningún ajuste.
  delete capturados.nip;

  if (guardarDatosSensibles) {
    return { ...perfil, state: { ...perfil.state, captured: capturados } };
  }

  const capturadosPermitidos: ClientProfile['state']['captured'] = {};
  if (capturados.planElegido) capturadosPermitidos.planElegido = capturados.planElegido;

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
  const ahora = new Date().toISOString();

  if (existente) {
    const actualizado: ClientProfile = {
      ...existente,
      ultimoContactoEn: ahora,
      ...(nombreContacto ? { nombreContacto } : {}),
    };
    await base.put(ALMACEN, actualizado);
    return actualizado;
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

  await base.put(ALMACEN, nuevo);
  return nuevo;
}

export async function guardarPerfil(
  perfil: ClientProfile,
  opciones: { guardarDatosSensibles?: boolean } = {},
): Promise<void> {
  const base = await abrirBase();
  await base.put(ALMACEN, filtrarPerfil(perfil, opciones.guardarDatosSensibles === true));
}

export async function listarPerfiles(): Promise<ClientProfile[]> {
  const base = await abrirBase();
  const perfiles = await base.getAllFromIndex(ALMACEN, 'ultimoContactoEn');
  return perfiles.reverse();
}

export async function olvidarPerfil(contactId: string): Promise<void> {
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

function normalizarHistorial(valor: unknown): EntradaHistorial[] {
  if (!Array.isArray(valor)) return [];

  return valor
    .map((entrada) => {
      if (!esObjeto(entrada)) return null;
      if (typeof entrada.stepId !== 'string' || !pasoPorId(entrada.stepId)) return null;
      return {
        en: fecha(entrada.en, new Date().toISOString()),
        stepId: entrada.stepId,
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

  const stepId =
    typeof valor.stepId === 'string' && pasoPorId(valor.stepId)
      ? valor.stepId
      : base.stepId;
  const branch =
    valor.branch === 'portabilidad' || valor.branch === 'linea_nueva'
      ? valor.branch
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
      'planElegido',
    ] as const) {
      const dato = valor.captured[clave];
      if (typeof dato === 'string' && dato) captured[clave] = dato;
    }
  }

  return { ...base, stepId, branch, captured };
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
    await transaccion.store.put(
      filtrarPerfil(perfil, opciones.guardarDatosSensibles === true),
    );
  }
  await transaccion.done;

  return {
    importados: resultado.perfiles.length,
    errores: resultado.errores,
    advertencias: resultado.advertencias,
  };
}
