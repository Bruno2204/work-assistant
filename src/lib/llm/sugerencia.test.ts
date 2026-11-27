import { describe, expect, it } from 'vitest';
import { extraerReplyParcial } from './parcial';
import { parsearSugerencia, pedirSugerencia, quitarEmojis } from './sugerencia';
import type { LLMProvider } from './tipos';

const VALIDA = {
  reply: 'El Plan PRO 20 cuesta $155 el primer mes y luego $309/mes 😊',
  alternativas: ['¿Te interesa el PRO 20?'],
  paso_sugerido: 's_datos_personales',
  tipificacion_sugerida: 'Prospecto – datos personales',
  needs_human_review: false,
  review_reason: '',
};

describe('parsearSugerencia', () => {
  it('acepta JSON puro', () => {
    expect(parsearSugerencia(JSON.stringify(VALIDA))).toEqual(VALIDA);
  });

  it('acepta JSON dentro de un bloque markdown', () => {
    const texto = `Claro:\n\`\`\`json\n${JSON.stringify(VALIDA)}\n\`\`\``;
    expect(parsearSugerencia(texto)).toEqual(VALIDA);
  });

  it('completa los campos opcionales', () => {
    const sugerencia = parsearSugerencia(
      JSON.stringify({ reply: 'Hola', paso_sugerido: 'p_saludo' }),
    );

    expect(sugerencia).toMatchObject({
      reply: 'Hola',
      alternativas: [],
      tipificacion_sugerida: null,
      needs_human_review: false,
      review_reason: '',
    });
  });

  it('rechaza JSON inválido o tipificación fuera de la lista', () => {
    expect(parsearSugerencia('no es json')).toBeNull();
    expect(
      parsearSugerencia(JSON.stringify({ ...VALIDA, tipificacion_sugerida: 'Inventada' })),
    ).toBeNull();
    expect(parsearSugerencia(JSON.stringify({ ...VALIDA, reply: '   ' }))).toBeNull();
  });
});

describe('quitarEmojis', () => {
  it('saca emojis decorativos y deja el texto', () => {
    expect(quitarEmojis('Del Plan PRO 13: 💰 Solo $120, luego $239/mes.')).toBe(
      'Del Plan PRO 13: Solo $120, luego $239/mes.',
    );
    expect(quitarEmojis('Listo 😊')).toBe('Listo');
  });
});

describe('extraerReplyParcial', () => {
  it('extrae el reply de un JSON completo', () => {
    expect(extraerReplyParcial(JSON.stringify(VALIDA))).toBe(VALIDA.reply);
  });

  it('devuelve lo que ya llegó aunque el JSON esté incompleto', () => {
    expect(extraerReplyParcial('{"reply":"Hola, el Plan PRO 20')).toBe('Hola, el Plan PRO 20');
  });

  it('interpreta los escapes del JSON', () => {
    const texto = '{"reply":"Línea 1\\nLínea \\"2\\" 😊';
    expect(extraerReplyParcial(texto)).toBe('Línea 1\nLínea "2" 😊');
  });

  it('devuelve vacío si todavía no empezó el reply', () => {
    expect(extraerReplyParcial('{"alternativas":[],"paso_sugerido":"p_saludo"')).toBe('');
  });
});

describe('pedirSugerencia', () => {
  it('usa el streaming del proveedor y avisa los avances', async () => {
    const trozos: string[] = [];
    const json = JSON.stringify(VALIDA);

    const proveedor: LLMProvider = {
      nombre: 'falso',
      async generar() {
        throw new Error('no debería usarse');
      },
      async generarConStreaming(_peticion, alTrozo) {
        alTrozo(json.slice(0, 30));
        alTrozo(json);
        return json;
      },
    };

    const resultado = await pedirSugerencia(proveedor, 'sistema', 'mensaje', (texto) =>
      trozos.push(texto),
    );

    expect(resultado.ok).toBe(true);
    expect(trozos[0]).toBe('');
    expect(trozos.at(-1)).toBe(json);
  });

  it('quita los emojis del borrador y de las alternativas', async () => {
    const proveedor: LLMProvider = {
      nombre: 'falso',
      async generar() {
        return JSON.stringify(VALIDA);
      },
    };

    const resultado = await pedirSugerencia(proveedor, 'sistema', 'mensaje');

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.sugerencia.reply).toBe(
        'El Plan PRO 20 cuesta $155 el primer mes y luego $309/mes',
      );
    }
  });

  it('reintenta una vez si el modelo devuelve JSON malformado', async () => {
    let llamadas = 0;
    const proveedor: LLMProvider = {
      nombre: 'falso',
      async generar() {
        llamadas += 1;
        return llamadas === 1 ? 'esto no es JSON' : JSON.stringify(VALIDA);
      },
    };

    const resultado = await pedirSugerencia(proveedor, 'sistema', 'mensaje');

    expect(resultado.ok).toBe(true);
    expect(llamadas).toBe(2);
  });

  it('falla después de dos respuestas inválidas', async () => {
    let llamadas = 0;
    const proveedor: LLMProvider = {
      nombre: 'falso',
      async generar() {
        llamadas += 1;
        return 'sigo sin devolver JSON';
      },
    };

    const resultado = await pedirSugerencia(proveedor, 'sistema', 'mensaje');

    expect(resultado.ok).toBe(false);
    expect(llamadas).toBe(2);
  });

  it('devuelve el mensaje del proveedor si falla la llamada', async () => {
    const proveedor: LLMProvider = {
      nombre: 'falso',
      async generar() {
        throw new Error('La clave de API no es válida.');
      },
    };

    const resultado = await pedirSugerencia(proveedor, 'sistema', 'mensaje');

    expect(resultado).toEqual({ ok: false, motivo: 'La clave de API no es válida.' });
  });
});
