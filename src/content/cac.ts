import { parsearDireccion, type Cac, type ResultadoCp } from '@/lib/cac';
import { SELECTORES_CAC } from './selectores';

const ESPERA_MAXIMA_MS = 12000;
const ESPERA_RESULTADOS_MS = 6000;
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

/**
 * La página usa Knockout y bloquea pegar y la tecla Delete. Se simulan
 * keydown/input/keyup por carácter y se borra con Backspace (el único que acepta).
 */
function tecla(
  campo: HTMLInputElement,
  tipo: 'keydown' | 'keypress' | 'keyup',
  key: string,
  code: string,
  keyCode: number,
) {
  const evento = new KeyboardEvent(tipo, {
    key,
    code,
    bubbles: true,
    cancelable: true,
  });

  // keyCode/which no se pueden pasar por el constructor en Chromium.
  Object.defineProperty(evento, 'keyCode', { get: () => keyCode });
  Object.defineProperty(evento, 'which', { get: () => keyCode });

  campo.dispatchEvent(evento);
}

function escribirValor(campo: HTMLInputElement, valor: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  );
  descriptor?.set?.call(campo, valor);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}

async function limpiarCampo(campo: HTMLInputElement) {
  campo.focus();

  let vueltas = 0;
  while (campo.value.length > 0 && vueltas < 20) {
    const antes = campo.value;
    tecla(campo, 'keydown', 'Backspace', 'Backspace', 8);
    escribirValor(campo, antes.slice(0, -1));
    tecla(campo, 'keyup', 'Backspace', 'Backspace', 8);
    vueltas += 1;
    await esperar(30);
    if (campo.value === antes) break;
  }

  if (campo.value.length > 0) escribirValor(campo, '');
}

async function escribirDigitos(campo: HTMLInputElement, codigo: string) {
  for (const digito of codigo) {
    const code = `Digit${digito}`;
    const keyCode = digito.charCodeAt(0);

    tecla(campo, 'keydown', digito, code, keyCode);
    tecla(campo, 'keypress', digito, code, keyCode);
    escribirValor(campo, campo.value + digito);
    tecla(campo, 'keyup', digito, code, keyCode);

    await esperar(60);
  }
}

/** Lee las tarjetas de CACs ya pintadas en el listado (puede estar vacío). */
export function leerCacs(doc: Document): Cac[] {
  const listado = doc.querySelector(SELECTORES_CAC.listado);
  if (!listado) return [];

  return Array.from(listado.querySelectorAll(SELECTORES_CAC.tarjeta)).map(
    (tarjeta, indice) => {
      const nombre = (tarjeta.querySelector(SELECTORES_CAC.nombre)?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      const direccion = (
        tarjeta.querySelector(SELECTORES_CAC.direccion)?.textContent ?? ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      const id =
        tarjeta.querySelector<HTMLInputElement>(SELECTORES_CAC.radio)?.id ||
        `cac-${indice}`;

      return { id, nombre, direccion, ...parsearDireccion(direccion) };
    },
  );
}

/** Firma del listado para detectar si la búsqueda ya lo reemplazó. */
function firmaDe(cacs: Cac[]): string {
  return cacs.map((cac) => `${cac.id}:${cac.nombre}`).join('|');
}

/** Texto del listado como respaldo si no se pudo estructurar. */
function leerTexto(doc: Document): string {
  const contenedor =
    doc.querySelector(SELECTORES_CAC.listado) ??
    doc.querySelector(SELECTORES_CAC.contenedor);
  if (!contenedor) return '';

  return (contenedor.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 5000);
}

/** Espera a que el listado cambie respecto de la búsqueda anterior. */
async function esperarListado(doc: Document, firmaPrevia: string): Promise<Cac[]> {
  const limite = Date.now() + ESPERA_RESULTADOS_MS;

  while (Date.now() < limite) {
    const actual = leerCacs(doc);
    if (actual.length > 0 && firmaDe(actual) !== firmaPrevia) return actual;

    // CP inválido: la página muestra el icono de advertencia y no habrá tarjetas.
    const icono = doc.querySelector<HTMLElement>(SELECTORES_CAC.iconoError);
    if (icono && esVisible(icono) && actual.length === 0) break;

    await esperar(INTERVALO_MS);
  }

  return leerCacs(doc);
}

/** Escribe el CP y confirma que el widget lo conservó (Knockout puede re-renderizar). */
async function escribirCodigo(
  campo: HTMLInputElement,
  codigo: string,
): Promise<boolean> {
  for (let intento = 0; intento < 3; intento += 1) {
    await limpiarCampo(campo);
    await escribirDigitos(campo, codigo);

    if (campo.value !== codigo) escribirValor(campo, codigo);

    // Si el componente no había tomado el valor, el input vuelve a quedar
    // vacío en cuanto Knockout se inicializa: se reintenta.
    await esperar(300);
    if (campo.value === codigo) return true;
  }

  return campo.value === codigo;
}

/**
 * Rellena el CP en la tienda Movistar y presiona Buscar.
 * Devuelve los CACs estructurados (nombre, dirección, municipio, estado) y,
 * como respaldo, el texto del listado.
 */
export async function rellenarCodigoPostal(
  doc: Document,
  codigoPostal: string,
): Promise<ResultadoCp> {
  const codigo = codigoPostal.replace(/\D/g, '').slice(0, 5);
  if (codigo.length !== 5) {
    return { ok: false, motivo: 'El código postal debe tener 5 dígitos.' };
  }

  // Solo el widget visible: en eSIM (o en pasos sin CAC) el formulario puede
  // estar en el DOM pero oculto, y escribir ahí no habilita nada.
  const campo = await esperarElemento(() => {
    const elemento = doc.querySelector<HTMLInputElement>(SELECTORES_CAC.campoCp);
    return elemento && esVisible(elemento) ? elemento : null;
  });

  if (!campo) {
    return {
      ok: false,
      motivo:
        'No se encontró el campo de código postal visible. Verificá que la pestaña sea la del checkout y que la entrega sea en CAC.',
    };
  }

  // Si ya hay una búsqueda anterior, el botón de borrar limpia el estado de
  // Knockout (y el listado) sin disparar la validación del campo.
  const botonBorrar = doc.querySelector<HTMLElement>(SELECTORES_CAC.botonBorrar);
  if (botonBorrar && esVisible(botonBorrar)) {
    botonBorrar.click();
    await esperar(300);
  }

  const escrito = await escribirCodigo(campo, codigo);
  if (!escrito) {
    return {
      ok: false,
      motivo:
        'No se pudo escribir el CP en la página de la tienda. Escribilo a mano en la pestaña y presioná Buscar.',
    };
  }

  // blur dispara `blurCp` (validación del widget). El click busca aunque el
  // botón esté oculto: `buscarCacs` valida el CP por su cuenta.
  campo.blur();
  await esperar(250);

  const boton = doc.querySelector<HTMLElement>(SELECTORES_CAC.botonBuscar);
  if (!boton) {
    return {
      ok: false,
      motivo:
        'No se encontró el botón Buscar en la tienda Movistar. Verificá que la pestaña sea la del checkout.',
    };
  }

  const firmaPrevia = firmaDe(leerCacs(doc));
  boton.click();

  const cacs = await esperarListado(doc, firmaPrevia);

  return {
    ok: true,
    buscarPresionado: true,
    cacs,
    sinResultados: cacs.length === 0,
    textoResultados: leerTexto(doc),
  };
}
