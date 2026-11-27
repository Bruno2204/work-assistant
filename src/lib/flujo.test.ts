import { describe, expect, it } from 'vitest';
import { siguienteDiaEntrega } from './fechaEntrega';
import {
  FLUJO_TEXTO,
  GRUPOS_FLUJO,
  MENSAJE_CAC_ENTREGA,
  MENSAJE_CIERRE,
  MENSAJE_CIERRE_LINEA_NUEVA,
  MENSAJE_CIERRE_PREPAGO,
  MENSAJE_CIERRE_PREPAGO_ESIM,
  MENSAJE_DATOS_PERSONALES,
  MENSAJE_DATOS_PERSONALES_LINEA_NUEVA,
  MENSAJE_DATOS_PERSONALES_PREPAGO,
  mensajeCierre,
  mensajesDePaso,
  mensajesParaEstado,
  nombrePlanParaCierre,
  PASOS,
  renderMensaje,
  type EstadoMensajes,
} from './flujo';
import { esTipificacion, TIPIFICACIONES } from './tipificaciones';

function estadoMensajes(
  pasoId: string,
  extra: Partial<EstadoMensajes> = {},
): EstadoMensajes {
  return {
    stepId: pasoId,
    branch: null,
    producto: null,
    modalidad: null,
    captured: {},
    ...extra,
  };
}


describe('tipificaciones (SPEC §6)', () => {
  it('contiene exactamente las 12 tipificaciones, sin repetir', () => {
    expect(TIPIFICACIONES).toHaveLength(12);
    expect(new Set(TIPIFICACIONES).size).toBe(12);
  });

  it('valida solo valores de la lista', () => {
    expect(esTipificacion('Venta')).toBe(true);
    expect(esTipificacion('Prospecto – NIP')).toBe(true);
    expect(esTipificacion('venta')).toBe(false);
    expect(esTipificacion(null)).toBe(false);
  });
});

