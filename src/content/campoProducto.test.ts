// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { escribirProductoCampo, leerProductoCampo } from './campoProducto';

const TELEFONO = '5512345678';

function documento(html: string): Document {
  return new DOMParser().parseFromString(
    `<!doctype html><html><body>${html}</body></html>`,
    'text/html',
  );
}

function tarjetaTelefono(): string {
  return `
    <div data-read-only-field-id="phone">
      <span class="dls:txt-caption">
        <div><div><span class="dls:txt-body">Phone Number</span></div></div>
      </span>
      <div class="dls:h-32">
        <input
          type="tel"
          name="field_phone"
          value="${TELEFONO}"
          placeholder="Add Phone Number"
        />
      </div>
    </div>`;
}

function tarjetaProducto(
  valor = 'nueva 20 eSIM',
  id = '82264',
  etiqueta = '🛒​Producto',
): string {
  return `
    <div data-read-only-field-id="${id}">
      <span class="dls:txt-caption">
        <div><div><span class="dls:txt-body">${etiqueta}</span></div></div>
      </span>
      <div class="dls:leading-[18px]">
        <span class="dls:txt-body"><span>${valor}</span></span>
      </div>
    </div>`;
}

/** Simula que Respond.io monta el editor al hacer click en el valor. */
function montarEditorAlClic(doc: Document, id = '82264') {
  const tarjeta = doc.querySelector(`[data-read-only-field-id="${id}"]`);
  if (!tarjeta) throw new Error('El fixture no tiene la tarjeta Producto');

  const valores = Array.from(
    tarjeta.querySelectorAll<HTMLElement>('span[class*="txt-body"]'),
  ).filter((elemento) => !elemento.closest('span[class*="txt-caption"]'));
  const valor = valores[valores.length - 1];
  if (!valor) throw new Error('El fixture no tiene el valor de Producto');

  valor.addEventListener('click', () => {
    if (tarjeta.querySelector('input[slug="producto"]')) return;
    tarjeta.insertAdjacentHTML(
      'beforeend',
      '<input type="text" slug="producto" placeholder="Add 🛒Producto" value="nueva 20 eSIM" />',
    );
  });
}

function telefonoDe(doc: Document): HTMLInputElement | null {
  return doc.querySelector<HTMLInputElement>('input[type="tel"]');
}

describe('leerProductoCampo', () => {
  it('lee Producto y no el Phone Number', () => {
    const doc = documento(tarjetaTelefono() + tarjetaProducto('nueva 20 eSIM'));
    expect(leerProductoCampo(doc)).toBe('nueva 20 eSIM');
  });

  it('devuelve null si no existe la tarjeta exacta de Producto', () => {
    const doc = documento(tarjetaTelefono());
    expect(leerProductoCampo(doc)).toBeNull();
  });

  it('lee el editor de Producto si ya está abierto', () => {
    const doc = documento(
      tarjetaTelefono() +
        `<div data-read-only-field-id="82264">
           <div data-pw="input-contact-field-82264">
             <input type="text" slug="producto" value="porta 30 CAC" />
           </div>
         </div>`,
    );

    expect(leerProductoCampo(doc)).toBe('porta 30 CAC');
  });
});

describe('escribirProductoCampo (manual y seguro)', () => {
  it('escribe en Producto y NO toca Phone Number', async () => {
    const doc = documento(tarjetaTelefono() + tarjetaProducto());
    montarEditorAlClic(doc);

    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado).toEqual({
      ok: true,
      valor: 'nueva 20 CAC',
      sinCambios: false,
    });
    expect(doc.querySelector<HTMLInputElement>('input[slug="producto"]')?.value).toBe(
      'nueva 20 CAC',
    );
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('no escribe nada si no existe la tarjeta Producto, aunque haya Phone Number', async () => {
    const doc = documento(tarjetaTelefono());

    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado.ok).toBe(false);
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('no cae al Phone Number si el editor de Producto no aparece', async () => {
    const doc = documento(tarjetaTelefono() + tarjetaProducto());

    // Sin listener: el click no monta el editor de Producto.
    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado.ok).toBe(false);
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('no acepta una etiqueta parecida como “Producto especial”', async () => {
    const doc = documento(
      tarjetaTelefono() + tarjetaProducto('nueva 20 eSIM', '999', 'Producto especial'),
    );

    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado.ok).toBe(false);
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('usa el label exacto Producto si cambia el id del campo', async () => {
    const doc = documento(tarjetaTelefono() + tarjetaProducto('nueva 20', '777'));
    montarEditorAlClic(doc, '777');

    const resultado = await escribirProductoCampo(doc, 'nueva 20 eSIM');

    expect(resultado.ok).toBe(true);
    expect(doc.querySelector<HTMLInputElement>('input[slug="producto"]')?.value).toBe(
      'nueva 20 eSIM',
    );
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('no reescribe si el campo ya tiene la etiqueta', async () => {
    const doc = documento(
      tarjetaTelefono() +
        `<div data-read-only-field-id="82264">
           <span class="dls:txt-caption"><span class="dls:txt-body">🛒​Producto</span></span>
           <div data-pw="input-contact-field-82264">
             <input type="text" slug="producto" value="nueva 20 CAC" />
           </div>
         </div>`,
    );

    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado).toEqual({
      ok: true,
      valor: 'nueva 20 CAC',
      sinCambios: true,
    });
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('permite el editor dentro de la tarjeta 82264 aunque ya no tenga el label', async () => {
    const doc = documento(
      tarjetaTelefono() +
        `<div data-read-only-field-id="82264">
           <div data-pw="input-contact-field-82264">
             <input type="text" slug="producto" value="nueva 20" />
           </div>
         </div>`,
    );

    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado.ok).toBe(true);
    expect(doc.querySelector<HTMLInputElement>('input[slug="producto"]')?.value).toBe(
      'nueva 20 CAC',
    );
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });

  it('rechaza un input de Producto que sea type=tel', async () => {
    const doc = documento(
      tarjetaTelefono() +
        `<div data-read-only-field-id="82264">
           <span class="dls:txt-caption"><span class="dls:txt-body">🛒​Producto</span></span>
           <input type="tel" slug="producto" value="${TELEFONO}" />
         </div>`,
    );

    const resultado = await escribirProductoCampo(doc, 'nueva 20 CAC');

    expect(resultado.ok).toBe(false);
    expect(telefonoDe(doc)?.value).toBe(TELEFONO);
  });
});
