import { describe, expect, it } from 'vitest';
import {
  ESPERA_FOLLOW_MS,
  FOLLOW_APP_10GB,
  FOLLOW_DESCUENTO,
  FOLLOW_PLAN_13,
  FOLLOW_PLAN_11_16,
  FOLLOW_PLAN_20_30,
  detectarFollowsEnviados,
  esMensajeGestion,
  followPendiente,
  followsParaEstado,
  tieneDatosCliente,
} from './follows';
import { INICIO_MENSAJE_GESTION, MENSAJE_GESTION_POSPAGO_CAC } from './flujo';
import type { MensajeChat } from './respondio';
import type { DatosCapturados } from './types';

const AHORA = 1_800_000_000_000;
const HACE_CINCO = AHORA - ESPERA_FOLLOW_MS;

let contador = 0;

function mensaje(
  direccion: 'entrante' | 'saliente',
  texto: string,
  recibidoEn?: number,
): MensajeChat {
  contador += 1;
  return {
    id: `m-${contador}`,
    direccion,
    autor: direccion === 'entrante' ? 'cliente' : 'agente',
    texto,
    ...(recibidoEn !== undefined ? { recibidoEn } : {}),
  };
}

function consultar(args: {
  mensajes: MensajeChat[];
  captured?: DatosCapturados;
  producto?: 'pospago' | 'prepago_porta' | 'prepago_nueva_esim' | null;
  planElegido?: string;
  enviados?: string[];
  ahora?: number;
}) {
  return followPendiente({
    mensajes: args.mensajes,
    captured: args.captured ?? {},
    producto: args.producto ?? 'pospago',
    planElegido: args.planElegido,
    enviados: args.enviados,
    ahora: args.ahora ?? AHORA,
  });
}

describe('followPendiente', () => {
  it('no ofrece follow si no hay mensajes', () => {
    expect(consultar({ mensajes: [] })).toBeNull();
  });

  it('no ofrece follow si el último mensaje es del cliente', () => {
    const mensajes = [mensaje('saliente', 'Hola', HACE_CINCO - 1000), mensaje('entrante', 'Sí')];
    expect(consultar({ mensajes })).toBeNull();
  });

  it('no ofrece follow antes de los 5 minutos', () => {
    const mensajes = [mensaje('saliente', 'Hola', AHORA - 1000)];
    expect(consultar({ mensajes })).toBeNull();
  });

  it('ofrece un follow a los 5 minutos sin respuesta', () => {
    const mensajes = [mensaje('saliente', 'Hola', HACE_CINCO)];
    const follow = consultar({ mensajes });

    expect(follow).not.toBeNull();
    expect(follow?.clave).toBe('beneficios');
    expect(follow?.numero).toBe(1);
    expect(follow?.maximo).toBe(1);
  });

  it('prefiere la hora del mensaje sobre la hora en que se vio', () => {
    const mensajes = [
      {
        ...mensaje('saliente', 'Hola', AHORA - 1000),
        enviadoEn: HACE_CINCO,
      },
    ];

    expect(consultar({ mensajes })?.clave).toBe('beneficios');
  });

  it('no ofrece follow si la hora del mensaje es reciente', () => {
    const mensajes = [
      {
        ...mensaje('saliente', 'Hola', HACE_CINCO),
        enviadoEn: AHORA - 1000,
      },
    ];

    expect(consultar({ mensajes })).toBeNull();
  });

  it('da hasta 3 follows cuando el cliente ya brindó un dato', () => {
    const mensajes = [mensaje('saliente', 'Hola', HACE_CINCO)];
    const follow = consultar({
      mensajes,
      captured: { curp: 'GODE561231HDFRRT09' },
    });

    expect(follow?.maximo).toBe(3);
  });

  it('usa el follow específico del plan 11 y 16', () => {
    for (const planElegido of ['Plan PRO 11', 'PLAN PRO 16']) {
      const follow = consultar({
        mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
        planElegido,
      });
      expect(follow?.texto).toBe(FOLLOW_PLAN_11_16.texto);
    }
  });

  it('usa el follow específico del plan 13', () => {
    const follow = consultar({
      mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
      planElegido: 'PLAN PRO 13 ILIMITADO',
    });
    expect(follow?.texto).toBe(FOLLOW_PLAN_13.texto);
  });

  it('usa el follow específico de los planes 20 y 30', () => {
    for (const planElegido of ['Plan PRO 20', 'Plan PRO 30']) {
      const follow = consultar({
        mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
        planElegido,
      });
      expect(follow?.texto).toBe(FOLLOW_PLAN_20_30.texto);
    }
  });

  it('en prepago empieza por el beneficio de la app', () => {
    const follow = consultar({
      mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
      producto: 'prepago_porta',
    });
    expect(follow?.clave).toBe('app-10gb');
  });

  it('no repite un follow que ya aparece en el chat', () => {
    const mensajes = [
      mensaje('saliente', FOLLOW_APP_10GB.texto, HACE_CINCO - 10_000),
      mensaje('saliente', 'Recarga de $100', HACE_CINCO),
    ];
    const follow = consultar({
      mensajes,
      producto: 'prepago_porta',
      captured: { curp: 'GODE561231HDFRRT09' },
    });

    expect(follow?.clave).not.toBe('app-10gb');
    expect(follow?.clave).toBe('recarga');
  });

  it('tampoco repite un follow recordado en la ficha', () => {
    const follow = consultar({
      mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
      captured: { curp: 'GODE561231HDFRRT09' },
      enviados: ['beneficios'],
    });

    expect(follow?.clave).toBe('descuento-50');
  });

  it('se detiene al llegar al máximo sin datos', () => {
    const follow = consultar({
      mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
      enviados: ['beneficios'],
    });
    expect(follow).toBeNull();
  });

  it('se detiene a los 3 follows aunque queden mensajes', () => {
    const follow = consultar({
      mensajes: [mensaje('saliente', 'Hola', HACE_CINCO)],
      captured: { planElegido: 'Plan PRO 13' },
      enviados: ['plan-13', 'beneficios', 'descuento-50'],
    });
    expect(follow).toBeNull();
  });

  it('no ofrece follow si ya se envió la gestión', () => {
    const mensajes = [
      mensaje('saliente', MENSAJE_GESTION_POSPAGO_CAC, HACE_CINCO),
    ];

    expect(
      consultar({ mensajes, captured: { curp: 'GODE561231HDFRRT09' } }),
    ).toBeNull();
  });

  it('no vuelve a ofrecer follow si la gestión quedó antes del último mensaje', () => {
    const mensajes = [
      mensaje('saliente', MENSAJE_GESTION_POSPAGO_CAC, HACE_CINCO - 10_000),
      mensaje('saliente', 'Cualquier otra cosa', HACE_CINCO),
    ];

    expect(consultar({ mensajes })).toBeNull();
  });

  it('no confunde una mención del cliente con la gestión enviada', () => {
    const mensajes = [
      mensaje('entrante', INICIO_MENSAJE_GESTION),
      mensaje('saliente', 'Hola', HACE_CINCO),
    ];

    expect(consultar({ mensajes })?.clave).toBe('beneficios');
  });
});

