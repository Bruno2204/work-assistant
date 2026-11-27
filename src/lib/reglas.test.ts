import { describe, expect, it } from 'vitest';
import {
  crearReglasIniciales,
  esRegla,
  parsearReglas,
  reglasParaPrompt,
} from './reglas';

const AHORA = '2026-11-24T00:00:00.000Z';

describe('reglas iniciales', () => {
  const reglas = crearReglasIniciales(AHORA);

  it('trae extranjeros, menor de edad y titular distinto', () => {
    expect(reglas.map((regla) => regla.tipo)).toEqual([
      'nacionalidad_extranjera',
      'menor_edad',
      'titular_distinto',
      'sin_identificacion',
      'titular_alterno',
      'manual',
      'manual',
    ]);
    expect(reglas.every(esRegla)).toBe(true);
    expect(reglas.every((regla) => regla.activa)).toBe(true);
  });

  it('la regla de menor de edad pide un tutor presente y de acuerdo', () => {
    const menor = reglas.find((regla) => regla.tipo === 'menor_edad')!;
    expect(menor.mensaje).toContain('menor de edad');
    expect(menor.mensaje).toContain(
      'siempre y cuando esté presente y de acuerdo con que se utilicen sus datos',
    );
  });

  it('la regla de volver a Movistar pregunta hace cuánto fue el cambio', () => {
    const regla = reglas.find((item) => item.id === 'volver-movistar-30-dias')!;

    expect(regla.mensaje).toContain('Hace cuánto tiempo');
    expect(regla.cuando).toContain('30 días');
    expect(regla.activa).toBe(true);
  });

  it('la regla de eSIM exige el EID y no se conforma con el IMEI', () => {
    const regla = reglas.find((item) => item.id === 'esim-eid')!;

    expect(regla.cuando).toContain('El IMEI solo NO confirma compatibilidad');
    expect(regla.mensaje).toContain('codigo EID');
    expect(regla.activa).toBe(true);
  });
});

describe('parsearReglas', () => {
  it('acepta un arreglo y corrige un tipo inválido', () => {
    const resultado = parsearReglas(
      JSON.stringify([
        {
          id: 'r1',
          titulo: 'Prueba',
          cuando: 'Siempre',
          tipo: 'inventado',
          mensaje: 'Hola',
          activa: true,
          actualizadoEn: AHORA,
        },
      ]),
      AHORA,
    );

    expect(resultado.reglas).toHaveLength(1);
    expect(resultado.reglas[0]!.tipo).toBe('manual');
    expect(resultado.advertencias).toHaveLength(1);
  });

  it('rechaza JSON inválido', () => {
    expect(parsearReglas('no-json').errores[0]).toMatch(/JSON/);
  });
});

describe('reglasParaPrompt', () => {
  it('incluye solo las activas con su mensaje', () => {
    const reglas = crearReglasIniciales(AHORA);
    reglas[0] = { ...reglas[0]!, activa: false };

    const texto = reglasParaPrompt(reglas);

    expect(texto).not.toContain('Clientes extranjeros');
    expect(texto).toContain('Menor de edad');
    expect(texto).toContain('siempre y cuando esté presente');
  });
});
