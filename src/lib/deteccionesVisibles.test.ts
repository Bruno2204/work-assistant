import { describe, expect, it } from 'vitest';
import { deteccionesVisibles } from './deteccionesVisibles';
import type { Deteccion } from './detecciones';

function deteccion(
  tipo: Deteccion['tipo'],
  valor: string,
  extra: Partial<Deteccion> = {},
): Deteccion {
  return { tipo, valor, contextual: false, ...extra };
}

const CURP = 'MARR960926HDFRRN09';

const bloque = {
  curp: CURP,
  nombres: 'FERNANDO',
  primerApellido: 'MARRON',
  segundoApellido: 'TREVIÑO',
  nombreCompleto: 'FERNANDO MARRON TREVIÑO',
  nacionalidad: 'MEXICO',
  fechaNacimiento: '26/09/1996',
};

describe('deteccionesVisibles', () => {
  it('no pide confirmar nacionalidad ni fecha de nacimiento', () => {
    const visibles = deteccionesVisibles(
      [
        deteccion('nacionalidad', 'MEXICO'),
        deteccion('fechaNacimiento', '26/09/1996'),
        deteccion('nombre', 'FERNANDO MARRON TREVIÑO'),
      ],
      {},
      'pospago',
      'portabilidad',
      'esim',
    );

    expect(visibles.map((item) => item.tipo)).toEqual(['nombre']);
  });

  it('con la CURP ya capturada solo pide el nombre del titular', () => {
    const visibles = deteccionesVisibles(
      [
        deteccion('curp', CURP, { bloqueCurp: bloque }),
        deteccion('nombre', 'FERNANDO MARRON TREVIÑO'),
        deteccion('nacionalidad', 'MEXICO'),
        deteccion('fechaNacimiento', '26/09/1996'),
      ],
      { curp: CURP, nombreTitular: 'DAVID ROSAS GUERRERO' },
      'pospago',
      'portabilidad',
      'esim',
    );

    expect(visibles.map((item) => item.tipo)).toEqual(['nombre']);
  });

  it('con un bloque de CURP nuevo ofrece reemplazar la CURP', () => {
    const visibles = deteccionesVisibles(
      [
        deteccion('curp', CURP, { bloqueCurp: bloque }),
        deteccion('nombre', 'FERNANDO MARRON TREVIÑO'),
        deteccion('nacionalidad', 'EXTRANJERO'),
        deteccion('fechaNacimiento', '26/09/2015'),
      ],
      { curp: 'ROLD880101HDFRRT01', nombreTitular: 'DAVID ROSAS GUERRERO' },
      'pospago',
      'portabilidad',
      'esim',
    );

    expect(visibles.map((item) => item.tipo)).toEqual(['curp']);
  });

  it('en eSIM no muestra el código postal', () => {
    const visibles = deteccionesVisibles(
      [deteccion('cp', '25140'), deteccion('cp', '91544')],
      {},
      'pospago',
      'portabilidad',
      'esim',
    );

    expect(visibles).toEqual([]);
  });

  it('en prepago línea nueva eSIM tampoco muestra el código postal', () => {
    const visibles = deteccionesVisibles(
      [deteccion('cp', '25140')],
      {},
      'prepago_nueva_esim',
      'linea_nueva',
      null,
    );

    expect(visibles).toEqual([]);
  });

  it('en línea nueva no ofrece NIP ni código SMS', () => {
    const visibles = deteccionesVisibles(
      [
        deteccion('nip', '1437', { contextual: true }),
        deteccion('codigo', '1234', { vigencia: '28/11/26' }),
        deteccion('correo', 'may@icloud.com'),
      ],
      {},
      'pospago',
      'linea_nueva',
      'esim',
    );

    expect(visibles.map((item) => item.tipo)).toEqual(['correo']);
  });

  it('en prepago línea nueva eSIM tampoco ofrece NIP', () => {
    const visibles = deteccionesVisibles(
      [deteccion('nip', '1437', { contextual: true })],
      {},
      'prepago_nueva_esim',
      null,
      null,
    );

    expect(visibles).toEqual([]);
  });

  it('en portabilidad sí ofrece el NIP', () => {
    const visibles = deteccionesVisibles(
      [deteccion('nip', '1437', { contextual: true })],
      {},
      'pospago',
      'portabilidad',
      'esim',
    );

    expect(visibles.map((item) => item.tipo)).toEqual(['nip']);
  });

  it('en CAC muestra el código postal para consultar CACs', () => {
    const visibles = deteccionesVisibles(
      [deteccion('cp', '25140')],
      {},
      'pospago',
      'portabilidad',
      'cac',
    );

    expect(visibles.map((item) => item.tipo)).toEqual(['cp']);
  });

  it('en Porta Prepago eSIM tampoco muestra el código postal hasta ir a CAC', () => {
    const visibles = deteccionesVisibles(
      [deteccion('cp', '25140')],
      {},
      'prepago_porta',
      'portabilidad',
      'esim',
    );

    expect(visibles).toEqual([]);
  });

  it('en Porta Prepago CAC sin modalidad el CP no se muestra; con CAC sí', () => {
    const sinEntrega = deteccionesVisibles(
      [deteccion('cp', '25140')],
      {},
      'prepago_porta',
      'portabilidad',
      null,
    );

    expect(sinEntrega).toEqual([]);

    const conCac = deteccionesVisibles(
      [deteccion('cp', '25140')],
      {},
      'prepago_porta',
      'portabilidad',
      'cac',
    );

    expect(conCac.map((item) => item.tipo)).toEqual(['cp']);
  });
});
