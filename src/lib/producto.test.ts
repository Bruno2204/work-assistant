import { describe, expect, it } from 'vitest';
import { crearEstadoChat, type ChatState } from './chat';
import { crearPlanesIniciales } from './planesSeed';
import {
  decidirAccionProducto,
  esEsim,
  etiquetaProducto,
  planCorto,
} from './producto';

const PLANES = crearPlanesIniciales('2026-11-24T00:00:00.000Z');

function estado(extra: Partial<ChatState>): ChatState {
  return { ...crearEstadoChat('1'), ...extra };
}

describe('etiquetaProducto', () => {
  it('arma portabilidad y línea nueva con plan y modalidad', () => {
    expect(
      etiquetaProducto(
        estado({
          producto: 'pospago',
          branch: 'portabilidad',
          modalidad: 'esim',
          captured: { planElegido: 'PLAN PRO 30' },
        }),
        PLANES,
      ),
    ).toBe('porta 30 eSIM');

    expect(
      etiquetaProducto(
        estado({
          producto: 'pospago',
          branch: 'linea_nueva',
          modalidad: 'cac',
          captured: { planElegido: 'Plan PRO 13' },
        }),
        PLANES,
      ),
    ).toBe('nueva 13 CAC');
  });

  it('distingue las variantes de prepago en el campo Producto', () => {
    expect(
      etiquetaProducto(
        estado({
          producto: 'prepago_porta',
          branch: 'portabilidad',
          modalidad: null,
        }),
        PLANES,
      ),
    ).toBe('porta prepago');

    expect(
      etiquetaProducto(
        estado({
          producto: 'prepago_porta',
          branch: 'portabilidad',
          modalidad: 'esim',
        }),
        PLANES,
      ),
    ).toBe('porta prepago eSIM');

    expect(
      etiquetaProducto(
        estado({
          producto: 'prepago_porta',
          branch: 'portabilidad',
          modalidad: 'cac',
        }),
        PLANES,
      ),
    ).toBe('porta prepago CAC');

    expect(
      etiquetaProducto(
        estado({
          producto: 'prepago_nueva_esim',
          branch: 'linea_nueva',
          modalidad: 'esim',
        }),
        PLANES,
      ),
    ).toBe('nueva prepago eSIM');
  });

  it('sin rama usa solo el número, sin “Pro”', () => {
    expect(
      etiquetaProducto(
        estado({
          producto: 'pospago',
          modalidad: 'esim',
          captured: { planElegido: 'PLAN PRO 30' },
        }),
        PLANES,
      ),
    ).toBe('30 eSIM');

    expect(
      etiquetaProducto(
        estado({
          producto: 'pospago',
          captured: { planElegido: 'PLAN PRO 30' },
        }),
        PLANES,
      ),
    ).toBe('30');
  });

  it('con DN confirmado asume portabilidad aunque falte la rama', () => {
    expect(
      etiquetaProducto(
        estado({
          producto: 'pospago',
          modalidad: 'esim',
          captured: { planElegido: 'PLAN PRO 30', dn: '5512345678' },
        }),
        PLANES,
      ),
    ).toBe('porta 30 eSIM');
  });

  it('tolera que falten datos', () => {
    expect(etiquetaProducto(estado({}), PLANES)).toBe('');
  });
});

describe('decidirAccionProducto', () => {
  it('escribe cuando la etiqueta cambia después de la primera lectura', () => {
    expect(
      decidirAccionProducto({
        etiqueta: 'nueva 20 CAC',
        enCampo: 'nueva 20',
        primeraLectura: false,
        ultimoIntentado: 'nueva 20',
      }),
    ).toBe('escribir');
  });

  it('no pisa al abrir un chat con un valor existente distinto', () => {
    expect(
      decidirAccionProducto({
        etiqueta: 'nueva 20 eSIM',
        enCampo: 'porta 30 CAC',
        primeraLectura: true,
        ultimoIntentado: null,
      }),
    ).toBe('no-pisar');
  });

  it('completa el campo vacío aunque sea la primera lectura', () => {
    expect(
      decidirAccionProducto({
        etiqueta: 'nueva 20 eSIM',
        enCampo: '',
        primeraLectura: true,
        ultimoIntentado: null,
      }),
    ).toBe('escribir');
  });

  it('no repite una etiqueta que ya coincide o que ya se intentó', () => {
    expect(
      decidirAccionProducto({
        etiqueta: 'nueva 20 eSIM',
        enCampo: 'nueva  20 eSIM',
        primeraLectura: false,
        ultimoIntentado: null,
      }),
    ).toBe('igual');

    expect(
      decidirAccionProducto({
        etiqueta: 'nueva 20 eSIM',
        enCampo: 'nueva 20',
        primeraLectura: false,
        ultimoIntentado: 'nueva 20 eSIM',
      }),
    ).toBe('omitir');
  });

  it('no escribe una etiqueta vacía', () => {
    expect(
      decidirAccionProducto({
        etiqueta: '   ',
        enCampo: '',
        primeraLectura: false,
        ultimoIntentado: null,
      }),
    ).toBe('omitir');
  });
});

describe('planCorto', () => {
  it('quita Plan/Pro y el ILIMITADO de los planes numéricos', () => {
    expect(planCorto('PLAN PRO 30')).toBe('30');
    expect(planCorto('PLAN PRO 13 ILIMITADO')).toBe('13');
    expect(planCorto('PLAN PRO 10 ANUAL')).toBe('10');
    expect(planCorto('PLAN PRO ILIMITADO')).toBe('Ilimitado');
  });
});

describe('esEsim', () => {
  it('detecta eSIM por modalidad, producto o paso', () => {
    expect(esEsim(estado({ modalidad: 'esim' }))).toBe(true);
    expect(esEsim(estado({ producto: 'prepago_nueva_esim' }))).toBe(true);
    expect(esEsim(estado({ producto: 'prepago_porta' }))).toBe(false);
    expect(esEsim(estado({ producto: 'prepago_porta', modalidad: 'esim' }))).toBe(
      true,
    );
    expect(esEsim(estado({ producto: 'prepago_porta', modalidad: 'cac' }))).toBe(
      false,
    );
    expect(esEsim(estado({ stepId: 's_valida_equipo' }))).toBe(true);
    expect(esEsim(estado({ modalidad: 'cac' }))).toBe(false);
  });

  it('con CAC ya elegido no es eSIM aunque el paso sea validar equipo', () => {
    expect(
      esEsim(estado({ modalidad: 'cac', stepId: 's_valida_equipo' })),
    ).toBe(false);
  });
});
