import { INICIO_MENSAJE_GESTION } from './flujo';
import { planCorto } from './producto';
import type { MensajeChat } from './respondio';
import type { DatosCapturados, Producto } from './types';

/**
 * Follows de seguimiento (docs/flujo-venta.md §10).
 *
 * Si el último mensaje del hilo es del agente y pasan 5 minutos sin respuesta
 * del cliente, la ficha ofrece copiar un follow. Nunca se envía solo: el
 * agente lo copia, lo pega en Respond.io y lo manda.
 *
 * Son hasta 3 follows para quien ya brindó al menos un dato y solo 1 para quien
 * no brindó nada. Un follow que ya aparece en el chat no se vuelve a ofrecer.
 */

export const ESPERA_FOLLOW_MS = 5 * 60 * 1000;
export const MAX_FOLLOWS_CON_DATOS = 3;
export const MAX_FOLLOWS_SIN_DATOS = 1;

export type Follow = {
  /** Identificador estable para no repetirlo entre categorías. */
  clave: string;
  /** Texto literal que se copia al portapapeles. */
  texto: string;
};

// ---------------------------------------------------------------------------
// Textos literales. No corregir tildes, emojis ni mayúsculas sin confirmarlo:
// son mensajes que se envían tal cual.
// ---------------------------------------------------------------------------

export const FOLLOW_BENEFICIOS: Follow = {
  clave: 'beneficios',
  texto:
    '¡Disfruta nuestros beneficios!, con tu linea, obtendrás también HotSpot, Roaming Internacional, y Redes Sociales Ilimitadas ¿Lo aprovechas y continuamos tu proceso?',
};

export const FOLLOW_DESCUENTO: Follow = {
  clave: 'descuento-50',
  texto:
    '¿Sigues aqui? Recuerda que contratando tu linea en este momento te brindamos 50% de descuento en tu plan',
};

export const FOLLOW_MCAFEE: Follow = {
  clave: 'mcafee',
  texto:
    '🛡️ ¡Navega seguro! Al contratar tu Plan, te llevas McAfee GRATIS durante los primeros 2 meses.',
};

export const FOLLOW_MAS_DATOS: Follow = {
  clave: 'mas-datos',
  texto:
    '¡Más datos, más libertad! 🌐 Disfruta GB adicionales para todo lo que te gusta hacer en línea. 💥 ¿Continuamos con el proceso?',
};

/**
 * El mismo follow sirve para planes y recargas: es uno solo, no dos. Por eso
 * vive una única vez y las listas lo comparten.
 */
export const FOLLOW_APP_10GB: Follow = {
  clave: 'app-10gb',
  texto: `🎁 Tenemos un beneficio para tu línea: al registrarte en la app Movistar Mx recibirás 10 GB extra durante 3 meses, sin costo adicional.

¿Te gustaría aprovecharlo?`,
};

export const FOLLOW_RECARGA: Follow = {
  clave: 'recarga',
  texto:
    '📲 ¡Aprovecha ya! Activa tu recarga, disfruta tus GB y empieza a acumular puntos para consentirte con café, donas, transporte o cine 🎁.',
};

export const FOLLOW_RAPIDO: Follow = {
  clave: 'rapido',
  texto:
    '¿Continuas en linea? El proceso es Super Rápido y sencillo, finalizamos en minutos. Además, si realizas el proceso por este canal, no pagarás nada por la SIM',
};

export const FOLLOW_PLAN_11_16: Follow = {
  clave: 'plan-11-16',
  texto:
    '¿Sigues aqui? No te pierdas los beneficios que tenemos para ti, ademas del 50% de descuento te duplicamos los GBs los primeros meses',
};

export const FOLLOW_PLAN_13: Follow = {
  clave: 'plan-13',
  texto:
    '¡Recuerda que al contratar el Plan PRO 13, te brindamos datos ilimitados durante 12 meses! ¿Te gustaría aprovechar este beneficio?',
};

export const FOLLOW_PLAN_20_30: Follow = {
  clave: 'plan-20-30',
  texto:
    '✨ Recuerda que contratando ahora, puedes aprovechar nuestra promoción de GB ilimitados los primeros meses y disfrutar de todos tus beneficios sin preocuparte por consumir tus datos. ¿Te gustaría continuar con la contratación?',
};

/** Orden de los follows genéricos para cualquier plan. */
const GENERICOS_PLANES: Follow[] = [
  FOLLOW_BENEFICIOS,
  FOLLOW_DESCUENTO,
  FOLLOW_MCAFEE,
  FOLLOW_MAS_DATOS,
  FOLLOW_APP_10GB,
];

/** Orden de los follows para recargas (prepago). */
const PREPAGO: Follow[] = [
  FOLLOW_APP_10GB,
  FOLLOW_RECARGA,
  FOLLOW_RAPIDO,
  FOLLOW_MAS_DATOS,
];

const TODOS: Follow[] = [
  ...GENERICOS_PLANES,
  FOLLOW_RECARGA,
  FOLLOW_RAPIDO,
  FOLLOW_PLAN_11_16,
  FOLLOW_PLAN_13,
  FOLLOW_PLAN_20_30,
];

