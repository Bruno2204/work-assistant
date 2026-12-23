import {
  datosCheckoutDePrueba,
  edadCheckout,
  parsearFechaCheckout,
  type DatosCheckout,
  type ResultadoCheckout,
} from '@/lib/checkout';
import { SELECTORES_CHECKOUT } from './selectores';

const ESPERA_CALENDARIO_MS = 2000;
const PASO_INTERVALO_MS = 80;

const MESES_PANTALLA = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => {
    window.setTimeout(resolver, ms);
  });
}

function esVisible(elemento: Element | null): boolean {
  if (!(elemento instanceof HTMLElement)) return false;
  const estilos = window.getComputedStyle(elemento);
  if (estilos.display === 'none' || estilos.visibility === 'hidden') return false;
  return elemento.getClientRects().length > 0;
}

/**
 * Escribe en un input como lo haría el usuario: setter nativo y eventos
 * `input`/`change`, que es lo que escuchan los validadores de la página.
 */
function fijarValor(campo: HTMLInputElement, valor: string) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(campo, valor);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Elige una opción del `<select>` y dispara el `change` de jQuery. */
function elegirOpcion(campo: HTMLSelectElement, valor: string): boolean {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  descriptor?.set?.call(campo, valor);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new Event('change', { bubbles: true }));
  return campo.value === valor;
}

function formatearFechaPantalla(fecha: string): string | null {
  const partes = parsearFechaCheckout(fecha);
  if (!partes) return null;

  const dos = (numero: number) => String(numero).padStart(2, '0');
  return `${dos(partes.dia)}/${MESES_PANTALLA[partes.mes - 1]}/${partes.anio}`;
}

/**
 * Elige la fecha en el calendario propio de la página. El input es `readonly`
 * y la fecha no se puede escribir: hay que mover los `<select>` de año y mes y
 * hacer clic en el día, igual que una persona. El calendario ya rechaza las
 * fechas de menores de 18 años.
 */
async function elegirFechaEnCalendario(doc: Document, fecha: string): Promise<boolean> {
  const partes = parsearFechaCheckout(fecha);
  if (!partes) return false;

  const campo = doc.querySelector<HTMLInputElement>(SELECTORES_CHECKOUT.fechaNacimiento);
  const anio = doc.querySelector<HTMLSelectElement>(SELECTORES_CHECKOUT.calendarioAnio);
  const mes = doc.querySelector<HTMLSelectElement>(SELECTORES_CHECKOUT.calendarioMes);
  const dias = doc.querySelector<HTMLElement>(SELECTORES_CHECKOUT.calendarioDias);
  if (!campo || !anio || !mes || !dias) return false;

  // El calendario se puebla cuando termina de cargar el checkout.
  const limite = Date.now() + ESPERA_CALENDARIO_MS;
  while (Date.now() < limite) {
    if (anio.options.length > 0 && mes.options.length > 0 && dias.children.length > 0) {
      break;
    }
    await esperar(PASO_INTERVALO_MS);
  }

  const opcionAnio = Array.from(anio.options).find(
    (opcion) => opcion.value === String(partes.anio),
  );
  if (!opcionAnio) return false;

  if (!elegirOpcion(anio, String(partes.anio))) return false;
  await esperar(PASO_INTERVALO_MS);

  if (!elegirOpcion(mes, String(partes.mes - 1))) return false;
  await esperar(PASO_INTERVALO_MS);

  const dia = Array.from(
    dias.querySelectorAll<HTMLElement>(SELECTORES_CHECKOUT.calendarioDia),
  ).find((celda) => Number((celda.textContent ?? '').trim()) === partes.dia);
  if (!dia) return false;

  dia.click();
  await esperar(PASO_INTERVALO_MS * 2);

  const escrita = parsearFechaCheckout(campo.value);
  return (
    escrita !== null &&
    escrita.dia === partes.dia &&
    escrita.mes === partes.mes &&
    escrita.anio === partes.anio
  );
}

/**
 * Rellena el paso "Datos personales" del checkout con datos de prueba
 * aleatorios. Marca el aviso de privacidad, pero nunca presiona Continuar.
 */
