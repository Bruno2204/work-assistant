import { describe, expect, it } from 'vitest';
import {
  formatearDatosLinea,
  normalizarNip,
  normalizarNumero,
} from './datosLinea';

describe('formatearDatosLinea', () => {
  it('respeta el orden DN, NIP, contacto y correo', () => {
    expect(
      formatearDatosLinea({
        dn: '5512345678',
        nip: '1234',
        dnContacto: '5587654321',
        correo: 'juan@example.com',
      }),
    ).toBe(
      [
        'DN A PORTAR: 5512345678',
        'NIP: 1234',
        'DN CONTACTO: 5587654321',
        'CORREO: juan@example.com',
      ].join('\n'),
    );
  });

  it('omite los campos vacíos', () => {
    expect(formatearDatosLinea({ dn: '5512345678', correo: 'a@b.com' })).toBe(
      ['DN A PORTAR: 5512345678', 'CORREO: a@b.com'].join('\n'),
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
