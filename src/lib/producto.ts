import type { ChatState } from './chat';
import { nombrePlanParaCierre } from './flujo';
import { obligaCac } from './identificacion';
import type { Plan } from './types';

/** "PLAN PRO 30" → "30"; "PLAN PRO 13 ILIMITADO" → "13"; "PLAN PRO 10 ANUAL" → "10". */
export function planCorto(nombre: string): string {
  return nombrePlanParaCierre(nombre)
    .replace(/^Plan\s+/i, '')
    .replace(/^Pro\s+/i, '')
    .replace(/\s+ANUAL$/i, '')
    .trim();
}

/** Busca por id, nombre completo o nombre corto ("13", "Plan Pro 13"). */
export function buscarPlan(elegido: string | undefined, planes: Plan[]): Plan | undefined {
  if (!elegido) return undefined;
  const corto = planCorto(elegido);

  return planes.find(
    (item) =>
      item.id === elegido ||
      item.nombre === elegido ||
      planCorto(item.nombre) === corto,
  );
}

/**
 * Etiqueta para el campo Producto de Respond.io:
 * "porta 30 eSIM", "nueva 13 CAC", "porta prepago", "porta prepago eSIM",
 * "porta prepago CAC", "nueva prepago eSIM".
 *
 * En Porta Prepago la entrega no se aclara hasta que el flujo la confirma.
 */
export function etiquetaProducto(estado: ChatState, planes: Plan[]): string {
  const modalidad =
    estado.modalidad === 'esim' ? 'eSIM' : estado.modalidad === 'cac' ? 'CAC' : '';

  if (estado.producto === 'prepago_porta') {
    return ['porta prepago', modalidad].filter(Boolean).join(' ');
  }
  if (estado.producto === 'prepago_nueva_esim') return 'nueva prepago eSIM';

  const plan = buscarPlan(estado.captured.planElegido, planes);

  // Si ya hay DN a portar, la rama es portabilidad aunque falte marcarla.
  const rama = estado.branch ?? (estado.captured.dn ? 'portabilidad' : null);
  const tipo =
    rama === 'linea_nueva' ? 'nueva' : rama === 'portabilidad' ? 'porta' : '';
  const numero = plan ? planCorto(plan.nombre) : '';
  return [tipo, numero, modalidad].filter(Boolean).join(' ');
}

export type AccionProducto = 'igual' | 'no-pisar' | 'omitir' | 'escribir';

function normalizarEtiqueta(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/**
 * Decide si el panel debe escribir el campo Producto de Respond.io.
 *
 * Al abrir un chat no se pisa un valor que ya tenga el agente (`no-pisar`).
 * Después de la primera lectura, cada etiqueta nueva se escribe y reemplaza el
 * valor completo. Una etiqueta que ya se intentó no se repite en bucle.
 */
export function decidirAccionProducto(params: {
  etiqueta: string;
  enCampo: string;
  primeraLectura: boolean;
  ultimoIntentado: string | null;
}): AccionProducto {
  const etiqueta = normalizarEtiqueta(params.etiqueta);
  const enCampo = normalizarEtiqueta(params.enCampo);

  if (!etiqueta) return 'omitir';
  if (enCampo === etiqueta) return 'igual';
  if (params.primeraLectura && enCampo !== '') return 'no-pisar';
  if (normalizarEtiqueta(params.ultimoIntentado ?? '') === etiqueta) return 'omitir';

  return 'escribir';
}

/** true si el flujo ya está en eSIM (o es prepago línea nueva, que es solo eSIM). */
export function esEsim(estado: ChatState): boolean {
  // Titular alterno y documentos que no habilitan eSIM obligan a CAC.
  if (estado.captured.titularDistinto) return false;
  if (obligaCac(estado.captured.identificacion)) return false;

  // Si la entrega ya se marcó como SIM física en CAC, no hay eSIM que pedir.
  if (estado.modalidad === 'cac') return false;

  return (
    estado.modalidad === 'esim' ||
    estado.producto === 'prepago_nueva_esim' ||
    estado.stepId === 's_valida_equipo'
  );
}