export type FollowPendiente = Follow & {
  /** Follow 1 de 3, 2 de 3… */
  numero: number;
  /** 3 si el cliente ya brindó algún dato; 1 si no brindó nada. */
  maximo: number;
};

/** Normaliza para comparar sin depender de tildes, emojis ni puntuación. */
export function normalizarFollow(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const INICIO_GESTION_NORMALIZADO = normalizarFollow(INICIO_MENSAJE_GESTION);

/**
 * true si el mensaje contiene el inicio de la gestión ("¡Tu gestión está en
 * proceso!"). Con la gestión enviada la venta ya terminó: no corresponde
 * follow.
 */
export function esMensajeGestion(texto: string): boolean {
  return normalizarFollow(texto).includes(INICIO_GESTION_NORMALIZADO);
}

function coincideFollow(enviado: string, follow: string): boolean {
  if (enviado === follow) return true;
  // El agente puede pegar el follow con algo antes o después; lo que importa
  // es que el texto completo esté en el mensaje. Una frase suelta no cuenta.
  return enviado.includes(follow);
}

/** Claves de los follows que ya aparecen como mensajes salientes del chat. */
export function detectarFollowsEnviados(mensajes: MensajeChat[]): string[] {
  const normas = TODOS.map((follow) => ({
    clave: follow.clave,
    texto: normalizarFollow(follow.texto),
  }));

  const enviados = new Set<string>();

  for (const mensaje of mensajes) {
    if (mensaje.direccion !== 'saliente') continue;
    const texto = normalizarFollow(mensaje.texto);
    if (!texto) continue;

    for (const follow of normas) {
      if (coincideFollow(texto, follow.texto)) enviados.add(follow.clave);
    }
  }

  return [...enviados];
}

/**
 * "Al menos un dato": cualquier dato confirmado por el cliente. La etiqueta de
 * Producto se arma sola con el plan y la rama, así que no cuenta como aporte.
 */
export function tieneDatosCliente(captured: DatosCapturados): boolean {
  return Object.entries(captured).some(
    ([clave, valor]) => clave !== 'productoTexto' && Boolean(valor),
  );
}

/** Follows que corresponden según producto y plan, en el orden en que se ofrecen. */
export function followsParaEstado(args: {
  producto: Producto | null;
  planElegido?: string;
}): Follow[] {
  const elegido = (args.planElegido ?? '').toLowerCase();

  if (
    args.producto === 'prepago_porta' ||
    args.producto === 'prepago_nueva_esim' ||
    /prepago|recarga/.test(elegido)
  ) {
    return PREPAGO;
  }

  const corto = args.planElegido ? planCorto(args.planElegido) : '';
  const numero = /^\d+$/.test(corto) ? Number(corto) : null;

  if (numero === 11 || numero === 16) {
    return [FOLLOW_PLAN_11_16, ...GENERICOS_PLANES];
  }

  if (numero === 13) {
    return [FOLLOW_PLAN_13, ...GENERICOS_PLANES];
  }

  if (numero === 20 || numero === 30) {
    return [FOLLOW_PLAN_20_30, ...GENERICOS_PLANES];
  }

  return GENERICOS_PLANES;
}

/**
 * Follow que corresponde ofrecer ahora, o null si todavía no pasaron los 5
 * minutos, si el cliente respondió, si ya se alcanzó el máximo o si ya se
 * mandaron todos los disponibles.
 *
 * Se usa la hora que muestra Respond.io (`enviadoEn`); si el DOM no la trae,
 * se cae a `recibidoEn`, el momento en que el content script vio el mensaje.
 */
export function followPendiente(args: {
  mensajes: MensajeChat[];
  captured: DatosCapturados;
  producto: Producto | null;
  planElegido?: string;
  /** Claves ya enviadas que se recuerdan en la ficha. */
  enviados?: string[];
  ahora?: number;
  esperaMs?: number;
}): FollowPendiente | null {
  // Con la gestión ya enviada no se revisa la hora ni se ofrece follow.
  const gestionEnviada = args.mensajes.some(
    (mensaje) =>
      mensaje.direccion === 'saliente' && esMensajeGestion(mensaje.texto),
  );
  if (gestionEnviada) return null;

  const ultimo = args.mensajes[args.mensajes.length - 1];
  if (!ultimo || ultimo.direccion !== 'saliente') return null;

  const referencia =
    typeof ultimo.enviadoEn === 'number' ? ultimo.enviadoEn : ultimo.recibidoEn;
  if (typeof referencia !== 'number') return null;

  const ahora = args.ahora ?? Date.now();
  const espera = args.esperaMs ?? ESPERA_FOLLOW_MS;
  if (ahora - referencia < espera) return null;

  const maximo = tieneDatosCliente(args.captured)
    ? MAX_FOLLOWS_CON_DATOS
    : MAX_FOLLOWS_SIN_DATOS;

  const enviados = new Set([
    ...(args.enviados ?? []),
    ...detectarFollowsEnviados(args.mensajes),
  ]);

  if (enviados.size >= maximo) return null;

  const candidatos = followsParaEstado({
    producto: args.producto,
    planElegido: args.planElegido,
  });

  const siguiente = candidatos.find((follow) => !enviados.has(follow.clave));
  if (!siguiente) return null;

  return { ...siguiente, numero: enviados.size + 1, maximo };
}
