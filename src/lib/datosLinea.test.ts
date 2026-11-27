import { describe, expect, it } from 'vitest';
import {
  formatearDatosLinea,
  normalizarNip,
  normalizarNumero,
} from './datosLinea';

describe('formatearDatosLinea', () => {
  it('devuelve solo los valores, en orden DN, NIP, contacto y correo', () => {
    expect(
      formatearDatosLinea({
        dn: '5512345678',
        nip: '1234',
        dnContacto: '5587654321',
        correo: 'juan@example.com',
      }),
    ).toBe(['5512345678', '1234', '5587654321', 'juan@example.com'].join('\n'));
  });

  it('omite los campos vacíos', () => {
    expect(formatearDatosLinea({ dn: '5512345678', correo: 'a@b.com' })).toBe(
      ['5512345678', 'a@b.com'].join('\n'),
    );
  });
});

describe('normalizarNumero', () => {
  it('quita separadores y la lada 52', () => {
    expect(normalizarNumero('55 12-34-56-78')).toBe('5512345678');
    expect(normalizarNumero('+52 55 1234 5678')).toBe('5512345678');
    expect(normalizarNip('12-34')).toBe('1234');
  });
});
