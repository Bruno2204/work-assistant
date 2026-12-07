import { parsearBloqueCurp, type DatosCurpBloque } from './curpBloque';

/** Datos del solicitante que devuelve la consulta de gob.mx. */
export type DatosCurpPagina = DatosCurpBloque;

/** Una fila (`etiqueta` / `valor`) de la tabla "Datos del solicitante". */
export type FilaCurpPagina = {
  etiqueta: string;
  valor: string;
};

/**
 * Arma los datos del solicitante desde las filas de gob.mx. Ignora el
 * "Documento probatorio" y cualquier campo que no sea del bloque de CURP.
 * Devuelve `null` si falta la CURP o el nombre.
 */
export function datosCurpDesdeFilas(
  filas: FilaCurpPagina[],
): DatosCurpPagina | null {
  const texto = filas
    .map((fila) => {
      const etiqueta = fila.etiqueta.replace(/:\s*$/, '').trim();
      return etiqueta ? `${etiqueta}: ${fila.valor}` : '';
    })
    .filter(Boolean)
    .join('\n');

  return parsearBloqueCurp(texto);
}

/**
 * Bloque de datos con el mismo formato en que los muestra gob.mx, listo para
 * pegar. No incluye el documento probatorio.
 */
export function textoDatosCurp(datos: DatosCurpPagina): string {
  const lineas = [
    `CURP:\t${datos.curp}`,
    `Nombre(s):\t${datos.nombres}`,
    `Primer apellido:\t${datos.primerApellido}`,
    `Segundo apellido:\t${datos.segundoApellido}`,
    datos.sexo ? `Sexo:\t${datos.sexo}` : null,
    datos.fechaNacimiento
      ? `Fecha de nacimiento: \t${datos.fechaNacimiento}`
      : null,
    datos.nacionalidad ? `Nacionalidad:\t${datos.nacionalidad}` : null,
    datos.entidadNacimiento
      ? `Entidad de nacimiento:\t${datos.entidadNacimiento}`
      : null,
  ].filter((linea): linea is string => linea !== null);

  return lineas.join('\n');
}

/** Validación de la respuesta del content script (la usa el service worker). */
export function esDatosCurpPagina(valor: unknown): valor is DatosCurpPagina {
  if (typeof valor !== 'object' || valor === null) return false;

  const objeto = valor as Record<string, unknown>;
  const esTexto = (clave: string) => typeof objeto[clave] === 'string';
  const esTextoOpcional = (clave: string) =>
    objeto[clave] === undefined || typeof objeto[clave] === 'string';

  return (
    esTexto('curp') &&
    esTexto('nombres') &&
    esTexto('primerApellido') &&
    esTexto('segundoApellido') &&
    esTexto('nombreCompleto') &&
    esTextoOpcional('sexo') &&
    esTextoOpcional('fechaNacimiento') &&
    esTextoOpcional('nacionalidad') &&
    esTextoOpcional('entidadNacimiento')
  );
}

/** Resultado de intentar rellenar y leer la consulta de CURP en gob.mx. */
export type ResultadoCurp =
  | {
      ok: true;
      captcha: boolean;
      buscarPresionado: boolean;
      /** Datos leídos del resultado de gob.mx. */
      datos?: DatosCurpPagina;
      /** Por qué no hay datos (mensaje de gob.mx o de la extensión). */
      motivoSinDatos?: string;
    }
  | { ok: false; motivo: string };

/** Resultado de recargar o abrir la página de CURP. */
export type ResultadoRecarga = { ok: true } | { ok: false; motivo: string };
