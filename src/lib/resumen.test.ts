import { describe, expect, it } from 'vitest';
import type { MensajeChat } from './respondio';
import { construirPromptResumen, limitarResumen, MAX_PALABRAS_RESUMEN } from './resumen';

const mensaje: MensajeChat = {
  id: '1',
  direccion: 'entrante',
  autor: 'cliente',
  texto: 'Hola, quiero el PRO 20 y mi correo es juan@example.com',
};

describe('construirPromptResumen', () => {
  it('pide un resumen de 120 palabras sin datos personales', () => {
    const { sistema } = construirPromptResumen({
      resumenAnterior: '',
      mensajes: [mensaje],
      pasoActual: 'p_confirmo_plan',
    });

    expect(sistema).toContain('120 palabras');
    expect(sistema).toContain('No incluyas nombres, CURP, correos');
  });

  it('enmascara la conversación y el resumen anterior', () => {
    const { mensajeUsuario } = construirPromptResumen({
      resumenAnterior: 'El cliente ya dio su CURP GODE561231HDFRRT09',
      mensajes: [mensaje],
      pasoActual: 's_datos_personales',
    });

    expect(mensajeUsuario).toContain('[CORREO]');
    expect(mensajeUsuario).toContain('[CURP]');
    expect(mensajeUsuario).not.toContain('juan@example.com');
    expect(mensajeUsuario).not.toContain('GODE5612');
  });
});

describe('limitarResumen', () => {
  it('recorta a la cantidad máxima de palabras', () => {
    const texto = Array.from({ length: 150 }, (_, i) => `palabra${i}`).join(' ');
    expect(limitarResumen(texto).split(' ')).toHaveLength(MAX_PALABRAS_RESUMEN);
  });

  it('no toca un resumen corto', () => {
    expect(limitarResumen('  Hola   mundo  ')).toBe('Hola mundo');
  });
});
