import { describe, expect, it } from 'vitest';
import {
  actualizarTextoPro13,
  agregarPlanesFaltantes,
  detectarPlanes,
  duplicarPlan,
  esPlan,
  exportarPlanesJSON,
  fusionarPlanes,
  idUnico,
  nombreVisiblePlan,
  parsearImportacion,
  slugDeNombre,
} from './planes';
import { crearPlanesIniciales } from './planesSeed';

const AHORA = '2026-11-23T10:00:00.000Z';

describe('planes iniciales (SPEC §8.3)', () => {
  const planes = crearPlanesIniciales(AHORA);

  it('carga los ocho planes pospago y las tres recargas con ids únicos', () => {
    expect(planes).toHaveLength(11);
    expect(planes.map((plan) => plan.id)).toEqual([
      'pro-9',
      'pro-11',
      'pro-13',
      'pro-16',
      'pro-20',
      'pro-30',
      'pro-ilimitado',
      'pro-10-anual',
      'recarga-100-porta',
      'recarga-200-porta',
      'recarga-100-esim',
    ]);
  });

  it('marca el PRO 10 como anual y exclusivo de línea nueva', () => {
    const pro10 = planes.find((plan) => plan.id === 'pro-10-anual')!;

    expect(pro10.nombre).toBe('PLAN PRO 10 ANUAL');
    expect(pro10.tipo).toBe('pospago');
    expect(pro10.soloLineaNueva).toBe(true);
    expect(pro10.precioPrimerMes).toBe('$1,990 (pago único)');
    expect(pro10.textoCliente).toContain('✨ 20 GB x 12 meses');
    expect(pro10.textoCliente).toContain('💰 Por $ 1,990 (pago único)');
  });

  it('marca cada oferta con su producto y conserva el texto de la recarga', () => {
    const recarga100 = planes.find((plan) => plan.id === 'recarga-100-porta')!;
    const recarga200 = planes.find((plan) => plan.id === 'recarga-200-porta')!;
    const recargaEsim = planes.find((plan) => plan.id === 'recarga-100-esim')!;

    expect(recarga100.tipo).toBe('prepago_porta');
    expect(recarga100.textoCliente).toContain('30 GB para navegar por 30 días');
    expect(recarga200.textoCliente).toContain('120 GB para navegar por 30 días');
    expect(recargaEsim.tipo).toBe('prepago_nueva_esim');
    expect(recargaEsim.textoCliente).toContain('16 GB para navegar por 28 días');
  });

  it('los deja activos y con fecha ISO', () => {
    for (const plan of planes) {
      expect(plan.activo).toBe(true);
      expect(plan.actualizadoEn).toBe(AHORA);
      expect(plan.textoCliente.trim()).not.toBe('');
    }
  });

  it('conserva el texto del cliente sin reescribir precios ni condiciones', () => {
    const pro9 = planes.find((plan) => plan.id === 'pro-9')!;
    expect(pro9.textoCliente).toContain('✨ 9 GB x mes');
    expect(pro9.textoCliente).toContain('📲 WhatsApp, Instagram, Facebook ✨ ILIMITADOS');
    expect(pro9.textoCliente).toContain('💸 $179 al mes');

    const pro11 = planes.find((plan) => plan.id === 'pro-11')!;
    expect(pro11.textoCliente).toContain('💸 $105 primer mes, luego $209/mes.');
    expect(pro11.textoCliente.startsWith('Plan PRO 11\n\n')).toBe(true);

    const pro20 = planes.find((plan) => plan.id === 'pro-20')!;
    expect(pro20.textoCliente.startsWith('Plan PRO 20 y disfruta de:\n\n')).toBe(true);
    expect(pro20.textoCliente).toContain('💰 Solo $155 al mes');
    expect(pro20.textoCliente).toContain('📅 Los primeros 2 meses, luego $309/mes');

    const pro30 = planes.find((plan) => plan.id === 'pro-30')!;
    expect(pro30.textoCliente).toContain('YouTube Premium gratis por 3 meses');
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

    expect(copia.id).toBe('pro-9-copia');
    expect(copia.nombre).toBe('Plan Pro 9 (copia)');
    expect(copia.activo).toBe(false);
    expect(copia.actualizadoEn).toBe('2026-11-24T09:00:00.000Z');
    expect(copia.textoCliente).toBe(original.textoCliente);
  });

  it('evita chocar con un duplicado anterior', () => {
    const previa = duplicarPlan(original, existentes, AHORA);
    const otra = duplicarPlan(original, [...existentes, previa], AHORA);
    expect(otra.id).toBe('pro-9-copia-2');
    expect(otra.nombre).toBe('Plan Pro 9 (copia)');
  });
});

describe('nombreVisiblePlan', () => {
  it('quita PLAN y cambia PRO por Pro, sin tocar ILIMITADO', () => {
    expect(nombreVisiblePlan('PLAN PRO 13 ILIMITADO')).toBe('Pro 13 ILIMITADO');
    expect(nombreVisiblePlan('Plan PRO 11')).toBe('Pro 11');
    expect(nombreVisiblePlan('PLAN PRO ILIMITADO')).toBe('Pro ILIMITADO');
  });

  it('deja igual las recargas', () => {
    expect(nombreVisiblePlan('Recarga $100 (portabilidad prepago)')).toBe(
      'Recarga $100 (portabilidad prepago)',
    );
  });
});

