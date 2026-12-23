import { describe, expect, it } from 'vitest';
import {
  fechaFvc,
  formatearBloqueCac,
  formatearFechaCac,
  parsearBloqueCac,
  parsearFechaCac,
} from './cacBloque';

/**
 * Fechas de referencia (hora local):
 *   01/11/2026 → domingo
 *   02/11/2026 → lunes
 *   14/11/2026 → sábado (16, 17 y 18/11 sin FVC)
 *   04/12/2026 → viernes
 *   10/07/2027 → sábado
 */
const DOMINGO = new Date(2026, 10, 1);
const LUNES = new Date(2026, 10, 2);
const VIERNES = new Date(2026, 11, 4);
const SABADO = new Date(2027, 6, 10);

const DIRECCION =
  'Calle: Blvd. Solidaridad 56, Col: El Sahuaro, Hermosillo, Sonora, Cp: 83170';

describe('parsearBloqueCac', () => {
  it('saca el CAC de la primera línea, tal cual', () => {
    expect(parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}`, DOMINGO).cac).toBe(
      'CAC Hermosillo',
    );
    expect(parsearBloqueCac(`Hermosillo\n\n${DIRECCION}`, DOMINGO).cac).toBe(
      'Hermosillo',
    );
  });

  it('ignora las líneas vacías', () => {
    const bloque = parsearBloqueCac(
      `\n\nCAC Hermosillo\n\n\n${DIRECCION}\n\n`,
      DOMINGO,
    );
    expect(bloque.cac).toBe('CAC Hermosillo');
    expect(bloque.cp).toBe('83170');
  });

  it('saca el CP del final de la dirección', () => {
    expect(parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}`, DOMINGO).cp).toBe(
      '83170',
    );
  });

  it('acepta un CP de 4 dígitos', () => {
    const direccion = 'Calle: Blvd. Solidaridad 56, Col: Centro, Cp: 8317';
    expect(parsearBloqueCac(`CAC Hermosillo\n\n${direccion}`, DOMINGO).cp).toBe(
      '8317',
    );
  });

  it('toma los últimos 4-5 dígitos aunque no digan "Cp:"', () => {
    const direccion = 'Calle: Blvd. Solidaridad 56, Col: El Sahuaro, 83170';
    expect(parsearBloqueCac(`CAC Hermosillo\n\n${direccion}`, DOMINGO).cp).toBe(
      '83170',
    );
  });

  it('no toma 6 dígitos como CP y avisa', () => {
    const direccion = 'Calle: Blvd. Solidaridad 56, Cp: 831700';
    const bloque = parsearBloqueCac(`CAC Hermosillo\n\n${direccion}`, DOMINGO);
    expect(bloque.cp).toBe('');
    expect(bloque.avisos.join(' ')).toContain('código postal');
  });

  it('avisa si no encuentra el código postal (y deja el CP vacío)', () => {
    const bloque = parsearBloqueCac(
      'CAC Hermosillo\n\nCalle: Blvd. Solidaridad 56, Col: El Sahuaro',
      DOMINGO,
    );
    expect(bloque.cp).toBe('');
    expect(bloque.avisos.join(' ')).toContain('código postal');
  });

  it('usa la fecha que escribió el agente', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n${DIRECCION}\n15/12/2026`,
      DOMINGO,
    );
    expect(bloque.fecha).toBe('15/12/2026');
    expect(bloque.origenFecha).toBe('input');
  });

  it('completa el año si la fecha viene sin año', () => {
    expect(
      parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}\n15/12`, DOMINGO).fecha,
    ).toBe('15/12/2026');
  });

  it('completa el siglo si la fecha trae año de 2 dígitos', () => {
    expect(
      parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}\n03/11/26`, DOMINGO).fecha,
    ).toBe('03/11/2026');
  });

  it('no le importa el orden entre dirección y fecha', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n03/11/2026\n${DIRECCION}`,
      DOMINGO,
    );
    expect(bloque.cp).toBe('83170');
    expect(bloque.fecha).toBe('03/11/2026');
  });

  it('no confunde la línea de fecha con la dirección', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n${DIRECCION}\n03/11/2026`,
      DOMINGO,
    );
    expect(bloque.cp).toBe('83170');
    expect(bloque.fecha).toBe('03/11/2026');
  });

  it('avisa y usa la fecha por defecto si la fecha no existe', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n${DIRECCION}\n31/02/2026`,
      DOMINGO,
    );
    expect(bloque.fecha).toBe('03/11/2026');
    expect(bloque.origenFecha).toBe('default');
    expect(bloque.avisos.join(' ')).toContain('Fecha inválida');
  });

  it('avisa si el mes no existe (03/13)', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n${DIRECCION}\n03/13/2026`,
      DOMINGO,
    );
    expect(bloque.origenFecha).toBe('default');
    expect(bloque.avisos.join(' ')).toContain('Fecha inválida');
  });

  it('trata "03/26" como intento de fecha inválida (no hay mes 26)', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n${DIRECCION}\n03/26`,
      DOMINGO,
    );
    expect(bloque.fecha).toBe('03/11/2026');
    expect(bloque.avisos.join(' ')).toContain('Fecha inválida');
  });

  it('ignora una fecha que no está sola en su línea', () => {
    const bloque = parsearBloqueCac(
      `CAC Hermosillo\n\n${DIRECCION}\n03/11/2026 FVC`,
      DOMINGO,
    );
    expect(bloque.origenFecha).toBe('default');
  });

  it('nunca busca CP ni fecha en la primera línea', () => {
    const bloque = parsearBloqueCac('CAC Hermosillo 83170', DOMINGO);
    expect(bloque.cp).toBe('');
    expect(bloque.avisos.join(' ')).toContain('código postal');
  });

  it('con todo en una sola línea no hay CP', () => {
    const bloque = parsearBloqueCac(`CAC Hermosillo ${DIRECCION}`, DOMINGO);
    expect(bloque.cp).toBe('');
  });

  it('con el texto vacío devuelve un bloque vacío', () => {
    const bloque = parsearBloqueCac('   \n\n ', DOMINGO);
    expect(bloque.cac).toBe('');
    expect(bloque.cp).toBe('');
    expect(bloque.fecha).toBe('');
    expect(bloque.avisos).toHaveLength(0);
  });
});

