import { describe, expect, it } from 'vitest';
import { esIdentificacion, obligaCac, permiteEsim } from './identificacion';

describe('identificación', () => {
  it('valida las opciones conocidas', () => {
    expect(esIdentificacion('ine')).toBe(true);
    expect(esIdentificacion('residencia_pasaporte')).toBe(true);
    expect(esIdentificacion('otra')).toBe(false);
  });

  it('define cuándo se puede eSIM', () => {
    expect(permiteEsim('ine')).toBe(true);
    expect(permiteEsim('pasaporte')).toBe(true);
    expect(permiteEsim('residencia_pasaporte')).toBe(true);
    expect(permiteEsim('residencia')).toBe(false);
    expect(permiteEsim('ninguna')).toBe(false);
    expect(permiteEsim(undefined)).toBe(false);
  });

  it('define cuándo es obligatorio CAC', () => {
    expect(obligaCac('residencia')).toBe(true);
    expect(obligaCac('ninguna')).toBe(true);
    expect(obligaCac('ine')).toBe(false);
  });
});
