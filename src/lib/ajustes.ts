import { browser } from 'wxt/browser';
import { normalizarAjustes, type Ajustes } from './ajustesBase';

export * from './ajustesBase';

const CLAVE_AJUSTES = 'ajustes';

export async function cargarAjustes(): Promise<Ajustes> {
  const datos = await browser.storage.local.get(CLAVE_AJUSTES);
  return normalizarAjustes(datos[CLAVE_AJUSTES]);
}

export async function guardarAjustes(ajustes: Ajustes): Promise<void> {
  await browser.storage.local.set({
    [CLAVE_AJUSTES]: normalizarAjustes(ajustes),
  });
}
