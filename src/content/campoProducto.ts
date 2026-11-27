import type { ResultadoCampoProducto } from '@/lib/respondio';

/**
 * Escritura MANUAL del campo Producto de Respond.io.
 *
 * Reglas de seguridad (después del incidente que pisó Phone Number):
 * - Solo se acepta la tarjeta con `data-read-only-field-id="82264"` o, como
 *   respaldo, una tarjeta con label EXACTO "Producto".
 * - Nunca se busca un input subiendo por ancestros genéricos.
 * - Se rechazan explícitamente `type="tel"`, placeholders/nombres de teléfono
 *   y cualquier input que cuelgue de `data-read-only-field-id="phone"`.
 * - Si no hay certeza del campo, no se escribe nada.
 */

const ID_PRODUCTO = '82264';
const ESPERA_EDITOR_MS = 150;
const INTENTOS_EDITOR = 10;
const ESPERA_CONFIRMACION_MS = 250;

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => {
    window.setTimeout(resolver, ms);
  });
}

function normalizar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** Quita emojis, zero-width y puntuación para comparar labels exactos. */
function normalizarEtiqueta(texto: string): string {
  return texto
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function esTarjetaProducto(tarjeta: HTMLElement): boolean {
  const etiqueta = tarjeta.querySelector<HTMLElement>('span[class*="txt-caption"]');
  if (!etiqueta) return false;

  return normalizarEtiqueta(etiqueta.textContent ?? '') === 'producto';
}

/**
 * Tarjeta de contacto del Producto. Primero el id histórico; si no, cualquier
 * tarjeta de lectura cuyo label sea exactamente "Producto".
 */
function buscarTarjetaProducto(doc: Document): HTMLElement | null {
  const porId = doc.querySelector<HTMLElement>(
    `[data-read-only-field-id="${ID_PRODUCTO}"]`,
  );
  if (porId && esTarjetaProducto(porId)) return porId;

  return (
    Array.from(doc.querySelectorAll<HTMLElement>('[data-read-only-field-id]')).find(
      esTarjetaProducto,
    ) ?? null
  );
}

/** Span del valor (no el span del label, que también usa `txt-body`). */
function valorDeTarjeta(tarjeta: HTMLElement): HTMLElement {
  const valores = Array.from(
    tarjeta.querySelectorAll<HTMLElement>('span[class*="txt-body"]'),
  ).filter((elemento) => !elemento.closest('span[class*="txt-caption"]'));

  return valores[valores.length - 1] ?? tarjeta;
}

function esInputProducto(input: HTMLInputElement): boolean {
  // Defensa explícita contra el campo de teléfono.
  if (input.type === 'tel') return false;
  if (input.closest('[data-read-only-field-id="phone"]')) return false;

  const pistas = `${input.getAttribute('placeholder') ?? ''} ${
    input.getAttribute('name') ?? ''
  }`.toLowerCase();
  if (
    pistas.includes('phone') ||
    pistas.includes('telefono') ||
    pistas.includes('teléfono')
  ) {
    return false;
  }

  const marcadorProducto =
    input.getAttribute('slug') === 'producto' ||
    input.closest(`[data-pw="input-contact-field-${ID_PRODUCTO}"]`) !== null ||
    /producto/i.test(input.getAttribute('placeholder') ?? '');
  if (!marcadorProducto) return false;

  // Si está dentro de una tarjeta de contacto, debe ser la de Producto o tener
  // el id exacto. Así se permite el editor cuando reemplaza al label de lectura.
  const tarjeta = input.closest<HTMLElement>('[data-read-only-field-id]');
  if (tarjeta) {
    const id = tarjeta.getAttribute('data-read-only-field-id');
    if (id !== ID_PRODUCTO && !esTarjetaProducto(tarjeta)) return false;
  }

  return true;
}

function buscarInputProducto(
  doc: Document,
  tarjeta: HTMLElement | null,
): HTMLInputElement | null {
  const candidatos: HTMLInputElement[] = [];

  if (tarjeta) {
    candidatos.push(...Array.from(tarjeta.querySelectorAll<HTMLInputElement>('input')));
  }

  candidatos.push(
    ...Array.from(doc.querySelectorAll<HTMLInputElement>('input[slug="producto"]')),
  );
  candidatos.push(
    ...Array.from(
      doc.querySelectorAll<HTMLInputElement>(
        `[data-pw="input-contact-field-${ID_PRODUCTO}"] input`,
      ),
    ),
  );

  for (const input of doc.querySelectorAll<HTMLInputElement>('input[placeholder]')) {
    if (/producto/i.test(input.getAttribute('placeholder') ?? '')) {
      candidatos.push(input);
    }
  }

  return candidatos.find(esInputProducto) ?? null;
}

function clicar(elemento: HTMLElement) {
  const vista = elemento.ownerDocument.defaultView;
  const EventoRaton = vista?.MouseEvent ?? MouseEvent;

  // Vuetify puede escuchar pointerdown además de mousedown/click.
  if (vista?.PointerEvent) {
    for (const tipo of ['pointerdown', 'pointerup']) {
      elemento.dispatchEvent(
        new vista.PointerEvent(tipo, {
          bubbles: true,
          cancelable: true,
          view: vista,
        }),
      );
    }
  }

  for (const tipo of ['mousedown', 'mouseup']) {
    elemento.dispatchEvent(
      new EventoRaton(tipo, { bubbles: true, cancelable: true, view: vista ?? undefined }),
    );
  }
  elemento.click();
}

/**
 * Si el campo está en modo lectura, hace click SOLO en el valor de la tarjeta
 * de Producto y espera a que Respond.io monte su editor.
 */
async function activarProducto(
  doc: Document,
  tarjeta: HTMLElement,
): Promise<HTMLInputElement | null> {
  clicar(valorDeTarjeta(tarjeta));

  for (let intento = 0; intento < INTENTOS_EDITOR; intento += 1) {
    await esperar(ESPERA_EDITOR_MS);

    const actual = buscarTarjetaProducto(doc) ?? tarjeta;
    const input = buscarInputProducto(doc, actual);
    if (input) return input;
  }

  return null;
}

function escribirEnInput(input: HTMLInputElement, texto: string) {
  try {
    input.focus({ preventScroll: true });
    input.select();
  } catch {
    // En documentos sin ventana (tests) el foco no aplica; los eventos bastan.
  }

  let insertado = false;
  if (typeof input.ownerDocument.execCommand === 'function') {
    try {
      insertado = input.ownerDocument.execCommand('insertText', false, texto);
    } catch {
      insertado = false;
    }
  }

  if (!insertado || normalizar(input.value) !== texto) {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;

    if (setter) setter.call(input, texto);
    else input.value = texto;

    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }),
  );
  input.dispatchEvent(
    new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }),
  );
  input.blur();
}

