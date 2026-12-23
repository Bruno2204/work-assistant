import { describe, expect, it } from 'vitest';
import { formatearFechaEntrega, siguienteDiaEntrega } from './fechaEntrega';

/** Fecha local (mes 0-based) para no depender de la zona horaria. */
function fecha(anio: number, mes: number, dia: number, hora = 12): Date {
  return new Date(anio, mes - 1, dia, hora);
}

describe('siguienteDiaEntrega', () => {
  it('de martes a miércoles: usa "mañana"', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 11, 24));

    expect(entrega.texto).toBe('miércoles 25/11/2026');
    expect(entrega.cuandoEntrega).toBe('mañana miércoles 25/11/2026');
    expect(entrega.esManana).toBe(true);
  });

  it('de viernes a sábado: usa "mañana"', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 11, 27));

    expect(entrega.texto).toBe('sábado 28/11/2026');
    expect(entrega.cuandoEntrega).toBe('mañana sábado 28/11/2026');
    expect(entrega.esManana).toBe(true);
  });

  it('de sábado a lunes: suma dos días y no dice "mañana"', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 11, 28));

    expect(entrega.texto).toBe('lunes 30/11/2026');
    expect(entrega.cuandoEntrega).toBe('el día lunes 30/11/2026');
    expect(entrega.esManana).toBe(false);
  });

  it('de domingo a martes: suma dos días y no dice "mañana"', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 11, 29));

    expect(entrega.texto).toBe('martes 01/12/2026');
    expect(entrega.cuandoEntrega).toBe('el día martes 01/12/2026');
    expect(entrega.esManana).toBe(false);
  });

  it('cruza fin de año', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 12, 31));

    expect(entrega.texto).toBe('viernes 01/01/2027');
    expect(entrega.esManana).toBe(true);
  });

  it('ignora la hora del día', () => {
    expect(siguienteDiaEntrega(fecha(2026, 11, 28, 23)).texto).toBe(
      'lunes 30/11/2026',
    );
    expect(siguienteDiaEntrega(fecha(2026, 11, 28, 0)).texto).toBe(
      'lunes 30/11/2026',
    );
  });

  it('salta el 25/12 (sin FVC): del jueves 24/12 pasa al sábado 26/12 y no dice "mañana"', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 12, 24));

    expect(entrega.texto).toBe('sábado 26/12/2026');
    expect(entrega.cuandoEntrega).toBe('el día sábado 26/12/2026');
    expect(entrega.esManana).toBe(false);
  });

  it('el día anterior al 25/12 sigue dando mañana (jueves 24/12)', () => {
    const entrega = siguienteDiaEntrega(fecha(2026, 12, 23));

    expect(entrega.texto).toBe('jueves 24/12/2026');
    expect(entrega.cuandoEntrega).toBe('mañana jueves 24/12/2026');
    expect(entrega.esManana).toBe(true);
  });
});

describe('formatearFechaEntrega', () => {
  it('usa día en minúscula y dd/mm/aaaa', () => {
    expect(formatearFechaEntrega(fecha(2026, 1, 1))).toBe('jueves 01/01/2026');
  });
});
