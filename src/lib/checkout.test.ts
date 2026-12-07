import { describe, expect, it } from 'vitest';
import {
  datosCheckoutDePrueba,
  edadCheckout,
  esDatosCheckout,
  esResultadoCheckout,
  parsearFechaCheckout,
  type DatosCheckout,
} from './checkout';

const HOY = new Date(2026, 11, 7); // 07/12/2026

const ADULTO: DatosCheckout = {
  nombre: 'NANCY PAOLA',
  apellidoPaterno: 'ARROYO',
  apellidoMaterno: 'GUERRERO',
  fechaNacimiento: '12/02/1999',
  sexo: 'M',
  entidad: 'MC',
  correo: 'nancy@gmail.com',
  telefono: '5512345678',
};

describe('parsearFechaCheckout', () => {
  it('acepta dd/mm/aaaa, ISO y el formato del calendario de la tienda', () => {
    expect(parsearFechaCheckout('12/02/1999')).toEqual({ dia: 12, mes: 2, anio: 1999 });
    expect(parsearFechaCheckout('1999-02-12')).toEqual({ dia: 12, mes: 2, anio: 1999 });
    expect(parsearFechaCheckout('12/Feb/1999')).toEqual({ dia: 12, mes: 2, anio: 1999 });
  });

  it('rechaza fechas imposibles o con otro formato', () => {
    expect(parsearFechaCheckout('31/02/1999')).toBeNull();
    expect(parsearFechaCheckout('12/1999')).toBeNull();
    expect(parsearFechaCheckout('')).toBeNull();
  });
});

describe('edadCheckout', () => {
  it('calcula la edad y detecta menores', () => {
    expect(edadCheckout(ADULTO, HOY)).toBe(27);
    expect(edadCheckout({ ...ADULTO, fechaNacimiento: '24/11/2008' }, HOY)).toBe(18);
    expect(edadCheckout({ ...ADULTO, fechaNacimiento: '31/12/2008' }, HOY)).toBe(17);
    expect(edadCheckout({ ...ADULTO, fechaNacimiento: 'no-es-fecha' }, HOY)).toBeNull();
  });
});

describe('datosCheckoutDePrueba', () => {
  it('genera datos completos, válidos y de un adulto', () => {
    // Aleatorio fijo: el resultado es estable.
    const datos = datosCheckoutDePrueba(HOY, () => 0.3);

    expect(datos.nombre.length).toBeGreaterThan(0);
    expect(datos.apellidoPaterno.length).toBeGreaterThan(0);
    expect(datos.apellidoMaterno.length).toBeGreaterThan(0);
    expect(datos.sexo === 'H' || datos.sexo === 'M').toBe(true);
    expect(datos.entidad?.length).toBe(2);
    expect(datos.correo).toMatch(/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/);
    expect(datos.telefono).toMatch(/^\d{10}$/);
    expect(parsearFechaCheckout(datos.fechaNacimiento)).not.toBeNull();
    expect(edadCheckout(datos, HOY)).toBeGreaterThanOrEqual(18);
    expect(esDatosCheckout(datos)).toBe(true);
  });

  it('nunca genera un menor de edad, ni con el extremo alto', () => {
    const datos = datosCheckoutDePrueba(HOY, () => 0.9999999);
    const edad = edadCheckout(datos, HOY);

    expect(edad).not.toBeNull();
    expect(edad!).toBeGreaterThanOrEqual(18);
  });
});

describe('validaciones', () => {
  it('valida los datos del checkout', () => {
    expect(esDatosCheckout(ADULTO)).toBe(true);
    expect(esDatosCheckout({ ...ADULTO, fechaNacimiento: '31/02/1999' })).toBe(false);
    expect(esDatosCheckout({ ...ADULTO, nombre: '' })).toBe(false);
    expect(esDatosCheckout({ ...ADULTO, sexo: 'X' })).toBe(false);
    expect(esDatosCheckout(null)).toBe(false);
  });

  it('reconoce un resultado correcto y uno con error', () => {
    expect(
      esResultadoCheckout({
        ok: true,
        rellenados: ['nombre y apellidos'],
        avisos: [],
      }),
    ).toBe(true);

    expect(
      esResultadoCheckout({ ok: true, rellenados: [], avisos: [] }),
    ).toBe(true);

    expect(esResultadoCheckout({ ok: false, motivo: 'menor de edad' })).toBe(true);
    expect(esResultadoCheckout({ ok: true })).toBe(false);
  });
});
