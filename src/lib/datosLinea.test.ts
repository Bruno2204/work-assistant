import { describe, expect, it } from 'vitest';
import { crearEstadoChat, type ChatState } from './chat';
import {
  datosLineaParaCopiar,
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

describe('datosLineaParaCopiar', () => {
  const estado = (cambios: Partial<ChatState>): ChatState => ({
    ...crearEstadoChat('123'),
    ...cambios,
  });

  it('en portabilidad copia DN, NIP, contacto y correo', () => {
    expect(
      datosLineaParaCopiar(
        estado({
          branch: 'portabilidad',
          captured: {
            dn: '5512345678',
            nip: '1234',
            dnContacto: '5587654321',
            correo: 'juan@example.com',
          },
        }),
      ),
    ).toBe(
      ['5512345678', '1234', '5587654321', 'juan@example.com'].join('\n'),
    );
  });

  it('en línea nueva copia solo el DN de contacto y el correo si existen', () => {
    expect(
      datosLineaParaCopiar(
        estado({
          branch: 'linea_nueva',
          captured: {
            dn: '5512345678',
            nip: '1234',
            dnContacto: '5587654321',
            correo: 'juan@example.com',
          },
        }),
      ),
    ).toBe(['5587654321', 'juan@example.com'].join('\n'));
  });

  it('en prepago de línea nueva aplica la misma regla', () => {
    expect(
      datosLineaParaCopiar(
        estado({
          producto: 'prepago_nueva_esim',
          captured: { correo: 'juan@example.com' },
        }),
      ),
    ).toBe('juan@example.com');
  });
});
