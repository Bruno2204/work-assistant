import {
  MENSAJE_ESIM_EID,
  MENSAJE_EXTRANJERO,
  MENSAJE_MENOR_EDAD,
  MENSAJE_PASAPORTE,
  MENSAJE_TITULAR_ALTERNO,
  MENSAJE_TITULAR_DISTINTO,
  MENSAJE_VOLVER_MOVISTAR,
} from './flujo';

/**
 * Reglas de negocio editables (se guardan en chrome.storage.local).
 * Entran al prompt de la IA y alimentan los avisos del panel.
 */
export type TipoRegla =
  | 'nacionalidad_extranjera'
  | 'menor_edad'
  | 'titular_distinto'
  | 'sin_identificacion'
  | 'titular_alterno'
  | 'manual';

export type ReglaFlujo = {
  id: string;
  titulo: string;
  /** Condición en lenguaje natural; la lee la IA. */
  cuando: string;
  tipo: TipoRegla;
  /** Mensaje literal que se inserta con el botón. */
  mensaje: string;
  activa: boolean;
  notasInternas?: string;
  actualizadoEn: string;
};

export const TIPOS_REGLA: { id: TipoRegla; nombre: string }[] = [
  { id: 'nacionalidad_extranjera', nombre: 'Nacionalidad extranjera' },
  { id: 'menor_edad', nombre: 'Menor de edad' },
  { id: 'titular_distinto', nombre: 'Titular distinto / tutor' },
  { id: 'sin_identificacion', nombre: 'Sin INE ni pasaporte' },
  { id: 'titular_alterno', nombre: 'Ofrecer titular alterno (solo CAC)' },
  { id: 'manual', nombre: 'Otra regla (solo IA)' },
];