describe('detectarPlanes', () => {
  const planes = crearPlanesIniciales(AHORA);

  it('detecta "Pro 30" y variantes sin espacio', () => {
    expect(detectarPlanes('Quiero el Pro 30', planes).map((p) => p.id)).toEqual([
      'pro-30',
    ]);
    expect(detectarPlanes('me interesa pro30', planes).map((p) => p.id)).toEqual([
      'pro-30',
    ]);
    expect(
      detectarPlanes('el PLAN PRO 20 de $155', planes).map((p) => p.id),
    ).toEqual(['pro-20']);
  });

  it('detecta PRO 13 ILIMITADO aunque digan solo Pro 13', () => {
    expect(detectarPlanes('me ofrecieron el pro 13', planes).map((p) => p.id)).toEqual([
      'pro-13',
    ]);
    expect(
      detectarPlanes('quiero el pro 13 ilimitado', planes).map((p) => p.id),
    ).toEqual(['pro-13']);
  });

  it('detecta PRO ILIMITADO', () => {
    expect(detectarPlanes('pro ilimitado', planes).map((p) => p.id)).toEqual([
      'pro-ilimitado',
    ]);
  });

  it('detecta el PRO 10 anual con solo decir "Pro 10"', () => {
    expect(detectarPlanes('Quiero el Pro 10', planes).map((p) => p.id)).toEqual([
      'pro-10-anual',
    ]);
    expect(detectarPlanes('me interesa pro10', planes).map((p) => p.id)).toEqual([
      'pro-10-anual',
    ]);
    expect(
      detectarPlanes('el plan pro 10 anual', planes).map((p) => p.id),
    ).toEqual(['pro-10-anual']);
  });

  it('detecta el Pro 9', () => {
    expect(detectarPlanes('Quiero el Pro 9', planes).map((p) => p.id)).toEqual([
      'pro-9',
    ]);
    expect(detectarPlanes('me interesa pro9', planes).map((p) => p.id)).toEqual([
      'pro-9',
    ]);
    expect(detectarPlanes('pro 90', planes)).toEqual([]);
  });

  it('no confunde precios ni números sueltos con un plan', () => {
    expect(detectarPlanes('pro 300', planes)).toEqual([]);
    expect(detectarPlanes('el plan de 30 días', planes)).toEqual([]);
    expect(detectarPlanes('cuesta $155 al mes', planes)).toEqual([]);
  });
});

describe('fusionarPlanes', () => {
  const existentes = crearPlanesIniciales(AHORA);

  it('sobrescribe por id y agrega los nuevos al final', () => {
    const importado = { ...existentes[1]!, nombre: 'Nombre nuevo' };
    const nuevo = { ...existentes[0]!, id: 'pro-50', nombre: 'Plan PRO 50' };

    const fusionados = fusionarPlanes(existentes, [importado, nuevo]);

    expect(fusionados).toHaveLength(12);
    expect(fusionados[1]!.nombre).toBe('Nombre nuevo');
    expect(fusionados.at(-1)!.id).toBe('pro-50');
  });
});

describe('agregarPlanesFaltantes', () => {
  const semillas = crearPlanesIniciales(AHORA);

  it('agrega las recargas nuevas a un storage sembrado solo con pospago', () => {
    const soloPospago = semillas.slice(0, 8);

    const resultado = agregarPlanesFaltantes(soloPospago, semillas);

    expect(resultado).toHaveLength(11);
    expect(resultado.map((plan) => plan.id)).toContain('recarga-100-esim');
    expect(resultado.slice(0, 8)).toEqual(soloPospago);
  });

  it('no pisa las ofertas que el agente ya editó', () => {
    const editado = { ...semillas[0]!, nombre: 'Mi Pro 9', precioPrimerMes: '$99' };

    const resultado = agregarPlanesFaltantes([editado], semillas);

    expect(resultado[0]).toEqual(editado);
    expect(resultado).toHaveLength(11);
  });

  it('devuelve el mismo arreglo si no falta nada', () => {
    expect(agregarPlanesFaltantes(semillas, semillas)).toBe(semillas);
  });
});

describe('actualizarTextoPro13', () => {
  const semillas = crearPlanesIniciales(AHORA);
  const semilla = semillas.find((plan) => plan.id === 'pro-13')!;

  it('cambia el texto viejo con “Bono ilimitado” por el vigente', () => {
    const viejo = {
      ...semilla,
      textoCliente: '📦 PLAN *PRO 13 ILIMITADO*\n\n📲 Bono ilimitado por 1 año! (PUJ 60 GB) Despues de los 12 meses 13 GB.',
    };

    const resultado = actualizarTextoPro13([viejo], semilla);

    expect(resultado[0]!.textoCliente).toBe(semilla.textoCliente);
    expect(resultado[0]!.textoCliente).toContain('Datos ilimitados por 12 meses');
  });

  it('respeta un texto editado que ya no dice “Bono ilimitado”', () => {
    const editado = { ...semilla, textoCliente: 'Texto personalizado del agente' };

    expect(actualizarTextoPro13([editado], semilla)).toEqual([editado]);
  });

  it('no toca otros planes', () => {
    const otro = { ...semillas[0]!, textoCliente: 'Bono ilimitado de prueba' };

    expect(actualizarTextoPro13([otro], semilla)).toEqual([otro]);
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