describe('flujo (docs/flujo-venta.md)', () => {
  it('cada paso con tipificación usa una de la lista exacta', () => {
    for (const grupo of GRUPOS_FLUJO) {
      for (const paso of grupo.pasos) {
        if (paso.tipificacion) expect(esTipificacion(paso.tipificacion)).toBe(true);
      }
    }
  });

  it('no repite ids de paso', () => {
    const ids = PASOS.map((paso) => paso.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('el paso de NIP usa el mensaje literal del 051', () => {
    const [mensaje] = mensajesDePaso('p_nip');
    expect(mensaje).toContain('*NIP*');
    expect(mensaje).toContain('051');
    expect(mensaje).toContain('fecha de vigencia');
  });

  it('el caso no-eSIM manda dos mensajes seguidos antes de tener el CP', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
      }),
    );

    expect(mensajes).toHaveLength(2);
    expect(mensajes[0]?.texto).toContain('no contamos con compatibilidad con eSIM');
    expect(mensajes[1]?.texto).toContain('comparte su codigo postal');
  });

  it('con CP compartido, el paso CAC pide el centro y la fecha', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
        captured: { cp: '06700' },
      }),
    );

    expect(mensajes).toHaveLength(1);
    expect(mensajes[0]?.texto).toContain('en cuál centro de atención');
  });

  it('en prepago portabilidad el paso CAC no anuncia incompatibilidad', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        modalidad: 'cac',
      }),
    );

    expect(mensajes).toHaveLength(1);
    expect(mensajes[0]?.texto).toContain('comparte su codigo postal');
    expect(mensajes[0]?.texto).not.toContain('no contamos con compatibilidad');
  });

  it('el paso de línea no activa ofrece una línea nueva', () => {
    const [mensaje] = mensajesDePaso('p_linea_no_activa');
    expect(mensaje).toContain('necesitamos que cuente con linea activa');
    expect(mensaje).toContain('le puedo ofrecer una linea nueva');
  });

  it('el mensaje de eSIM pide la captura de *#06#', () => {
    const [mensaje] = mensajesDePaso('s_valida_equipo');
    expect(mensaje).toContain('*#06#');
    expect(mensaje).toContain('captura de pantalla');
  });

  it('el paso de eSIM pide verificar el código EID', () => {
    const mensajes = mensajesDePaso('s_valida_equipo');

    expect(mensajes[1]).toContain('codigo EID');
    expect(mensajes[1]).toContain('deslizar el cuadro hacia abajo');
  });

  it('un solo paso de datos cambia el mensaje según producto y rama', () => {
    const prepago = mensajesParaEstado(
      estadoMensajes('s_datos_personales', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
      }),
    );
    expect(prepago[0]?.texto).toBe(MENSAJE_DATOS_PERSONALES_PREPAGO);

    const lineaNueva = mensajesParaEstado(
      estadoMensajes('s_datos_personales', {
        branch: 'linea_nueva',
        producto: 'pospago',
      }),
    );
    expect(lineaNueva[0]?.texto).toBe(MENSAJE_DATOS_PERSONALES_LINEA_NUEVA);

    const porta = mensajesParaEstado(
      estadoMensajes('s_datos_personales', {
        branch: 'portabilidad',
        producto: 'pospago',
      }),
    );
    expect(porta[0]?.texto).toBe(MENSAJE_DATOS_PERSONALES);
  });

  it('facturación y cierre van juntos en el mismo paso (solo pospago pide datos)', () => {
    const pospago = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'pospago',
        captured: { planElegido: 'Plan PRO 13', nombreTitular: 'juan pérez' },
      }),
      { plan: 'Plan Pro 13', nombreTitular: 'juan pérez' },
    );

    expect(pospago).toHaveLength(2);
    expect(pospago[0]?.texto).toContain('CALLE');
    expect(pospago[1]?.texto).toContain('a nombre de JUAN PÉREZ');

    const prepago = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        captured: { nombreTitular: 'juan pérez' },
      }),
      { nombreTitular: 'juan pérez' },
    );

    expect(prepago).toHaveLength(1);
    expect(prepago[0]?.texto).toContain('a nombre de JUAN PÉREZ');
    expect(prepago[0]?.texto).not.toContain('CALLE');
  });


  it('completa plan y titular en el cierre', () => {
    const mensaje = renderMensaje(MENSAJE_CIERRE, {
      plan: 'Plan Pro 13',
      nombreTitular: 'juan pérez lópez',
    });

    expect(mensaje).toBe(
      'Bien, haremos el cambio de compañía a nombre de JUAN PÉREZ LÓPEZ con el Plan Pro 13',
    );
  });

  it('elige el cierre según rama y producto', () => {
    const porta = mensajeCierre({ branch: 'portabilidad', producto: 'pospago' });
    expect(porta).toBe(MENSAJE_CIERRE);

    const nueva = mensajeCierre({ branch: 'linea_nueva', producto: 'pospago' });
    expect(nueva).toBe(MENSAJE_CIERRE_LINEA_NUEVA);

    expect(mensajeCierre({ branch: 'portabilidad', producto: 'prepago_porta' })).toBe(
      MENSAJE_CIERRE_PREPAGO,
    );
    expect(
      mensajeCierre({ branch: 'linea_nueva', producto: 'prepago_nueva_esim' }),
    ).toBe(MENSAJE_CIERRE_PREPAGO_ESIM);
  });

  it('en prepago el cierre no menciona plan', () => {
    const porta = renderMensaje(MENSAJE_CIERRE_PREPAGO, {
      plan: 'Plan Pro 13',
      nombreTitular: 'JUAN PÉREZ LÓPEZ',
    });
    const esim = renderMensaje(MENSAJE_CIERRE_PREPAGO_ESIM, {
      plan: 'Plan Pro 13',
      nombreTitular: 'JUAN PÉREZ LÓPEZ',
    });

    expect(porta).toBe('Bien, haremos el cambio de compañía a nombre de JUAN PÉREZ LÓPEZ');
    expect(esim).toBe(
      'Bien, haremos la línea nueva (con número nuevo) a nombre de JUAN PÉREZ LÓPEZ',
    );
    expect(porta).not.toContain('Plan');
    expect(esim).not.toContain('Plan');
  });

  it('incluye la fecha de entrega y la baja automática solo en portabilidad', () => {
    const { cuandoEntrega } = siguienteDiaEntrega(new Date(2026, 10, 24));

    const porta = renderMensaje(MENSAJE_CAC_ENTREGA, {
      cuandoEntrega,
      bajaAutomatica: true,
    });
    expect(porta).toContain('mañana miércoles 25/11/2026');
    expect(porta).toContain('se le da de baja con su compañía actual');

    const nueva = renderMensaje(MENSAJE_CAC_ENTREGA, {
      cuandoEntrega,
      bajaAutomatica: false,
    });
    expect(nueva).toContain('mañana miércoles 25/11/2026');
    expect(nueva).not.toContain('se le da de baja');
  });

  it('arma el nombre corto del plan para el cierre', () => {
    expect(nombrePlanParaCierre('PLAN PRO 13 ILIMITADO')).toBe('Plan Pro 13');
    expect(nombrePlanParaCierre('Plan PRO 20')).toBe('Plan Pro 20');
    expect(nombrePlanParaCierre('PLAN PRO ILIMITADO')).toBe('Plan Pro Ilimitado');
  });

  it('FLUJO_TEXTO incluye los mensajes canónicos y no los pasos internos', () => {
    expect(FLUJO_TEXTO).toContain('Mensaje canónico');
    expect(FLUJO_TEXTO).toContain('Okay, para empezar su cambio');
    expect(FLUJO_TEXTO).not.toContain('Llenar la plantilla interna');
  });
});