export function crearReglasIniciales(
  ahora: string = new Date().toISOString(),
): ReglaFlujo[] {
  return [
    {
      id: 'extranjeros-documentos',
      titulo: 'Extranjeros: Tarjeta de Residencia',
      cuando:
        'Cuando la nacionalidad del bloque de CURP no es mexicana. Preguntar si cuenta con Tarjeta de Residencia Permanente. Si no, ofrecer titular alterno (solo CAC).',
      tipo: 'nacionalidad_extranjera',
      mensaje: MENSAJE_EXTRANJERO,
      activa: true,
      notasInternas:
        'Con residencia se continúa. Para eSIM además necesita pasaporte; si solo tiene residencia, solo CAC.',
      actualizadoEn: ahora,
    },
    {
      id: 'menor-edad-tutor',
      titulo: 'Menor de edad: continuar con tutor',
      cuando:
        'Cuando la fecha de nacimiento del bloque de CURP indica menos de 18 años. Ofrecer continuar a nombre de un adulto o tutor presente y de acuerdo.',
      tipo: 'menor_edad',
      mensaje: MENSAJE_MENOR_EDAD,
      activa: true,
      notasInternas:
        'El tutor (padre, madre o tutor) debe recoger la SIM con INE vigente y estar de acuerdo con usar sus datos. Solo CAC.',
      actualizadoEn: ahora,
    },
    {
      id: 'titular-distinto',
      titulo: 'Titular distinto: frase obligatoria',
      cuando:
        'Cuando la línea quede a nombre de otra persona (tutor o tercero). Siempre incluir que debe estar presente y de acuerdo con que se utilicen sus datos.',
      tipo: 'titular_distinto',
      mensaje: MENSAJE_TITULAR_DISTINTO,
      activa: true,
      notasInternas:
        'No omitir la frase de presencia y consentimiento, aunque el cliente ya la haya aceptado. Solo CAC.',
      actualizadoEn: ahora,
    },
    {
      id: 'sin-ine-pasaporte',
      titulo: 'Pasaporte original y vigente',
      cuando:
        'Cuando el cliente es mexicano sin INE o extranjero que quiere eSIM. Preguntar si cuenta con pasaporte original y vigente.',
      tipo: 'sin_identificacion',
      mensaje: MENSAJE_PASAPORTE,
      activa: true,
      notasInternas:
        'Mexicano sin INE ni pasaporte: titular alterno (solo CAC). Extranjero sin pasaporte: puede continuar solo con CAC si tiene residencia.',
      actualizadoEn: ahora,
    },
    {
      id: 'titular-alterno',
      titulo: 'Ofrecer titular alterno (solo CAC)',
      cuando:
        'Cuando no hay INE ni pasaporte, o el extranjero no tiene Tarjeta de Residencia Permanente. Ofrecer a nombre de un familiar o amigo.',
      tipo: 'titular_alterno',
      mensaje: MENSAJE_TITULAR_ALTERNO,
      activa: true,
      notasInternas:
        'El titular alterno debe estar de acuerdo con que se usen sus datos y recoger la SIM con INE o pasaporte original y vigente. Solo CAC.',
      actualizadoEn: ahora,
    },
    {
      id: 'volver-movistar-30-dias',
      titulo: 'Volver a Movistar: esperar 30 días',
      cuando:
        'Cuando el cliente dice que era Movistar pero se cambió a otra compañía. Preguntar hace cuánto tiempo realizó el cambio. Si fue hace menos de 30 días, debe esperar a cumplir 30 días para volver a cambiarse.',
      tipo: 'manual',
      mensaje: MENSAJE_VOLVER_MOVISTAR,
      activa: true,
      notasInternas:
        'El plazo se cuenta desde el cambio de compañía. Si ya pasaron 30 días o más, puede continuar con el proceso normal.',
      actualizadoEn: ahora,
    },
    {
      id: 'esim-eid',
      titulo: 'eSIM: verificar código EID',
      cuando:
        'Cuando el cliente envía la captura de *#06# o el IMEI, o cuando el agente pide verificar el EID. El IMEI solo NO confirma compatibilidad: la captura debe mostrar el código EID. Si no se ve, pedir que deslice el cuadro hacia abajo y busque el código EID. No declarar el equipo incompatible hasta confirmar que no hay EID.',
      tipo: 'manual',
      mensaje: MENSAJE_ESIM_EID,
      activa: true,
      notasInternas:
        'El agente verifica la captura manualmente. Si el cliente dice que ya tenía eSIM Movistar, igual hay que pedir el EID.',
      actualizadoEn: ahora,
    },
  ];
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esTipoRegla(valor: unknown): valor is TipoRegla {
  return TIPOS_REGLA.some((tipo) => tipo.id === valor);
}

export function esRegla(valor: unknown): valor is ReglaFlujo {
  if (!esObjeto(valor)) return false;
  return (
    typeof valor.id === 'string' &&
    typeof valor.titulo === 'string' &&
    typeof valor.cuando === 'string' &&
    esTipoRegla(valor.tipo) &&
    typeof valor.mensaje === 'string' &&
    typeof valor.activa === 'boolean' &&
    typeof valor.actualizadoEn === 'string' &&
    (valor.notasInternas === undefined || typeof valor.notasInternas === 'string')
  );
}

export type ResultadoReglas = {
  reglas: ReglaFlujo[];
  errores: string[];
  advertencias: string[];
};

/** Importador tolerante: acepta un arreglo o `{ reglas: [...] }`. */
export function parsearReglas(
  contenido: string,
  ahora: string = new Date().toISOString(),
): ResultadoReglas {
  const errores: string[] = [];
  const advertencias: string[] = [];

  let crudo: unknown;
  try {
    crudo = JSON.parse(contenido);
  } catch {
    return { reglas: [], errores: ['El archivo no es JSON válido.'], advertencias };
  }

  const lista = Array.isArray(crudo)
    ? crudo
    : esObjeto(crudo) && Array.isArray(crudo.reglas)
      ? crudo.reglas
      : null;

  if (!lista) {
    return {
      reglas: [],
      errores: ['Se esperaba un arreglo de reglas o un objeto con "reglas".'],
      advertencias,
    };
  }

  const porId = new Map<string, ReglaFlujo>();

  lista.forEach((item, indice) => {
    if (!esObjeto(item)) {
      errores.push(`La regla ${indice + 1} no es un objeto.`);
      return;
    }

    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id) {
      errores.push(`La regla ${indice + 1} no tiene "id".`);
      return;
    }

    const tipo = esTipoRegla(item.tipo) ? item.tipo : 'manual';
    if (!esTipoRegla(item.tipo)) {
      advertencias.push(`La regla "${id}" traía un tipo inválido; se usó "manual".`);
    }

    porId.set(id, {
      id,
      titulo: typeof item.titulo === 'string' ? item.titulo : id,
      cuando: typeof item.cuando === 'string' ? item.cuando : '',
      tipo,
      mensaje: typeof item.mensaje === 'string' ? item.mensaje : '',
      activa: typeof item.activa === 'boolean' ? item.activa : true,
      ...(typeof item.notasInternas === 'string'
        ? { notasInternas: item.notasInternas }
        : {}),
      actualizadoEn:
        typeof item.actualizadoEn === 'string' ? item.actualizadoEn : ahora,
    });
  });

  return { reglas: [...porId.values()], errores, advertencias };
}

export function exportarReglasJSON(
  reglas: ReglaFlujo[],
  ahora: string = new Date().toISOString(),
): string {
  return JSON.stringify(
    { version: 1, exportadoEn: ahora, reglas },
    null,
    2,
  );
}

/** Solo reglas activas, en el formato que lee el prompt. */
export function reglasParaPrompt(reglas: ReglaFlujo[]): string {
  const activas = reglas.filter((regla) => regla.activa);
  if (activas.length === 0) return 'Sin reglas de negocio cargadas.';

  return activas
    .map((regla) =>
      [
        `### ${regla.titulo} (id: ${regla.id}, tipo: ${regla.tipo})`,
        `Cuándo aplica: ${regla.cuando}`,
        `Mensaje canónico:`,
        regla.mensaje,
      ].join('\n'),
    )
    .join('\n\n');
}
