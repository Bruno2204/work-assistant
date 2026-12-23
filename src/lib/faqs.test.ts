import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { almacen, get, set } = vi.hoisted(() => {
  const almacen = new Map<string, unknown>();
  const get = vi.fn(async (claves: string | string[]) => {
    const lista = Array.isArray(claves) ? claves : [claves];
    return Object.fromEntries(
      lista.filter((clave) => almacen.has(clave)).map((clave) => [clave, almacen.get(clave)]),
    );
  });
  const set = vi.fn(async (valores: Record<string, unknown>) => {
    for (const [clave, valor] of Object.entries(valores)) almacen.set(clave, valor);
  });
  return { almacen, get, set };
});

vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get, set } } },
}));

import {
  agregarFaqsNuevas,
  cargarFaqs,
  faqUtilizable,
  faqsParaPrompt,
  fusionarFaqs,
  parsearFaqs,
} from './faqs';
import type { FaqItem } from './types';

const EJEMPLO = {
  version: 1,
  respuestas: [
    {
      id: 'p1',
      trigger: 'p1',
      categoria: 'sim_fisica_cac',
      paso_flujo: 'n_cac_entrega',
      cuando_usar: 'Cliente pregunta si el retiro de la SIM tiene costo',
      tipo: 'mensaje',
      texto: 'El retiro de la SIM es totalmente gratis.',
      estado: 'activo',
    },
    {
      id: 'a9',
      categoria: 'sim_fisica_cac',
      paso_flujo: 'n_cac_entrega',
      cuando_usar: 'Indicar la fecha asignada',
      tipo: 'mensaje',
      texto: 'asignare el retiro de su SIM para el dia /10/2026',
      estado: 'activo',
      revisar: 'Confirmar fecha',
    },
  ],
};

