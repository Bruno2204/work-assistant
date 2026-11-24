import { describe, expect, it } from 'vitest';
import {
  duplicarPlan,
  esPlan,
  exportarPlanesJSON,
  fusionarPlanes,
  idUnico,
  parsearImportacion,
  slugDeNombre,
} from './planes';
import { crearPlanesIniciales } from './planesSeed';

const AHORA = '2026-11-23T10:00:00.000Z';

describe('planes iniciales (SPEC §8.3)', () => {
  const planes = crearPlanesIniciales(AHORA);

  it('carga los seis planes con ids únicos', () => {
    expect(planes).toHaveLength(6);
    expect(planes.map((plan) => plan.id)).toEqual([
      'pro-11',
      'pro-13',
      'pro-16',
      'pro-20',
      'pro-30',
      'pro-ilimitado',
    ]);
  });

  it('los deja activos y con fecha ISO', () => {
    for (const plan of planes) {
      expect(plan.activo).toBe(true);
      expect(plan.actualizadoEn).toBe(AHORA);
      expect(plan.textoCliente.trim()).not.toBe('');
    }
  });

  it('conserva el texto del cliente sin reescribir precios ni condiciones', () => {
    const pro11 = planes[0]!;
    expect(pro11.textoCliente).toContain('💸 $105 primer mes, luego $209/mes.');
    expect(pro11.textoCliente.startsWith('Plan PRO 11\n\n')).toBe(true);

    const pro20 = planes[3]!;
    expect(pro20.textoCliente.startsWith('Plan PRO 20 y disfruta de:\n\n')).toBe(true);
    expect(pro20.textoCliente).toContain('💰 Solo $155 al mes');
    expect(pro20.textoCliente).toContain('📅 Los primeros 2 meses, luego $309/mes');

    // El SPEC pide no "armonizar" esta aparente inconsistencia del PRO 30.
    const pro30 = planes[4]!;
    expect(pro30.textoCliente).toContain('YouTube Premium gratis por 2 meses');
  });

  it('no deja espacios al final de las líneas', () => {
    for (const plan of planes) {
      expect(plan.textoCliente).not.toMatch(/[ \t]+\n/);
      expect(plan.textoCliente).not.toMatch(/\s$/);
    }
  });
});

describe('slugDeNombre', () => {
  it('normaliza acentos, mayúsculas y signos', () => {
    expect(slugDeNombre('PLAN PRO 20')).toBe('plan-pro-20');
    expect(slugDeNombre('  Plan Ñandú / Especial  ')).toBe('plan-nandu-especial');
  });

  it('usa "plan" si el nombre no tiene letras ni números', () => {
    expect(slugDeNombre('¡¡!!')).toBe('plan');
  });
});

describe('idUnico', () => {
  const existentes = crearPlanesIniciales(AHORA);

  it('devuelve el id base si no existe', () => {
    expect(idUnico('pro-50', existentes)).toBe('pro-50');
  });

  it('agrega sufijo numérico si ya existe', () => {
    expect(idUnico('pro-20', existentes)).toBe('pro-20-2');
    expect(idUnico('pro-20', [...existentes, { ...existentes[0]!, id: 'pro-20-2' }])).toBe(
      'pro-20-3',
    );
  });
});

describe('duplicarPlan', () => {
  const existentes = crearPlanesIniciales(AHORA);
  const original = existentes[0]!;

  it('crea una copia inactiva con id y nombre nuevos', () => {
    const copia = duplicarPlan(original, existentes, '2026-11-24T09:00:00.000Z');

    expect(copia.id).toBe('pro-11-copia');
    expect(copia.nombre).toBe('Plan PRO 11 (copia)');
    expect(copia.activo).toBe(false);
    expect(copia.actualizadoEn).toBe('2026-11-24T09:00:00.000Z');
    expect(copia.textoCliente).toBe(original.textoCliente);
  });

  it('evita chocar con un duplicado anterior', () => {
    const previa = duplicarPlan(original, existentes, AHORA);
    const otra = duplicarPlan(original, [...existentes, previa], AHORA);
    expect(otra.id).toBe('pro-11-copia-2');
    expect(otra.nombre).toBe('Plan PRO 11 (copia)');
  });
});

describe('fusionarPlanes', () => {
  const existentes = crearPlanesIniciales(AHORA);

  it('sobrescribe por id y agrega los nuevos al final', () => {
    const importado = { ...existentes[1]!, nombre: 'Nombre nuevo' };
    const nuevo = { ...existentes[0]!, id: 'pro-50', nombre: 'Plan PRO 50' };

    const fusionados = fusionarPlanes(existentes, [importado, nuevo]);

    expect(fusionados).toHaveLength(7);
    expect(fusionados[1]!.nombre).toBe('Nombre nuevo');
    expect(fusionados.at(-1)!.id).toBe('pro-50');
  });
});

describe('exportar e importar (ida y vuelta)', () => {
  const planes = crearPlanesIniciales(AHORA);

  it('el JSON exportado se puede volver a importar igual', () => {
    const resultado = parsearImportacion(exportarPlanesJSON(planes, AHORA), AHORA);

    expect(resultado.errores).toEqual([]);
    expect(resultado.advertencias).toEqual([]);
    expect(resultado.planes).toEqual(planes);
  });

  it('acepta también un arreglo plano de planes', () => {
    const resultado = parsearImportacion(JSON.stringify(planes), AHORA);
    expect(resultado.planes).toEqual(planes);
  });
});

describe('esPlan', () => {
  it('valida la forma guardada', () => {
    expect(esPlan(crearPlanesIniciales(AHORA)[0])).toBe(true);
    expect(esPlan({ id: 'x' })).toBe(false);
    expect(esPlan(null)).toBe(false);
  });
});
