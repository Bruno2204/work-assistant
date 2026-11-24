import { describe, expect, it } from 'vitest';
import { enmascarar } from './enmascarar';

const CURP = 'GODE561231HDFRRT09';

describe('enmascarar', () => {
  it('reemplaza CURP, correo y DN por marcadores', () => {
    const texto = `Mi CURP es ${CURP}, mi correo juan@example.com y mi teléfono 55 1234 5678.`;
    const resultado = enmascarar(texto);

    expect(resultado).toContain('[CURP]');
    expect(resultado).toContain('[CORREO]');
    expect(resultado).toContain('[DN]');
    expect(resultado).not.toContain('GODE5612');
    expect(resultado).not.toContain('juan@example.com');
    expect(resultado).not.toContain('1234 5678');
  });

  it('enmascara la CURP aunque venga con separadores', () => {
    expect(enmascarar('mi curp es gode-561231-hdfrrt09')).toBe('mi curp es [CURP]');
  });

  it('deja los datos personales si el ajuste está activo', () => {
    const texto = `${CURP} juan@example.com 5512345678`;
    const resultado = enmascarar(texto, { enviarDatosPersonales: true });

    expect(resultado).toContain(CURP);
    expect(resultado).toContain('juan@example.com');
    expect(resultado).toContain('5512345678');
  });

  it('siempre quita NIP y códigos SMS, aunque el ajuste esté activo', () => {
    const texto = 'Mi NIP: 1234 y el código 6904 con vigencia 28/11/26';
    const resultado = enmascarar(texto, { enviarDatosPersonales: true });

    expect(resultado).not.toContain('1234');
    expect(resultado).not.toContain('6904');
    expect(resultado).toContain('[NIP]');
    expect(resultado).toContain('[CÓDIGO]');
    expect(resultado).toContain('vigencia 28/11/26');
  });

  it('no toca precios, montos ni años', () => {
    const texto = 'Solo $209/mes, pagando $155 en 2026';
    expect(enmascarar(texto)).toBe(texto);
  });
});
