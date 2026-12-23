import { browser } from 'wxt/browser';
import { actualizarTextoPro13, agregarPlanesFaltantes, esPlan } from '@/lib/planes';
import { crearPlanesIniciales } from '@/lib/planesSeed';
import { crearReglasIniciales, esRegla, type ReglaFlujo } from '@/lib/reglas';
import type { Plan } from '@/lib/types';

export const CLAVE_PLANES = 'planes';
export const CLAVE_REGLAS = 'reglasFlujo';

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

  // Agrega las ofertas nuevas del seed sin pisar las que el agente ya editó.
  const semillas = crearPlanesIniciales();
  const conFaltantes = agregarPlanesFaltantes(validos, semillas);
  const semillaPro13 = semillas.find((plan) => plan.id === 'pro-13');
  const combinados = semillaPro13
    ? actualizarTextoPro13(conFaltantes, semillaPro13)
    : conFaltantes;

  if (combinados !== validos) {
    await guardarPlanes(combinados);
  }

  return combinados;
}

export async function guardarPlanes(planes: Plan[]): Promise<void> {
  await browser.storage.local.set({ [CLAVE_PLANES]: planes });
}

/** Reglas de negocio editables. La primera vez siembra las reglas iniciales. */
export async function cargarReglas(): Promise<ReglaFlujo[]> {
  const datos = await browser.storage.local.get(CLAVE_REGLAS);
  const guardadas: unknown = datos[CLAVE_REGLAS];

  if (guardadas === undefined) {
    const iniciales = crearReglasIniciales();
    await guardarReglas(iniciales);
    return iniciales;
  }

  if (!Array.isArray(guardadas)) {
    throw new Error('Las reglas guardadas tienen un formato inesperado.');
  }

  const validas = guardadas.filter(esRegla);
  if (validas.length !== guardadas.length) {
    console.warn(
      `[reglas] Se ignoraron ${guardadas.length - validas.length} reglas con formato inválido.`,
    );
  }

  // Agrega reglas nuevas del seed sin pisar las que el usuario ya editó.
  const ids = new Set(validas.map((regla) => regla.id));
  const faltantes = crearReglasIniciales().filter((regla) => !ids.has(regla.id));
  if (faltantes.length > 0) {
    const combinadas = [...validas, ...faltantes];
    await guardarReglas(combinadas);
    return combinadas;
  }

  return validas;
}

export async function guardarReglas(reglas: ReglaFlujo[]): Promise<void> {
  await browser.storage.local.set({ [CLAVE_REGLAS]: reglas });
}