describe('esMensajeGestion', () => {
  it('detecta el mensaje de gestión sin importar tildes ni mayúsculas', () => {
    expect(esMensajeGestion('¡Tu gestión está en proceso!')).toBe(true);
    expect(esMensajeGestion('TU GESTION ESTA EN PROCESO')).toBe(true);
    expect(esMensajeGestion(MENSAJE_GESTION_POSPAGO_CAC)).toBe(true);
  });

  it('no confunde otros mensajes con la gestión', () => {
    expect(esMensajeGestion('¡Tu línea está en proceso!')).toBe(false);
    expect(esMensajeGestion('Hola, ¿cómo estás?')).toBe(false);
  });
});

describe('followsParaEstado', () => {
  it('comparte el follow de la app entre planes y recargas sin duplicarlo', () => {
    const planes = followsParaEstado({ producto: 'pospago' });
    const prepago = followsParaEstado({ producto: 'prepago_porta' });

    const clavesPlanes = planes.map((follow) => follow.clave);
    const clavesPrepago = prepago.map((follow) => follow.clave);

    expect(clavesPlanes.filter((clave) => clave === 'app-10gb')).toHaveLength(1);
    expect(clavesPrepago.filter((clave) => clave === 'app-10gb')).toHaveLength(1);
  });

  it('detecta prepago por el plan elegido aunque falte el producto', () => {
    const follows = followsParaEstado({
      producto: null,
      planElegido: 'Recarga $100 (portabilidad prepago)',
    });
    expect(follows.map((follow) => follow.clave)).toContain('recarga');
  });
});

describe('detectarFollowsEnviados', () => {
  it('detecta el follow aunque cambien tildes, mayúsculas o emojis', () => {
    const enviado = mensaje('saliente', FOLLOW_DESCUENTO.texto.toUpperCase());
    expect(detectarFollowsEnviados([enviado])).toEqual(['descuento-50']);
  });

  it('ignora los mensajes del cliente', () => {
    const recibido = mensaje('entrante', FOLLOW_DESCUENTO.texto);
    expect(detectarFollowsEnviados([recibido])).toEqual([]);
  });

  it('no marca un follow por una frase suelta', () => {
    const parcial = mensaje('saliente', '¿Te gustaría aprovecharlo?');
    expect(detectarFollowsEnviados([parcial])).toEqual([]);
  });
});

describe('tieneDatosCliente', () => {
  it('no cuenta la etiqueta de Producto armada por la extensión', () => {
    expect(tieneDatosCliente({ productoTexto: 'porta 13 eSIM' })).toBe(false);
  });

  it('cuenta cualquier dato aportado o confirmado', () => {
    expect(tieneDatosCliente({ planElegido: 'Plan PRO 13' })).toBe(true);
    expect(tieneDatosCliente({ nip: '1234' })).toBe(true);
    expect(tieneDatosCliente({ lineaActiva: true })).toBe(true);
  });
});
