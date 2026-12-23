import { describe, expect, it } from 'vitest';
import { crearEstadoChat, type ChatState } from './chat';
import { PASOS } from './flujo';
import {
  aplicarTransicion,
  cambiarModalidad,
  cambiarPaso,
  cambiarProducto,
  cambiarRama,
  corregirRamaPorDn,
  esPasoOmitido,
  normalizarEstado,
  normalizarModalidad,
  normalizarProducto,
  productoPrepagoParaEstado,
  solicitudPortabilidadPendiente,
  sugerirPaso,
  tipificacionSugerida,
  transicionesDe,
} from './maquinaEstados';

function estado(pasoId: string, extra: Partial<ChatState> = {}): ChatState {
  return { ...crearEstadoChat('585600441'), stepId: pasoId, ...extra };
}

describe('máquina de estados (flujo único)', () => {
  it('arranca en el saludo, sin rama y sin producto', () => {
    expect(crearEstadoChat('1')).toMatchObject({
      stepId: 'p_saludo',
      branch: null,
      producto: null,
    });
  });

  it('la transición de portabilidad fija la rama y avanza al DN', () => {
    const portabilidad = transicionesDe('p_confirmo_plan').find(
      (t) => t.id === 'portabilidad',
    );
    expect(portabilidad).toBeDefined();

    const siguiente = aplicarTransicion(estado('p_confirmo_plan'), portabilidad!);
    expect(siguiente).toMatchObject({ stepId: 'p_dn', branch: 'portabilidad' });
  });

  it('línea nueva salta al paso único de datos personales', () => {
    const lineaNueva = transicionesDe('p_confirmo_plan').find(
      (t) => t.id === 'linea-nueva',
    );
    const siguiente = aplicarTransicion(estado('p_confirmo_plan'), lineaNueva!);

    expect(siguiente).toMatchObject({
      stepId: 's_datos_personales',
      branch: 'linea_nueva',
    });
  });

  it('cambiar a línea nueva desde fase 1 salta a datos personales', () => {
    expect(
      cambiarRama(estado('p_dn', { branch: 'portabilidad' }), 'linea_nueva'),
    ).toMatchObject({
      stepId: 's_datos_personales',
      branch: 'linea_nueva',
    });

    expect(cambiarRama(estado('c_facturacion'), 'linea_nueva')).toMatchObject({
      stepId: 'c_facturacion',
      branch: 'linea_nueva',
    });
  });

  it('marca los pasos omitidos por línea nueva y por producto', () => {
    expect(esPasoOmitido('p_dn', 'linea_nueva')).toBe(true);
    expect(esPasoOmitido('p_dn', 'portabilidad')).toBe(false);
    expect(esPasoOmitido('p_dn', null, 'prepago_nueva_esim')).toBe(true);
    // Facturación y cierre aplica a todos (en prepago solo lleva el cierre).
    expect(esPasoOmitido('c_facturacion', 'portabilidad', 'prepago_porta')).toBe(
      false,
    );
    expect(esPasoOmitido('s_datos_personales', 'portabilidad', 'pospago')).toBe(
      false,
    );
    // Porta Prepago también intenta eSIM primero: ningún producto omite la validación.
    expect(
      esPasoOmitido('s_valida_equipo', 'portabilidad', 'prepago_porta'),
    ).toBe(false);
  });

  it('Porta Prepago arranca sin entrega confirmada y la modalidad se elige en el flujo', () => {
    const inicial = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
    });

    expect(inicial.modalidad).toBeNull();
    expect(cambiarModalidad(inicial, 'esim')).toMatchObject({
      producto: 'prepago_porta',
      branch: 'portabilidad',
      modalidad: 'esim',
    });
    expect(cambiarModalidad(inicial, 'cac')).toMatchObject({
      producto: 'prepago_porta',
      modalidad: 'cac',
    });

    expect(transicionesDe('s_datos_personales', 'prepago_porta')).toEqual([
      expect.objectContaining({ destino: 's_valida_equipo' }),
    ]);
  });

  it('confirma prepago según rama y entrega ya marcadas', () => {
    expect(
      productoPrepagoParaEstado(
        estado('p_saludo', { branch: 'linea_nueva', modalidad: 'cac' }),
      ),
    ).toBe('prepago_nueva_esim');
    expect(
      productoPrepagoParaEstado(
        estado('p_saludo', { branch: 'portabilidad', modalidad: 'esim' }),
      ),
    ).toBe('prepago_porta');
    expect(productoPrepagoParaEstado(estado('p_saludo'))).toBe(
      'prepago_porta',
    );
  });

  it('migra los productos intermedios de Porta Prepago al producto único', () => {
    expect(normalizarProducto('prepago_porta_esim')).toBe('prepago_porta');
    expect(normalizarProducto('prepago_porta_cac')).toBe('prepago_porta');
    expect(normalizarModalidad('prepago_porta_esim', null)).toBe('esim');
    expect(normalizarModalidad('prepago_porta_cac', null)).toBe('cac');
  });

  it('fija eSIM o CAC al elegir compatibilidad', () => {
    const compatible = transicionesDe('s_valida_equipo').find(
      (t) => t.id === 'compatible',
    );
    const incompatible = transicionesDe('s_valida_equipo').find(
      (t) => t.id === 'no-compatible',
    );

    expect(
      aplicarTransicion(estado('s_valida_equipo'), compatible!).modalidad,
    ).toBe('esim');
    expect(
      aplicarTransicion(estado('s_valida_equipo'), incompatible!).modalidad,
    ).toBe('cac');
  });

  it('cambiar a prepago no aclara la entrega de Porta Prepago', () => {
    expect(cambiarProducto(estado('p_saludo'), 'prepago_porta').modalidad).toBe(
      null,
    );
    expect(
      cambiarProducto(estado('p_saludo'), 'prepago_nueva_esim').modalidad,
    ).toBe('esim');
  });

  it('cambiar a prepago portabilidad conserva el paso de validación de equipo', () => {
    const siguiente = cambiarProducto(estado('s_valida_equipo'), 'prepago_porta');

    expect(siguiente).toMatchObject({
      producto: 'prepago_porta',
      branch: 'portabilidad',
      stepId: 's_valida_equipo',
    });
  });

  it('cambiar a prepago línea nueva eSIM fuerza la rama de línea nueva', () => {
    const siguiente = cambiarProducto(estado('p_saludo'), 'prepago_nueva_esim');

    expect(siguiente).toMatchObject({
      producto: 'prepago_nueva_esim',
      branch: 'linea_nueva',
    });
  });

  it('confirmar prepago no cambia una rama ya confirmada', () => {
    const lineaNueva = estado('p_saludo', { branch: 'linea_nueva' });

    expect(cambiarProducto(lineaNueva, 'prepago_porta')).toMatchObject({
      producto: 'prepago_nueva_esim',
      branch: 'linea_nueva',
      modalidad: 'esim',
    });

    const porta = estado('p_saludo', {
      branch: 'portabilidad',
      modalidad: 'esim',
    });

    expect(cambiarProducto(porta, 'prepago_nueva_esim')).toMatchObject({
      producto: 'prepago_porta',
      branch: 'portabilidad',
      modalidad: 'esim',
    });
  });

  it('confirmar un pospago no borra la modalidad ni la rama', () => {
    const prepagoEsim = estado('s_datos_personales', {
      producto: 'prepago_nueva_esim',
      branch: 'linea_nueva',
      modalidad: 'esim',
    });

    expect(cambiarProducto(prepagoEsim, 'pospago')).toMatchObject({
      producto: 'pospago',
      branch: 'linea_nueva',
      modalidad: 'esim',
    });
  });

  it('cambiar la rama ajusta la variante de prepago ya marcada', () => {
    const prepagoPorta = estado('p_saludo', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      modalidad: 'cac',
    });

    expect(cambiarRama(prepagoPorta, 'linea_nueva')).toMatchObject({
      producto: 'prepago_nueva_esim',
      branch: 'linea_nueva',
      modalidad: 'esim',
    });
  });

  it('un DN a portar corrige la rama de línea nueva a portabilidad', () => {
    const lineaNueva = estado('s_datos_personales', {
      branch: 'linea_nueva',
      producto: 'pospago',
      captured: { dn: '5512345678', planElegido: 'Plan Pro 11' },
    });

    expect(corregirRamaPorDn(lineaNueva)).toMatchObject({
      branch: 'portabilidad',
      producto: 'pospago',
      stepId: 's_datos_personales',
      captured: { dn: '5512345678' },
    });

    // Sin DN, o ya en portabilidad, no se toca nada.
    const sinDn = estado('s_datos_personales', { branch: 'linea_nueva' });
    expect(corregirRamaPorDn(sinDn)).toBe(sinDn);

    const porta = estado('p_dn', {
      branch: 'portabilidad',
      captured: { dn: '5512345678' },
    });
    expect(corregirRamaPorDn(porta)).toBe(porta);
  });

  it('un DN a portar también cambia el prepago línea nueva a prepago porta', () => {
    const prepagoEsim = estado('s_datos_personales', {
      branch: 'linea_nueva',
      producto: 'prepago_nueva_esim',
      modalidad: 'esim',
      captured: { dn: '5512345678' },
    });

    expect(corregirRamaPorDn(prepagoEsim)).toMatchObject({
      branch: 'portabilidad',
      producto: 'prepago_porta',
      modalidad: 'esim',
    });
  });

  it('elegir línea nueva descarta el DN a portar', () => {
    const conDn = estado('p_dn', {
      captured: { dn: '5512345678', correo: 'ana@correo.com' },
    });

    expect(cambiarRama(conDn, 'linea_nueva').captured).toEqual({
      correo: 'ana@correo.com',
    });

    const transicion = transicionesDe('p_linea_no_activa').find(
      (t) => t.id === 'acepta-linea-nueva-pospago',
    );
    const siguiente = aplicarTransicion(
      estado('p_linea_no_activa', {
        branch: 'portabilidad',
        captured: { dn: '5512345678' },
      }),
      transicion!,
    );

    expect(siguiente.branch).toBe('linea_nueva');
    expect(siguiente.captured.dn).toBeUndefined();
  });

  it('normaliza fichas viejas con DN capturado y rama de línea nueva', () => {
    const vieja = estado('s_datos_personales', {
      branch: 'linea_nueva',
      producto: 'pospago',
      captured: { dn: '5512345678' },
    });

    expect(normalizarEstado(vieja)).toMatchObject({
      branch: 'portabilidad',
      captured: { dn: '5512345678' },
    });
  });

  it('normaliza estados guardados con la variante de prepago cruzada', () => {
    const viejo = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'linea_nueva',
      modalidad: 'cac',
    });

    expect(normalizarEstado(viejo)).toMatchObject({
      producto: 'prepago_nueva_esim',
      branch: 'linea_nueva',
      modalidad: 'esim',
    });

    const sinRama = estado('p_saludo', { producto: 'prepago_porta' });
    expect(normalizarEstado(sinRama)).toBe(sinRama);
  });

  it('en prepago, línea no activa ofrece línea nueva prepago', () => {
    const transicion = transicionesDe('p_linea_no_activa', 'prepago_porta').find(
      (t) => t.id === 'acepta-linea-nueva-prepago',
    );
    expect(transicion).toBeDefined();

    const siguiente = aplicarTransicion(
      estado('p_linea_no_activa', {
        producto: 'prepago_porta',
        branch: 'portabilidad',
      }),
      transicion!,
    );

    expect(siguiente).toMatchObject({
      stepId: 'p_confirmo_plan',
      producto: 'prepago_nueva_esim',
      branch: 'linea_nueva',
    });
  });

  it('avanza desde el saludo cuando ya hay plan y DN', () => {
    expect(
      sugerirPaso(
        estado('p_saludo', {
          producto: 'prepago_porta',
          branch: 'portabilidad',
          captured: { planElegido: 'Prepago', dn: '5658465395' },
        }),
      ),
    ).toBe('p_linea_activa');
  });

  it('con producto y DN, pero sin NIP, manda validar la línea activa', () => {
    const enDatos = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      captured: { planElegido: 'Prepago', dn: '5614978701' },
    });

    expect(solicitudPortabilidadPendiente(enDatos)).toBe('p_linea_activa');
    expect(sugerirPaso(enDatos)).toBe('p_linea_activa');
  });

  it('no retrocede a la fase 1 si ya hay datos personales capturados', () => {
    const conCurp = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      captured: { dn: '5614978701', curp: 'GODE561231HDFRRT09' },
    });

    // En Porta Prepago, con CURP pasa a validar el equipo (eSIM primero).
    expect(sugerirPaso(conCurp)).toBe('s_valida_equipo');
  });

  it('el orden de la fase 1 es DN, línea activa y NIP', () => {
    const sinDn = estado('p_saludo', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
    });
    expect(solicitudPortabilidadPendiente(sinDn)).toBe('p_dn');

    const conDn = { ...sinDn, captured: { dn: '5614978701' } };
    expect(solicitudPortabilidadPendiente(conDn)).toBe('p_linea_activa');

    const enNip = { ...conDn, stepId: 'p_nip' };
    expect(solicitudPortabilidadPendiente(enNip)).toBe('p_nip');

    const noActiva = { ...conDn, stepId: 'p_linea_no_activa' };
    expect(solicitudPortabilidadPendiente(noActiva)).toBeNull();
  });

  it('al confirmar la línea activa queda marcada y no se pide de nuevo', () => {
    const activa = estado('p_linea_activa', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      captured: { dn: '5614978701' },
    });

    const siguiente = aplicarTransicion(activa, {
      id: 'activa',
      etiqueta: 'Línea activa',
      destino: 'p_nip',
    });

    expect(siguiente.captured.lineaActiva).toBe(true);
    expect(
      sugerirPaso({ ...siguiente, stepId: 's_datos_personales' }),
    ).toBeNull();
  });

  it('avanza a datos personales cuando ya hay NIP', () => {
    expect(
      sugerirPaso(
        estado('p_saludo', {
          producto: 'prepago_porta',
          branch: 'portabilidad',
          captured: { planElegido: 'Prepago', dn: '5658465395' },
        }),
        { hayNip: true },
      ),
    ).toBe('s_datos_personales');

    expect(
      sugerirPaso(
        estado('p_saludo', {
          producto: 'pospago',
          branch: 'portabilidad',
          captured: { planElegido: 'Plan PRO 30', dn: '5658465395' },
        }),
        { hayNip: true },
      ),
    ).toBe('s_datos_personales');
  });

  it('al confirmar el plan sugiere el siguiente paso según la rama', () => {
    expect(
      sugerirPaso(
        estado('p_confirmo_plan', {
          branch: 'portabilidad',
          captured: { planElegido: 'Plan PRO 30' },
        }),
      ),
    ).toBe('p_dn');

    expect(
      sugerirPaso(
        estado('p_confirmo_plan', {
          branch: 'linea_nueva',
          captured: { planElegido: 'Plan PRO 13' },
        }),
      ),
    ).toBe('s_datos_personales');
  });

  it('sugiere avanzar al validar el DN en p_dn', () => {
    const conDn = estado('p_dn', { captured: { dn: '5512345678' } });
    expect(sugerirPaso(conDn)).toBe('p_linea_activa');
    expect(sugerirPaso(estado('p_dn'))).toBeNull();
  });

  it('en el paso CAC no vuelve a sugerir el mismo paso', () => {
    const enCac = estado('n_cac_entrega', {
      producto: 'pospago',
      branch: 'portabilidad',
      modalidad: 'cac',
      captured: { curp: 'GODE561231HDFRRT09' },
    });
    expect(sugerirPaso(enCac)).toBeNull();
  });

  it('sugiere validar equipo cuando ya hay CURP', () => {
    const conCurp = estado('s_datos_personales', {
      captured: { curp: 'GODE561231HDFRRT09' },
    });
    expect(sugerirPaso(conCurp)).toBe('s_valida_equipo');

    expect(sugerirPaso(estado('s_datos_personales'))).toBeNull();
  });

  it('en Porta Prepago con CURP valida equipo, salvo que ya esté marcado CAC', () => {
    const conCurp = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      captured: { curp: 'GODE561231HDFRRT09' },
    });
    expect(sugerirPaso(conCurp)).toBe('s_valida_equipo');

    const conCurpCac = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      modalidad: 'cac',
      captured: { curp: 'GODE561231HDFRRT09' },
    });
    expect(sugerirPaso(conCurpCac)).toBe('n_cac_entrega');

    const sinCurp = estado('s_datos_personales', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      captured: { dn: '5614978701', lineaActiva: true },
    });
    expect(sugerirPaso(sinCurp)).toBeNull();
  });

  it('sugiere el paso correcto al recibir un NIP', () => {
    expect(sugerirPaso(estado('p_nip'), { hayNip: true })).toBe(
      's_datos_personales',
    );
    expect(sugerirPaso(estado('p_nip'), { hayNip: false })).toBeNull();
  });

  it('sugiere salir de un paso omitido', () => {
    expect(sugerirPaso(estado('p_linea_activa', { branch: 'linea_nueva' }))).toBe(
      's_datos_personales',
    );
  });

  it('con el equipo marcado como apto para eSIM pasa a facturación', () => {
    expect(
      sugerirPaso(
        estado('s_valida_equipo', {
          producto: 'pospago',
          modalidad: 'esim',
        }),
      ),
    ).toBe('c_facturacion');

    expect(
      sugerirPaso(
        estado('s_valida_equipo', {
          producto: 'pospago',
          modalidad: 'cac',
        }),
      ),
    ).toBe('n_cac_entrega');

    expect(sugerirPaso(estado('s_valida_equipo', { producto: 'pospago' }))).toBeNull();
  });

  it('con datos ya confirmados no vuelve a pedir la línea activa', () => {
    const completo = estado('p_linea_activa', {
      producto: 'pospago',
      branch: 'portabilidad',
      modalidad: 'esim',
      captured: {
        planElegido: 'Pro 16',
        dn: '5512345678',
        dnContacto: '5598765432',
        correo: 'david.rosas@gmail.com',
        curp: 'ROLD880101HDFRRT01',
        nombreTitular: 'DAVID ROSAS',
      },
    });

    expect(solicitudPortabilidadPendiente(completo)).toBeNull();
    expect(sugerirPaso(completo)).toBe('s_valida_equipo');
  });

  it('en Porta Prepago, con datos completos pasa a validar equipo sin pedir línea activa', () => {
    const completo = estado('p_linea_activa', {
      producto: 'prepago_porta',
      branch: 'portabilidad',
      captured: {
        dn: '5512345678',
        correo: 'david.rosas@gmail.com',
        curp: 'ROLD880101HDFRRT01',
      },
    });

    expect(solicitudPortabilidadPendiente(completo)).toBeNull();
    expect(sugerirPaso(completo)).toBe('s_valida_equipo');
  });

  it('con datos personales pero sin CURP sigue en el paso de datos', () => {
    const parcial = estado('p_linea_activa', {
      producto: 'pospago',
      branch: 'portabilidad',
      captured: { dn: '5512345678', correo: 'david.rosas@gmail.com' },
    });

    expect(solicitudPortabilidadPendiente(parcial)).toBeNull();
    expect(sugerirPaso(parcial)).toBe('s_datos_personales');
  });

  it('no pide NIP si ya hay datos de fases posteriores', () => {
    const enNip = estado('p_nip', {
      producto: 'pospago',
      branch: 'portabilidad',
      captured: { dn: '5512345678', curp: 'ROLD880101HDFRRT01' },
    });

    expect(solicitudPortabilidadPendiente(enNip)).toBeNull();
    expect(sugerirPaso(enNip)).toBe('s_valida_equipo');
  });

  it('calcula la tipificación del paso y el caso especial del DN', () => {
    expect(tipificacionSugerida(estado('p_confirmo_plan'))).toBe('Lead Calificado');
    expect(
      tipificacionSugerida(
        estado('p_confirmo_plan', { captured: { dn: '5512345678' } }),
      ),
    ).toBe('Prospecto confirmación de plan');
    expect(tipificacionSugerida(estado('c_registro'))).toBe('Venta');
    expect(
      tipificacionSugerida(estado('c_facturacion', { producto: 'prepago_porta' })),
    ).toBe('Venta');
    expect(tipificacionSugerida(estado('p_saludo'))).toBeNull();
  });

  it('filtra las transiciones según el producto', () => {
    expect(transicionesDe('s_datos_personales', 'pospago').map((t) => t.destino)).toEqual([
      's_valida_equipo',
    ]);
    expect(
      transicionesDe('s_datos_personales', 'prepago_porta').map((t) => t.destino),
    ).toEqual(['s_valida_equipo']);
    expect(transicionesDe('s_valida_equipo', 'pospago').map((t) => t.destino)).toEqual([
      'c_facturacion',
      'n_cac_entrega',
    ]);
  });

  it('el cierre está dentro de facturación y pasa a Venta', () => {
    const cierre = transicionesDe('c_facturacion').find((t) => t.id === 'cierre');
    expect(cierre).toBeDefined();

    expect(aplicarTransicion(estado('c_facturacion'), cierre!).stepId).toBe(
      'c_registro',
    );
  });

  it('los pasos terminales no tienen transiciones', () => {
    expect(transicionesDe('c_registro')).toEqual([]);
    expect(transicionesDe('n_cac_no_acepta')).toEqual([]);
  });

  it('ya no existe la rama de envío a domicilio', () => {
    expect(transicionesDe('n_cac_entrega').map((t) => t.destino)).toEqual([
      'c_facturacion',
      'n_cac_no_acepta',
    ]);
    expect(PASOS.some((paso) => paso.id === 'n_ofrece_domicilio')).toBe(false);
  });

  it('ignora un paso inexistente en el override manual', () => {
    expect(cambiarPaso(estado('p_saludo'), 'no-existe').stepId).toBe('p_saludo');
  });
});