export async function rellenarCheckout(
  doc: Document,
  datos: DatosCheckout,
  hoy: Date = new Date(),
): Promise<ResultadoCheckout> {
  const edad = edadCheckout(datos, hoy);
  if (edad === null) {
    return {
      ok: false,
      motivo: `No pude interpretar la fecha de nacimiento (${datos.fechaNacimiento}). El formato esperado es dd/mm/aaaa.`,
    };
  }

  if (edad < 18) {
    return {
      ok: false,
      motivo: `El titular tiene ${edad} años: es menor de edad y no se puede continuar con la venta. Corresponde tutor o titular alterno.`,
    };
  }

  const paso = doc.querySelector(SELECTORES_CHECKOUT.pasoDatos);
  if (!esVisible(paso)) {
    return {
      ok: false,
      motivo:
        'El paso "Datos personales" no está visible. Volvé al paso 1 del checkout y probá de nuevo.',
    };
  }

  const nombre = doc.querySelector<HTMLInputElement>(SELECTORES_CHECKOUT.nombre);
  const apellidoPaterno = doc.querySelector<HTMLInputElement>(
    SELECTORES_CHECKOUT.apellidoPaterno,
  );
  const apellidoMaterno = doc.querySelector<HTMLInputElement>(
    SELECTORES_CHECKOUT.apellidoMaterno,
  );
  const correo = doc.querySelector<HTMLInputElement>(SELECTORES_CHECKOUT.correo);
  const telefono = doc.querySelector<HTMLInputElement>(SELECTORES_CHECKOUT.telefono);
  const fecha = doc.querySelector<HTMLInputElement>(SELECTORES_CHECKOUT.fechaNacimiento);
  const sexo = doc.querySelector<HTMLSelectElement>(SELECTORES_CHECKOUT.sexo);
  const estado = doc.querySelector<HTMLSelectElement>(SELECTORES_CHECKOUT.estadoNacimiento);

  if (!nombre || !apellidoPaterno || !apellidoMaterno || !fecha) {
    return {
      ok: false,
      motivo:
        'No encontré el formulario de datos personales en esta página. Verificá que sea el checkout de la tienda.',
    };
  }

  const deshabilitados = [
    nombre,
    apellidoPaterno,
    apellidoMaterno,
    correo,
    telefono,
    fecha,
    sexo,
    estado,
  ]
    .filter(
      (campo): campo is HTMLInputElement | HTMLSelectElement =>
        campo !== null && campo.disabled,
    )
    .map((campo) => campo.id);

  if (deshabilitados.length > 0) {
    return {
      ok: false,
      motivo:
        'La página tiene los campos de datos personales deshabilitados (pasa en el checkout de eSIM). No se pueden completar desde acá.',
    };
  }

  const rellenados: string[] = [];
  const avisos: string[] = [];

  fijarValor(nombre, datos.nombre);
  fijarValor(apellidoPaterno, datos.apellidoPaterno);

  if (datos.apellidoMaterno) {
    fijarValor(apellidoMaterno, datos.apellidoMaterno);
  } else {
    avisos.push('Faltó el segundo apellido: completalo a mano.');
  }

  const pares: [HTMLInputElement, string][] = [
    [nombre, datos.nombre],
    [apellidoPaterno, datos.apellidoPaterno],
    [apellidoMaterno, datos.apellidoMaterno],
  ];

  const sinEscribir = pares
    .filter(([campo, valor]) => valor.length > 0 && campo.value.trim() !== valor)
    .map(([campo]) => campo.id);

  if (sinEscribir.length > 0) {
    return {
      ok: false,
      motivo: `La página no tomó los datos de: ${sinEscribir.join(', ')}. Escribilos a mano.`,
    };
  }

  rellenados.push('nombre y apellidos');

  if (datos.correo && correo) {
    fijarValor(correo, datos.correo);
    if (correo.value.trim() === datos.correo) rellenados.push('correo');
    else avisos.push('La página no tomó el correo; escribilo a mano.');

    if (!/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(datos.correo)) {
      avisos.push('El correo no parece válido; revisalo antes de continuar.');
    }
  } else if (!datos.correo) {
    avisos.push(
      'Faltó el correo: sin correo la página no genera el RFC y no vas a poder continuar.',
    );
  }

  if (datos.telefono && telefono) {
    fijarValor(telefono, datos.telefono);
    if (telefono.value.replace(/\D/g, '') === datos.telefono) {
      rellenados.push('teléfono');
    } else {
      avisos.push('La página no tomó el teléfono; escribilo a mano (10 dígitos).');
    }
  } else {
    avisos.push(
      'No se generó un teléfono de 10 dígitos: escribí el número de contacto para la entrega.',
    );
  }

  const fechaElegida = await elegirFechaEnCalendario(doc, datos.fechaNacimiento);
  if (fechaElegida) {
    rellenados.push('fecha de nacimiento');
  } else {
    // Respaldo: dejar la fecha escrita para que el agente solo la confirme.
    const pantalla = formatearFechaPantalla(datos.fechaNacimiento);
    if (pantalla) fijarValor(fecha, pantalla);
    avisos.push(
      'No pude usar el calendario de la página. Elegí la fecha a mano en el calendario para que se genere el RFC.',
    );
  }

  if (datos.sexo && sexo) {
    if (elegirOpcion(sexo, datos.sexo)) rellenados.push('sexo');
    else avisos.push('No pude elegir el sexo en la página; seleccionalo a mano.');
  } else {
    avisos.push('No pude elegir el sexo; seleccionalo a mano.');
  }

  if (datos.entidad && estado) {
    if (elegirOpcion(estado, datos.entidad)) rellenados.push('estado de nacimiento');
    else avisos.push('No pude elegir el estado de nacimiento; seleccionalo a mano.');
  } else {
    avisos.push('No pude elegir el estado de nacimiento; seleccionalo a mano.');
  }

  // La página genera sola el RFC (nombre + fecha + correo) y la CURP
  // (nombre + fecha + sexo + estado). Acá no se escribe ni se compara ninguna
  // CURP: el formulario no la pide.

  // El aviso de privacidad es el único checkbox que se marca; el de marketing
  // (acceptAdsPosPago) no se toca. Se usa `click()` para que la página reciba
  // input/change como si lo marcara el agente.
  const privacidad = doc.querySelector<HTMLInputElement>(
    SELECTORES_CHECKOUT.aceptaPrivacidad,
  );
  if (!privacidad) {
    avisos.push('No encontré el aviso de privacidad en la página; marcalo a mano.');
  } else if (privacidad.disabled) {
    avisos.push('El aviso de privacidad está deshabilitado; marcalo a mano.');
  } else {
    if (!privacidad.checked) privacidad.click();
    if (privacidad.checked) rellenados.push('aviso de privacidad');
    else avisos.push('No pude marcar el aviso de privacidad; marcalo a mano.');
  }

  paso?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return { ok: true, rellenados, avisos };
}

