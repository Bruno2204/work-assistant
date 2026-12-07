import { browser } from 'wxt/browser';
import semilla from '../../json/respuestas_guardadas.json';
import type { FaqItem } from './types';

const CLAVE_FAQS = 'faqs:v1';
/** Huella de la última semilla fusionada, para no resucitar FAQ borradas. */
const CLAVE_SEMILLA_FAQS = 'faqs:semilla';

/** claves de shortcuts.json que no son respuestas al cliente. */
const CLAVES_PLANES = /^(?:\/|\/\*|\/\/)/;
const CLAVES_REGISTRO = new Set(['ccad', 'ccln', 'ccpr', 'ccps']);

export type ResultadoFaqs = {
  faqs: FaqItem[];
  errores: string[];
  advertencias: string[];
};

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function texto(valor: unknown, maximo = 40000): string {
  return typeof valor === 'string' ? valor.slice(0, maximo) : '';
}

function textos(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((item): item is string => typeof item === 'string');
}

function normalizarRespuestaGuardada(valor: unknown, indice: number): FaqItem | null {
  if (!esObjeto(valor)) return null;

  const respuesta = (texto(valor.texto) || texto(valor.respuesta)).trim();
  if (!respuesta) return null;

  const id = texto(valor.id) || `faq-${indice + 1}`;
  const cuandoUsar = texto(valor.cuando_usar).trim() || texto(valor.cuandoUsar).trim();
  const categoria = texto(valor.categoria).trim();
  const pasoFlujo = texto(valor.paso_flujo).trim() || texto(valor.pasoFlujo).trim();
  const revisar = texto(valor.revisar).trim();

  return {
    id,
    preguntas: cuandoUsar ? [cuandoUsar] : textos(valor.preguntas),
    respuesta,
    tags: [categoria, pasoFlujo].filter(Boolean),
    ...(categoria ? { categoria } : {}),
    ...(pasoFlujo ? { pasoFlujo } : {}),
    ...(cuandoUsar ? { cuandoUsar } : {}),
    ...(typeof valor.tipo === 'string' ? { tipo: valor.tipo } : {}),
    estado: valor.estado === 'inactivo' ? 'inactivo' : 'activo',
    ...(typeof valor.trigger === 'string' ? { trigger: valor.trigger } : {}),
    ...(typeof valor.texto_plantilla === 'string'
      ? { textoPlantilla: valor.texto_plantilla }
      : {}),
    ...(Array.isArray(valor.variables) ? { variables: textos(valor.variables) } : {}),
    ...(revisar ? { revisar, revisado: false } : { revisado: true }),
    ...(typeof valor.variante_de === 'string' ? { varianteDe: valor.variante_de } : {}),
  };
}

function normalizarFaqGenerica(valor: unknown, indice: number): FaqItem | null {
  if (!esObjeto(valor)) return null;

  const respuesta = (texto(valor.respuesta) || texto(valor.texto)).trim();
  if (!respuesta) return null;

  return {
    id: texto(valor.id) || `faq-${indice + 1}`,
    preguntas: textos(valor.preguntas),
    respuesta,
    tags: textos(valor.tags),
    ...(typeof valor.categoria === 'string' ? { categoria: valor.categoria } : {}),
    ...(typeof valor.pasoFlujo === 'string' ? { pasoFlujo: valor.pasoFlujo } : {}),
    ...(typeof valor.cuandoUsar === 'string' ? { cuandoUsar: valor.cuandoUsar } : {}),
    ...(typeof valor.tipo === 'string' ? { tipo: valor.tipo } : {}),
    estado: valor.estado === 'inactivo' ? 'inactivo' : 'activo',
    ...(typeof valor.revisar === 'string' ? { revisar: valor.revisar } : {}),
    revisado: valor.revisado !== false && typeof valor.revisar !== 'string',
  };
}

