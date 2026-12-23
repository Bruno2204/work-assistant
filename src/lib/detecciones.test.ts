import { describe, expect, it } from 'vitest';
import {
  detectarDatos,
  detectarEnMensajes,
  modalidadConfirmadaDeTexto,
  pasoConfirmadoDeTexto,
} from './detecciones';
import type { MensajeChat } from './respondio';

const CURP = 'GODE561231HDFRRT09';

function entrante(texto: string): MensajeChat {
  return { id: crypto.randomUUID(), direccion: 'entrante', autor: 'cliente', texto };
}

describe('detectarDatos', () => {
  it('detecta una CURP dentro del mensaje y la normaliza', () => {
    const detecciones = detectarDatos(`mi curp es gode-561231-hdfrrt09`);

    expect(detecciones).toEqual([
      { tipo: 'curp', valor: CURP, contextual: false },
    ]);
  });

  it('devuelve todos los candidatos de CURP, sin elegir uno', () => {
    const segunda = 'LOPE800101MDFPRS01';
    const detecciones = detectarDatos(`${CURP} y ${segunda}`);

    expect(detecciones.filter((d) => d.tipo === 'curp')).toHaveLength(2);
  });

  it('detecta el nombre completo del bloque de CURP', () => {
    const detecciones = detectarDatos(`CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO
Segundo apellido: GUERRERO
Fecha de nacimiento: 12/02/1999
Nacionalidad: MEXICO`);

    expect(detecciones).toContainEqual(
      expect.objectContaining({
        tipo: 'curp',
        valor: 'AOGN990212MMCRRN08',
        contextual: false,
      }),
    );
    expect(detecciones).toContainEqual({
      tipo: 'nombre',
      valor: 'NANCY PAOLA ARROYO GUERRERO',
      contextual: false,
    });
    expect(detecciones).toContainEqual({
      tipo: 'nacionalidad',
      valor: 'MEXICO',
      contextual: false,
    });
    expect(detecciones).toContainEqual({
      tipo: 'fechaNacimiento',
      valor: '12/02/1999',
      contextual: false,
    });
  });

  it('adjunta el bloque completo a la CURP para confirmarlo de una vez', () => {
    const [curp] = detectarDatos(`CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO
Segundo apellido: GUERRERO
Fecha de nacimiento: 12/02/1999
Nacionalidad: MEXICO`);

    expect(curp).toMatchObject({
      tipo: 'curp',
      valor: 'AOGN990212MMCRRN08',
      bloqueCurp: {
        curp: 'AOGN990212MMCRRN08',
        nombreCompleto: 'NANCY PAOLA ARROYO GUERRERO',
        fechaNacimiento: '12/02/1999',
        nacionalidad: 'MEXICO',
      },
    });
  });

  it('detecta “recarga”, “recargas” o “prepago” como prepago', () => {
    expect(detectarDatos('quiero hacer una recarga')).toContainEqual({
      tipo: 'prepago',
      valor: 'prepago',
      contextual: false,
    });
    expect(detectarDatos('tengo recargas')).toContainEqual({
      tipo: 'prepago',
      valor: 'prepago',
      contextual: false,
    });
    expect(detectarDatos('una línea nueva prepago con eSIM')).toContainEqual({
      tipo: 'prepago',
      valor: 'prepago',
      contextual: false,
    });
  });

  it('detecta pistas de línea nueva, eSIM y CAC', () => {
    expect(
      detectarDatos('quiero una línea nueva').some(
        (deteccion) => deteccion.tipo === 'linea_nueva',
      ),
    ).toBe(true);
    expect(
      detectarDatos('mi equipo es eSIM').some(
        (deteccion) => deteccion.tipo === 'esim',
      ),
    ).toBe(true);
    expect(
      detectarDatos('quiero recoger en un centro de atención').some(
        (deteccion) => deteccion.tipo === 'cac',
      ),
    ).toBe(true);
    expect(
      detectarDatos('SIM física').some((deteccion) => deteccion.tipo === 'cac'),
    ).toBe(true);
  });

  it('reconoce los mensajes canónicos que confirman la modalidad', () => {
    expect(
      modalidadConfirmadaDeTexto(
        'Disculpe, no contamos con compatibilidad con eSIM con su equipo, ¿Le gustaria continuar con una SIM fisica?',
      ),
    ).toBe('cac');
    expect(
      modalidadConfirmadaDeTexto(
        'Disculpe, no contamos con compatibilidad con eSIM con su equipo, continuamos con una SIM fisica',
      ),
    ).toBe('cac');
    expect(modalidadConfirmadaDeTexto('Okay, continuamos con SIM fisica')).toBe(
      'cac',
    );
    expect(
      modalidadConfirmadaDeTexto(
        'Perfecto, tu equipo es compatible con eSIM, por lo que podemos continuar con el proceso. 😊',
      ),
    ).toBe('esim');
    expect(modalidadConfirmadaDeTexto('Hola, ¿cómo estás?')).toBeNull();
  });

  it('reconoce el mensaje canónico de datos de facturación como Facturación y cierre', () => {
    expect(
      pasoConfirmadoDeTexto(`Ahora para continuar, nos podria brindar los siguientes datos en el siguiente orden:

➡️ CALLE:
➡️ NUMERO EXTERIOR:
➡️ NÚMERO INTERIOR:
➡️ CÓDIGO POSTAL:
➡️ COLONIA:`),
    ).toBe('c_facturacion');
    expect(pasoConfirmadoDeTexto('¿Me comparte su calle y colonia?')).toBeNull();
  });

  it('en el mensaje de equipo no compatible no detecta eSIM, solo CAC', () => {
    const tipos = detectarDatos(
      'Disculpe, no contamos con compatibilidad con eSIM con su equipo, ¿Le gustaria continuar con una SIM fisica?',
    ).map((deteccion) => deteccion.tipo);

    expect(tipos).toContain('cac');
    expect(tipos).not.toContain('esim');
  });

  it('detecta correos y varios a la vez', () => {
    const detecciones = detectarDatos('escribime a juan@example.com o a ana@test.mx');

    expect(detecciones.filter((d) => d.tipo === 'correo').map((d) => d.valor)).toEqual([
      'juan@example.com',
      'ana@test.mx',
    ]);
  });

  it('toma un CP solo si el mensaje es únicamente 5 dígitos', () => {
    expect(detectarDatos('06700')).toEqual([
      { tipo: 'cp', valor: '06700', contextual: false },
    ]);
    expect(detectarDatos('mi cp es 06700')).toEqual([]);
    expect(
      detectarDatos('mi cp es 06700', { pasoActual: 'n_cac_entrega' }),
    ).toEqual([{ tipo: 'cp', valor: '06700', contextual: true }]);
    expect(
      detectarDatos('mi cp es 06700', { pasoActual: 's_datos_personales' }),
    ).toEqual([{ tipo: 'cp', valor: '06700', contextual: true }]);
  });

  it('toma cualquier DN de 10 dígitos y lo marca contextual fuera de portabilidad', () => {
    expect(detectarDatos('5512345678')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
    expect(detectarDatos('mi número es 5512345678')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
    expect(detectarDatos('mi número es 5512345678', { pasoActual: 'p_dn' })).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: false },
    ]);
  });

  it('normaliza el DN con lada +52 y separadores', () => {
    expect(detectarDatos('+52 55 1234 5678')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
  });

  it('detecta NIP etiquetado y también 4 dígitos sueltos (contextual fuera de p_nip)', () => {
    expect(detectarDatos('NIP: 1234')).toEqual([
      { tipo: 'nip', valor: '1234', contextual: true },
    ]);
    expect(detectarDatos('NIP ES 9357')).toEqual([
      { tipo: 'nip', valor: '9357', contextual: true },
    ]);
    expect(detectarDatos('1234')).toEqual([
      { tipo: 'nip', valor: '1234', contextual: true },
    ]);
    expect(detectarDatos('será en 2026')).toEqual([]);
  });

  it('para el NIP suelto exige exactamente 4 dígitos, ni más ni menos', () => {
    expect(detectarDatos('9357', { pasoActual: 'p_linea_activa' })).toEqual([
      { tipo: 'nip', valor: '9357', contextual: true },
    ]);
    expect(detectarDatos('935').some((d) => d.tipo === 'nip')).toBe(false);
    expect(detectarDatos('93570').some((d) => d.tipo === 'nip')).toBe(false);
    expect(detectarDatos('9357 hoy').some((d) => d.tipo === 'nip')).toBe(false);
    expect(
      detectarDatos('9357.', { pasoActual: 'p_nip' }).some((d) => d.tipo === 'nip'),
    ).toBe(false);
  });

  it('detecta "NIP ES 9357 VIGENTE AL 30-11-26" fuera del paso p_nip', () => {
    expect(detectarDatos('NIP ES 9357 VIGENTE AL 30-11-26')).toEqual([
      {
        tipo: 'nip',
        valor: '9357',
        vigencia: '30-11-26',
        contextual: true,
      },
    ]);
  });

  it('detecta el NIP aunque venga en varias líneas', () => {
    expect(detectarDatos('NIP\n9357\nVIGENTE AL 30-11-26')).toEqual([
      {
        tipo: 'nip',
        valor: '9357',
        vigencia: '30-11-26',
        contextual: true,
      },
    ]);
  });

  it('en p_nip toma los 4 dígitos sueltos', () => {
    expect(detectarDatos('1234', { pasoActual: 'p_nip' })).toEqual([
      { tipo: 'nip', valor: '1234', contextual: false },
    ]);
  });

  it('detecta el NIP cuando el cliente pega DN, NIP y correo en un mismo mensaje', () => {
    const detecciones = detectarDatos(
      '6586974245\n8491\nvpandocordona@gmail.com',
    );

    expect(detecciones).toContainEqual({
      tipo: 'nip',
      valor: '8491',
      contextual: true,
    });
  });

  it('con p_nip toma el NIP en su propia línea de un mensaje con varios datos', () => {
    const detecciones = detectarDatos('6586974245\n8491', {
      pasoActual: 'p_nip',
    });

    expect(detecciones).toContainEqual({
      tipo: 'nip',
      valor: '8491',
      contextual: false,
    });
  });

  it('no toma como NIP un año suelto en una línea sin otros datos', () => {
    expect(detectarDatos('la entrega queda\n2026')).toEqual([]);
  });

  it('detecta el NIP cuando la vigencia viene como fecha suelta', () => {
    expect(detectarDatos('6140\n10/12/26')).toEqual([
      { tipo: 'nip', valor: '6140', vigencia: '10/12/26', contextual: true },
    ]);
    expect(detectarDatos('6140\n10-12-2026', { pasoActual: 'p_nip' })).toEqual([
      { tipo: 'nip', valor: '6140', vigencia: '10-12-2026', contextual: false },
    ]);
    expect(detectarDatos('6140\n10/12/2026.\n')).toEqual([
      { tipo: 'nip', valor: '6140', vigencia: '10/12/2026', contextual: true },
    ]);
    expect(detectarDatos('6140\n10 Dic')).toEqual([
      { tipo: 'nip', valor: '6140', vigencia: '10 Dic', contextual: true },
    ]);
  });

  it('detecta el NIP con la vigencia en la misma línea', () => {
    expect(detectarDatos('5531 12-12-2026')).toEqual([
      { tipo: 'nip', valor: '5531', vigencia: '12-12-2026', contextual: true },
    ]);
    expect(detectarDatos('5531 12/12/26')).toEqual([
      { tipo: 'nip', valor: '5531', vigencia: '12/12/26', contextual: true },
    ]);
    expect(detectarDatos('5531, 12-12-2026', { pasoActual: 'p_nip' })).toEqual([
      { tipo: 'nip', valor: '5531', vigencia: '12-12-2026', contextual: false },
    ]);
    expect(detectarDatos('5531 - 10 Dic')).toEqual([
      { tipo: 'nip', valor: '5531', vigencia: '10 Dic', contextual: true },
    ]);
    expect(detectarDatos('NIP 9357 12-12-2026')).toEqual([
      { tipo: 'nip', valor: '9357', vigencia: '12-12-2026', contextual: true },
    ]);
  });

  it('detecta el código con vigencia escrita con mes ("4178 vigencia 10 Dic")', () => {
    expect(detectarDatos('4178 vigencia 10 Dic')).toEqual([
      {
        tipo: 'codigo',
        valor: '4178',
        vigencia: '10 Dic',
        contextual: false,
      },
    ]);
    expect(detectarDatos('4178 vigencia 10 de diciembre')).toEqual([
      {
        tipo: 'codigo',
        valor: '4178',
        vigencia: '10 de diciembre',
        contextual: false,
      },
    ]);
    expect(detectarDatos('4178 vigente al 10/Dic/2026')).toEqual([
      {
        tipo: 'codigo',
        valor: '4178',
        vigencia: '10/Dic/2026',
        contextual: false,
      },
    ]);
  });

  it('no toma una fecha de entrega como NIP ni como vigencia', () => {
    expect(detectarDatos('La entrega es el 10/12/26')).toEqual([]);
    expect(detectarDatos('la entrega queda\n2026\n10/12/26')).toEqual([]);
  });

  it('detecta el código SMS con vigencia y no lo repite como NIP', () => {
    expect(detectarDatos('6904 con vigencia 28/11/26')).toEqual([
      {
        tipo: 'codigo',
        valor: '6904',
        vigencia: '28/11/26',
        contextual: false,
      },
    ]);
    expect(detectarDatos('6904 con vigencia 28/11/26', { pasoActual: 'p_nip' })).toEqual([
      {
        tipo: 'codigo',
        valor: '6904',
        vigencia: '28/11/26',
        contextual: false,
      },
    ]);
    expect(detectarDatos('6904 vigente al 28-11-26')).toEqual([
      {
        tipo: 'codigo',
        valor: '6904',
        vigencia: '28-11-26',
        contextual: false,
      },
    ]);
  });
});

