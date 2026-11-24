import { describe, expect, it } from 'vitest';
import { crearEstadoChat, type ChatState } from './chat';
import {
  aplicarTransicion,
  cambiarPaso,
  cambiarRama,
  esPasoOmitido,
  sugerirPaso,
  tipificacionSugerida,
  transicionesDe,
} from './maquinaEstados';

function estado(pasoId: string, extra: Partial<ChatState> = {}): ChatState {
  return { ...crearEstadoChat('585600441'), stepId: pasoId, ...extra };
}

describe('máquina de estados (SPEC §5)', () => {
  it('arranca en el saludo', () => {
    expect(crearEstadoChat('1')).toMatchObject({ stepId: 'p_saludo', branch: null });
  });

  it('la transición de portabilidad fija la rama y avanza al DN', () => {
    const portabilidad = transicionesDe('p_confirmo_plan').find((t) => t.id === 'portabilidad');
    expect(portabilidad).toBeDefined();

    const siguiente = aplicarTransicion(estado('p_confirmo_plan'), portabilidad!);
    expect(siguiente).toMatchObject({ stepId: 'p_dn', branch: 'portabilidad' });
  });

  it('línea nueva salta a datos personales', () => {
    const lineaNueva = transicionesDe('p_confirmo_plan').find((t) => t.id === 'linea-nueva');
    const siguiente = aplicarTransicion(estado('p_confirmo_plan'), lineaNueva!);

    expect(siguiente).toMatchObject({
      stepId: 's_datos_personales',
      branch: 'linea_nueva',
    });
  });

  it('cambiar a línea nueva desde fase 1 salta a datos personales', () => {
    expect(cambiarRama(estado('p_dn', { branch: 'portabilidad' }), 'linea_nueva')).toMatchObject(
      { stepId: 's_datos_personales', branch: 'linea_nueva' },
    );
    expect(cambiarRama(estado('c_facturacion'), 'linea_nueva')).toMatchObject({
      stepId: 'c_facturacion',
      branch: 'linea_nueva',
    });
  });

  it('marca los pasos omitidos por línea nueva', () => {
    expect(esPasoOmitido('p_dn', 'linea_nueva')).toBe(true);
    expect(esPasoOmitido('p_dn', 'portabilidad')).toBe(false);
    expect(esPasoOmitido('s_datos_personales', 'linea_nueva')).toBe(false);
  });

  it('sugiere avanzar al validar el DN en p_dn', () => {
    const conDn = estado('p_dn', { captured: { dn: '5512345678' } });
    expect(sugerirPaso(conDn)).toBe('p_linea_activa');
    expect(sugerirPaso(estado('p_dn'))).toBeNull();
  });

  it('sugiere avanzar con el CP en n_ofrece_cac', () => {
    const conCp = estado('n_ofrece_cac', { captured: { cp: '06700' } });
    expect(sugerirPaso(conCp)).toBe('n_cac_acepta');
  });

  it('sugiere validar equipo cuando ya hay CURP', () => {
    const conCurp = estado('s_datos_personales', { captured: { curp: 'GODE561231HDFRRT09' } });
    expect(sugerirPaso(conCurp)).toBe('s_valida_equipo');
    expect(sugerirPaso(estado('s_datos_personales'))).toBeNull();
  });

  it('sugiere pasar a datos personales cuando llegó un NIP en p_nip', () => {
    expect(sugerirPaso(estado('p_nip'), { hayNip: true })).toBe('s_datos_personales');
    expect(sugerirPaso(estado('p_nip'), { hayNip: false })).toBeNull();
  });

  it('sugiere salir de un paso omitido', () => {
    expect(sugerirPaso(estado('p_linea_activa', { branch: 'linea_nueva' }))).toBe(
      's_datos_personales',
    );
  });

  it('calcula la tipificación del paso y el caso especial del DN', () => {
    expect(tipificacionSugerida(estado('p_confirmo_plan'))).toBe('Lead Calificado');
    expect(
      tipificacionSugerida(estado('p_confirmo_plan', { captured: { dn: '5512345678' } })),
    ).toBe('Prospecto confirmación de plan');
    expect(tipificacionSugerida(estado('c_registro'))).toBe('Venta');
    expect(tipificacionSugerida(estado('p_saludo'))).toBeNull();
  });

  it('los pasos terminales no tienen transiciones', () => {
    expect(transicionesDe('c_registro')).toEqual([]);
    expect(transicionesDe('n_cac_no_acepta')).toEqual([]);
    expect(transicionesDe('n_sin_cobertura')).toEqual([]);
  });

  it('ignora un paso inexistente en el override manual', () => {
    expect(cambiarPaso(estado('p_saludo'), 'no-existe').stepId).toBe('p_saludo');
  });
});
