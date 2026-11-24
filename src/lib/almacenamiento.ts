import { browser } from 'wxt/browser';
import { esPlan } from '@/lib/planes';
import { crearPlanesIniciales } from '@/lib/planesSeed';
import type { Plan } from '@/lib/types';

export const CLAVE_PLANES = 'planes';

/**
 * Lee los planes de `chrome.storage.local`.
 * La primera vez siembra los planes del SPEC §8.3.
 */
export async function cargarPlanes(): Promise<Plan[]> {
  const datos = await browser.storage.local.get(CLAVE_PLANES);
  const guardados: unknown = datos[CLAVE_PLANES];

  if (guardados === undefined) {
    const iniciales = crearPlanesIniciales();
    await guardarPlanes(iniciales);
    return iniciales;
  }

  if (!Array.isArray(guardados)) {
    throw new Error(
      'Los planes guardados tienen un formato inesperado. Podés importar un respaldo o borrar los datos de la extensión.',
    );
  }

  const validos = guardados.filter(esPlan);
  if (validos.length !== guardados.length) {
    console.warn(
      `[planes] Se ignoraron ${guardados.length - validos.length} planes con formato inválido.`,
    );
  }

  return validos;
}

export async function guardarPlanes(planes: Plan[]): Promise<void> {
  await browser.storage.local.set({ [CLAVE_PLANES]: planes });
}