describe('detectarEnMensajes', () => {
  it('toma DN y correo de los mensajes del agente, pero no CURP ni NIP', () => {
    const mensajes: MensajeChat[] = [
      {
        id: '1',
        direccion: 'saliente',
        autor: 'agente',
        texto:
          'Te paso el correo juan@example.com y la línea 5512345678. CURP GODE561231HDFRRT09 NIP 1234',
      },
    ];

    expect(detectarEnMensajes(mensajes)).toEqual([
      { tipo: 'correo', valor: 'juan@example.com', contextual: false },
      { tipo: 'dn', valor: '5512345678', contextual: true },
    ]);
  });

  it('deduplica lo que repite el cliente y el agente', () => {
    const mensajes: MensajeChat[] = [
      entrante(`mi curp ${CURP}`),
      { id: '2', direccion: 'saliente', autor: 'agente', texto: 'juan@example.com' },
      entrante(`repito ${CURP}`),
      entrante('juan@example.com'),
    ];

    const detecciones = detectarEnMensajes(mensajes);

    expect(detecciones.map((d) => d.tipo)).toEqual(['correo', 'curp']);
    expect(detecciones).toHaveLength(2);
  });

  it('junta el NIP suelto con la vigencia que llega en otro mensaje', () => {
    const mensajes: MensajeChat[] = [
      entrante('7273'),
      {
        id: '2',
        direccion: 'saliente',
        autor: 'agente',
        texto: '¿Me brinda la fecha de vigencia?',
      },
      entrante('Es vigente 30-11-26'),
    ];

    expect(detectarEnMensajes(mensajes)).toEqual([
      {
        tipo: 'nip',
        valor: '7273',
        vigencia: '30-11-26',
        contextual: true,
      },
    ]);
  });

  it('junta el NIP con la fecha suelta que llega en otro mensaje', () => {
    const mensajes: MensajeChat[] = [entrante('6140'), entrante('10/12/26')];

    expect(detectarEnMensajes(mensajes)).toEqual([
      {
        tipo: 'nip',
        valor: '6140',
        vigencia: '10/12/26',
        contextual: true,
      },
    ]);
  });

  it('detecta el NIP cuando el cliente manda NIP y vigencia en la misma línea', () => {
    expect(detectarEnMensajes([entrante('5531 12-12-2026')])).toEqual([
      {
        tipo: 'nip',
        valor: '5531',
        vigencia: '12-12-2026',
        contextual: true,
      },
    ]);
  });

  it('no usa la fecha de un mensaje del agente como vigencia', () => {
    const mensajes: MensajeChat[] = [
      entrante('6140'),
      { id: '2', direccion: 'saliente', autor: 'agente', texto: '10/12/26' },
    ];

    expect(detectarEnMensajes(mensajes)).toEqual([
      { tipo: 'nip', valor: '6140', contextual: true },
    ]);
  });

  it('detecta el NIP del mensaje real "NIP ES 9357 VIGENTE AL 30-11-26"', () => {
    const mensajes: MensajeChat[] = [
      entrante('NIP ES 9357 VIGENTE AL 30-11-26'),
    ];

    expect(detectarEnMensajes(mensajes)).toEqual([
      {
        tipo: 'nip',
        valor: '9357',
        vigencia: '30-11-26',
        contextual: true,
      },
    ]);
  });

  it('en p_nip el NIP suelto no es contextual', () => {
    const mensajes: MensajeChat[] = [entrante('7273')];

    expect(detectarEnMensajes(mensajes, 'p_nip')).toEqual([
      { tipo: 'nip', valor: '7273', contextual: false },
    ]);
  });

  it('toma el DN de la pregunta del agente cuando confirma la línea a portar', () => {
    const mensajes: MensajeChat[] = [
      {
        id: '1',
        direccion: 'saliente',
        autor: 'agente',
        texto: 'Quieres portar la línea 2227103027 ¿Correcto?',
      },
    ];

    expect(detectarEnMensajes(mensajes, 'p_linea_activa')).toEqual([
      { tipo: 'dn', valor: '2227103027', contextual: false },
    ]);
  });

  it('toma cualquier número de 10 dígitos que escriba el agente', () => {
    const mensajes: MensajeChat[] = [
      {
        id: '1',
        direccion: 'saliente',
        autor: 'agente',
        texto: 'Si necesitas ayuda, marca al 5512345678.',
      },
    ];

    expect(detectarEnMensajes(mensajes, 'p_linea_activa')).toEqual([
      { tipo: 'dn', valor: '5512345678', contextual: false },
    ]);
  });

  it('toma las pistas de producto y modalidad de los mensajes del agente', () => {
    const mensajes: MensajeChat[] = [
      entrante('Sí'),
      {
        id: '2',
        direccion: 'saliente',
        autor: 'agente',
        texto: 'Podemos gestionar una línea nueva prepago con eSIM',
      },
    ];

    const detecciones = detectarEnMensajes(mensajes);

    expect(detecciones.map((d) => d.tipo)).toEqual([
      'prepago',
      'linea_nueva',
      'esim',
    ]);
  });

  it('deja primero las pistas del mensaje más nuevo', () => {
    const mensajes: MensajeChat[] = [
      { id: '1', direccion: 'saliente', autor: 'agente', texto: 'SIM física' },
      { id: '2', direccion: 'saliente', autor: 'agente', texto: 'prepago con eSIM' },
    ];

    expect(detectarEnMensajes(mensajes).map((d) => d.tipo)).toEqual(['prepago', 'esim', 'cac']);
  });
});
