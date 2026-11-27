import { describe, expect, it } from 'vitest';
import { parsearBloqueCurp } from './curpBloque';

const BLOQUE = `CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO
Segundo apellido: GUERRERO
Sexo: MUJER
Fecha de nacimiento: 12/02/1999
Nacionalidad: MEXICO
Entidad de nacimiento: MEXICO`;

describe('parsearBloqueCurp', () => {
  it('arma el nombre completo en el orden nombres + apellidos', () => {
    const datos = parsearBloqueCurp(BLOQUE);

    expect(datos).toMatchObject({
      curp: 'AOGN990212MMCRRN08',
      nombres: 'NANCY PAOLA',
      primerApellido: 'ARROYO',
      segundoApellido: 'GUERRERO',
      nombreCompleto: 'NANCY PAOLA ARROYO GUERRERO',
      sexo: 'MUJER',
      fechaNacimiento: '12/02/1999',
      nacionalidad: 'MEXICO',
      entidadNacimiento: 'MEXICO',
    });
  });

  it('tolera etiquetas sin tilde, minúsculas y espacios', () => {
    const datos = parsearBloqueCurp(`curp: aogn990212mmcrrn08
  nombre (s):  Nancy   Paola
  primer apellido: arroyo
  segundo apellido: guerrero`);

    expect(datos?.nombreCompleto).toBe('NANCY PAOLA ARROYO GUERRERO');
  });

  it('funciona sin segundo apellido', () => {
    const datos = parsearBloqueCurp(`CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO`);

    expect(datos?.nombreCompleto).toBe('NANCY PAOLA ARROYO');
  });

  it('devuelve null si falta el nombre o la CURP no es válida', () => {
    expect(
      parsearBloqueCurp(`CURP: AOGN990212MMCRRN08
Primer apellido: ARROYO`),
    ).toBeNull();

    expect(
      parsearBloqueCurp(`CURP: NO-ES-CURP
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO`),
    ).toBeNull();
  });

  it('ignora texto alrededor del bloque', () => {
    const datos = parsearBloqueCurp(`Datos del cliente:\n\n${BLOQUE}\n\nGracias.`);
    expect(datos?.nombreCompleto).toBe('NANCY PAOLA ARROYO GUERRERO');
  });
});