function normalizarShortcuts(crudo: Record<string, unknown>): ResultadoFaqs {
  const faqs: FaqItem[] = [];
  let omitidas = 0;

  for (const [trigger, valor] of Object.entries(crudo)) {
    if (typeof valor !== 'string' || !valor.trim()) continue;
    if (CLAVES_PLANES.test(trigger) || CLAVES_REGISTRO.has(trigger)) {
      omitidas += 1;
      continue;
    }

    faqs.push({
      id: trigger,
      trigger,
      preguntas: [],
      respuesta: valor,
      categoria: 'importada',
      tipo: 'mensaje',
      estado: 'activo',
      revisado: true,
    });
  }

  const advertencias: string[] = [];
  if (omitidas > 0) {
    advertencias.push(
      `Se omitieron ${omitidas} atajos de planes y plantillas de registro del archivo crudo.`,
    );
  }
  advertencias.push(
    'El archivo crudo no trae contexto (cuándo usar, categoría, paso). Conviene importar respuestas_guardadas.json.',
  );

  return { faqs, errores: [], advertencias };
}

function deduplicar(faqs: FaqItem[], advertencias: string[]): FaqItem[] {
  const porId = new Map<string, FaqItem>();
  for (const faq of faqs) {
    if (porId.has(faq.id)) {
      advertencias.push(`El id "${faq.id}" estaba repetido; se usa el último.`);
    }
    porId.set(faq.id, faq);
  }
  return [...porId.values()];
}

/** Acepta respuestas_guardadas.json, un arreglo de FAQ o shortcuts.json crudo. */
export function parsearFaqs(contenido: string): ResultadoFaqs {
  const errores: string[] = [];
  const advertencias: string[] = [];

  let crudo: unknown;
  try {
    crudo = JSON.parse(contenido);
  } catch {
    return { faqs: [], errores: ['El archivo no es JSON válido.'], advertencias };
  }

  if (Array.isArray(crudo)) {
    const faqs = crudo
      .map((item, indice) => normalizarFaqGenerica(item, indice))
      .filter((faq): faq is FaqItem => faq !== null);

    if (faqs.length === 0) errores.push('No se encontraron respuestas válidas.');
    return { faqs: deduplicar(faqs, advertencias), errores, advertencias };
  }

  if (!esObjeto(crudo)) {
    return {
      faqs: [],
      errores: ['Se esperaba un objeto o un arreglo de respuestas.'],
      advertencias,
    };
  }

  if (Array.isArray(crudo.respuestas)) {
    const faqs = crudo.respuestas
      .map((item, indice) => normalizarRespuestaGuardada(item, indice))
      .filter((faq): faq is FaqItem => faq !== null);

    if (faqs.length === 0) errores.push('No se encontraron respuestas válidas.');
    return { faqs: deduplicar(faqs, advertencias), errores, advertencias };
  }

  if (Array.isArray(crudo.faqs)) {
    const faqs = crudo.faqs
      .map((item, indice) => normalizarFaqGenerica(item, indice))
      .filter((faq): faq is FaqItem => faq !== null);

    if (faqs.length === 0) errores.push('No se encontraron respuestas válidas.');
    return { faqs: deduplicar(faqs, advertencias), errores, advertencias };
  }

  const valores = Object.values(crudo);
  if (valores.length > 0 && valores.every((valor) => typeof valor === 'string')) {
    return normalizarShortcuts(crudo);
  }

  return {
    faqs: [],
    errores: [
      'Formato desconocido. Se esperaba "respuestas" (respuestas_guardadas.json), "faqs" o un arreglo.',
    ],
    advertencias,
  };
}

/** ¿Esta FAQ puede usarla la IA? */
export function faqUtilizable(faq: FaqItem): boolean {
  if (faq.estado === 'inactivo') return false;
  if (faq.tipo === 'nota_interna' || faq.tipo === 'fragmento') return false;
  if (faq.revisado === false) return false;
  return faq.respuesta.trim().length > 0;
}

/**
 * Formatea las FAQ para el prompt. Es estático (se cachea) e incluye toda la
 * base activa para que el modelo pueda responder preguntas variadas.
 */
export function faqsParaPrompt(faqs: FaqItem[]): string {
  const utilizables = faqs.filter(faqUtilizable);
  if (utilizables.length === 0) {
    return 'Sin preguntas frecuentes cargadas todavía.';
  }

  return utilizables
    .map((faq) => {
      const referencia = [faq.categoria, faq.pasoFlujo].filter(Boolean).join(' · ');
      const cuando =
        faq.cuandoUsar ||
        faq.preguntas[0] ||
        'Cuando el cliente pregunte algo relacionado.';

      return [
        `### [${faq.id}]${referencia ? ` ${referencia}` : ''}`,
        `Cuándo usar: ${cuando}`,
        `Respuesta: ${faq.respuesta}`,
      ].join('\n');
    })
    .join('\n\n');
}

