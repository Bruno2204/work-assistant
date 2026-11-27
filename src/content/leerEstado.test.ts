// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { leerComentarios, leerEstado, leerMensajes } from './leerEstado';

function fila(
  id: string,
  texto: string,
  entrante: boolean,
  extra = '',
): string {
  return `
    <div class="message--item" data-id="${id}">
      <div is-incoming="${entrante}" message-id="${id}" contact-id="585600441" contact-full-name="Abraham_AA">
        ${extra}
        <div class="dls:whitespace-pre-wrap">${texto}</div>
      </div>
    </div>`;
}

function evento(descripcion: string): string {
  return `<div class="message--item"><span is-event="true">${descripcion}</span></div>`;
}

function documento(
  filas: string,
  opciones: { editor?: boolean; boton?: boolean; contactid?: boolean } = {},
): Document {
  const { editor = true, boton = true, contactid = true } = opciones;

  return new DOMParser().parseFromString(
    `<!doctype html><html><body>
      <div ${contactid ? 'contactid="585600441"' : ''}>
        <div data-pw="messenger-thread">
          <div data-pw="messages-thread-scroll">${filas}</div>
          <div class="v-toolbar-title"><div class="text-truncate">Abraham_AA</div></div>
          ${
            editor
              ? '<div data-cw="div-message-composer"><div class="ql-editor" contenteditable="true"><p><br></p></div></div>'
              : ''
          }
          ${
            boton
              ? '<button data-pendo="messages-message-composer-send" data-disabled="true" disabled>Enviar</button>'
              : ''
          }
        </div>
      </div>
    </body></html>`,
    'text/html',
  );
}