/**
 * Lee el valor actual del campo Producto sin hacer click ni escribir nada.
 * Devuelve null si la tarjeta exacta de Producto no está montada.
 */
export function leerProductoCampo(doc: Document): string | null {
  // Si el editor ya está abierto, se lee su input (siempre con marcadores de
  // Producto; el input de Phone Number queda descartado por `esInputProducto`).
  const input = buscarInputProducto(doc, null);
  if (input) return normalizar(input.value);

  const tarjeta = buscarTarjetaProducto(doc);
  if (!tarjeta) return null;

  return normalizar(valorDeTarjeta(tarjeta).textContent ?? '');
}

/**
 * Escritura manual y segura del campo Producto. Si no se encuentra la tarjeta
 * exacta de Producto, devuelve error sin tocar ningún otro campo.
 */
export async function escribirProductoCampo(
  doc: Document,
  texto: string,
): Promise<ResultadoCampoProducto> {
  const limpio = normalizar(texto);
  if (!limpio) {
    return { ok: false, motivo: 'La etiqueta de producto está vacía.' };
  }

  const tarjeta = buscarTarjetaProducto(doc);
  let input = buscarInputProducto(doc, tarjeta);

  if (!input && tarjeta) {
    input = await activarProducto(doc, tarjeta);
  }

  if (!input) {
    return {
      ok: false,
      motivo:
        'No se encontró el campo Producto de forma segura. No se modificó ningún otro campo.',
    };
  }

  if (normalizar(input.value) === limpio) {
    return { ok: true, valor: limpio, sinCambios: true };
  }

  escribirEnInput(input, limpio);
  await esperar(ESPERA_CONFIRMACION_MS);

  const valorInput = normalizar(input.value);
  const tarjetaFinal = buscarTarjetaProducto(doc);
  const valorVisible = tarjetaFinal
    ? normalizar(valorDeTarjeta(tarjetaFinal).textContent ?? '')
    : '';

  if (valorInput !== limpio && valorVisible !== limpio) {
    return {
      ok: false,
      motivo:
        'Respond.io no confirmó el cambio en el campo Producto. Revisalo en la ficha del contacto.',
    };
  }

  return { ok: true, valor: limpio, sinCambios: false };
}