/** Huella del JSON versionado: cambia solo cuando cambia la semilla. */
function huellaSemilla(): string {
  const texto = JSON.stringify(semilla);
  let hash = 0;
  for (let indice = 0; indice < texto.length; indice += 1) {
    hash = (hash * 31 + texto.charCodeAt(indice)) | 0;
  }
  return `${semilla.version}:${hash}`;
}

function faqsDeSemilla(): FaqItem[] {
  return parsearFaqs(JSON.stringify(semilla)).faqs;
}

/**
 * FAQ retiradas del flujo: aunque sigan en una instalación previa, quedan
 * inactivas. `ccd` y `dd9` ofrecían envío a domicilio y la regla es no
 * mencionarlo nunca (decisión 2026-11-28).
 */
const FAQ_RETIRADAS = new Set(['ccd', 'dd9']);

function retirarFaqs(faqs: FaqItem[]): FaqItem[] {
  let cambiado = false;

  const salida = faqs.map((faq) => {
    if (faq.estado === 'inactivo' || !FAQ_RETIRADAS.has(faq.id)) return faq;
    cambiado = true;
    return { ...faq, estado: 'inactivo' as const };
  });

  return cambiado ? salida : faqs;
}

/** Suma las FAQ nuevas de la semilla sin pisar las editadas en el panel. */
export function agregarFaqsNuevas(
  existentes: FaqItem[],
  nuevas: FaqItem[],
): FaqItem[] {
  const ids = new Set(existentes.map((faq) => faq.id));
  const faltantes = nuevas.filter((faq) => !ids.has(faq.id));
  return faltantes.length > 0 ? [...existentes, ...faltantes] : existentes;
}

/**
 * Lee las FAQ de `chrome.storage.local`.
 * La primera vez siembra `json/respuestas_guardadas.json`; cuando la semilla
 * cambia, agrega solo las FAQ nuevas sin pisar las ediciones del panel.
 */
export async function cargarFaqs(): Promise<FaqItem[]> {
  const datos = await browser.storage.local.get([CLAVE_FAQS, CLAVE_SEMILLA_FAQS]);
  const guardadas: unknown = datos[CLAVE_FAQS];
  const huella = huellaSemilla();
  const semillaActual = faqsDeSemilla();

  if (guardadas === undefined) {
    await guardarFaqs(semillaActual);
    await browser.storage.local.set({ [CLAVE_SEMILLA_FAQS]: huella });
    return semillaActual;
  }

  if (!Array.isArray(guardadas)) {
    throw new Error(
      'Las FAQ guardadas tienen un formato inesperado. Podés importar un respaldo o borrar los datos de la extensión.',
    );
  }

  const existentes = guardadas as FaqItem[];

  // Estas FAQ ya no se usan: se apagan aunque estén activas en el panel.
  const vigentes = retirarFaqs(existentes);

  // Esta versión de la semilla ya se fusionó: se respeta lo que hay en el panel.
  if (datos[CLAVE_SEMILLA_FAQS] === huella) {
    if (vigentes !== existentes) await guardarFaqs(vigentes);
    return vigentes;
  }

  const combinadas = agregarFaqsNuevas(vigentes, semillaActual);
  if (combinadas !== existentes) await guardarFaqs(combinadas);
  await browser.storage.local.set({ [CLAVE_SEMILLA_FAQS]: huella });

  return combinadas;
}

export async function guardarFaqs(faqs: FaqItem[]): Promise<void> {
  await browser.storage.local.set({ [CLAVE_FAQS]: faqs });
}

/** Combina por id: las importadas pisan a las existentes. */
export function fusionarFaqs(existentes: FaqItem[], importadas: FaqItem[]): FaqItem[] {
  const porId = new Map(existentes.map((faq) => [faq.id, faq]));
  for (const faq of importadas) porId.set(faq.id, faq);
  return [...porId.values()];
}
