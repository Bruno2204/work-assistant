import { describe, expect, it } from 'vitest';
import {
  esCac,
  esResultadoCp,
  esUrlCac,
  parsearDireccion,
  textoCac,
  textoCacs,
  URL_CAC,
  type Cac,
} from './cac';

describe('parsearDireccion', () => {
  it('separa calle, colonia, municipio, estado y CP', () => {
    expect(
      parsearDireccion(
        'Calle: Av. Acoxpa 430, Col: Ex Hacienda Coapa Tlalpan, Tlalpan, Cdmx, Cp: 14300',
      ),
    ).toEqual({
      calle: 'Av. Acoxpa 430',
      colonia: 'Ex Hacienda Coapa Tlalpan',
      municipio: 'Tlalpan',
      estado: 'Cdmx',
      cp: '14300',
    });
  });

  it('conserva el CP de 4 dígitos como lo muestra la página', () => {
    expect(
      parsearDireccion(
        'Calle: Periferico Sur 5550, Col: Pedregral De Carrasco, Coyoacan, Cdmx, Cp: 4700',
      ),
    ).toEqual({
      calle: 'Periferico Sur 5550',
      colonia: 'Pedregral De Carrasco',
      municipio: 'Coyoacan',
      estado: 'Cdmx',
      cp: '4700',
    });
  });

  it('funciona sin colonia', () => {
    expect(
      parsearDireccion('Calle: Av. Juarez 10, Centro, Cdmx, Cp: 06000'),
    ).toEqual({
      calle: 'Av. Juarez 10',
      colonia: '',
      municipio: 'Centro',
      estado: 'Cdmx',
      cp: '06000',
    });
  });

  it('no falla con una dirección vacía', () => {
    expect(parsearDireccion('')).toEqual({
      calle: '',
      colonia: '',
      municipio: '',
      estado: '',
      cp: '',
    });
  });
});

describe('textoCac', () => {
  const cac: Cac = {
    id: '21090016cac',
    nombre: 'CAC Acoxpa',
    direccion: 'Calle: Av. Acoxpa 430, Col: Ex Hacienda Coapa Tlalpan, Tlalpan, Cdmx, Cp: 14300',
    calle: 'Av. Acoxpa 430',
    colonia: 'Ex Hacienda Coapa Tlalpan',
    municipio: 'Tlalpan',
    estado: 'Cdmx',
    cp: '14300',
  };

  it('copia nombre y dirección en dos líneas', () => {
    expect(textoCac(cac)).toBe(
      'CAC Acoxpa\nCalle: Av. Acoxpa 430, Col: Ex Hacienda Coapa Tlalpan, Tlalpan, Cdmx, Cp: 14300',
    );
  });

  it('valida la forma de un CAC', () => {
    expect(esCac(cac)).toBe(true);
    expect(esCac({ ...cac, cp: 14300 })).toBe(false);
    expect(esCac(null)).toBe(false);
  });
});

describe('textoCacs', () => {
  const cac = (nombre: string, direccion: string): Cac => ({
    id: nombre,
    nombre,
    direccion,
    calle: '',
    colonia: '',
    municipio: '',
    estado: '',
    cp: '',
  });

  it('arma la lista completa con nombre, dirección y separación entre CACs', () => {
    const texto = textoCacs([
      cac('Mini CAC Monarcas', 'Calle: Calzada De Los Monarcas 299, Cp: 21354'),
      cac('CAC Galerias Del Valle', 'Calle: Blvd. Lazaro Cardenas 2200, Cp: 21220'),
    ]);

    expect(texto).toBe(
      'Mini CAC Monarcas\n\nCalle: Calzada De Los Monarcas 299, Cp: 21354' +
        '\n\n\n' +
        'CAC Galerias Del Valle\n\nCalle: Blvd. Lazaro Cardenas 2200, Cp: 21220',
    );
  });

  it('con un solo CAC no agrega separadores de más', () => {
    expect(textoCacs([cac('CAC Acoxpa', 'Calle: Av. Acoxpa 430')])).toBe(
      'CAC Acoxpa\n\nCalle: Av. Acoxpa 430',
    );
  });

  it('sin CACs devuelve texto vacío', () => {
    expect(textoCacs([])).toBe('');
  });
});

describe('esUrlCac', () => {
  it('acepta la página de CACs con o sin barra final, query o hash', () => {
    expect(esUrlCac(URL_CAC)).toBe(true);
    expect(esUrlCac(URL_CAC.replace(/\/$/, ''))).toBe(true);
    expect(esUrlCac(`${URL_CAC}?step=2`)).toBe(true);
    expect(esUrlCac(`${URL_CAC}#camposmap`)).toBe(true);
    expect(esUrlCac(`${URL_CAC}otra-ruta`)).toBe(true);
  });

  it('rechaza otras páginas de la tienda', () => {
    expect(esUrlCac('https://tienda.movistar.com.mx/linea-adicional')).toBe(
      false,
    );
    expect(esUrlCac('https://tienda.movistar.com.mx/')).toBe(false);
    expect(esUrlCac('https://movistar.com.mx/flujo-ventas/plan-sin-equipo/checkout/')).toBe(
      false,
    );
  });

  it('rechaza URLs vacías o inválidas', () => {
    expect(esUrlCac(undefined)).toBe(false);
    expect(esUrlCac('')).toBe(false);
    expect(esUrlCac('no es una url')).toBe(false);
  });
});

describe('esResultadoCp', () => {
  const cac: Cac = {
    id: '21090016cac',
    nombre: 'CAC Acoxpa',
    direccion: 'Calle: Av. Acoxpa 430, Tlalpan, Cdmx, Cp: 14300',
    calle: 'Av. Acoxpa 430',
    colonia: '',
    municipio: 'Tlalpan',
    estado: 'Cdmx',
    cp: '14300',
  };

  it('acepta un resultado con CACs', () => {
    expect(
      esResultadoCp({
        ok: true,
        buscarPresionado: true,
        cacs: [cac],
        sinResultados: false,
        textoResultados: 'CAC Acoxpa',
      }),
    ).toBe(true);
  });

  it('acepta un resultado sin CACs', () => {
    expect(
      esResultadoCp({
        ok: true,
        buscarPresionado: true,
        cacs: [],
        sinResultados: true,
        textoResultados: '',
      }),
    ).toBe(true);
  });

  it('rechaza un CAC mal formado y un error con motivo no textual', () => {
    expect(
      esResultadoCp({
        ok: true,
        buscarPresionado: true,
        cacs: [{ nombre: 'CAC Acoxpa' }],
        sinResultados: false,
        textoResultados: '',
      }),
    ).toBe(false);

    expect(esResultadoCp({ ok: false, motivo: 1 })).toBe(false);
  });
});
