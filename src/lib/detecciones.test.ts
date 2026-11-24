import { describe, expect, it } from 'vitest';
import { detectarDatos, detectarEnMensajes } from './detecciones';
import type { MensajeChat } from './respondio';

const CURP = 'GODE561231HDFRRT09';

function entrante(texto: string): MensajeChat {
  return { id: crypto.randomUUID(), direccion: 'entrante', autor: 'cliente', texto };
}

describe('detectarDatos', () => {
  it('detecta una CURP dentro del mensaje y la normaliza', () => {
    const detecciones = detectarDatos(`mi curp es gode-561231-hdfrrt09`);

    expect(detecciones).toEqual([
      { tipo: 'curp', valor: CURP, contextual: false },
    ]);
  });

  it('devuelve todos los candidatos de CURP, sin elegir uno', () => {
    const segunda = 'LOPE800101MDFPRS01';
    const detecciones = detectarDatos(`${CURP} y ${segunda}`);

    expect(detecciones.filter((d) => d.tipo === 'curp')).toHaveLength(2);
  });

  it('detecta correos y varios a la vez', () => {
    const detecciones = detectarDatos('escribime a juan@example.com o a ana@test.mx');

    expect(detecciones.filter((d) => d.tipo === 'correo').map((d) => d.valor)).toEqual([
      'juan@example.com',
      'ana@test.mx',
    ]);
  });

  it('toma un CP solo si el mensaje es únicamente 5 dígitos', () => {
    expect(detectarDatos('06700')).toEqual([
      { tipo: 'cp', valor: '06700', contextual: false },
    ]);
    expect(detectarDatos('mi cp es 06700')).toEqual([]);
    expect(detectarDatos('mi cp es 06700', { pasoActual: 'n_ofrece_cac' })).toEqual([
      { tipo: 'cp', valor: '06700', contextual: true },
    ]);
  });

  it('toma cualquier DN de 10 dígitos y lo marca contextual fuera de portabilidad', () => {
    expect(detectarDatos('5512345678')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
    expect(detectarDatos('mi número es 5512345678')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
    expect(detectarDatos('mi número es 5512345678', { pasoActual: 'p_dn' })).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: false },
    ]);
  });

  it('normaliza el DN con lada +52 y separadores', () => {
    expect(detectarDatos('+52 55 1234 5678')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
  });

  it('detecta NIP etiquetado, pero no 4 dígitos sueltos fuera del paso', () => {
    expect(detectarDatos('NIP: 1234')).toEqual([
      { tipo: 'nip', valor: '1234', contextual: true },
    ]);
    expect(detectarDatos('1234')).toEqual([]);
    expect(detectarDatos('será en 2026')).toEqual([]);
  });

  it('en p_nip toma los 4 dígitos sueltos', () => {
    expect(detectarDatos('1234', { pasoActual: 'p_nip' })).toEqual([
      { tipo: 'nip', valor: '1234', contextual: false },
    ]);
  });

  it('detecta el código SMS con vigencia y no lo repite como NIP', () => {
    expect(detectarDatos('6904 con vigencia 28/11/26')).toEqual([
      {
        tipo: 'codigo',
        valor: '6904',
        vigencia: '28/11/26',
        contextual: false,
      },
    ]);
    expect(detectarDatos('6904 con vigencia 28/11/26', { pasoActual: 'p_nip' })).toEqual([
      {
        tipo: 'codigo',
        valor: '6904',
        vigencia: '28/11/26',
        contextual: false,
      },
    ]);
  });
});

describe('detectarEnMensajes', () => {
  it('ignora los mensajes salientes y deduplica', () => {
    const mensajes: MensajeChat[] = [
      entrante(`mi curp ${CURP}`),
      { id: '2', direccion: 'saliente', autor: 'agente', texto: 'juan@example.com' },
      entrante(`repito ${CURP}`),
      entrante('juan@example.com'),
    ];

    const detecciones = detectarEnMensajes(mensajes);

    expect(detecciones.map((d) => d.tipo)).toEqual(['correo', 'curp']);
    expect(detecciones).toHaveLength(2);
  });
});
