import { describe, expect, it } from 'vitest';
import { crearPlanesIniciales } from './planesSeed';
import { construirPrompt, formatearConversacion, MAX_MENSAJES_PROMPT } from './prompt';
import type { MensajeChat } from './respondio';

const PLANES = crearPlanesIniciales('2026-11-23T10:00:00.000Z');

function mensaje(id: number, texto: string, autor: 'cliente' | 'agente' = 'cliente'): MensajeChat {
  return {
    id: `m-${id}`,
    direccion: autor === 'cliente' ? 'entrante' : 'saliente',
    autor,
    texto,
  };
}

describe('construirPrompt', () => {
  it('incluye el texto literal del PRO 20 y el paso actual', () => {
    const { sistema, mensajeUsuario } = construirPrompt({
      pasoActual: 'p_confirmo_plan',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Cuánto cuesta el PRO 20?')],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('PLAN PRO 20 (id: pro-20)');
    expect(sistema).toContain('💰 Solo $155 al mes');
    expect(sistema).toContain('📅 Los primeros 2 meses, luego $309/mes');
    expect(sistema).toContain('Confirmo plan (p_confirmo_plan)');
    expect(sistema).toContain('"tipificacion_sugerida"');
    expect(sistema).toContain('p_nip');
    expect(sistema).toContain('Máximo 3 oraciones');
    expect(sistema).toContain('320 caracteres');
    expect(sistema).toContain('No listes todas las características');
    expect(sistema).toContain('Cuando uses una FAQ');
    expect(mensajeUsuario).toContain('PASO ACTUAL');
    expect(mensajeUsuario).toContain('Cliente: ¿Cuánto cuesta el PRO 20?');
  });

  it('incluye las FAQ activas en el prompt', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'n_cac_acepta',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      faq: '### [p1] sim_fisica_cac · n_cac_acepta\nCuándo usar: Pregunta si cuesta\nRespuesta: El retiro de la SIM es gratis.',
    });

    expect(sistema).toContain('### [p1]');
    expect(sistema).toContain('El retiro de la SIM es gratis.');
  });

  it('enmascara los datos personales de la conversación', () => {
    const { mensajeUsuario } = construirPrompt({
      pasoActual: 's_datos_personales',
      planes: PLANES,
      conversacion: [mensaje(1, 'Mi correo es juan@example.com')],
      enviarDatosPersonales: false,
    });

    expect(mensajeUsuario).toContain('[CORREO]');
    expect(mensajeUsuario).not.toContain('juan@example.com');
  });

  it('usa la ficha y los datos capturados cuando se pasan', () => {
    const { mensajeUsuario } = construirPrompt({
      pasoActual: 'p_saludo',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      datosCapturados: 'Plan elegido: PRO 20',
      fichaCliente: 'Cliente anterior interesado en portabilidad.',
    });

    expect(mensajeUsuario).toContain('Plan elegido: PRO 20');
    expect(mensajeUsuario).toContain('Cliente anterior interesado en portabilidad.');
    expect(mensajeUsuario).toContain('(sin mensajes)');
  });

  it('enmascara los datos capturados sensibles', () => {
    const { mensajeUsuario } = construirPrompt({
      pasoActual: 's_datos_personales',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      datosCapturados: 'CURP: GODE561231HDFRRT09\nCorreo: juan@example.com',
    });

    expect(mensajeUsuario).toContain('CURP: [CURP]');
    expect(mensajeUsuario).toContain('Correo: [CORREO]');
    expect(mensajeUsuario).not.toContain('GODE5612');
    expect(mensajeUsuario).not.toContain('juan@example.com');
  });

  it('enmascara la ficha del cliente', () => {
    const { mensajeUsuario } = construirPrompt({
      pasoActual: 's_datos_personales',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      fichaCliente: 'Resumen: pidió portabilidad.\nNotas: llamar a juan@example.com',
    });

    expect(mensajeUsuario).toContain('pidió portabilidad');
    expect(mensajeUsuario).toContain('[CORREO]');
    expect(mensajeUsuario).not.toContain('juan@example.com');
  });
});

describe('formatearConversacion', () => {
  it('manda solo los últimos mensajes permitidos', () => {
    const mensajes = Array.from({ length: 20 }, (_, indice) =>
      mensaje(indice + 1, `texto ${indice + 1}`),
    );

    const lineas = formatearConversacion(mensajes, false).split('\n');

    expect(lineas).toHaveLength(MAX_MENSAJES_PROMPT);
    expect(lineas[0]).toBe('Cliente: texto 6');
    expect(lineas.at(-1)).toBe('Cliente: texto 20');
  });

  it('distingue agente de cliente', () => {
    const texto = formatearConversacion(
      [mensaje(1, 'Hola', 'cliente'), mensaje(2, 'Buen día', 'agente')],
      false,
    );

    expect(texto).toBe('Cliente: Hola\nAgente: Buen día');
  });
});
