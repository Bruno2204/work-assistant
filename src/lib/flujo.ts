import type { Tipificacion } from './tipificaciones';

/**
 * Flujo de venta (SPEC §5). En M3 solo se usa para el prompt y para mostrar el
 * nombre del paso sugerido; la máquina de estados completa llega en M5.
 */
export type PasoFlujo = {
  id: string;
  titulo: string;
  descripcion: string;
  tipificacion: Tipificacion | null;
};

export const PASO_INICIAL = 'p_saludo';

export const GRUPOS_FLUJO: { titulo: string; pasos: PasoFlujo[] }[] = [
  {
    titulo:
      'Fase 1 — Plan y portabilidad (si es línea nueva, se omiten p_dn, p_linea_activa y p_nip)',
    pasos: [
      {
        id: 'p_saludo',
        titulo: 'Saludo al cliente',
        descripcion: 'Saludar y entender qué busca.',
        tipificacion: null,
      },
      {
        id: 'p_confirmo_plan',
        titulo: 'Confirmo plan',
        descripcion: 'Presentar o confirmar el plan elegido.',
        tipificacion: 'Lead Calificado',
      },
      {
        id: 'p_dn',
        titulo: 'Solicito DN a portar',
        descripcion: 'Pedir el número a portar. Omitir en línea nueva.',
        tipificacion: 'Lead Calificado',
      },
      {
        id: 'p_linea_activa',
        titulo: 'Confirmo si la línea está activa',
        descripcion: 'Verificar que la línea esté activa. Omitir en línea nueva.',
        tipificacion: 'Prospecto – validación línea activa',
      },
      {
        id: 'p_nip',
        titulo: 'Solicito NIP',
        descripcion: 'Pedir el NIP de portabilidad. Omitir en línea nueva.',
        tipificacion: 'Prospecto – NIP',
      },
    ],
  },
  {
    titulo: 'Fase 2 — Datos, equipo y cierre',
    pasos: [
      {
        id: 's_saludo',
        titulo: 'Saludo al cliente (fase 2)',
        descripcion: 'Si el cliente llega sin pasar por la fase 1.',
        tipificacion: null,
      },
      {
        id: 's_datos_personales',
        titulo: 'Solicitar CURP, datos personales y correo',
        descripcion: 'Pedir CURP, correo y demás datos.',
        tipificacion: 'Prospecto – datos personales',
      },
      {
        id: 's_valida_equipo',
        titulo: 'Validar equipo compatible',
        descripcion: 'Verificar compatibilidad con eSIM.',
        tipificacion: 'Prospecto – Validación eSIM',
      },
    ],
  },
  {
    titulo: 'Rama compatible con eSIM',
    pasos: [
      {
        id: 'c_esim_mx',
        titulo: 'Debe estar en México para activar la eSIM',
        descripcion: 'Indicar que debe estar en México para activar la eSIM.',
        tipificacion: null,
      },
      {
        id: 'c_facturacion',
        titulo: 'Solicitar datos de facturación',
        descripcion: 'Pedir los datos de facturación.',
        tipificacion: 'Prospecto – datos facturación',
      },
      {
        id: 'c_titular_plan',
        titulo: 'A nombre de quién queda la línea y con qué plan',
        descripcion: 'Indicar a nombre de quién quedará la línea y con qué plan.',
        tipificacion: null,
      },
      {
        id: 'c_registro',
        titulo: 'Registro y orden en proceso',
        descripcion: 'Mensaje de registro + mensaje de "orden en proceso".',
        tipificacion: 'Venta',
      },
    ],
  },
  {
    titulo: 'Rama no compatible con eSIM',
    pasos: [
      {
        id: 'n_ofrece_cac',
        titulo: 'Ofrecer CAC y pedir código postal',
        descripcion: 'Ofrecer CAC y solicitar código postal.',
        tipificacion: null,
      },
      {
        id: 'n_cac_acepta',
        titulo: 'Compartir CACs y FVC más próxima',
        descripcion: 'Si acepta: compartir CACs disponibles e indicar la FVC más próxima.',
        tipificacion: 'Prospecto – CAC',
      },
      {
        id: 'n_cac_no_acepta',
        titulo: 'No acepta CAC',
        descripcion: 'Si no acepta el CAC.',
        tipificacion: 'Prospecto caído equipo no apto',
      },
      {
        id: 'n_pide_domicilio',
        titulo: 'Validar envío a domicilio',
        descripcion: 'Si no acepta CAC o pide domicilio: validar envío a domicilio.',
        tipificacion: null,
      },
      {
        id: 'n_ofrece_domicilio',
        titulo: 'Ofrecer entrega a domicilio',
        descripcion: 'Con cobertura: ofrecer entrega a domicilio.',
        tipificacion: 'Prospecto domicilio',
      },
      {
        id: 'n_sin_cobertura',
        titulo: 'Sin cobertura',
        descripcion: 'Sin cobertura: indicar que no podemos continuar.',
        tipificacion: 'Prospecto caído domicilio sin cobertura',
      },
    ],
  },
];

export const PASOS: PasoFlujo[] = GRUPOS_FLUJO.flatMap((grupo) => grupo.pasos);

export function pasoPorId(id: string): PasoFlujo | undefined {
  return PASOS.find((paso) => paso.id === id);
}

/** "p_confirmo_plan" → "Confirmo plan (p_confirmo_plan)". */
export function nombrePaso(id: string): string {
  const paso = pasoPorId(id);
  return paso ? `${paso.titulo} (${paso.id})` : id;
}

/** Solo el título, para la UI. */
export function tituloPaso(id: string): string {
  return pasoPorId(id)?.titulo ?? id;
}

/** Texto del flujo para el prompt. */
export const FLUJO_TEXTO = GRUPOS_FLUJO.map((grupo) => {
  const pasos = grupo.pasos
    .map((paso) => {
      const tipificacion = paso.tipificacion ? ` [tipificación: ${paso.tipificacion}]` : '';
      return `- ${paso.id} — ${paso.titulo}: ${paso.descripcion}${tipificacion}`;
    })
    .join('\n');
  return `${grupo.titulo}\n${pasos}`;
}).join('\n\n');
