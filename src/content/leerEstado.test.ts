// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { leerEstado, leerMensajes } from './leerEstado';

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

  it('marca los mensajes sin texto como adjunto', () => {
    const doc = documento(
      `<div class="message--item" data-id="7">
        <div is-incoming="true" message-id="7"><img src="https://ejemplo/foto.jpg" alt="foto"></div>
      </div>`,
    );

    expect(leerEstado(doc).mensajes[0]!.texto).toBe('(adjunto)');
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
