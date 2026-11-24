import type { Ajustes } from '../ajustes';
import { crearProveedorAnthropic } from './anthropic';
import { crearProveedorOpenCodeGo } from './opencodeGo';
import type { LLMProvider } from './tipos';

export type ProveedorCreado =
  | { ok: true; proveedor: LLMProvider }
  | { ok: false; motivo: string };

/** Elige el proveedor configurado en Ajustes. */
export function crearProveedorDesdeAjustes(ajustes: Ajustes, sesion: string): ProveedorCreado {
  if (ajustes.proveedor === 'anthropic') {
    if (!ajustes.anthropicApiKey) {
      return {
        ok: false,
        motivo: 'Falta la clave de API de Anthropic. Cargala en Ajustes.',
      };
    }

    return {
      ok: true,
      proveedor: crearProveedorAnthropic({
        apiKey: ajustes.anthropicApiKey,
        modelo: ajustes.anthropicModelo,
      }),
    };
  }

  if (!ajustes.opencodeApiKey) {
    return {
      ok: false,
      motivo: 'Falta la clave de OpenCode Go. Cargala en Ajustes.',
    };
  }

  return {
    ok: true,
    proveedor: crearProveedorOpenCodeGo({
      apiKey: ajustes.opencodeApiKey,
      modelo: ajustes.opencodeModelo,
      sesion,
      esfuerzoBajo: ajustes.reducirRazonamiento,
    }),
  };
}
