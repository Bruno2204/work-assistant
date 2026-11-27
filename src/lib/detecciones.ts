import { buscarCurps } from './curp';
import { parsearBloqueCurp, type DatosCurpBloque } from './curpBloque';
import type { MensajeChat } from './respondio';
import { normalizarParaCurp, soloDigitos } from './normalizar';
import { PATRON_CORREO, PATRON_DN } from './patrones';

/** Detectores por reglas (SPEC §7). Sin IA. */

export type TipoDato =
  | 'curp'
  | 'nombre'
  | 'nacionalidad'
  | 'fechaNacimiento'
  | 'plan'
  | 'prepago'
  | 'linea_nueva'
  | 'esim'
  | 'cac'
  | 'correo'
  | 'cp'
  | 'dn'
  | 'nip'
  | 'codigo';

export type Deteccion = {
  tipo: TipoDato;
  valor: string;
  /** true si se detectó sin el paso del flujo que lo pide (SPEC §7). */
  contextual: boolean;
  /** Fecha de vigencia tal como vino (NIP o código SMS). */
  vigencia?: string;
  /** Bloque completo pegado (CURP + nombre + nacionalidad + fecha). */
  bloqueCurp?: DatosCurpBloque;
};

export const ETIQUETAS_DATO: Record<TipoDato, string> = {
  curp: 'CURP',
  nombre: 'Nombre del titular',
  nacionalidad: 'Nacionalidad',
  fechaNacimiento: 'Fecha de nacimiento',
  plan: 'Plan detectado',
  prepago: 'Prepago detectado',
  linea_nueva: 'Línea nueva detectada',
  esim: 'eSIM detectado',
  cac: 'SIM física / CAC detectado',
  correo: 'Correo',
  cp: 'Código postal',
  dn: 'Número a portar (DN)',
  nip: 'NIP',
  codigo: 'Código SMS',
};

const PASOS_PORTABILIDAD = new Set(['p_dn', 'p_linea_activa', 'p_nip']);

/** Pasos en los que se está pidiendo un código postal. */
const PASOS_CP = new Set([
  's_datos_personales',
  'n_cac_entrega',
  'c_facturacion',
]);

export type OpcionesDeteccion = {
  /** Paso actual del flujo; en M4 todavía es null y se usa el contexto del texto. */
  pasoActual?: string | null;
};

