import type { ResultadoInsercion } from '@/lib/respondio';
import { SELECTORES } from './selectores';

const ESPERA_MS = 50;
const INTENTOS_CONFIRMACION = 5;

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => {
    window.setTimeout(resolver, ms);
  });
}

function colocarCursorAlFinal(doc: Document, editor: HTMLElement) {
  const seleccion = doc.getSelection();
  if (!seleccion) return;

  const rango = doc.createRange();
  rango.selectNodeContents(editor);
  rango.collapse(false);
  seleccion.removeAllRanges();
  seleccion.addRange(rango);
}

function textoDelEditor(editor: HTMLElement): string {
  return (editor.textContent ?? '').replace(/\u00a0/g, ' ');
}

/** Colapsa espacios y saltos: Quill separa párrafos en nodos y `textContent` los pega. */
function normalizarTexto(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

async function confirmarTexto(editor: HTMLElement, antes: string): Promise<boolean> {
  // Basta con que el contenido haya crecido: Quill separa los párrafos en
  // nodos y puede convertir el markdown (asteriscos), así que comparar el
  // texto literal con `textContent` fallaba y se reintentaba con cada método,
  // duplicando el mensaje.
  for (let intento = 0; intento < INTENTOS_CONFIRMACION; intento += 1) {
    if (normalizarTexto(textoDelEditor(editor)).length > antes.length) return true;
    await esperar(ESPERA_MS);
  }

  return normalizarTexto(textoDelEditor(editor)).length > antes.length;
}

function intentarExecCommand(doc: Document, texto: string) {
  try {
    doc.execCommand('insertText', false, texto);
  } catch {
    // Se prueba el siguiente método.
  }
}

/** Simula un pegado: Quill lo maneja actualizando su modelo interno. */
function intentarPegado(editor: HTMLElement, texto: string) {
  try {
    const datos = new DataTransfer();
    datos.setData('text/plain', texto);
    editor.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: datos,
        bubbles: true,
        cancelable: true,
      }),
    );
  } catch {
    // Se prueba el siguiente método.
  }
}

/** Último recurso: escribir el DOM y avisar con un evento `input`. */
function insertarPorDom(editor: HTMLElement, texto: string) {
  const parrafo = editor.querySelector('p') ?? editor;
  parrafo.textContent = `${parrafo.textContent ?? ''}${texto}`;
  editor.dispatchEvent(
    new InputEvent('input', { bubbles: true, inputType: 'insertText', data: texto }),
  );
}

/**
 * Escribe el texto en el editor Quill de Respond.io SIN enviarlo.
 *
 * La ventana de Respond.io puede no tener el foco (panel en otra ventana), por
 * eso se prueban tres métodos y se verifica que el texto haya llegado.
 */
export async function insertarTextoEnCompositor(
  doc: Document,
  texto: string,
): Promise<ResultadoInsercion> {
  const editor = doc.querySelector<HTMLElement>(SELECTORES.cuadroRedaccion);
  if (!editor) {
    return { ok: false, motivo: 'No se encontró el cuadro de redacción.' };
  }
  if (!texto.trim()) {
    return { ok: false, motivo: 'El texto está vacío.' };
  }

  editor.focus();
  colocarCursorAlFinal(doc, editor);

  const antes = normalizarTexto(textoDelEditor(editor));

  intentarExecCommand(doc, texto);
  if (!(await confirmarTexto(editor, antes))) {
    intentarPegado(editor, texto);
  }
  if (!(await confirmarTexto(editor, antes))) {
    insertarPorDom(editor, texto);
  }
  if (!(await confirmarTexto(editor, antes))) {
    return {
      ok: false,
      motivo:
        'No se pudo escribir en el cuadro de Respond.io. Traé la ventana de Respond.io al frente y reintentá.',
    };
  }

  // Quill/Vue actualizan el botón de enviar en el siguiente tick.
  await esperar(150);

  const boton = doc.querySelector<HTMLButtonElement>(SELECTORES.botonEnviar);
  const enviarHabilitado = Boolean(
    boton && !boton.disabled && boton.getAttribute('data-disabled') !== 'true',
  );

  return { ok: true, enviarHabilitado };
}
