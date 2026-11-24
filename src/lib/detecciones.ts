import { buscarCurps } from './curp';
import type { MensajeChat } from './respondio';
import { normalizarParaCurp, soloDigitos } from './normalizar';
import { PATRON_CORREO, PATRON_DN } from './patrones';

/** Detectores por reglas (SPEC §7). Sin IA. */

export type TipoDato = 'curp' | 'correo' | 'cp' | 'dn' | 'nip' | 'codigo';

export type Deteccion = {
  tipo: TipoDato;
  valor: string;
  /** true si se detectó sin el paso del flujo que lo pide (SPEC §7). */
  contextual: boolean;
  /** Solo para códigos SMS: fecha de vigencia tal como vino. */
  vigencia?: string;
};

export const ETIQUETAS_DATO: Record<TipoDato, string> = {
  curp: 'CURP',
  correo: 'Correo',
  cp: 'Código postal',
  dn: 'Número a portar (DN)',
  nip: 'NIP',
  codigo: 'Código SMS',
};

const PASOS_PORTABILIDAD = new Set(['p_dn', 'p_linea_activa', 'p_nip']);

export type OpcionesDeteccion = {
  /** Paso actual del flujo; en M4 todavía es null y se usa el contexto del texto. */
  pasoActual?: string | null;
};

function normalizarDn(valor: string): string {
  const digitos = soloDigitos(valor);
  return digitos.length === 12 && digitos.startsWith('52') ? digitos.slice(2) : digitos;
}

export function detectarDatos(
  texto: string,
  opciones: OpcionesDeteccion = {},
): Deteccion[] {
  const paso = opciones.pasoActual ?? null;
  const resultados: Deteccion[] = [];
  const vistos = new Set<string>();

  const agregar = (deteccion: Deteccion) => {
    const clave = `${deteccion.tipo}:${deteccion.valor}`;
    if (vistos.has(clave)) return;
    vistos.add(clave);
    resultados.push(deteccion);
  };

  // CURP: siempre, en cualquier posición del mensaje.
  for (const coincidencia of buscarCurps(texto)) {
    agregar({
      tipo: 'curp',
      valor: normalizarParaCurp(coincidencia.valor),
      contextual: false,
    });
  }

  // Correo: siempre.
  for (const coincidencia of texto.matchAll(new RegExp(`\\b${PATRON_CORREO}\\b`, 'gi'))) {
    agregar({ tipo: 'correo', valor: coincidencia[0].trim(), contextual: false });
  }

  // Código postal: solo si el mensaje es únicamente 5 dígitos o el paso lo pide.
  const mensajeSoloCp = /^\s*\d{5}\s*$/.test(texto);
  if (mensajeSoloCp || paso === 'n_ofrece_cac') {
    for (const coincidencia of texto.matchAll(/\b\d{5}\b/g)) {
      agregar({
        tipo: 'cp',
        valor: coincidencia[0],
        contextual: !mensajeSoloCp,
      });
    }
  }

  // DN: cualquier número de 10 dígitos; contextual si no estamos en portabilidad.
  const enPortabilidad = paso !== null && PASOS_PORTABILIDAD.has(paso);
  for (const coincidencia of texto.matchAll(new RegExp(PATRON_DN, 'g'))) {
    agregar({
      tipo: 'dn',
      valor: normalizarDn(coincidencia[0]),
      contextual: !enPortabilidad,
    });
  }

  // NIP etiquetado: sirve aunque el paso todavía no esté implementado.
  for (const coincidencia of texto.matchAll(/\bnip\s*:?\s*(\d{4})\b/gi)) {
    agregar({
      tipo: 'nip',
      valor: coincidencia[1]!,
      contextual: paso !== 'p_nip',
    });
  }

  // NIP: 4 dígitos sueltos solo cuando el paso lo está pidiendo.
  if (paso === 'p_nip') {
    for (const coincidencia of texto.matchAll(/(?<!\d)\d{4}(?!\d)/g)) {
      agregar({ tipo: 'nip', valor: coincidencia[0], contextual: false });
    }
  }

  // Código SMS con vigencia: "6904 con vigencia 28/11/26".
  for (const coincidencia of texto.matchAll(
    /(?<!\d)(\d{4})\s*(?:con\s+)?vigencia\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/gi,
  )) {
    agregar({
      tipo: 'codigo',
      valor: coincidencia[1]!,
      vigencia: coincidencia[2],
      contextual: false,
    });
  }

  // Si el mismo valor ya se reportó como código SMS, no se repite como NIP.
  const codigos = new Set(
    resultados.filter((deteccion) => deteccion.tipo === 'codigo').map((d) => d.valor),
  );
  return resultados.filter(
    (deteccion) => !(deteccion.tipo === 'nip' && codigos.has(deteccion.valor)),
  );
}

/** Detecta en los mensajes del cliente, del más nuevo al más viejo y sin repetir. */
export function detectarEnMensajes(
  mensajes: MensajeChat[],
  pasoActual: string | null = null,
): Deteccion[] {
  const vistos = new Set<string>();
  const resultados: Deteccion[] = [];

  for (const mensaje of [...mensajes].reverse()) {
    if (mensaje.direccion !== 'entrante') continue;

    for (const deteccion of detectarDatos(mensaje.texto, { pasoActual })) {
      const clave = `${deteccion.tipo}:${deteccion.valor}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      resultados.push(deteccion);
    }
  }

  return resultados;
}
