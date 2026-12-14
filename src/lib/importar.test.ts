import { describe, expect, it } from 'vitest';
import { parsearImportacion } from './planes';

const AHORA = '2026-11-23T10:00:00.000Z';

function minimo(extra: Record<string, unknown> = {}) {
  return { nombre: 'Plan de prueba', textoCliente: 'Hola', ...extra };
}

describe('parsearImportacion', () => {
  it('rechaza JSON inválido', () => {
    const resultado = parsearImportacion('{ esto no es json');
    expect(resultado.planes).toEqual([]);
    expect(resultado.errores).toEqual(['El archivo no es JSON válido.']);
  });

  it('rechaza una estructura desconocida', () => {
    const resultado = parsearImportacion('{"otra": "cosa"}');
    expect(resultado.planes).toEqual([]);
    expect(resultado.errores[0]).toMatch(/arreglo de planes/);
  });

  it('avisa si el archivo no trae planes', () => {
    const resultado = parsearImportacion('[]');
    expect(resultado.planes).toEqual([]);
    expect(resultado.advertencias).toContain('El archivo no contiene planes.');
  });

  it('genera id a partir del nombre si falta', () => {
    const resultado = parsearImportacion(JSON.stringify([minimo({ nombre: 'PLAN PRO 50' })]), AHORA);

    expect(resultado.errores).toEqual([]);
    expect(resultado.planes[0]!.id).toBe('plan-pro-50');
    expect(resultado.planes[0]!.activo).toBe(true);
    expect(resultado.advertencias[0]).toMatch(/no traía id/);
  });

  it('respeta los campos provistos y completa los opcionales', () => {
    const resultado = parsearImportacion(
      JSON.stringify([
        minimo({
          id: 'pro-50',
          precioPrimerMes: '$99 primer mes',
          precioDespues: '$199/mes',
          activo: false,
          notasInternas: 'Nota',
          actualizadoEn: '2026-01-02T03:04:05.000Z',
        }),
      ]),
      AHORA,
    );

    expect(resultado.planes[0]).toEqual({
      id: 'pro-50',
      nombre: 'Plan de prueba',
      tipo: 'pospago',
      precioPrimerMes: '$99 primer mes',
      precioDespues: '$199/mes',
      activo: false,
      textoCliente: 'Hola',
      notasInternas: 'Nota',
      actualizadoEn: '2026-01-02T03:04:05.000Z',
    });
  });

  it('respeta "soloLineaNueva" al importar', () => {
    const resultado = parsearImportacion(
      JSON.stringify([minimo({ id: 'pro-10', soloLineaNueva: true })]),
      AHORA,
    );

    expect(resultado.planes[0]!.soloLineaNueva).toBe(true);
  });

  it('reporta planes sin nombre o sin texto y sigue con el resto', () => {
    const resultado = parsearImportacion(
      JSON.stringify([
        { id: 'sin-nombre', textoCliente: 'Hola' },
        { id: 'sin-texto', nombre: 'Plan sin texto' },
        minimo({ id: 'ok' }),
        'no soy un objeto',
      ]),
      AHORA,
    );

    expect(resultado.planes.map((plan) => plan.id)).toEqual(['ok']);
    expect(resultado.errores).toHaveLength(3);
    expect(resultado.errores[0]).toMatch(/no tiene "nombre"/);
    expect(resultado.errores[1]).toMatch(/no tiene "textoCliente"/);
    expect(resultado.errores[2]).toMatch(/no es un objeto/);
  });

  it('avisa y corrige "activo" y la fecha inválidos', () => {
    const resultado = parsearImportacion(
      JSON.stringify([minimo({ id: 'x', activo: 'sí', actualizadoEn: 'ayer' })]),
      AHORA,
    );

    expect(resultado.planes[0]!.activo).toBe(true);
    expect(resultado.planes[0]!.actualizadoEn).toBe(AHORA);
    expect(resultado.advertencias.some((aviso) => aviso.includes('"activo" inválido'))).toBe(true);
    expect(resultado.advertencias.some((aviso) => aviso.includes('fecha inválida'))).toBe(true);
  });

  it('si un id se repite, se queda con el último', () => {
    const resultado = parsearImportacion(
      JSON.stringify([
        minimo({ id: 'repetido', nombre: 'Primero' }),
        minimo({ id: 'repetido', nombre: 'Segundo' }),
      ]),
      AHORA,
    );

    expect(resultado.planes).toHaveLength(1);
    expect(resultado.planes[0]!.nombre).toBe('Segundo');
    expect(resultado.advertencias.some((aviso) => aviso.includes('repetido'))).toBe(true);
  });
});
