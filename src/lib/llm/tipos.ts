/** Abstracción del proveedor de LLM (SPEC §3). */

export type PeticionLLM = {
  /** Parte estática y cacheable: reglas, flujo, planes y FAQ. */
  sistema: string;
  /** Contexto de esta llamada: datos, ficha y conversación reciente. */
  mensajeUsuario: string;
  /** Límite de tokens de salida; cada proveedor usa un valor por defecto. */
  maxTokens?: number;
};

/** Recibe el texto acumulado a medida que llega. */
export type AlTrozo = (textoAcumulado: string) => void;

export interface LLMProvider {
  readonly nombre: string;
  /** Devuelve el texto crudo del modelo. */
  generar(peticion: PeticionLLM): Promise<string>;
  /** Igual que `generar`, pero avisando los avances. Opcional por proveedor. */
  generarConStreaming?(peticion: PeticionLLM, alTrozo: AlTrozo): Promise<string>;
}
