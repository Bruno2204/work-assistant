import { describe, expect, it } from 'vitest';
import { normalizarParaCurp, soloDigitos } from './normalizar';

describe('normalizarParaCurp', () => {
  it('pasa a mayúsculas y quita espacios y guiones', () => {
    expect(normalizarParaCurp('gode-561230 hdfrrt09')).toBe('GODE561230HDFRRT09');
  });

  it('deja intacta una CURP que ya viene normalizada', () => {
    expect(normalizarParaCurp('GODE561230HDFRRT09')).toBe('GODE561230HDFRRT09');
  });

  it('no toca otros caracteres del texto', () => {
    expect(normalizarParaCurp(' ñandú ')).toBe('ÑANDÚ');
  });
});

describe('soloDigitos', () => {
  it('conserva únicamente los dígitos', () => {
    expect(soloDigitos('55 12-34 56 78')).toBe('5512345678');
  });

  it('devuelve cadena vacía si no hay dígitos', () => {
    expect(soloDigitos('sin números')).toBe('');
  });
});
