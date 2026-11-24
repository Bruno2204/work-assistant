import type { ResultadoCurp } from '@/lib/gobmx';

const ESPERA_MAXIMA_MS = 10000;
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

function hayCaptcha(doc: Document): boolean {
  const candidatos = doc.querySelectorAll(
    'iframe[src*="recaptcha" i], iframe[src*="hcaptcha" i], [class*="captcha" i], [id*="captcha" i]',
  );

  return Array.from(candidatos).some((elemento) => esVisible(elemento));
}

function buscarCampoCurp(doc: Document): HTMLInputElement | null {
  return doc.querySelector<HTMLInputElement>(
    'input[placeholder*="CURP" i], input[name*="curp" i], input[id*="curp" i]',
  );
}

function textoDeBoton(elemento: Element): string {
  if (elemento instanceof HTMLInputElement) return elemento.value;
  return elemento.textContent ?? '';
}

function buscarBotonBuscar(doc: Document, campo: HTMLInputElement): HTMLElement | null {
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
 * Rellena el CURP en gob.mx y, si el ajuste está activo, presiona Buscar.
 * Si hay captcha, se detiene y lo informa: nunca se intenta resolver.
 */
export async function rellenarCurp(
  doc: Document,
  curp: string,
  presionarBuscar: boolean,
): Promise<ResultadoCurp> {
  const campo = await esperarElemento(() => buscarCampoCurp(doc));

  if (!campo) {
    return {
      ok: false,
      motivo:
        'No se encontró el campo CURP en gob.mx. Si la página cambió, pegame el HTML del formulario.',
    };
  }

  escribirValor(campo, curp);

  if (hayCaptcha(doc)) {
    return { ok: true, captcha: true, buscarPresionado: false };
  }

  if (!presionarBuscar) {
    return { ok: true, captcha: false, buscarPresionado: false };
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
  await esperar(800);

  return { ok: true, captcha: hayCaptcha(doc), buscarPresionado: true };
}
