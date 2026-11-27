import { describe, expect, it } from 'vitest';
import { dominioDeCorreo, esCorreoEsimValido } from './correoEsim';

describe('esCorreoEsimValido', () => {
  it('acepta Gmail e iCloud, sin importar mayúsculas ni espacios', () => {
    expect(esCorreoEsimValido('juan@gmail.com')).toBe(true);
    expect(esCorreoEsimValido('  Juan.Perez@ICLOUD.com ')).toBe(true);
  });

  it('rechaza otros dominios', () => {
    expect(esCorreoEsimValido('juan@hotmail.com')).toBe(false);
    expect(esCorreoEsimValido('juan@outlook.com')).toBe(false);
    expect(esCorreoEsimValido('juan@yahoo.com.mx')).toBe(false);
  });

  it('no acepta subdominios ni correos incompletos', () => {
    expect(esCorreoEsimValido('juan@sub.gmail.com')).toBe(false);
    expect(esCorreoEsimValido('juan@gmail')).toBe(false);
    expect(esCorreoEsimValido('juan')).toBe(false);
  });

  it('extrae el dominio', () => {
    expect(dominioDeCorreo(' A@B.COM ')).toBe('b.com');
    expect(dominioDeCorreo('sin-arroba')).toBe('');
  });
});
