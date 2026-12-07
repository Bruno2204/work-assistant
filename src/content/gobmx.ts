import {
  datosCurpDesdeFilas,
  type DatosCurpPagina,
  type ResultadoCurp,
} from '@/lib/gobmx';
import { SELECTORES_CURP } from './selectores';

const ESPERA_MAXIMA_MS = 10000;
/** reCAPTCHA Enterprise + la API de RENAPO pueden tardar varios segundos. */
const ESPERA_RESULTADO_MS = 20000;
const INTERVALO_MS = 250;

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => {
    window.setTimeout(resolver, ms);
  });
}

async function esperarElemento<T>(buscar: () => T | null): Promise<T | null> {
  const limite = Date.now() + ESPERA_MAXIMA_MS;

  while (Date.now() < limite) {
    const elemento = buscar();
    if (elemento) return elemento;
    await esperar(INTERVALO_MS);
  }

  return buscar();
}

function esVisible(elemento: Element): boolean {
  if (!(elemento instanceof HTMLElement)) return false;
  const estilos = window.getComputedStyle(elemento);
  if (estilos.display === 'none' || estilos.visibility === 'hidden') return false;
  return elemento.getClientRects().length > 0;
}

function limpiar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function hayCaptcha(doc: Document): boolean {
  const candidatos = doc.querySelectorAll(
    'iframe[src*="recaptcha" i], iframe[src*="hcaptcha" i], [class*="captcha" i], [id*="captcha" i]',
  );

  return Array.from(candidatos).some((elemento) => {
    // El badge de reCAPTCHA Enterprise vive en la esquina y no es un desafío.
    if (elemento.closest('.grecaptcha-badge')) return false;
    return esVisible(elemento);
  });
}

function buscarCampoCurp(doc: Document): HTMLInputElement | null {
  return (
    doc.querySelector<HTMLInputElement>(SELECTORES_CURP.campoCurp) ??
    doc.querySelector<HTMLInputElement>(
      'input[placeholder*="CURP" i], input[name*="curp" i], input[id*="curp" i]',
    )
  );
}

function textoDeBoton(elemento: Element): string {
  if (elemento instanceof HTMLInputElement) return elemento.value;
  return elemento.textContent ?? '';
}

function buscarBotonBuscar(doc: Document, campo: HTMLInputElement): HTMLElement | null {
  const directo = doc.querySelector<HTMLElement>(SELECTORES_CURP.botonBuscar);
  if (directo && !directo.hasAttribute('disabled')) return directo;

  const selector =
    'button, input[type="submit"], input[type="button"], a, [role="button"]';

  const enFormulario = campo.closest('form')?.querySelectorAll<HTMLElement>(selector) ?? [];
  const enPagina = doc.querySelectorAll<HTMLElement>(selector);

  const buscar = (lista: Iterable<HTMLElement>) => {
    for (const elemento of Array.from(lista)) {
      if (!(elemento instanceof HTMLElement)) continue;
      if (elemento.hasAttribute('disabled')) continue;
      if (/buscar/i.test(textoDeBoton(elemento))) return elemento;
    }
    return null;
  };

  return buscar(enFormulario) ?? buscar(enPagina);
}

