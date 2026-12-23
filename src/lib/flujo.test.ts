import { describe, expect, it } from 'vitest';
import { siguienteDiaEntrega } from './fechaEntrega';
import {
  FLUJO_TEXTO,
  GRUPOS_FLUJO,
  ofertasParaProducto,
  MENSAJE_CAC_ENTREGA,
  MENSAJE_CIERRE,
  MENSAJE_CIERRE_LINEA_NUEVA,
  MENSAJE_CIERRE_PREPAGO,
  MENSAJE_CIERRE_PREPAGO_ESIM,
  MENSAJE_DATOS_PERSONALES,
  MENSAJE_DATOS_PERSONALES_LINEA_NUEVA,
  MENSAJE_GESTION_NUEVA_ESIM,
  MENSAJE_GESTION_PORTA_ESIM,
  MENSAJE_GESTION_PORTA_PREPAGO_ESIM,
  MENSAJE_GESTION_PREPAGO_ESIM,
  MENSAJE_REGISTRO_CAC,
  MENSAJE_REGISTRO_ESIM,
  mensajeCierre,
  mensajesDePaso,
  mensajesParaEstado,
  nombrePlanParaCierre,
  PASOS,
  renderMensaje,
  type EstadoMensajes,
} from './flujo';
import { esTipificacion, TIPIFICACIONES } from './tipificaciones';
import { crearPlanesIniciales } from './planesSeed';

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

  it('sin buscar CACs igual muestra la fecha, además de ofrecer SIM y pedir CP', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
      }),
    );

    expect(mensajes).toHaveLength(4);
    expect(mensajes[0]?.texto).toContain('no contamos con compatibilidad con eSIM');
    expect(mensajes[1]?.texto).toContain('comparte su codigo postal');
    expect(mensajes[2]?.texto).toContain('en cuál centro de atención');
    expect(mensajes[3]?.texto).toContain('qué día le acomoda');
  });

  it('si la búsqueda no devolvió CACs, sigue ofreciendo pedir otro CP y muestra la fecha', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
        cantidadCacs: 0,
      }),
    );

    expect(mensajes).toHaveLength(4);
    expect(mensajes[1]?.texto).toContain('comparte su codigo postal');
    expect(mensajes[2]?.texto).toContain('en cuál centro de atención');
    expect(mensajes[3]?.texto).toContain('qué día le acomoda');
  });

  it('con CACs consultados, el paso CAC pide el centro, la fecha y ofrece otro día', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
        cantidadCacs: 3,
      }),
    );

    expect(mensajes).toHaveLength(2);
    expect(mensajes[0]?.texto).toContain('en cuál centro de atención');
    expect(mensajes[1]?.texto).toContain('qué día le acomoda');
    expect(mensajes[1]?.texto).toContain('un día posterior');
  });

  it('con un solo CAC confirma ese centro en vez de preguntar cuál', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
        cantidadCacs: 1,
      }),
      { bajaAutomatica: true },
    );

    expect(mensajes).toHaveLength(2);
    expect(mensajes[0]?.texto).toContain('en este centro de atencion');
    expect(mensajes[0]?.texto).not.toContain('en cuál centro de atención');
    expect(mensajes[0]?.texto).toContain('se le da de baja con su compañía actual');
    expect(mensajes[1]?.texto).toContain('qué día le acomoda');
  });

  it('la variante de un CAC no incluye la baja automática en línea nueva', () => {
    const [mensaje] = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'linea_nueva',
        producto: 'pospago',
        modalidad: 'cac',
        cantidadCacs: 1,
      }),
    );

    expect(mensaje?.texto).toContain('en este centro de atencion');
    expect(mensaje?.texto).not.toContain('se le da de baja');
  });

  it('en Porta Prepago eSIM, al ir a SIM física por incompatibilidad, ofrece SIM física y CP', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        modalidad: 'cac',
      }),
    );

    expect(mensajes).toHaveLength(4);
    expect(mensajes[0]?.texto).toContain('no contamos con compatibilidad con eSIM');
    expect(mensajes[1]?.texto).toContain('comparte su codigo postal');
  });

  it('en Porta Prepago el paso CAC ofrece SIM física y pide CP como pospago', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('n_cac_entrega', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        modalidad: 'cac',
      }),
    );

    expect(mensajes).toHaveLength(4);
    expect(mensajes[0]?.texto).toContain('no contamos con compatibilidad con eSIM');
    expect(mensajes[1]?.texto).toContain('comparte su codigo postal');
    expect(mensajes[2]?.texto).toContain('en cuál centro de atención');
    expect(mensajes[3]?.texto).toContain('qué día le acomoda');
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

  it('el mensaje de equipo compatible ya no vive en el paso de eSIM', () => {
    const mensajes = mensajesDePaso('s_valida_equipo');

    expect(mensajes).toHaveLength(2);
    expect(mensajes.join('\n')).not.toContain('tu equipo es compatible con eSIM');
  });

  it('pospago CAC agrega registro y gestión al cierre', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
        captured: { planElegido: 'Plan PRO 13', nacionalidad: 'MEXICANA' },
      }),
      { plan: 'Plan Pro 13' },
    );

    expect(mensajes).toHaveLength(4);
    expect(mensajes.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Datos de facturación',
      'Mensaje de cierre',
      'Registro',
      'Gestión',
    ]);
    expect(mensajes[2]?.texto).toBe(MENSAJE_REGISTRO_CAC);
    expect(mensajes[2]?.texto).toContain('vincular tu línea móvil');
    expect(mensajes[3]?.texto).toContain('¡Tu gestión está en proceso!');
    expect(mensajes[3]?.texto).toContain('$160');
  });

  it('pospago eSIM portabilidad agrega equipo compatible, registro y gestión', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'esim',
        captured: { nacionalidad: 'MEXICANA' },
      }),
    );

    expect(mensajes.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Equipo compatible',
      'Datos de facturación',
      'Mensaje de cierre',
      'Registro',
      'Gestión',
    ]);
    expect(mensajes[0]?.texto).toContain('tu equipo es compatible con eSIM');
    expect(mensajes[3]?.texto).toBe(MENSAJE_REGISTRO_ESIM);
    expect(mensajes[3]?.texto).toContain('vincular tu línea móvil');
    expect(mensajes[4]?.texto).toBe(MENSAJE_GESTION_PORTA_ESIM);
    expect(mensajes[4]?.texto).toContain('24 a 48 horas');
    expect(mensajes[4]?.texto).toContain('No escanear el QR');
    expect(mensajes[4]?.texto).toContain('$160');
  });

  it('línea nueva eSIM usa la gestión de línea nueva', () => {
    const pospago = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'linea_nueva',
        producto: 'pospago',
        modalidad: 'esim',
      }),
    );
    expect(pospago.at(-1)?.texto).toBe(MENSAJE_GESTION_NUEVA_ESIM);
    expect(pospago.at(-1)?.texto).toContain('$160');
    expect(pospago.at(-1)?.texto).toContain(
      'https://wa.me/message/T674ZWMYIATPK1',
    );

    const prepago = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'linea_nueva',
        producto: 'prepago_nueva_esim',
        modalidad: 'esim',
      }),
    );
    expect(prepago.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Equipo compatible',
      'Mensaje de cierre',
      'Registro',
      'Gestión',
    ]);
    expect(prepago[2]?.texto).toBe(MENSAJE_REGISTRO_ESIM);
    expect(prepago[3]?.texto).toBe(MENSAJE_GESTION_PREPAGO_ESIM);
    expect(prepago[3]?.texto).toContain('¡Tu gestión está en proceso!');
    expect(prepago[3]?.texto).toContain(
      'https://wa.me/message/T674ZWMYIATPK1',
    );
    expect(prepago[3]?.texto).not.toContain('$160');
    expect(prepago[3]?.texto).not.toContain('cargo único por apertura');
  });

  it('a un extranjero no se le copia registro ni gestión', () => {
    const cac = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'pospago',
        modalidad: 'cac',
        captured: { nacionalidad: 'ESTADOUNIDENSE' },
      }),
    );

    expect(cac.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Datos de facturación',
      'Mensaje de cierre',
    ]);
    expect(cac.some((mensaje) => mensaje.etiqueta === 'Registro')).toBe(false);
    expect(cac.some((mensaje) => mensaje.etiqueta === 'Gestión')).toBe(false);
    expect(cac.some((mensaje) => mensaje.texto === MENSAJE_REGISTRO_CAC)).toBe(false);
    expect(cac.some((mensaje) => mensaje.texto.includes('¡Tu gestión está en proceso!'))).toBe(
      false,
    );

    const esim = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'linea_nueva',
        producto: 'pospago',
        modalidad: 'esim',
        captured: { nacionalidad: 'ARGENTINA' },
      }),
    );

    expect(esim.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Equipo compatible',
      'Datos de facturación',
      'Mensaje de cierre',
    ]);
  });

  it('Porta Prepago eSIM y CAC reciben la misma oferta y Nueva Prepago solo la suya', () => {
    const planes = crearPlanesIniciales('2026-12-19T00:00:00.000Z');
    const portaEsim = ofertasParaProducto(planes, 'prepago_porta').map(
      (plan) => plan.id,
    );
    const portaCac = ofertasParaProducto(planes, 'prepago_porta').map(
      (plan) => plan.id,
    );
    const nueva = ofertasParaProducto(planes, 'prepago_nueva_esim').map(
      (plan) => plan.id,
    );

    expect(portaEsim).toEqual(['recarga-100-porta', 'recarga-200-porta', 'recarga-100-esim']);
    expect(portaCac).toEqual(portaEsim);
    expect(nueva).toEqual(['recarga-100-esim']);
  });

  it('Porta Prepago eSIM pide los datos de portabilidad sin CP', () => {
    const datos = mensajesParaEstado(
      estadoMensajes('s_datos_personales', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        modalidad: 'esim',
      }),
    );

    expect(datos[0]?.texto).toBe(MENSAJE_DATOS_PERSONALES);
    expect(datos[0]?.texto).not.toContain('Código Postal');
  });

  it('Porta Prepago eSIM agrega equipo compatible, registro y gestión sin cargo de apertura', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        modalidad: 'esim',
      }),
    );

    expect(mensajes.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Equipo compatible',
      'Mensaje de cierre',
      'Registro',
      'Gestión',
    ]);
    expect(mensajes[0]?.texto).toContain('tu equipo es compatible con eSIM');
    expect(mensajes[2]?.texto).toBe(MENSAJE_REGISTRO_ESIM);
    expect(mensajes[3]?.texto).toBe(MENSAJE_GESTION_PORTA_PREPAGO_ESIM);
    expect(mensajes[3]?.texto).toContain('24 a 48 horas');
    expect(mensajes[3]?.texto).not.toContain('$160');
  });

  it('en Porta Prepago CAC la gestión no incluye cargo por apertura', () => {
    const mensajes = mensajesParaEstado(
      estadoMensajes('c_facturacion', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
        modalidad: 'cac',
      }),
    );

    expect(mensajes.map((mensaje) => mensaje.etiqueta)).toEqual([
      'Mensaje de cierre',
      'Registro',
      'Gestión',
    ]);
    expect(mensajes[1]?.texto).toBe(MENSAJE_REGISTRO_CAC);

    const gestion = mensajes[2]?.texto ?? '';
    expect(gestion).toContain('¡Tu gestión está en proceso!');
    expect(gestion).toContain('llevar tu INE vigente');
    expect(gestion).not.toContain('$160');
    expect(gestion).not.toContain('cargo único por apertura');
    expect(gestion).not.toContain('facturas mensuales');
  });

  it('un solo paso de datos cambia el mensaje según producto y rama', () => {
    const prepago = mensajesParaEstado(
      estadoMensajes('s_datos_personales', {
        branch: 'portabilidad',
        producto: 'prepago_porta',
      }),
    );
    expect(prepago[0]?.texto).toBe(MENSAJE_DATOS_PERSONALES);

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
        modalidad: 'cac',
        captured: { nombreTitular: 'juan pérez' },
      }),
      { nombreTitular: 'juan pérez' },
    );

    expect(prepago).toHaveLength(3);
    expect(prepago[0]?.texto).toContain('a nombre de JUAN PÉREZ');
    expect(prepago[0]?.texto).not.toContain('CALLE');
    expect(prepago[1]?.texto).toBe(MENSAJE_REGISTRO_CAC);
    expect(prepago[2]?.texto).toContain('¡Tu gestión está en proceso!');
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

  it('el flujo no menciona el envío a domicilio', () => {
    expect(FLUJO_TEXTO).not.toContain('domicilio');
    expect(FLUJO_TEXTO).toContain('qué día le acomoda para recoger su SIM');
  });
});
