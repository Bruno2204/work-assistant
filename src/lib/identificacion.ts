/** Documentos del titular y qué modalidad permiten. */

export const ETIQUETAS_IDENTIFICACION = {
  ine: 'INE',
  pasaporte: 'Pasaporte',
  residencia: 'Tarjeta de Residencia Permanente (sin pasaporte)',
  residencia_pasaporte: 'Tarjeta de Residencia + Pasaporte',
  ninguna: 'Ninguna',
} as const;

export type Identificacion = keyof typeof ETIQUETAS_IDENTIFICACION;

export function esIdentificacion(valor: unknown): valor is Identificacion {
  return typeof valor === 'string' && valor in ETIQUETAS_IDENTIFICACION;
}

/**
 * eSIM: INE, pasaporte o residencia + pasaporte.
 * Solo residencia (sin pasaporte) y "ninguna" quedan para CAC.
 */
export function permiteEsim(identificacion: Identificacion | undefined | null): boolean {
  return (
    identificacion === 'ine' ||
    identificacion === 'pasaporte' ||
    identificacion === 'residencia_pasaporte'
  );
}

/** Residencia sin pasaporte o sin documentos: solo SIM física. */
export function obligaCac(identificacion: Identificacion | undefined | null): boolean {
  return identificacion === 'residencia' || identificacion === 'ninguna';
}