describe('leerEstado', () => {
  it('detecta el chat activo y sus datos', () => {
    const doc = documento(fila('1', 'Bueno, gracias', true));
    const estado = leerEstado(doc);

    expect(estado.chat).toEqual({ contactId: '585600441', nombre: 'Abraham_AA' });
    expect(estado.selectores).toEqual({
      contacto: true,
      mensajes: true,
      cuadroRedaccion: true,
      botonEnviar: true,
    });
    expect(estado.problemas).toEqual([]);
  });

  it('descarta los eventos de workflow y distingue entrantes de salientes', () => {
    const doc = documento(
      [
        evento('Workflow Cambiar ciclo de vida ended'),
        fila('1', 'Bueno, gracias', true),
        evento('Lifecycle Stage updated'),
        fila('2', 'De nada. Quedo atento.', false),
      ].join(''),
    );

    expect(leerEstado(doc).mensajes).toEqual([
      { id: '1', direccion: 'entrante', autor: 'cliente', texto: 'Bueno, gracias' },
      { id: '2', direccion: 'saliente', autor: 'agente', texto: 'De nada. Quedo atento.' },
    ]);
  });

  it('lee el texto principal y no la cita de una respuesta', () => {
    const doc = documento(
      `<div class="message--item" data-id="9">
        <div is-incoming="false" message-id="9" contact-id="585600441">
          <div class="dls:bg-reply-to"><div class="dls:whitespace-pre-wrap">Texto citado</div></div>
          <div class="dls:whitespace-pre-wrap">Respuesta del agente</div>
        </div>
      </div>`,
    );

    expect(leerEstado(doc).mensajes[0]!.texto).toBe('Respuesta del agente');
  });

  it('no confunde la cita de una respuesta con el mensaje real', () => {
    const doc = documento(
      `<div class="message--item" data-id="m-20">
        <div is-incoming="true" message-id="m-20" contact-id="585600441">
          <div class="dls:bg-reply-to">
            <div is-incoming="false" reply-format="true">
              <div class="dls:whitespace-pre-wrap">Mensaje citado del agente</div>
            </div>
          </div>
          <div class="dls:whitespace-pre-wrap">Respuesta real del cliente</div>
        </div>
      </div>`,
    );

    expect(leerEstado(doc).mensajes[0]).toEqual({
      id: 'm-20',
      direccion: 'entrante',
      autor: 'cliente',
      texto: 'Respuesta real del cliente',
    });
  });

  it('marca los mensajes sin texto como adjunto', () => {
    const doc = documento(
      `<div class="message--item" data-id="7">
        <div is-incoming="true" message-id="7"><img src="https://ejemplo/foto.jpg" alt="foto"></div>
      </div>`,
    );

    expect(leerEstado(doc).mensajes[0]!.texto).toBe('(adjunto)');
  });

  it('recupera el correo completo en un mensaje con enlace recortado', () => {
    const doc = documento(
      fila(
        '8',
        '<a href="mailto:yesenia.ramos292302@gmail.com" title="mailto:yesenia.ramos292302@gmail.com">yesenia.ramos292302@gma…</a>',
        true,
      ),
    );

    expect(leerEstado(doc).mensajes[0]!.texto).toBe(
      'yesenia.ramos292302@gmail.com',
    );
  });

  it('conserva solo los últimos 20 mensajes', () => {
    const filas = Array.from({ length: 25 }, (_, indice) =>
      fila(`m-${indice + 1}`, `mensaje ${indice + 1}`, true),
    ).join('');
    const doc = documento(filas);

    const mensajes = leerEstado(doc).mensajes;
    expect(mensajes).toHaveLength(20);
    expect(mensajes[0]!.id).toBe('m-6');
    expect(mensajes.at(-1)!.id).toBe('m-25');
  });

  it('lee comentarios internos con el selector real y conserva los <br>', () => {
    const comentarioCurp = `<div class="message--item" data-pw="outgoing-message">
      <div data-pw="comment-bubble">
        <span>
          <div class="dls:max-w-sm dls:p-4">
            <div>CURP: AOGN990212MMCRRN08<br>Nombre(s): NANCY PAOLA<br>Primer apellido: ARROYO<br>Segundo apellido: GUERRERO</div>
          </div>
        </span>
      </div>
    </div>`;

    const comentarioNip = `<div class="message--item" data-pw="outgoing-message">
      <div data-pw="comment-bubble"><div class="dls:max-w-sm">La nip esta vencida</div></div>
    </div>`;

    const doc = documento(
      `${fila('1', 'Hola', true)}${comentarioCurp}${comentarioNip}`,
    );

    const estado = leerEstado(doc);

    expect(estado.mensajes).toHaveLength(1);
    expect(estado.comentarios).toHaveLength(2);
    expect(estado.comentarios[0]).toContain(
      'CURP: AOGN990212MMCRRN08\nNombre(s): NANCY PAOLA',
    );
    expect(estado.comentarios[1]).toBe('La nip esta vencida');
  });

  it('recupera el correo completo cuando Respond.io lo recorta en un enlace', () => {
    const comentario = `<div class="message--item" data-pw="outgoing-message">
      <div data-pw="comment-bubble">
        <span>
          <div class="dls:max-w-sm dls:p-4 dls:line-clamp-10">
            <div><a href="mailto:yesenia.ramos292302@gmail.com" target="_blank" rel="noopener noreferrer" title="mailto:yesenia.ramos292302@gmail.com">yesenia.ramos292302@gma…</a><br> 8993048468</div>
          </div>
        </span>
      </div>
    </div>`;

    const doc = documento(`${fila('1', 'Hola', true)}${comentario}`);
    const comentarios = leerEstado(doc).comentarios;

    expect(comentarios).toEqual([
      'yesenia.ramos292302@gmail.com\n 8993048468',
    ]);
    expect(comentarios[0]).not.toContain('…');
  });

  it('lee solo los comentarios del hilo si el selector existe', () => {
    const doc = documento(
      `${fila('1', 'Hola', true)}
       <div data-pw="comment-bubble"><div class="dls:max-w-sm">Comentario del hilo</div></div>
       <aside><div>CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO</div></aside>`,
    );

    expect(leerComentarios(doc.querySelector('[data-pw="messages-thread-scroll"]'))).toEqual([
      'Comentario del hilo',
    ]);
    expect(leerEstado(doc).comentarios).toEqual(['Comentario del hilo']);
  });

  it('detecta el bloque de CURP pegado fuera del hilo (comentarios)', () => {
    const bloque = `CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO
Segundo apellido: GUERRERO
Entidad de nacimiento: MEXICO`;

    const doc = documento(
      `${fila('1', 'Hola', true)}
       <aside class="comentarios"><div>${bloque}</div></aside>`,
    );

    expect(leerEstado(doc).comentarios).toHaveLength(1);
    expect(leerEstado(doc).comentarios[0]).toContain('AOGN990212MMCRRN08');
  });

  it('detecta plantillas de línea pegadas en comentarios', () => {
    const doc = documento(
      `${fila('1', 'Hola', true)}
       <aside><div>DN A PORTAR: 5512345678
NIP: 1234
CORREO: cliente@example.com
CP: 06700</div></aside>`,
    );

    const comentarios = leerEstado(doc).comentarios;
    expect(comentarios.some((texto) => texto.includes('DN A PORTAR'))).toBe(true);
  });

  it('avisa qué selector falta sin romper el resto', () => {
    const doc = documento(fila('1', 'Hola', true), { editor: false, boton: false });
    const estado = leerEstado(doc);

    expect(estado.chat?.contactId).toBe('585600441');
    expect(estado.selectores.cuadroRedaccion).toBe(false);
    expect(estado.selectores.botonEnviar).toBe(false);
    expect(estado.problemas).toEqual([
      'No se encontró el cuadro de redacción del mensaje.',
      'No se encontró el botón de enviar (solo se usa para verificar).',
    ]);
  });

  it('sin chat abierto devuelve chat null y lo reporta', () => {
    const doc = documento('', { contactid: false });
    const estado = leerEstado(doc);

    expect(estado.chat).toBeNull();
    expect(estado.problemas[0]).toMatch(/chat activo/);
  });
});

describe('leerMensajes', () => {
  it('devuelve vacío si no hay hilo', () => {
    expect(leerMensajes(null)).toEqual([]);
  });
});