/* -------------------------------------------------------------------------
 * Botón flotante
 * ---------------------------------------------------------------------- */

const ID_BOTON = 'asistente-movistar-checkout';

function estilos(elemento: HTMLElement, valores: Record<string, string>) {
  for (const [clave, valor] of Object.entries(valores)) {
    elemento.style.setProperty(
      clave.replace(/[A-Z]/g, (letra) => `-${letra.toLowerCase()}`),
      valor,
    );
  }
}

/**
 * Botón "Rellenar datos" dentro del checkout. Solo se monta cuando el content
 * script corre en esa URL (ver `entrypoints/checkout.content.ts`), así que en
 * cualquier otra página de la tienda no aparece.
 *
 * Un clic completa el formulario y nada más: no abre carteles ni confirmaciones.
 * Si no se puede rellenar, el texto del botón lo indica por un momento.
 */
export function montarBotonCheckout(doc: Document): () => void {
  if (doc.getElementById(ID_BOTON)) return () => {};

  const host = doc.createElement('div');
  host.id = ID_BOTON;
  estilos(host, {
    all: 'initial',
    display: 'block',
    position: 'fixed',
    right: '20px',
    bottom: '20px',
    zIndex: '2147483646',
  });

  const raiz = host.attachShadow({ mode: 'open' });

  const boton = doc.createElement('button');
  boton.type = 'button';
  boton.textContent = 'Rellenar datos';
  boton.title = 'Completa el formulario con datos de prueba aleatorios.';
  estilos(boton, {
    all: 'unset',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    background: '#019DF4',
    color: '#ffffff',
    borderRadius: '999px',
    padding: '12px 20px',
    fontFamily: '"Roboto", "Helvetica Neue", Helvetica, Arial, sans-serif',
    fontSize: '14px',
    fontWeight: '700',
    lineHeight: '1',
    cursor: 'pointer',
    boxShadow: '0 6px 18px rgba(1, 157, 244, 0.35)',
    border: '1px solid #019DF4',
  });
  boton.addEventListener('mouseenter', () => {
    boton.style.background = '#008fdd';
  });
  boton.addEventListener('mouseleave', () => {
    boton.style.background = '#019DF4';
  });
  boton.addEventListener('focus', () => {
    boton.style.outline = '3px solid rgba(1, 157, 244, 0.35)';
    boton.style.outlineOffset = '2px';
  });
  boton.addEventListener('blur', () => {
    boton.style.outline = 'none';
  });

  raiz.append(boton);
  doc.body.append(host);

  let ocupado = false;
  let temporizador: number | undefined;

  function textoNormal() {
    boton.textContent = 'Rellenar datos';
  }

  function avisarFallo() {
    boton.textContent = 'No se pudo rellenar';
    temporizador = window.setTimeout(() => {
      temporizador = undefined;
      if (!ocupado) textoNormal();
    }, 2500);
  }

  async function alHacerClic() {
    if (ocupado) return;

    if (temporizador !== undefined) {
      window.clearTimeout(temporizador);
      temporizador = undefined;
    }

    ocupado = true;
    boton.disabled = true;
    boton.style.opacity = '0.75';
    boton.style.cursor = 'progress';
    boton.textContent = 'Rellenando…';

    try {
      const resultado = await rellenarCheckout(doc, datosCheckoutDePrueba());
      if (resultado.ok) textoNormal();
      else avisarFallo();
    } catch {
      avisarFallo();
    } finally {
      ocupado = false;
      boton.disabled = false;
      boton.style.opacity = '1';
      boton.style.cursor = 'pointer';
      if (boton.textContent === 'Rellenando…') textoNormal();
    }
  }

  boton.addEventListener('click', () => {
    void alHacerClic();
  });

  return () => {
    if (temporizador !== undefined) window.clearTimeout(temporizador);
    host.remove();
  };
}