describe('parsearFaqs', () => {
  it('lee respuestas_guardadas.json y mapea el contexto', () => {
    const resultado = parsearFaqs(JSON.stringify(EJEMPLO));

    expect(resultado.errores).toEqual([]);
    expect(resultado.faqs).toHaveLength(2);

    const [primera, segunda] = resultado.faqs;
    expect(primera).toMatchObject({
      id: 'p1',
      categoria: 'sim_fisica_cac',
      pasoFlujo: 'n_cac_entrega',
      cuandoUsar: 'Cliente pregunta si el retiro de la SIM tiene costo',
      tipo: 'mensaje',
      estado: 'activo',
      revisado: true,
    });
    expect(primera!.preguntas).toEqual([
      'Cliente pregunta si el retiro de la SIM tiene costo',
    ]);
    expect(segunda).toMatchObject({ id: 'a9', revisado: false, revisar: 'Confirmar fecha' });
  });

  it('acepta un arreglo genérico de FAQ', () => {
    const resultado = parsearFaqs(
      JSON.stringify([{ id: 'x', preguntas: ['¿Cuánto tarda?'], respuesta: 'Dos días.' }]),
    );

    expect(resultado.faqs[0]).toMatchObject({
      id: 'x',
      preguntas: ['¿Cuánto tarda?'],
      respuesta: 'Dos días.',
      estado: 'activo',
    });
  });

  it('importa shortcuts.json crudo sin planes ni plantillas de registro', () => {
    const resultado = parsearFaqs(
      JSON.stringify({
        '/*13': 'Plan PRO 13',
        '/11': 'Plan PRO 11',
        ccps: 'POSPAGO CAC\nPLAN: \nDN A PORTAR: ',
        s1: 'Hola, soy Bruno.',
        cc0: 'Compartime tu código postal.',
      }),
    );

    expect(resultado.faqs.map((faq) => faq.id)).toEqual(['s1', 'cc0']);
    expect(resultado.advertencias.join(' ')).toContain('no trae contexto');
    expect(resultado.advertencias.join(' ')).toContain('Se omitieron 3');
  });

  it('rechaza JSON inválido y avisa duplicados', () => {
    expect(parsearFaqs('{no}').errores).toEqual(['El archivo no es JSON válido.']);

    const duplicado = parsearFaqs(
      JSON.stringify({
        respuestas: [
          { id: 'dup', texto: 'Primera' },
          { id: 'dup', texto: 'Segunda' },
        ],
      }),
    );

    expect(duplicado.faqs).toHaveLength(1);
    expect(duplicado.faqs[0]!.respuesta).toBe('Segunda');
    expect(duplicado.advertencias.join(' ')).toContain('repetido');
  });

  it('lee el archivo real del proyecto (261 respuestas)', () => {
    const contenido = readFileSync('json/respuestas_guardadas.json', 'utf8');
    const resultado = parsearFaqs(contenido);

    expect(resultado.errores).toEqual([]);
    expect(resultado.faqs).toHaveLength(261);

    const costoSim = resultado.faqs.find((faq) => faq.id === 'p1');
    expect(costoSim?.respuesta).toContain('El retiro de la SIM es totalmente gratis');

    const requisitos = resultado.faqs.find((faq) => faq.id === 'fq1');
    expect(requisitos?.respuesta).toContain('mayor de edad');

    const recargaCuando = resultado.faqs.find((faq) => faq.id === 'prp1');
    expect(recargaCuando?.respuesta).toContain('al momento de recoger tu SIM');

    const recargaMinima = resultado.faqs.find((faq) => faq.id === 'prp2');
    expect(recargaMinima?.respuesta).toContain('$60');

    const eid = resultado.faqs.find((faq) => faq.id === 'eid1');
    expect(eid?.respuesta).toContain('codigo EID');
    expect(eid?.respuesta).toContain('deslizar el cuadro hacia abajo');

    const fechaChip = resultado.faqs.find((faq) => faq.id === 'fq3');
    expect(fechaChip?.respuesta).toContain('recoger tu chip');
    expect(fechaChip?.respuesta).not.toContain('Disculpe');

    const promo = resultado.faqs.find((faq) => faq.id === 'promo1');
    expect(promo?.respuesta).toContain('fianza de $220');
    expect(promo?.respuesta).toContain('exclusivos de este canal');

    const prepagoCosto = resultado.faqs.find((faq) => faq.id === 'prp3');
    expect(prepagoCosto?.respuesta).toContain('no tiene costo ni pago inicial');
    expect(prepagoCosto?.respuesta).toContain('recarga para activar');

    const postPromo = resultado.faqs.find((faq) => faq.id === 'prp4');
    expect(postPromo?.respuesta).toContain('4 GB para navegar con una vigencia de 14 días');

    const recargaOpcional = resultado.faqs.find((faq) => faq.id === 'prp5');
    expect(recargaOpcional?.respuesta).toContain('no es obligatorio');

    const pro13Apps = resultado.faqs.find((faq) => faq.id === 'pro13apps');
    expect(pro13Apps?.respuesta).toContain('datos ilimitados por 12 meses');
    expect(pro13Apps?.respuesta).toContain('TikTok y Maps');

    const anualMensual = resultado.faqs.find((faq) => faq.id === 'anual1');
    expect(anualMensual?.respuesta).toContain('solo se pueden pagar mensualmente');

    const planAnual = resultado.faqs.find((faq) => faq.id === 'anual2');
    expect(planAnual?.respuesta).toContain('PRO 10');
    expect(planAnual?.respuesta).toContain('línea nueva');

    const sinSenal = resultado.faqs.find((faq) => faq.id === 'fq4');
    expect(sinSenal?.respuesta).toContain('00:00');

    const esimSinLinea = resultado.faqs.find((faq) => faq.id === 'esl1');
    expect(esimSinLinea?.respuesta).toContain('deje de tener señal');

    const hotspot = resultado.faqs.find((faq) => faq.id === 'hsp1');
    expect(hotspot?.respuesta).toContain('Hotspot incluido sin costo');

    const pro13Post = resultado.faqs.find((faq) => faq.id === 'pro13post');
    expect(pro13Post?.respuesta).toContain('datos ilimitados por 12 meses');
    expect(pro13Post?.respuesta).toContain('13 GB mensuales');
    expect(pro13Post?.respuesta).toContain('WhatsApp, Instagram y Facebook');

    const puj = resultado.faqs.find((faq) => faq.id === 'puj1');
    expect(puj?.respuesta).toContain('Política de Uso Justo');
    expect(puj?.respuesta).toContain('1 Mbps');

    const direccionIne = resultado.faqs.find((faq) => faq.id === 'dir1');
    expect(direccionIne?.respuesta).toContain('dirección que aparece en su INE');

    const recargaGratis = resultado.faqs.find((faq) => faq.id === 'prp6');
    expect(recargaGratis?.respuesta).toContain('la primer recarga no es gratis');

    const plazo = resultado.faqs.find((faq) => faq.id === 'plazo1');
    expect(plazo?.respuesta).toContain('no tienen plazos forzosos');
    expect(plazo?.respuesta).toContain('al menos 3 meses');

    const paraQueCurp = resultado.faqs.find((faq) => faq.id === 'curp1');
    expect(paraQueCurp?.respuesta).toContain('validar tu identidad');

    const gbAcumulables = resultado.faqs.find((faq) => faq.id === 'acum1');
    expect(gbAcumulables?.respuesta).toBe('No, los GB no son acumulables, se reinician mes a mes');

    const pro13Redes = resultado.faqs.find((faq) => faq.id === 'pro13redes');
    expect(pro13Redes?.respuesta).toContain('WhatsApp, Instagram y Facebook');

    const retiroHoyManana = resultado.faqs.find((faq) => faq.id === 'fq10');
    expect(retiroHoyManana?.respuesta).toContain('No disculpe');

    const utilizables = resultado.faqs.filter((faq) => faqUtilizable(faq));
    expect(utilizables.length).toBeGreaterThan(180);

    const prompt = faqsParaPrompt(resultado.faqs);
    expect(prompt.length).toBeGreaterThan(20000);
    expect(prompt).toContain('El retiro de la SIM es totalmente gratis');
    expect(prompt).not.toContain('Etiqueta interna');
  });
});

