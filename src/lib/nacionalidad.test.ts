import { describe, expect, it } from 'vitest';
import { esExtranjero, esNacionalidadMexicana } from './nacionalidad';

describe('nacionalidad', () => {
  it('reconoce México con o sin tilde y en mayúsculas/minúsculas', () => {
    expect(esNacionalidadMexicana('MEXICO')).toBe(true);
    expect(esNacionalidadMexicana('México')).toBe(true);
    expect(esNacionalidadMexicana('mexicana')).toBe(true);
    expect(esNacionalidadMexicana('MEXICANO')).toBe(true);
  });

  it('detecta extranjeros', () => {
    expect(esExtranjero('ESTADOS UNIDOS')).toBe(true);
    expect(esExtranjero('ARGENTINA')).toBe(true);
    expect(esExtranjero('EXTRANJERO')).toBe(true);
    expect(esExtranjero('MEXICO')).toBe(false);
  });

  it('sin dato no asume extranjero', () => {
    expect(esExtranjero(undefined)).toBe(false);
    expect(esExtranjero('')).toBe(false);
  });
});