/** Fecha de vigencia tal como la dicta el cliente ("vigente al 30-11-26"). */
export function vigenciaDeTexto(texto: string): string | undefined {
  return texto.match(
    /\b(?:vigencia|vigente|vence|válido|valido)\b[^\d]{0,20}(?<!\d)(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})(?!\d)/i,
  )?.[1];
}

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

  // Bloque pegado con CURP + nombre(s) + apellidos: se usa el nombre para el cierre.
  const bloque = parsearBloqueCurp(texto);
  if (bloque) {
    const curpDelBloque = resultados.find(
      (deteccion) => deteccion.tipo === 'curp' && deteccion.valor === bloque.curp,
    );
    if (curpDelBloque) curpDelBloque.bloqueCurp = bloque;

    agregar({
      tipo: 'nombre',
      valor: bloque.nombreCompleto,
      contextual: false,
    });

    if (bloque.nacionalidad) {
      agregar({
        tipo: 'nacionalidad',
        valor: bloque.nacionalidad,
        contextual: false,
      });
    }

    if (bloque.fechaNacimiento) {
      agregar({
        tipo: 'fechaNacimiento',
        valor: bloque.fechaNacimiento,
        contextual: false,
      });
    }
  }

  // Prepago: "recarga(s)" o el propio término sugieren producto prepago.
  if (/\b(prepago|recargas?)\b/i.test(texto)) {
    agregar({ tipo: 'prepago', valor: 'prepago', contextual: false });
  }

  // Pistas de modalidad: el agente decide si confirma cada una.
  if (/\b(nueva|nuevo|nuevas|nuevos)\b/i.test(texto)) {
    agregar({ tipo: 'linea_nueva', valor: 'línea nueva', contextual: false });
  }

  if (/\be-?sim\b/i.test(texto)) {
    agregar({ tipo: 'esim', valor: 'eSIM', contextual: false });
  }

  if (/\bsim\s+f[ií]sica\b|\bcentro\s+de\s+atenci[oó]n\b|\bcac\b/i.test(texto)) {
    agregar({ tipo: 'cac', valor: 'SIM física / CAC', contextual: false });
  }

  // Correo: siempre.
  for (const coincidencia of texto.matchAll(new RegExp(`\\b${PATRON_CORREO}\\b`, 'gi'))) {
    agregar({ tipo: 'correo', valor: coincidencia[0].trim(), contextual: false });
  }

  // Código postal: solo si el mensaje es únicamente 5 dígitos o el paso lo pide.
  const mensajeSoloCp = /^\s*\d{5}\s*$/.test(texto);
  if (mensajeSoloCp || (paso !== null && PASOS_CP.has(paso))) {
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

  // Vigencia del NIP/código: "vigencia 28/11/26" o "vigente al 30-11-26".
  const vigencia = vigenciaDeTexto(texto);

  // NIP etiquetado: "NIP: 9357", "NIP ES 9357", "NIP 9357" (también con saltos).
  const nipsEtiquetados: string[] = [];
  for (const coincidencia of texto.matchAll(
    /\bnip\b[^\d]{0,25}(?<!\d)(\d{4})(?!\d)/gi,
  )) {
    const valor = coincidencia[1]!;
    nipsEtiquetados.push(valor);
    agregar({
      tipo: 'nip',
      valor,
      contextual: paso !== 'p_nip',
      ...(vigencia ? { vigencia } : {}),
    });
  }

  // NIP suelto: una línea con exactamente 4 dígitos, ni más ni menos.
  // Fuera de p_nip se sugiere igual, marcado como contextual, para que el
  // agente no lo copie a mano cuando el paso visible se quedó atrás.
  // El cliente suele pegar varios datos en un mismo mensaje (DN, NIP y correo,
  // cada uno en su línea): en ese caso se acepta el NIP aunque no sea el único
  // contenido, siempre que el mensaje traiga algún otro dato. Así no se toma
  // como NIP un año suelto dentro de una frase.
  const lineas = texto
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter((linea) => linea.length > 0);
  const soloTraeNip = lineas.length === 1 && /^\d{4}$/.test(lineas[0]!);
  const tieneOtroDato = resultados.length > 0;
  if (paso === 'p_nip' || tieneOtroDato || soloTraeNip) {
    for (const linea of lineas) {
      const nipSuelto = /^(\d{4})$/.exec(linea);
      if (!nipSuelto) continue;
      agregar({
        tipo: 'nip',
        valor: nipSuelto[1]!,
        contextual: paso !== 'p_nip',
        ...(vigencia ? { vigencia } : {}),
      });
    }
  }

  // Código SMS con vigencia: "6904 con vigencia 28/11/26" o "9357 vigente al 30-11-26".
  for (const coincidencia of texto.matchAll(
    /(?<!\d)(\d{4})\s*(?:con\s+)?(?:vigencia|vigente(?:\s+al)?|vence|válido|valido)\b[^\d]{0,20}(?<!\d)(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})(?!\d)/gi,
  )) {
    // Si el código viene etiquetado como NIP, se queda como NIP.
    if (nipsEtiquetados.includes(coincidencia[1]!)) continue;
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

/**
 * Pistas que también valen si las escribió el agente (por ejemplo, al ofrecer
 * "línea nueva prepago con eSIM"). El DN y el correo también se toman de sus
 * mensajes: muchas veces es el agente quien confirma la línea o pasa el correo.
 * CURP, CP y NIP siguen leyéndose solo del cliente.
 */
const PISTAS_DEL_AGENTE = new Set<TipoDato>([
  'prepago',
  'linea_nueva',
  'esim',
  'cac',
  'dn',
  'correo',
]);

/** Detecta en el hilo, del mensaje más nuevo al más viejo y sin repetir. */
export function detectarEnMensajes(
  mensajes: MensajeChat[],
  pasoActual: string | null = null,
): Deteccion[] {
  const vistos = new Set<string>();
  const resultados: Deteccion[] = [];
  const recientesPrimero = [...mensajes].reverse();

  // El cliente suele mandar el código y la vigencia en mensajes separados
  // ("7273" y luego "Es vigente 30-11-26"): la vigencia más nueva se comparte
  // con el NIP/código que no traiga la suya.
  const vigenciaDelHilo = recientesPrimero
    .map((mensaje) => vigenciaDeTexto(mensaje.texto))
    .find((vigencia): vigencia is string => Boolean(vigencia));

  const conVigencia = (deteccion: Deteccion): Deteccion => {
    if (
      !vigenciaDelHilo ||
      deteccion.vigencia ||
      (deteccion.tipo !== 'nip' && deteccion.tipo !== 'codigo')
    ) {
      return deteccion;
    }
    return { ...deteccion, vigencia: vigenciaDelHilo };
  };

  for (const mensaje of recientesPrimero) {
    const delCliente = mensaje.direccion === 'entrante';

    for (const deteccion of detectarDatos(mensaje.texto, { pasoActual })) {
      if (!delCliente && !PISTAS_DEL_AGENTE.has(deteccion.tipo)) continue;
      const clave = `${deteccion.tipo}:${deteccion.valor}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      resultados.push(conVigencia(deteccion));
    }
  }

  return resultados;
}
