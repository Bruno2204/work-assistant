// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { insertarTextoEnCompositor } from './insertar';
import { SELECTORES } from './selectores';

const MENSAJE = `¿Me indica en cuál centro de atención puede recoger su SIM mañana jueves 17/12/2026?

Debe acudir ÚNICAMENTE el Titular de la línea con su INE o Pasaporte original y vigente

*El día asignado a recoger el SIM, se le da de baja con su compañía actual automáticamente (No debe dar de baja la línea actual), dejando de tener línea ese único día hasta insertar el SIM Movistar.*`;

function documento(): Document {
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body>
      <div data-cw="div-message-composer"><div class="ql-editor" contenteditable="true"></div></div>
      <button data-pendo="messages-message-composer-send"></button>
    </body></html>`,
    'text/html',
  );
  return doc;
}

/** Simula a Quill: inserta cada línea como un párrafo `<p>` separado. */
function execCommandQuill(doc: Document) {
  return vi.fn((_comando: string, _ui?: boolean, texto?: string) => {
    const editor = doc.querySelector(SELECTORES.cuadroRedaccion);
    if (!editor || !texto) return false;
    for (const linea of texto.split('\n')) {
      if (!linea) continue;
      const parrafo = doc.createElement('p');
      parrafo.textContent = linea;
      editor.appendChild(parrafo);
    }
    return true;
  });
}

describe('insertarTextoEnCompositor', () => {
  it('inserta el mensaje multilínea una sola vez aunque Quill use párrafos', async () => {
    const doc = documento();
    Object.defineProperty(doc, 'execCommand', { value: execCommandQuill(doc) });

    const resultado = await insertarTextoEnCompositor(doc, MENSAJE);

    expect(resultado.ok).toBe(true);
    const editor = doc.querySelector(SELECTORES.cuadroRedaccion);
    expect(editor?.querySelectorAll('p')).toHaveLength(3);
    expect(editor?.textContent?.split('¿Me indica')).toHaveLength(2);
    expect(editor?.textContent?.split('Debe acudir')).toHaveLength(2);
  });

  it('no duplica si execCommand falla y recurre al respaldo', async () => {
    const doc = documento();
    Object.defineProperty(doc, 'execCommand', { value: vi.fn(() => false) });

    const resultado = await insertarTextoEnCompositor(doc, MENSAJE);

    expect(resultado.ok).toBe(true);
    const editor = doc.querySelector(SELECTORES.cuadroRedaccion);
    expect(editor?.textContent?.split('¿Me indica')).toHaveLength(2);
  });
});
