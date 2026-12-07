/** Consulta de CACs por código postal en la tienda Movistar. */

export const URL_CAC =
  'https://tienda.movistar.com.mx/flujo-ventas/plan-sin-equipo/checkout/';

/** Ruta del checkout de CACs, sin barra final, para comparar pestañas. */
const RUTA_CAC = '/flujo-ventas/plan-sin-equipo/checkout';

/**
 * true si la URL es la página de CACs (o una subruta suya). Sirve para no
 * reutilizar otras pestañas de la tienda, como `/linea-adicional`, que no
 * tienen el campo de código postal.
 */
export function esUrlCac(url: string | undefined): boolean {
  if (!url) return false;

  try {
    const actual = new URL(url);
    const objetivo = new URL(URL_CAC);
    if (actual.origin !== objetivo.origin) return false;

    const ruta = actual.pathname.replace(/\/+$/, '');
    return ruta === RUTA_CAC || ruta.startsWith(`${RUTA_CAC}/`);
  } catch {
    return false;
  }
}

/** Un CAC (o tienda) del listado de la tienda Movistar. */
export type Cac = {
  /** Id del radio de la tarjeta (`21090016cac`). */
  id: string;
  nombre: string;
  /** Dirección tal como la muestra la página, sin normalizar. */
  direccion: string;
  calle: string;
  colonia: string;
  /** Alcaldía o municipio. */
  municipio: string;
  estado: string;
  /** La página a veces pierde el cero inicial (4 dígitos en vez de 5). */
  cp: string;
};

export type ResultadoCp =
  | {
      ok: true;
      /** true si se encontró el botón visible y se presionó. */
      buscarPresionado: boolean;
      cacs: Cac[];
      /** La búsqueda no devolvió ninguna tarjeta. */
      sinResultados: boolean;
      /** Texto del listado; respaldo si no se pudo estructurar. */
      textoResultados: string;
    }
  | { ok: false; motivo: string };

/** Limpia espacios repetidos y recorta. */
function limpiar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/**
 * Parte la dirección que muestra la página:
 * `Calle: Av. Acoxpa 430, Col: Ex Hacienda Coapa Tlalpan, Tlalpan, Cdmx, Cp: 14300`
 * en calle, colonia, municipio, estado y CP. El listado no trae horario.
 */
export function parsearDireccion(texto: string): Omit<Cac, 'id' | 'nombre' | 'direccion'> {
  const partes = limpiar(texto)
    .split(',')
    .map((parte) => parte.trim())
    .filter(Boolean);

  let calle = '';
  let colonia = '';
  let cp = '';
  const resto: string[] = [];

  for (const parte of partes) {
    const conCalle = /^calle\s*:\s*(.+)$/i.exec(parte);
    if (conCalle) {
      calle = (conCalle[1] ?? '').trim();
      continue;
    }

    const conColonia = /^col(?:onia)?\.?\s*:\s*(.+)$/i.exec(parte);
    if (conColonia) {
      colonia = (conColonia[1] ?? '').trim();
      continue;
    }

    const conCp = /^c\.?\s*p\.?\s*:?\s*(\d{4,5})$/i.exec(parte);
    if (conCp) {
      cp = conCp[1] ?? '';
      continue;
    }

    resto.push(parte);
  }

  // Respaldo: CP pegado al estado sin coma de por medio.
  if (!cp) {
    const suelto = /c\.?\s*p\.?\s*:?\s*(\d{4,5})\s*$/i.exec(limpiar(texto));
    if (suelto) cp = suelto[1] ?? '';
  }

  const municipio = resto[0] ?? '';
  const estado = resto.length > 1 ? (resto[resto.length - 1] ?? '') : municipio;

  return { calle, colonia, municipio, estado, cp };
}

/** Texto que se copia para compartir un CAC con el cliente. */
export function textoCac(cac: Cac): string {
  return `${cac.nombre}\n${cac.direccion}`;
}

/**
 * Lista completa de CACs para pegar de una vez en el chat. El nombre va
 * separado de la dirección por una línea en blanco y cada CAC por dos.
 */
export function textoCacs(cacs: Cac[]): string {
  return cacs
    .map((cac) => `${cac.nombre}\n\n${cac.direccion}`)
    .join('\n\n\n');
}

export function esCac(valor: unknown): valor is Cac {
  if (typeof valor !== 'object' || valor === null) return false;
  const objeto = valor as Record<string, unknown>;

  return (
    typeof objeto.id === 'string' &&
    typeof objeto.nombre === 'string' &&
    typeof objeto.direccion === 'string' &&
    typeof objeto.calle === 'string' &&
    typeof objeto.colonia === 'string' &&
    typeof objeto.municipio === 'string' &&
    typeof objeto.estado === 'string' &&
    typeof objeto.cp === 'string'
  );
}

export function esResultadoCp(valor: unknown): valor is ResultadoCp {
  if (typeof valor !== 'object' || valor === null) return false;
  const objeto = valor as Record<string, unknown>;

  if (objeto.ok === true) {
    return (
      typeof objeto.buscarPresionado === 'boolean' &&
      Array.isArray(objeto.cacs) &&
      objeto.cacs.every(esCac) &&
      typeof objeto.sinResultados === 'boolean' &&
      typeof objeto.textoResultados === 'string'
    );
  }

  return objeto.ok === false && typeof objeto.motivo === 'string';
}
