import { describe, expect, it } from 'vitest';
import {
  edadDesdeTexto,
  edadEnAnios,
  esMenorDeEdad,
  parsearFechaNacimiento,
} from './edad';

const HOY = new Date(2026, 10, 24); // 24/11/2026

describe('parsearFechaNacimiento', () => {
  it('acepta dd/mm/aaaa y valida la fecha real', () => {
    expect(parsearFechaNacimiento('12/02/1999')?.getFullYear()).toBe(1999);
    expect(parsearFechaNacimiento('31/02/1999')).toBeNull();
    expect(parsearFechaNacimiento('1999-02-12')).toBeNull();
  });
});

describe('edad', () => {
  it('calcula la edad y contempla el cumpleaños', () => {
    expect(edadDesdeTexto('12/02/1999', HOY)).toBe(27);
    expect(edadDesdeTexto('24/11/2008', HOY)).toBe(18);
    expect(edadDesdeTexto('25/11/2008', HOY)).toBe(17);
    expect(edadDesdeTexto('31/12/2008', HOY)).toBe(17);
  });

  it('devuelve null con una fecha inválida', () => {
    expect(edadDesdeTexto('no-es-fecha', HOY)).toBeNull();
  });

  it('marca menores de 18', () => {
    expect(esMenorDeEdad('25/11/2008', HOY)).toBe(true);
    expect(esMenorDeEdad('24/11/2008', HOY)).toBe(false);
    expect(esMenorDeEdad('fecha-mala', HOY)).toBeNull();
  });

  it('edadEnAnios funciona con fechas directas', () => {
    expect(edadEnAnios(new Date(2000, 0, 1), HOY)).toBe(26);
  });
});