describe('faqUtilizable', () => {
  it('excluye inactivas, notas internas, fragmentos y no revisadas', () => {
    const base: FaqItem = {
      id: 'x',
      preguntas: [],
      respuesta: 'Hola',
      estado: 'activo',
      tipo: 'mensaje',
      revisado: true,
    };

    expect(faqUtilizable(base)).toBe(true);
    expect(faqUtilizable({ ...base, estado: 'inactivo' })).toBe(false);
    expect(faqUtilizable({ ...base, tipo: 'nota_interna' })).toBe(false);
    expect(faqUtilizable({ ...base, tipo: 'fragmento' })).toBe(false);
    expect(faqUtilizable({ ...base, revisado: false })).toBe(false);
    expect(faqUtilizable({ ...base, respuesta: '  ' })).toBe(false);
  });
});

describe('faqsParaPrompt', () => {
  it('incluye solo las utilizables y con su contexto', () => {
    const texto = faqsParaPrompt([
      {
        id: 'p1',
        preguntas: [],
        respuesta: 'El retiro es gratis.',
        categoria: 'sim_fisica_cac',
        pasoFlujo: 'n_cac_entrega',
        cuandoUsar: 'Pregunta si cuesta',
        tipo: 'mensaje',
        estado: 'activo',
        revisado: true,
      },
      {
        id: 'x',
        preguntas: [],
        respuesta: 'No debería aparecer',
        estado: 'inactivo',
      },
    ]);

    expect(texto).toContain('### [p1] sim_fisica_cac · n_cac_entrega');
    expect(texto).toContain('Cuándo usar: Pregunta si cuesta');
    expect(texto).toContain('El retiro es gratis.');
    expect(texto).not.toContain('No debería aparecer');
  });

  it('devuelve un texto por defecto si no hay FAQs', () => {
    expect(faqsParaPrompt([])).toContain('Sin preguntas frecuentes');
  });
});

