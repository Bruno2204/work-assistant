import { describe, expect, it } from 'vitest';
import { crearMarcadorDeMensajes } from './seguimientoMensajes';

function mensaje(id: string): { id: string; direccion: 'saliente'; autor: 'agente'; texto: string } {
  return { id, direccion: 'saliente', autor: 'agente', texto: `mensaje ${id}` };
}

describe('crearMarcadorDeMensajes', () => {
  it('marca la primera vez que ve cada mensaje y conserva la hora', () => {
    let ahora = 1000;
    const marcar = crearMarcadorDeMensajes(() => ahora);

    const primera = marcar([mensaje('a')]);
    expect(primera[0]!.recibidoEn).toBe(1000);

    ahora = 2000;
    const segunda = marcar([mensaje('a')]);
    expect(segunda[0]!.recibidoEn).toBe(1000);
  });

  it('marca los mensajes nuevos con la hora actual', () => {
    let ahora = 1000;
    const marcar = crearMarcadorDeMensajes(() => ahora);

    marcar([mensaje('a')]);
    ahora = 3000;
    const estado = marcar([mensaje('a'), mensaje('b')]);

    expect(estado[0]!.recibidoEn).toBe(1000);
    expect(estado[1]!.recibidoEn).toBe(3000);
  });

  it('olvida los mensajes que salen de la ventana leída', () => {
    let ahora = 1000;
    const marcar = crearMarcadorDeMensajes(() => ahora);

    marcar([mensaje('a')]);
    ahora = 2000;
    marcar([mensaje('b')]);

    // "a" volvió a aparecer: se toma como nuevo, no con la hora vieja.
    ahora = 3000;
    expect(marcar([mensaje('a')])[0]!.recibidoEn).toBe(3000);
  });
});
