/** Tipos y normalización puros de Ajustes (sin acceso a `chrome.storage`). */

export type ProveedorLLM = 'opencode-go' | 'anthropic';

export type Ajustes = {
  proveedor: ProveedorLLM;
  opencodeApiKey: string;
  opencodeModelo: string;
  anthropicApiKey: string;
  anthropicModelo: string;
  /** Pide esfuerzo de razonamiento bajo (más rápido). */
  reducirRazonamiento: boolean;
  /** Presionar "Buscar" automáticamente al consultar un CURP en gob.mx. */
  presionarBuscar: boolean;
  /** Guardar CURP, correo, DN y CP en la ficha persistente (SPEC §4.5). */
  guardarDatosSensibles: boolean;
  /** Días sin actividad para borrar una ficha; 0 = nunca. */
  diasRetencion: number;
  /** Desactivado por defecto (SPEC §10). NIP y códigos nunca se envían igual. */
  enviarDatosPersonales: boolean;
};

export const MODELO_OPENCODE_POR_DEFECTO = 'deepseek-v4.1-flash';
export const MODELO_ANTHROPIC_POR_DEFECTO = 'claude-sonnet-5-5';

export const AJUSTES_POR_DEFECTO: Ajustes = {
  proveedor: 'opencode-go',
  opencodeApiKey: '',
  opencodeModelo: MODELO_OPENCODE_POR_DEFECTO,
  anthropicApiKey: '',
  anthropicModelo: MODELO_ANTHROPIC_POR_DEFECTO,
  reducirRazonamiento: true,
  presionarBuscar: true,
  guardarDatosSensibles: false,
  diasRetencion: 30,
  enviarDatosPersonales: false,
};

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

export function normalizarAjustes(crudo: unknown): Ajustes {
  if (!esObjeto(crudo)) return { ...AJUSTES_POR_DEFECTO };

  // Migración desde la versión M3, que solo tenía Anthropic en `apiKey`/`modelo`.
  const anthropicApiKey = texto(crudo.anthropicApiKey) || texto(crudo.apiKey);
  const anthropicModelo =
    texto(crudo.anthropicModelo) || texto(crudo.modelo) || MODELO_ANTHROPIC_POR_DEFECTO;

  return {
    proveedor: crudo.proveedor === 'anthropic' ? 'anthropic' : 'opencode-go',
    opencodeApiKey: texto(crudo.opencodeApiKey),
    opencodeModelo: texto(crudo.opencodeModelo) || MODELO_OPENCODE_POR_DEFECTO,
    anthropicApiKey,
    anthropicModelo,
    reducirRazonamiento: crudo.reducirRazonamiento !== false,
    presionarBuscar: crudo.presionarBuscar !== false,
    guardarDatosSensibles: crudo.guardarDatosSensibles === true,
    diasRetencion:
      typeof crudo.diasRetencion === 'number' &&
      Number.isFinite(crudo.diasRetencion) &&
      crudo.diasRetencion >= 0
        ? Math.floor(crudo.diasRetencion)
        : 30,
    enviarDatosPersonales: crudo.enviarDatosPersonales === true,
  };
}