describe('formatearBloqueCac', () => {
  it('devuelve las tres líneas listas para pegar, sin línea final', () => {
    const salida = formatearBloqueCac(
      parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}`, DOMINGO),
    );
    expect(salida).toBe('CAC Hermosillo\n83170\n03/11/2026');
    expect(salida.split('\n')).toHaveLength(3);
    expect(salida.endsWith('\n')).toBe(false);
  });

  it('usa la fecha escrita si hay una', () => {
    expect(
      formatearBloqueCac(
        parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}\n15/12/2026`, DOMINGO),
      ),
    ).toBe('CAC Hermosillo\n83170\n15/12/2026');
  });

  it('respeta una fecha de sábado escrita a mano (no la corre)', () => {
    expect(
      formatearBloqueCac(
        parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}\n05/12/2026`, LUNES),
      ),
    ).toBe('CAC Hermosillo\n83170\n05/12/2026');
  });

  it('salta los días sin FVC al armar el bloque (14/11/2026 → 19/11/2026)', () => {
    expect(
      formatearBloqueCac(
        parsearBloqueCac(`CAC Hermosillo\n\n${DIRECCION}`, new Date(2026, 10, 14)),
      ),
    ).toBe('CAC Hermosillo\n83170\n19/11/2026');
  });
});

describe('fechaFvc', () => {
  it('en un día de semana toma el día siguiente (lunes → martes)', () => {
    expect(formatearFechaCac(fechaFvc(LUNES))).toBe('03/11/2026');
  });

  it('en sábado salta un día extra (lunes)', () => {
    expect(formatearFechaCac(fechaFvc(SABADO))).toBe('12/07/2027');
  });

  it('en domingo salta un día extra (martes)', () => {
    expect(formatearFechaCac(fechaFvc(DOMINGO))).toBe('03/11/2026');
  });

  it('cambia de año en diciembre (31/12 → 01/01)', () => {
    expect(formatearFechaCac(fechaFvc(new Date(2026, 11, 31)))).toBe(
      '01/01/2027',
    );
  });

  it('en viernes el resultado es sábado (regla actual, no "arreglar" sin consultar)', () => {
    expect(formatearFechaCac(fechaFvc(VIERNES))).toBe('05/12/2026');
  });

  it('ignora la hora del día', () => {
    expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 14, 23)))).toBe(
      '19/11/2026',
    );
  });

  describe('días sin FVC', () => {
    it('sábado 14/11/2026 salta 16, 17 y 18/11 y toma el jueves 19/11', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 14)))).toBe(
        '19/11/2026',
      );
    });

    it('domingo 15/11/2026 también toma el jueves 19/11', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 15)))).toBe(
        '19/11/2026',
      );
    });

    it('lunes 16/11/2026 (sin FVC) toma el jueves 19/11', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 16)))).toBe(
        '19/11/2026',
      );
    });

    it('martes 17/11/2026 (sin FVC) toma el jueves 19/11', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 17)))).toBe(
        '19/11/2026',
      );
    });

    it('miércoles 18/11/2026 (sin FVC) toma el jueves 19/11', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 18)))).toBe(
        '19/11/2026',
      );
    });

    it('después de la excepción vuelve la regla normal (19/11 → 20/11)', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 10, 19)))).toBe(
        '20/11/2026',
      );
    });

    it('jueves 24/12/2026 salta el 25/12 y toma el sábado 26/12', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 11, 24)))).toBe(
        '26/12/2026',
      );
    });

    it('miércoles 23/12/2026 toma el jueves 24/12 (antes del día sin FVC)', () => {
      expect(formatearFechaCac(fechaFvc(new Date(2026, 11, 23)))).toBe(
        '24/12/2026',
      );
    });
  });
});

describe('parsearFechaCac', () => {
  it('interpreta dd/mm/aaaa', () => {
    expect(formatearFechaCac(parsearFechaCac('03/11/2026', DOMINGO)!)).toBe(
      '03/11/2026',
    );
  });

  it('interpreta dd/mm/aa (03/11/26 → 2026)', () => {
    expect(formatearFechaCac(parsearFechaCac('03/11/26', DOMINGO)!)).toBe(
      '03/11/2026',
    );
  });

  it('completa el año actual si viene dd/mm', () => {
    expect(formatearFechaCac(parsearFechaCac('03/11', DOMINGO)!)).toBe(
      '03/11/2026',
    );
  });

  it('rechaza una fecha que no existe (31/02)', () => {
    expect(parsearFechaCac('31/02/2026', DOMINGO)).toBeNull();
  });

  it('rechaza un mes inválido (03/13)', () => {
    expect(parsearFechaCac('03/13/2026', DOMINGO)).toBeNull();
  });

  it('rechaza un año de 3 dígitos (03/11/026)', () => {
    expect(parsearFechaCac('03/11/026', DOMINGO)).toBeNull();
  });

  it('rechaza un texto sin formato de fecha', () => {
    expect(parsearFechaCac('no es fecha', DOMINGO)).toBeNull();
  });
});
