// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leerCacs } from './cac';

const HTML = readFileSync('docs/fixtures/cac-listado.html', 'utf8');

function documento(html: string): Document {
  return new DOMParser().parseFromString(
    `<!doctype html><html><body>${html}</body></html>`,
    'text/html',
  );
}

describe('leerCacs', () => {
  it('lee las 9 tarjetas del listado real', () => {
    const cacs = leerCacs(documento(HTML));

    expect(cacs).toHaveLength(9);
    expect(cacs.map((cac) => cac.nombre)).toEqual([
      'CAC Acoxpa',
      'CAC Gran Sur Df',
      'Mini CAC Patio Revolucion',
      'Smart Store Oasis Coyoacan',
      'CAC Altavista',
      'CAC Portal San Angel',
      'Mini CAC Insurgentes Ii',
      'Smart Store Pabellon Del Valle',
      'Mini CAC Portal Churubusco',
    ]);
  });

  it('extrae id, dirección y campos separados', () => {
    const [primero] = leerCacs(documento(HTML));

    expect(primero).toEqual({
      id: '21090016cac',
      nombre: 'CAC Acoxpa',
      direccion:
        'Calle: Av. Acoxpa 430, Col: Ex Hacienda Coapa Tlalpan, Tlalpan, Cdmx, Cp: 14300',
      calle: 'Av. Acoxpa 430',
      colonia: 'Ex Hacienda Coapa Tlalpan',
      municipio: 'Tlalpan',
      estado: 'Cdmx',
      cp: '14300',
    });
  });

  it('conserva el CP de 4 dígitos que manda la página', () => {
    const [, segundo] = leerCacs(documento(HTML));

    expect(segundo?.nombre).toBe('CAC Gran Sur Df');
    expect(segundo?.cp).toBe('4700');
    expect(segundo?.municipio).toBe('Coyoacan');
  });

  it('devuelve vacío si el listado no existe o no tiene tarjetas', () => {
    expect(leerCacs(documento('<div id="camposmap"></div>'))).toEqual([]);
    expect(leerCacs(documento('<div id="js_geo_option_cards"></div>'))).toEqual(
      [],
    );
  });
});
