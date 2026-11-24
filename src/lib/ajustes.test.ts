import { describe, expect, it } from 'vitest';
import {
  AJUSTES_POR_DEFECTO,
  MODELO_ANTHROPIC_POR_DEFECTO,
  MODELO_OPENCODE_POR_DEFECTO,
  normalizarAjustes,
} from './ajustesBase';

describe('normalizarAjustes', () => {
  it('usa OpenCode Go por defecto', () => {
    expect(normalizarAjustes(undefined)).toEqual(AJUSTES_POR_DEFECTO);
    expect(normalizarAjustes(null).proveedor).toBe('opencode-go');
    expect(normalizarAjustes(null).opencodeModelo).toBe(MODELO_OPENCODE_POR_DEFECTO);
    expect(normalizarAjustes(null).reducirRazonamiento).toBe(true);
  });

  it('permite desactivar la reducción de razonamiento', () => {
    expect(normalizarAjustes({ reducirRazonamiento: false }).reducirRazonamiento).toBe(false);
  });

  it('presiona Buscar por defecto y respeta el cambio', () => {
    expect(normalizarAjustes(null).presionarBuscar).toBe(true);
    expect(normalizarAjustes({ presionarBuscar: false }).presionarBuscar).toBe(false);
  });

  it('por defecto no guarda datos sensibles y retiene 30 días', () => {
    expect(normalizarAjustes(null).guardarDatosSensibles).toBe(false);
    expect(normalizarAjustes(null).diasRetencion).toBe(30);
    expect(normalizarAjustes({ diasRetencion: -3 }).diasRetencion).toBe(30);
    expect(normalizarAjustes({ diasRetencion: 0 }).diasRetencion).toBe(0);
    expect(normalizarAjustes({ diasRetencion: 12.9 }).diasRetencion).toBe(12);
    expect(normalizarAjustes({ guardarDatosSensibles: true }).guardarDatosSensibles).toBe(true);
  });

  it('migra la clave y el modelo de Anthropic de la versión anterior', () => {
    const ajustes = normalizarAjustes({
      apiKey: '  sk-ant-vieja  ',
      modelo: 'claude-sonnet-4-5',
      enviarDatosPersonales: true,
    });

    expect(ajustes.proveedor).toBe('opencode-go');
    expect(ajustes.anthropicApiKey).toBe('sk-ant-vieja');
    expect(ajustes.anthropicModelo).toBe('claude-sonnet-4-5');
    expect(ajustes.enviarDatosPersonales).toBe(true);
  });

  it('respeta Anthropic como proveedor y limpia espacios', () => {
    const ajustes = normalizarAjustes({
      proveedor: 'anthropic',
      anthropicApiKey: '  sk-ant-123  ',
      anthropicModelo: '  claude-haiku-5-5  ',
    });

    expect(ajustes.proveedor).toBe('anthropic');
    expect(ajustes.anthropicApiKey).toBe('sk-ant-123');
    expect(ajustes.anthropicModelo).toBe('claude-haiku-5-5');
  });

  it('completa el modelo de OpenCode si viene vacío', () => {
    const ajustes = normalizarAjustes({
      proveedor: 'opencode-go',
      opencodeApiKey: '  oc_sk_123  ',
      opencodeModelo: '   ',
    });

    expect(ajustes.opencodeApiKey).toBe('oc_sk_123');
    expect(ajustes.opencodeModelo).toBe(MODELO_OPENCODE_POR_DEFECTO);
    expect(ajustes.anthropicModelo).toBe(MODELO_ANTHROPIC_POR_DEFECTO);
  });

  it('ignora tipos inválidos', () => {
    const ajustes = normalizarAjustes({
      proveedor: 'otro',
      opencodeApiKey: 123,
      enviarDatosPersonales: 'sí',
    });

    expect(ajustes.proveedor).toBe('opencode-go');
    expect(ajustes.opencodeApiKey).toBe('');
    expect(ajustes.enviarDatosPersonales).toBe(false);
  });
});
