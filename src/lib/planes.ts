import type { Plan, TipoOferta } from './types';

/**
 * Helpers puros del editor de planes: creación, duplicado, export/import.
 * No tocan `chrome.storage`, por eso se pueden probar con Vitest.
 */

/** Formato del archivo que se exporta (y que el importador acepta). */
export type ArchivoPlanes = {
  version: 1;
  exportadoEn: string;
  planes: Plan[];
};

export type ResultadoImportacion = {
  planes: Plan[];
  advertencias: string[];
  errores: string[];
};

export function crearPlanVacio(ahora: string = new Date().toISOString()): Plan {
  return {
    id: '',
    nombre: '',
    tipo: 'pospago',
    precioPrimerMes: '',
    precioDespues: '',
    activo: true,
    textoCliente: '',
    notasInternas: '',
    actualizadoEn: ahora,
  };
}

function normalizarTextoPlan(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Variantes con las que el cliente puede nombrar un plan:
 * "PRO 30", "PRO30", "PLAN PRO 30", "PRO 13" (para PRO 13 ILIMITADO).
 * No se agregan números sueltos para no confundir precios o días.
 */
function variantesPlan(plan: Plan): string[] {
  const nombre = normalizarTextoPlan(plan.nombre);
  const sinPlan = nombre.replace(/^PLAN\s+/, '');
  const id = normalizarTextoPlan(plan.id);
  const variantes = new Set<string>([nombre, sinPlan, id]);

  const pro = sinPlan.match(/^PRO\s+(.+)$/)?.[1];
  if (pro) {
    const numero = pro.match(/^(\d+)/)?.[1];
    if (numero) {
      variantes.add(`PRO ${numero}`);
      variantes.add(`PRO${numero}`);
      variantes.add(`PRO ${numero} ILIMITADO`);
      variantes.add(`PRO${numero} ILIMITADO`);
    } else {
      variantes.add(sinPlan);
      variantes.add(sinPlan.replace(/\s+/g, ''));
    }
  }

  return [...variantes].filter((variante) => variante.length >= 4);
}

/** Planes mencionados en un texto, sin inventar: solo nombres/ids de la base. */
export function detectarPlanes(texto: string, planes: Plan[]): Plan[] {
  const normalizado = normalizarTextoPlan(texto);
  const encontrados = new Map<string, Plan>();

  for (const plan of planes) {
    for (const variante of variantesPlan(plan)) {
      const expresion = new RegExp(`\\b${escaparRegex(variante)}\\b`);
      if (expresion.test(normalizado)) {
        encontrados.set(plan.id, plan);
        break;
      }
    }
  }

  return [...encontrados.values()];
}

/** "PLAN PRO 13 ILIMITADO" → "Pro 13 ILIMITADO" (solo para mostrar). */
export function nombreVisiblePlan(nombre: string): string {
  return nombre
    .replace(/^PLAN\s+/i, '')
    .replace(/\bPRO\b/gi, 'Pro')
    .trim();
}

/** "PLAN PRO 20" → "plan-pro-20" (sin acentos ni signos). */
export function slugDeNombre(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  return base || 'plan';
}

/** Devuelve un id que no choque con los planes existentes. */
export function idUnico(base: string, existentes: Plan[]): string {
  const ids = new Set(existentes.map((plan) => plan.id));
  if (!ids.has(base)) return base;

  let sufijo = 2;
  while (ids.has(`${base}-${sufijo}`)) sufijo += 1;
  return `${base}-${sufijo}`;
}

/** Copia de un plan, inactiva y con "(copia)" en el nombre, para no usarla sin revisar. */
export function duplicarPlan(
  plan: Plan,
  existentes: Plan[],
  ahora: string = new Date().toISOString(),
): Plan {
  const base = `${plan.id.replace(/-copia(-\d+)?$/, '')}-copia`;

  return {
    ...plan,
    id: idUnico(base, existentes),
    nombre: `${plan.nombre} (copia)`,
    activo: false,
    actualizadoEn: ahora,
  };
}

/** Sobrescribe por id y agrega los que no existían (conserva el orden actual). */
export function fusionarPlanes(existentes: Plan[], importados: Plan[]): Plan[] {
  const porId = new Map(importados.map((plan) => [plan.id, plan]));

  const resultado = existentes.map((plan) => porId.get(plan.id) ?? plan);
  for (const plan of importados) {
    if (!existentes.some((existente) => existente.id === plan.id)) {
      resultado.push(plan);
    }
  }

  return resultado;
}

/**
 * Agrega las ofertas nuevas del seed que todavía no están guardadas, sin pisar
 * las que el agente ya editó. Sirve para que las recargas aparezcan aunque el
 * `chrome.storage.local` se haya sembrado antes de que existieran.
 */
export function agregarPlanesFaltantes(existentes: Plan[], semillas: Plan[]): Plan[] {
  const ids = new Set(existentes.map((plan) => plan.id));
  const faltantes = semillas.filter((plan) => !ids.has(plan.id));
  return faltantes.length > 0 ? [...existentes, ...faltantes] : existentes;
}

/**
 * Migra el texto viejo del PRO 13 ("Bono ilimitado...") al vigente del seed,
 * solo si el agente no lo editó. Si ya no tiene esa redacción, se respeta.
 */
export function actualizarTextoPro13(existentes: Plan[], semilla: Plan): Plan[] {
  let cambio = false;

  const resultado = existentes.map((plan) => {
    if (plan.id !== 'pro-13' || !plan.textoCliente.includes('Bono ilimitado')) {
      return plan;
    }

    cambio = true;
    return {
      ...plan,
      textoCliente: semilla.textoCliente,
      actualizadoEn: semilla.actualizadoEn,
    };
  });

  return cambio ? resultado : existentes;
}

export function exportarPlanesJSON(
  planes: Plan[],
  ahora: string = new Date().toISOString(),
): string {
  const archivo: ArchivoPlanes = { version: 1, exportadoEn: ahora, planes };
  return JSON.stringify(archivo, null, 2);
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' ? valor : null;
}

function fechaISO(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.trim() === '') return null;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function esTipoOferta(valor: unknown): valor is TipoOferta {
  return (
    valor === 'pospago' ||
    valor === 'prepago_porta' ||
    valor === 'prepago_nueva_esim'
  );
}

/** Valida un plan ya guardado (para no romper la UI si el storage quedó raro). */
export function esPlan(valor: unknown): valor is Plan {
  if (!esObjeto(valor)) return false;
  return (
    typeof valor.id === 'string' &&
    typeof valor.nombre === 'string' &&
    (valor.tipo === undefined || esTipoOferta(valor.tipo)) &&
    typeof valor.precioPrimerMes === 'string' &&
    typeof valor.precioDespues === 'string' &&
    typeof valor.activo === 'boolean' &&
    typeof valor.textoCliente === 'string' &&
    (valor.soloLineaNueva === undefined ||
      typeof valor.soloLineaNueva === 'boolean') &&
    typeof valor.actualizadoEn === 'string' &&
    (valor.notasInternas === undefined || typeof valor.notasInternas === 'string')
  );
}

function normalizarPlanImportado(
  valor: unknown,
  posicion: number,
  ahora: string,
): { plan: Plan | null; advertencias: string[]; errores: string[] } {
  const advertencias: string[] = [];
  const errores: string[] = [];

  if (!esObjeto(valor)) {
    return { plan: null, advertencias, errores: [`El plan ${posicion} no es un objeto.`] };
  }

  const nombre = texto(valor.nombre)?.trim();
  if (!nombre) {
    errores.push(`El plan ${posicion} no tiene "nombre".`);
  }

  const textoCliente = texto(valor.textoCliente);
  if (!textoCliente || textoCliente.trim() === '') {
    errores.push(`El plan ${posicion} no tiene "textoCliente".`);
  }

  if (!nombre || !textoCliente) {
    return { plan: null, advertencias, errores };
  }

  let id = texto(valor.id)?.trim() ?? '';
  if (!id) {
    id = slugDeNombre(nombre);
    advertencias.push(`El plan "${nombre}" no traía id; se generó "${id}".`);
  }

  let actualizadoEn = ahora;
  if (valor.actualizadoEn !== undefined) {
    const fecha = fechaISO(valor.actualizadoEn);
    if (fecha) {
      actualizadoEn = fecha;
    } else {
      advertencias.push(`El plan "${nombre}" traía una fecha inválida; se usó la fecha actual.`);
    }
  }

  let activo = true;
  if (valor.activo !== undefined) {
    if (typeof valor.activo === 'boolean') {
      activo = valor.activo;
    } else {
      advertencias.push(`El plan "${nombre}" traía "activo" inválido; se asumió activo.`);
    }
  }

  const notas = texto(valor.notasInternas);
  const soloLineaNueva = valor.soloLineaNueva === true;

  let tipo: TipoOferta = 'pospago';
  if (valor.tipo !== undefined) {
    if (esTipoOferta(valor.tipo)) {
      tipo = valor.tipo;
    } else {
      advertencias.push(
        `La oferta "${nombre}" traía un "tipo" inválido; se asumió pospago.`,
      );
    }
  }

  return {
    plan: {
      id,
      nombre,
      tipo,
      precioPrimerMes: texto(valor.precioPrimerMes) ?? '',
      precioDespues: texto(valor.precioDespues) ?? '',
      activo,
      textoCliente,
      ...(soloLineaNueva ? { soloLineaNueva } : {}),
      ...(notas ? { notasInternas: notas } : {}),
      actualizadoEn,
    },
    advertencias,
    errores,
  };
}

/**
 * Importador tolerante:
 * - acepta un arreglo de planes o un objeto `{ planes: [...] }` (lo que exportamos);
 * - completa campos faltantes razonables y avisa lo que no pudo mapear.
 */
export function parsearImportacion(
  textoArchivo: string,
  ahora: string = new Date().toISOString(),
): ResultadoImportacion {
  const advertencias: string[] = [];
  const errores: string[] = [];

  let crudo: unknown;
  try {
    crudo = JSON.parse(textoArchivo);
  } catch {
    return {
      planes: [],
      advertencias,
      errores: ['El archivo no es JSON válido.'],
    };
  }

  const lista = Array.isArray(crudo)
    ? crudo
    : esObjeto(crudo) && Array.isArray(crudo.planes)
      ? crudo.planes
      : null;

  if (!lista) {
    return {
      planes: [],
      advertencias,
      errores: ['Se esperaba un arreglo de planes o un objeto con la propiedad "planes".'],
    };
  }

  if (lista.length === 0) {
    advertencias.push('El archivo no contiene planes.');
  }

  const porId = new Map<string, Plan>();

  lista.forEach((item, indice) => {
    const resultado = normalizarPlanImportado(item, indice + 1, ahora);
    advertencias.push(...resultado.advertencias);
    errores.push(...resultado.errores);

    if (!resultado.plan) return;
    if (porId.has(resultado.plan.id)) {
      advertencias.push(
        `El id "${resultado.plan.id}" está repetido en el archivo; se usó el último.`,
      );
    }
    porId.set(resultado.plan.id, resultado.plan);
  });

  return { planes: [...porId.values()], advertencias, errores };
}