function escribirValor(campo: HTMLInputElement, valor: string) {
  campo.focus();

  // Setter nativo: frameworks controlados registran el cambio correctamente.
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(campo, valor);

  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Lee la tabla "Datos del solicitante". La segunda tabla del resultado es el
 * documento probatorio y se ignora.
 */
export function leerDatosCurp(doc: Document): DatosCurpPagina | null {
  const paneles = doc.querySelectorAll<HTMLElement>(SELECTORES_CURP.panelResultado);

  for (const panel of Array.from(paneles)) {
    const titulo = panel.querySelector(SELECTORES_CURP.tituloPanel)?.textContent ?? '';
    if (!/datos del solicitante/i.test(titulo)) continue;

    const filas = Array.from(
      panel.querySelectorAll<HTMLTableRowElement>(SELECTORES_CURP.filaTabla),
    )
      .map((fila) => {
        const celdas = fila.querySelectorAll('td');
        if (celdas.length < 2) return null;

        const etiqueta = limpiar(celdas[0]?.textContent ?? '');
        const valor = limpiar(celdas[1]?.textContent ?? '');
        return etiqueta ? { etiqueta, valor } : null;
      })
      .filter((fila): fila is { etiqueta: string; valor: string } => fila !== null);

    return datosCurpDesdeFilas(filas);
  }

  return null;
}

/** Aviso de error visible que dejó la consulta (CURP no localizada, servicio caído…). */
function leerError(doc: Document): string | null {
  const contenedores = doc.querySelectorAll(SELECTORES_CURP.contenedorError);

  for (const contenedor of Array.from(contenedores)) {
    if (!esVisible(contenedor)) continue;

    const alerta = contenedor.querySelector(SELECTORES_CURP.alertaError);
    const texto = limpiar((alerta ?? contenedor).textContent ?? '');
    if (texto) return texto.slice(0, 500);
  }

  const modal = doc.querySelector<HTMLElement>(SELECTORES_CURP.modalAviso);
  if (modal && esVisible(modal)) {
    const texto = limpiar(modal.textContent ?? '');
    if (texto) return texto.slice(0, 500);
  }

  return null;
}

async function esperarResultado(
  doc: Document,
  curp: string,
): Promise<{ datos: DatosCurpPagina | null; error: string | null; captcha: boolean }> {
  const limite = Date.now() + ESPERA_RESULTADO_MS;

  while (Date.now() < limite) {
    const datos = leerDatosCurp(doc);
    if (datos && datos.curp === curp) return { datos, error: null, captcha: false };

    if (hayCaptcha(doc)) return { datos: null, error: null, captcha: true };

    const error = leerError(doc);
    if (error) return { datos: null, error, captcha: false };

    await esperar(INTERVALO_MS);
  }

  const datos = leerDatosCurp(doc);
  return {
    datos: datos && datos.curp === curp ? datos : null,
    error: null,
    captcha: hayCaptcha(doc),
  };
}

/**
 * Rellena el CURP en gob.mx, presiona Buscar y lee el resultado.
 * Si hay captcha, se detiene y lo informa: nunca se intenta resolver.
 */
export async function rellenarCurp(
  doc: Document,
  curp: string,
  presionarBuscar: boolean,
): Promise<ResultadoCurp> {
  const normalizada = curp.trim().toUpperCase();
  const campo = await esperarElemento(() => buscarCampoCurp(doc));

  if (!campo) {
    return {
      ok: false,
      motivo:
        'No se encontró el campo CURP en gob.mx. Recargá la página e intentá de nuevo.',
    };
  }

  escribirValor(campo, normalizada);

  if (hayCaptcha(doc)) {
    return { ok: true, captcha: true, buscarPresionado: false };
  }

  if (!presionarBuscar) {
    return {
      ok: true,
      captcha: false,
      buscarPresionado: false,
      motivoSinDatos:
        'La opción "Presionar Buscar automáticamente" está desactivada. Presioná Buscar en gob.mx y volvé a consultar.',
    };
  }

  const boton = buscarBotonBuscar(doc, campo);
  if (!boton) {
    return {
      ok: false,
      motivo:
        'Se rellenó el CURP, pero no se encontró el botón "Buscar". Presionalo a mano en la pestaña.',
    };
  }

  boton.click();
  const { datos, error, captcha } = await esperarResultado(doc, normalizada);

  if (datos) {
    if (datos.curp !== normalizada) {
      return {
        ok: true,
        captcha: false,
        buscarPresionado: true,
        motivoSinDatos: `gob.mx devolvió otra CURP (${datos.curp}). Revisá la consulta antes de confirmar.`,
      };
    }

    return { ok: true, captcha: false, buscarPresionado: true, datos };
  }

  return {
    ok: true,
    captcha,
    buscarPresionado: true,
    motivoSinDatos:
      error ??
      'gob.mx no devolvió los datos de la CURP. Revisá la pestaña y volvé a intentar.',
  };
}