describe('semilla de FAQ', () => {
  beforeEach(() => {
    almacen.clear();
    get.mockClear();
    set.mockClear();
  });

  it('siembra el JSON del repo la primera vez', async () => {
    const faqs = await cargarFaqs();

    expect(faqs).toHaveLength(261);
    expect(faqs.some((faq) => faq.id === 'prp1')).toBe(true);
    expect(almacen.get('faqs:v1')).toBe(faqs);
    expect(almacen.has('faqs:semilla')).toBe(true);
  });

  it('siembra el mensaje de "otro día" y deja inactivas las de domicilio', async () => {
    const faqs = await cargarFaqs();

    expect(faqs.find((faq) => faq.id === 'dd10')?.respuesta).toContain('un día posterior');
    for (const id of ['ccd', 'dd9']) {
      expect(faqs.find((faq) => faq.id === id)?.estado).toBe('inactivo');
    }

    expect(faqsParaPrompt(faqs)).not.toContain('envio a domicilio');
  });

  it('apaga las FAQ de domicilio activas en una instalación previa', async () => {
    await cargarFaqs();

    const guardadas = almacen.get('faqs:v1') as FaqItem[];
    const conDomicilioActivo = guardadas.map((faq) =>
      faq.id === 'ccd' ? { ...faq, estado: 'activo' as const } : faq,
    );
    almacen.set('faqs:v1', conDomicilioActivo);

    const faqs = await cargarFaqs();

    expect(faqs.find((faq) => faq.id === 'ccd')?.estado).toBe('inactivo');
  });

  it('no vuelve a agregar una FAQ borrada si la semilla no cambió', async () => {
    await cargarFaqs();

    const guardadas = almacen.get('faqs:v1') as FaqItem[];
    const sinPrp1 = guardadas.filter((faq) => faq.id !== 'prp1');
    almacen.set('faqs:v1', sinPrp1);

    const faqs = await cargarFaqs();

    expect(faqs.some((faq) => faq.id === 'prp1')).toBe(false);
  });

  it('agrega las FAQ nuevas cuando la semilla cambió, sin pisar ediciones', () => {
    const existentes: FaqItem[] = [
      { id: 'a', preguntas: [], respuesta: 'Editada por el agente' },
    ];
    const nuevas: FaqItem[] = [
      { id: 'a', preguntas: [], respuesta: 'Versión del repo' },
      { id: 'b', preguntas: [], respuesta: 'Nueva del repo' },
    ];

    const resultado = agregarFaqsNuevas(existentes, nuevas);

    expect(resultado.map((faq) => faq.id)).toEqual(['a', 'b']);
    expect(resultado[0]!.respuesta).toBe('Editada por el agente');
    expect(resultado[1]!.respuesta).toBe('Nueva del repo');
  });

  it('no toca el arreglo si no hay FAQ nuevas', () => {
    const existentes: FaqItem[] = [{ id: 'a', preguntas: [], respuesta: 'X' }];

    expect(
      agregarFaqsNuevas(existentes, [{ id: 'a', preguntas: [], respuesta: 'Y' }]),
    ).toBe(existentes);
  });
});

describe('fusionarFaqs', () => {
  it('sobrescribe por id y agrega nuevas', () => {
    const existentes: FaqItem[] = [
      { id: 'a', preguntas: [], respuesta: 'Vieja' },
      { id: 'b', preguntas: [], respuesta: 'Otra' },
    ];
    const importadas: FaqItem[] = [
      { id: 'a', preguntas: [], respuesta: 'Nueva' },
      { id: 'c', preguntas: [], respuesta: 'Tercera' },
    ];

    const resultado = fusionarFaqs(existentes, importadas);
    expect(resultado.map((faq) => faq.id)).toEqual(['a', 'b', 'c']);
    expect(resultado[0]!.respuesta).toBe('Nueva');
  });
});
