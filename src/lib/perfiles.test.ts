import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClientProfile } from './chat';
import { crearEstadoChat } from './chat';
import {
  aplicarRetencion,
  cargarPerfil,
  filtrarPerfil,
  guardarPerfil,
  importarPerfiles,
  listarPerfiles,
  olvidarPerfil,
  parsearPerfiles,
  serializarPerfiles,
  textoFichaParaPrompt,
} from './perfiles';

async function limpiar() {
  for (const perfil of await listarPerfiles()) {
    await olvidarPerfil(perfil.contactId);
  }
}

function perfilDe(contactId: string, extra: Partial<ClientProfile> = {}): ClientProfile {
  const ahora = new Date().toISOString();
  return {
    contactId,
    creadoEn: ahora,
    ultimoContactoEn: ahora,
    state: crearEstadoChat(contactId),
    notas: [],
    resumen: '',
    historial: [],
    ...extra,
  };
}

describe('perfiles (IndexedDB)', () => {
  beforeEach(async () => {
    await limpiar();
  });

  it('crea la ficha si no existe y actualiza el último contacto', async () => {
    const perfil = await cargarPerfil('585600441', 'Abraham');
    expect(perfil).toMatchObject({
      contactId: '585600441',
      nombreContacto: 'Abraham',
      resumen: '',
      notas: [],
    });
    expect(perfil.state.stepId).toBe('p_saludo');

    const conNota = { ...perfil, notas: [{ id: 'n1', texto: 'Nota', creadaEn: perfil.creadoEn }] };
    await guardarPerfil(conNota);
    expect((await listarPerfiles())[0]!.notas).toHaveLength(1);
  });

  it('lista por último contacto, más reciente primero', async () => {
    const viejo = perfilDe('viejo', { ultimoContactoEn: '2026-01-01T00:00:00.000Z' });
    const nuevo = perfilDe('nuevo', { ultimoContactoEn: '2026-11-01T00:00:00.000Z' });
    await guardarPerfil(viejo);
    await guardarPerfil(nuevo);

    expect((await listarPerfiles()).map((p) => p.contactId)).toEqual(['nuevo', 'viejo']);
  });

  it('aplica retención solo a fichas viejas cuando dias > 0', async () => {
    const viejo = perfilDe('viejo', { ultimoContactoEn: '2025-01-01T00:00:00.000Z' });
    const nuevo = perfilDe('nuevo');
    await guardarPerfil(viejo);
    await guardarPerfil(nuevo);

    expect(await aplicarRetencion(0)).toBe(0);
    expect(await aplicarRetencion(30)).toBe(1);
    expect((await listarPerfiles()).map((p) => p.contactId)).toEqual(['nuevo']);
  });

  it('olvidar un cliente borra la ficha completa', async () => {
    await cargarPerfil('borrar');
    await olvidarPerfil('borrar');

    expect(await listarPerfiles()).toEqual([]);
  });

  it('filtra los datos sensibles cuando el ajuste está desactivado', () => {
    const perfil = perfilDe('1', {
      state: {
        ...crearEstadoChat('1'),
        captured: {
          curp: 'GODE561231HDFRRT09',
          correo: 'a@b.com',
          cp: '06700',
          planElegido: 'PRO 20',
          productoTexto: 'porta 30 eSIM',
          nip: '1234',
        },
      },
    });

    const filtrado = filtrarPerfil(perfil, false);
    expect(filtrado.state.captured).toEqual({
      planElegido: 'PRO 20',
      productoTexto: 'porta 30 eSIM',
      nip: '1234',
    });

    const completo = filtrarPerfil(perfil, true);
    expect(completo.state.captured.curp).toBe('GODE561231HDFRRT09');
    // El NIP se conserva con el ajuste que sea.
    expect(completo.state.captured.nip).toBe('1234');
  });

  it('mantiene los datos confirmados en memoria al cambiar de chat', async () => {
    const perfil = perfilDe('memoria', {
      state: {
        ...crearEstadoChat('memoria'),
        captured: {
          curp: 'GODE561231HDFRRT09',
          correo: 'a@b.com',
          dn: '5512345678',
          cp: '06700',
          planElegido: 'PRO 20',
          nip: '1234',
        },
      },
    });

    await guardarPerfil(perfil, { guardarDatosSensibles: false });

    // En disco quedó la versión filtrada...
    const [enDisco] = await listarPerfiles();
    expect(enDisco!.state.captured.curp).toBeUndefined();
    expect(enDisco!.state.captured.correo).toBeUndefined();

    // ...pero al volver al chat se recuperan los datos confirmados en la sesión.
    await cargarPerfil('otro-chat');
    const recargado = await cargarPerfil('memoria');
    expect(recargado.state.captured).toMatchObject({
      curp: 'GODE561231HDFRRT09',
      correo: 'a@b.com',
      dn: '5512345678',
      cp: '06700',
      planElegido: 'PRO 20',
      nip: '1234',
    });

    expect(enDisco!.state.captured.nip).toBe('1234');
  });

  it('olvidar un cliente borra también la caché de la sesión', async () => {
    await guardarPerfil(
      perfilDe('cache', {
        state: {
          ...crearEstadoChat('cache'),
          captured: { curp: 'GODE561231HDFRRT09' },
        },
      }),
      { guardarDatosSensibles: false },
    );

    await olvidarPerfil('cache');

    const nuevo = await cargarPerfil('cache');
    expect(nuevo.state.captured.curp).toBeUndefined();
  });

  it('exporta e importa fichas en JSON', async () => {
    const perfil = perfilDe('exportado', {
      resumen: 'Busca portabilidad.',
      notas: [{ id: 'n1', texto: 'Llamar mañana', creadaEn: new Date().toISOString() }],
    });
    await guardarPerfil(perfil);

    const archivo = serializarPerfiles(await listarPerfiles());
    const resultado = await importarPerfiles(archivo);

    expect(resultado.importados).toBe(1);
    expect((await listarPerfiles())[0]!.resumen).toBe('Busca portabilidad.');
  });

  it('el importador tolera un arreglo y avisa fichas inválidas', () => {
    const resultado = parsearPerfiles(
      JSON.stringify([perfilDe('ok'), { sinContacto: true }, 'no-objeto']),
    );

    expect(resultado.perfiles.map((p) => p.contactId)).toEqual(['ok']);
    expect(resultado.errores).toHaveLength(2);
  });

  it('arma el texto de ficha para el prompt', () => {
    const perfil = perfilDe('1', {
      resumen: 'Busca portabilidad.',
      notas: [
        { id: 'n1', texto: 'Llamar mañana', creadaEn: new Date().toISOString() },
        { id: 'n2', texto: 'Prefiere WhatsApp', creadaEn: new Date().toISOString() },
      ],
    });

    const texto = textoFichaParaPrompt(perfil);
    expect(texto).toContain('Resumen: Busca portabilidad.');
    expect(texto).toContain('- Llamar mañana');
    expect(texto).toContain('- Prefiere WhatsApp');
    expect(textoFichaParaPrompt(perfilDe('2'))).toBe('');
  });
});
