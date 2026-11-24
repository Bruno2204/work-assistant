import { describe, expect, it } from 'vitest';
import { GRUPOS_FLUJO, PASOS } from './flujo';
import { esTipificacion, TIPIFICACIONES } from './tipificaciones';

describe('tipificaciones (SPEC §6)', () => {
  it('contiene exactamente las 12 tipificaciones, sin repetir', () => {
    expect(TIPIFICACIONES).toHaveLength(12);
    expect(new Set(TIPIFICACIONES).size).toBe(12);
  });

  it('valida solo valores de la lista', () => {
    expect(esTipificacion('Venta')).toBe(true);
    expect(esTipificacion('Prospecto – NIP')).toBe(true);
    expect(esTipificacion('venta')).toBe(false);
    expect(esTipificacion(null)).toBe(false);
  });
});

describe('flujo (SPEC §5)', () => {
  it('cada paso con tipificación usa una de la lista exacta', () => {
    for (const grupo of GRUPOS_FLUJO) {
      for (const paso of grupo.pasos) {
        if (paso.tipificacion) expect(esTipificacion(paso.tipificacion)).toBe(true);
      }
    }
  });

  it('no repite ids de paso', () => {
    const ids = PASOS.map((paso) => paso.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
