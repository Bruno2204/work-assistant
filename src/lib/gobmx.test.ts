import { describe, expect, it } from 'vitest';
import {
  datosCurpDesdeFilas,
  textoDatosCurp,
  type FilaCurpPagina,
} from './gobmx';

const FILAS: FilaCurpPagina[] = [
  { etiqueta: 'CURP:', valor: 'HESE940221HVZRLR09' },
  { etiqueta: 'Nombre(s):', valor: 'EROS GABRIEL' },
  { etiqueta: 'Primer apellido:', valor: 'HERRERA' },
  { etiqueta: 'Segundo apellido:', valor: 'SALAZAR' },
  { etiqueta: 'Sexo:', valor: 'HOMBRE' },
  { etiqueta: 'Fecha de nacimiento:', valor: '21/02/1994' },
  { etiqueta: 'Nacionalidad:', valor: 'MEXICO' },
  { etiqueta: 'Entidad de nacimiento:', valor: 'VERACRUZ' },
  { etiqueta: 'Documento probatorio:', valor: 'Acta de nacimiento' },
];

describe('datosCurpDesdeFilas', () => {
  it('lee los datos del solicitante y arma el nombre completo', () => {
    expect(datosCurpDesdeFilas(FILAS)).toMatchObject({
      curp: 'HESE940221HVZRLR09',
      nombres: 'EROS GABRIEL',
      primerApellido: 'HERRERA',
      segundoApellido: 'SALAZAR',
      nombreCompleto: 'EROS GABRIEL HERRERA SALAZAR',
      sexo: 'HOMBRE',
      fechaNacimiento: '21/02/1994',
      nacionalidad: 'MEXICO',
      entidadNacimiento: 'VERACRUZ',
    });
  });

  it('ignora el documento probatorio y los campos desconocidos', () => {
    const datos = datosCurpDesdeFilas([
      ...FILAS,
      { etiqueta: 'Estatus CURP:', valor: 'VIGENTE' },
    ]);

    expect(datos).not.toBeNull();
    expect(datos?.nombreCompleto).toBe('EROS GABRIEL HERRERA SALAZAR');
  });

  it('devuelve null si falta el nombre o la CURP no es válida', () => {
    expect(
      datosCurpDesdeFilas([{ etiqueta: 'CURP:', valor: 'HESE940221HVZRLR09' }]),
    ).toBeNull();

    expect(
      datosCurpDesdeFilas([
        { etiqueta: 'CURP:', valor: 'NO-ES-CURP' },
        { etiqueta: 'Nombre(s):', valor: 'EROS GABRIEL' },
      ]),
    ).toBeNull();
  });
});

describe('textoDatosCurp', () => {
  it('copia el bloque con el formato de gob.mx, sin documento probatorio', () => {
    const datos = datosCurpDesdeFilas(FILAS);
    if (!datos) throw new Error('Los datos de prueba deberían ser válidos.');

    expect(textoDatosCurp(datos)).toBe(
      [
        'CURP:\tHESE940221HVZRLR09',
        'Nombre(s):\tEROS GABRIEL',
        'Primer apellido:\tHERRERA',
        'Segundo apellido:\tSALAZAR',
        'Sexo:\tHOMBRE',
        'Fecha de nacimiento: \t21/02/1994',
        'Nacionalidad:\tMEXICO',
        'Entidad de nacimiento:\tVERACRUZ',
      ].join('\n'),
    );
  });
});
