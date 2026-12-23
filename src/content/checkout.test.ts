// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rellenarCheckout } from './checkout';
import { datosCheckoutDePrueba, type DatosCheckout } from '@/lib/checkout';

const HOY = new Date(2026, 11, 7); // 07/12/2026
const MESES = [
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

/** HTML real (sanitizado) del paso 1 del checkout. */
const FIXTURE = readFileSync(
  'docs/fixtures/checkout-datos-personales.html',
  'utf8',
);

const DATOS: DatosCheckout = {
  nombre: 'NANCY PAOLA',
  apellidoPaterno: 'ARROYO',
  apellidoMaterno: 'GUERRERO',
  fechaNacimiento: '12/02/1999',
  sexo: 'M',
  entidad: 'MC',
  correo: 'nancy@gmail.com',
  telefono: '5512345678',
};

/**
 * Carga el fixture y simula lo que hace `CheckoutSim.js`: pinta los días del
 * calendario y escribe la fecha al hacer clic en un día.
 */
function montarPagina(opciones: { conCalendario?: boolean } = {}) {
  document.body.innerHTML = FIXTURE;

  if (opciones.conCalendario === false) {
    document.querySelector('#calendar-desktop')?.remove();
  }

  const fecha = document.querySelector<HTMLInputElement>('#fecha-nacimiento')!;
  const anio = document.querySelector<HTMLSelectElement>('#year-select');
  const mes = document.querySelector<HTMLSelectElement>('#month-select');
  const dias = document.querySelector<HTMLElement>('#days-container');

  if (!anio || !mes || !dias) return;

  const render = () => {
    const anioNumero = Number(anio.value) || 2000;
    const mesNumero = Number(mes.value) || 0;
    const total = new Date(anioNumero, mesNumero + 1, 0).getDate();
    dias.innerHTML = '';

    for (let dia = 1; dia <= total; dia += 1) {
      const celda = document.createElement('div');
      celda.className = 'day';
      celda.textContent = String(dia);
      celda.addEventListener('click', () => {
        const dos = String(dia).padStart(2, '0');
        fecha.value = `${dos}/${MESES[mesNumero]}/${anioNumero}`;
      });
      dias.append(celda);
    }
  };

  anio.addEventListener('change', render);
  mes.addEventListener('change', render);
  render();
}

describe('rellenarCheckout', () => {
  beforeEach(() => {
    // jsdom no calcula layout: se simula que todo es visible.
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([
      {},
    ] as unknown as DOMRectList);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('completa los datos y elige la fecha en el calendario', async () => {
    montarPagina();

    const resultado = await rellenarCheckout(document, DATOS, HOY);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;

    expect(resultado.rellenados).toEqual(
      expect.arrayContaining([
        'nombre y apellidos',
        'correo',
        'teléfono',
        'fecha de nacimiento',
        'sexo',
        'estado de nacimiento',
        'aviso de privacidad',
      ]),
    );

    expect(document.querySelector<HTMLInputElement>('#nombre')?.value).toBe(
      'NANCY PAOLA',
    );
    expect(
      document.querySelector<HTMLInputElement>('#apellido-paterno')?.value,
    ).toBe('ARROYO');
    expect(
      document.querySelector<HTMLInputElement>('#apellido-materno')?.value,
    ).toBe('GUERRERO');
    expect(document.querySelector<HTMLInputElement>('#correo')?.value).toBe(
      'nancy@gmail.com',
    );
    expect(document.querySelector<HTMLInputElement>('#telefono')?.value).toBe(
      '5512345678',
    );
    expect(
      document.querySelector<HTMLInputElement>('#fecha-nacimiento')?.value,
    ).toBe('12/Feb/1999');
    expect(document.querySelector<HTMLSelectElement>('#select-gender')?.value).toBe(
      'M',
    );
    expect(document.querySelector<HTMLSelectElement>('#select-state')?.value).toBe(
      'MC',
    );

    // Marca el aviso de privacidad, pero no el de marketing.
    expect(
      document.querySelector<HTMLInputElement>('#acceptPrivacy')?.checked,
    ).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>('#acceptAdsPosPago')?.checked,
    ).toBe(false);
    expect(resultado.avisos.join(' ')).not.toContain('privacidad');
  });

  it('no desmarca el aviso de privacidad si ya estaba marcado', async () => {
    montarPagina();
    const privacidad = document.querySelector<HTMLInputElement>('#acceptPrivacy')!;
    privacidad.checked = true;

    const resultado = await rellenarCheckout(document, DATOS, HOY);

    expect(resultado.ok).toBe(true);
    expect(privacidad.checked).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>('#acceptAdsPosPago')?.checked,
    ).toBe(false);
  });

  it('se niega a rellenar si el titular es menor de edad', async () => {
    montarPagina();

    const resultado = await rellenarCheckout(
      document,
      {
        ...DATOS,
        fechaNacimiento: '31/12/2008',
        sexo: undefined,
        entidad: undefined,
      },
      HOY,
    );

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toContain('menor de edad');
    expect(document.querySelector<HTMLInputElement>('#nombre')?.value).toBe('');
    expect(
      document.querySelector<HTMLInputElement>('#fecha-nacimiento')?.value,
    ).toBe('');
  });

  it('avisa si el paso de datos no está visible', async () => {
    montarPagina();
    document.querySelector<HTMLElement>('#userData')!.style.display = 'none';

    const resultado = await rellenarCheckout(document, DATOS, HOY);

    expect(resultado).toEqual({
      ok: false,
      motivo:
        'El paso "Datos personales" no está visible. Volvé al paso 1 del checkout y probá de nuevo.',
    });
  });

  it('usa el respaldo escrito si no encuentra el calendario', async () => {
    montarPagina({ conCalendario: false });

    const resultado = await rellenarCheckout(document, DATOS, HOY);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;

    expect(
      document.querySelector<HTMLInputElement>('#fecha-nacimiento')?.value,
    ).toBe('12/Feb/1999');
    expect(resultado.avisos.join(' ')).toContain('calendario');
  });

  it('rellena también con datos de prueba aleatorios', async () => {
    montarPagina();

    const datos = datosCheckoutDePrueba(HOY, () => 0.3);
    const resultado = await rellenarCheckout(document, datos, HOY);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;

    expect(document.querySelector<HTMLInputElement>('#nombre')?.value).toBe(
      datos.nombre,
    );
    expect(document.querySelector<HTMLSelectElement>('#select-gender')?.value).toBe(
      datos.sexo,
    );
    expect(document.querySelector<HTMLSelectElement>('#select-state')?.value).toBe(
      datos.entidad,
    );
    expect(
      document.querySelector<HTMLInputElement>('#fecha-nacimiento')?.value,
    ).not.toBe('');
  });
});
