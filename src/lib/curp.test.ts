import { describe, expect, it } from 'vitest';
import { buscarCurps, enmascararCurps } from './curp';

const CURP = 'GODE561231HDFRRT09';

describe('buscarCurps', () => {
  it('encuentra una CURP pegada', () => {
    expect(buscarCurps(`mi curp es ${CURP}`)).toEqual([
      { valor: CURP, inicio: 11, fin: 29 },
    ]);
  });

  it('la encuentra con espacios, guiones y minúsculas', () => {
    const coincidencias = buscarCurps('mi curp es gode-561231 hdfrrt09');
    expect(coincidencias.map((c) => c.valor)).toEqual([CURP]);
  });

  it('devuelve todas las CURP y sus posiciones', () => {
    const segunda = 'LOPE800101MDFPRS01';
    const texto = `${CURP} y ${segunda}`;

    expect(buscarCurps(texto).map((c) => c.valor)).toEqual([CURP, segunda]);
  });

  it('no toma una CURP pegada a otras letras o números', () => {
    expect(buscarCurps(`x${CURP}`)).toEqual([]);
    expect(buscarCurps(`${CURP}9`)).toEqual([]);
  });
});

describe('enmascararCurps', () => {
  it('reemplaza CURP con separadores sin tocar el resto', () => {
    expect(enmascararCurps(`Hola, mi curp es gode-561231-hdfrrt09, gracias`)).toBe(
      'Hola, mi curp es [CURP], gracias',
    );
  });

  it('reemplaza varias CURP', () => {
    const segunda = 'LOPE800101MDFPRS01';
    const resultado = enmascararCurps(`${CURP} / ${segunda}`);
    expect(resultado).toBe('[CURP] / [CURP]');
  });
});
