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
    expect(sistema).toContain('Confirmar plan y producto (p_confirmo_plan)');
    expect(sistema).toContain('"tipificacion_sugerida"');
    expect(sistema).toContain('p_nip');
    expect(sistema).toContain('Máximo 3 oraciones');
    expect(sistema).toContain('320 caracteres');
    expect(sistema).toContain('No listes todas las características');
    expect(sistema).toContain('Cuando uses una FAQ');
    expect(mensajeUsuario).toContain('PASO ACTUAL');
    expect(mensajeUsuario).toContain('Cliente: ¿Cuánto cuesta el PRO 20?');
  });

  it('incluye la restricción de los planes exclusivos de línea nueva', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'p_confirmo_plan',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Tienen plan anual?')],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('PLAN PRO 10 ANUAL (id: pro-10-anual)');
    expect(sistema).toContain('Restricción: exclusivo para línea nueva');
    expect(sistema).toContain('no lo ofrezcas en portabilidad');
  });

  it('prohíbe agregar el pedido del paso cuando el cliente solo consulta', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'p_dn',
      producto: 'pospago',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Me darán un QR?')],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('Responde ÚNICAMENTE lo que el cliente preguntó');
    expect(sistema).toContain('no agregues el pedido del paso actual ni del siguiente');
    expect(sistema).toContain('¿me darán un QR?');
    expect(sistema).toContain('NO agregues "¿me compartes tu número?"');
  });

  it('pide respuestas de precio simples y sin emojis', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'p_confirmo_plan',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Costo?')],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('Sin emojis por defecto');
    expect(sistema).toContain('El Plan X cuesta');
    expect(sistema).toContain('No pegues el bloque completo');
  });

  it('incluye la fecha de entrega y evita disculpas y sinónimos raros', () => {
    const { sistema, mensajeUsuario } = construirPrompt({
      pasoActual: 'p_nip',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Cuándo recogería el chip?')],
      enviarDatosPersonales: false,
      cuandoEntrega: 'mañana jueves 26/11/2026',
    });

    expect(mensajeUsuario).toContain('FECHA DE ENTREGA DE SIM');
    expect(mensajeUsuario).toContain('mañana jueves 26/11/2026');
    expect(sistema).toContain('Usá las palabras del cliente');
    expect(sistema).toContain('recargas');
    expect(sistema).toContain('No te disculpes');
    expect(sistema).toContain('advertencias que no pidió');
  });

  it('no dice “mañana” cuando la entrega no es al día siguiente', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'n_cac_entrega',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Me entrega el chip mañana?')],
      enviarDatosPersonales: false,
      cuandoEntrega: 'el día lunes 07/12/2026',
    });

    expect(sistema).toContain('NO digas "mañana"');
    expect(sistema).toContain('si hoy es sábado, la más cercana es el lunes');
    expect(sistema).toContain('No disculpe, no podemos asignarle');
    expect(sistema).toContain('dime qué día te acomoda');
  });

  it('indica cuándo se queda sin señal con la fecha de entrega', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'n_cac_entrega',
      planes: PLANES,
      conversacion: [mensaje(1, '¿Cuándo quedaría sin señal?')],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('Te quedarás sin señal mañana a partir de las 00:00 hs');
    expect(sistema).toContain('el día [fecha] a partir de las 00:00 hs');
  });

  it('exige el código EID y aclara que el IMEI solo no alcanza', () => {
    const { sistema } = construirPrompt({
      pasoActual: 's_valida_equipo',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('el IMEI solo no confirma compatibilidad');
    expect(sistema).toContain('código EID');
    expect(sistema).not.toContain('NO menciones el EID');
    expect(sistema).toContain('deslice el cuadro hacia abajo');
  });

  it('incluye el producto y el mensaje canónico del paso', () => {
    const { sistema, mensajeUsuario } = construirPrompt({
      pasoActual: 'p_dn',
      producto: 'pospago',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
    });

    expect(sistema).toContain('Okay, para empezar su cambio');
    expect(mensajeUsuario).toContain('PRODUCTO');
    expect(mensajeUsuario).toContain('Pospago');
  });

  it('incluye las FAQ activas en el prompt', () => {
    const { sistema } = construirPrompt({
      pasoActual: 'n_cac_entrega',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      faq: '### [p1] sim_fisica_cac · n_cac_entrega\nCuándo usar: Pregunta si cuesta\nRespuesta: El retiro de la SIM es gratis.',
    });

    expect(sistema).toContain('### [p1]');
    expect(sistema).toContain('El retiro de la SIM es gratis.');
  });

  it('incluye las reglas de negocio', () => {
    const { sistema } = construirPrompt({
      pasoActual: 's_datos_personales',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      reglas: '### Menor de edad\nNo vender a menores; ofrecer tutor.',
    });

    expect(sistema).toContain('REGLAS DE NEGOCIO');
    expect(sistema).toContain('No vender a menores; ofrecer tutor.');
  });

  it('incluye y enmascara la instrucción del agente', () => {
    const { sistema, mensajeUsuario } = construirPrompt({
      pasoActual: 'p_saludo',
      planes: PLANES,
      conversacion: [],
      enviarDatosPersonales: false,
      instruccion: 'Usá tono informal y decile que llame al 5512345678.',
    });

    expect(sistema).toContain('INSTRUCCIÓN DEL AGENTE');
    expect(mensajeUsuario).toContain('INSTRUCCIÓN DEL AGENTE');
    expect(mensajeUsuario).toContain('tono informal');
    expect(mensajeUsuario).toContain('[DN]');
    expect(mensajeUsuario).not.toContain('5512345678');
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
