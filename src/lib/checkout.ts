/**
 * Relleno del paso "Datos personales" del checkout de la tienda Movistar
 * (`/flujo-ventas/plan-sin-equipo/checkout/`).
 *
 * El botón solo completa los campos visibles con **datos de prueba aleatorios**:
 * nombre, apellidos, correo, teléfono, fecha de nacimiento (de un adulto), sexo
 * y estado de nacimiento. En el formulario **no se ingresa ninguna CURP**: la
 * página la genera sola.
 *
 * Acá vive solo la lógica pura (fechas, edad y generación de datos). El DOM se
 * toca en `src/content/checkout.ts`.
 */

import { edadDesdeTexto } from './edad';

/** Sexo del formulario: H = hombre (Masculino), M = mujer (Femenino). */
export type SexoCheckout = 'H' | 'M';

/** Datos que necesita el formulario de datos personales del checkout. */
export type DatosCheckout = {
  /** Nombre(s) de pila, como "NANCY PAOLA". */
  nombre: string;
  apellidoPaterno: string;
  /** Puede quedar vacío: hay personas (sobre todo extranjeras) con un solo apellido. */
  apellidoMaterno: string;
  /** dd/mm/aaaa. Ya normalizada. */
  fechaNacimiento: string;
  sexo?: SexoCheckout;
  /** Código de entidad de nacimiento (AS, MC, NE…). */
  entidad?: string;
  correo?: string;
  /** 10 dígitos, sin espacios. */
  telefono?: string;
};

/** Resultado de rellenar el formulario. */
export type ResultadoCheckout =
  | {
      ok: true;
      /** Campos que se completaron, con etiquetas para mostrar. */
      rellenados: string[];
      /** Cosas que el agente tiene que revisar o completar a mano. */
      avisos: string[];
    }
  | { ok: false; motivo: string };

export type FechaPartes = { dia: number; mes: number; anio: number };

/** Abreviaturas de mes que usa el calendario de la tienda ("12/Feb/1999"). */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function limpiar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function sinAcentos(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function validarPartes(dia: number, mes: number, anio: number): FechaPartes | null {
  if (!Number.isInteger(dia) || !Number.isInteger(mes) || !Number.isInteger(anio)) {
    return null;
  }

  const fecha = new Date(anio, mes - 1, dia);
  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() !== mes - 1 ||
    fecha.getDate() !== dia
  ) {
    return null;
  }

  return { dia, mes, anio };
}

/**
 * Acepta dd/mm/aaaa, aaaa-mm-dd, dd-mm-aaaa y dd/Mmm/aaaa (el formato que
 * muestra el calendario de la tienda).
 */
export function parsearFechaCheckout(valor: string): FechaPartes | null {
  const texto = limpiar(valor);

  const numerica = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (numerica) {
    return validarPartes(Number(numerica[1]), Number(numerica[2]), Number(numerica[3]));
  }

  const iso = texto.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (iso) {
    return validarPartes(Number(iso[3]), Number(iso[2]), Number(iso[1]));
  }

  const conMes = texto.match(/^(\d{1,2})\/([a-záéíóúü]{3,})\/(\d{4})$/i);
  if (conMes) {
    const mes = MESES.indexOf(sinAcentos(conMes[2]!).slice(0, 3));
    if (mes >= 0) {
      return validarPartes(Number(conMes[1]), mes + 1, Number(conMes[3]));
    }
  }

  return null;
}

/** Edad del titular a partir de la fecha del checkout. */
export function edadCheckout(
  datos: DatosCheckout,
  hoy: Date = new Date(),
): number | null {
  return edadDesdeTexto(datos.fechaNacimiento, hoy);
}

const NOMBRES_PRUEBA = [
  'JUAN CARLOS',
  'MARIA FERNANDA',
  'JOSE LUIS',
  'ANA SOFIA',
  'LUIS ANGEL',
  'CARMEN',
  'ROBERTO',
  'PAOLA',
  'DANIEL',
  'VALERIA',
  'MIGUEL ANGEL',
  'SOFIA',
] as const;

const APELLIDOS_PATERNO_PRUEBA = [
  'GARCIA',
  'HERNANDEZ',
  'MARTINEZ',
  'LOPEZ',
  'GONZALEZ',
  'PEREZ',
  'RODRIGUEZ',
  'SANCHEZ',
] as const;

const APELLIDOS_MATERNO_PRUEBA = [
  'RAMIREZ',
  'TORRES',
  'FLORES',
  'RIVERA',
  'GOMEZ',
  'DIAZ',
  'CRUZ',
  'MORALES',
] as const;

/** Entidades del `<select>` (sin "NE": datos de prueba siempre mexicanos). */
const ENTIDADES_PRUEBA = [
  'AS',
  'BC',
  'BS',
  'CC',
  'CL',
  'CM',
  'CS',
  'CH',
  'DF',
  'DG',
  'GT',
  'GR',
  'HG',
  'JC',
  'MC',
  'MN',
  'MS',
  'NT',
  'NL',
  'OC',
  'PL',
  'QT',
  'QR',
  'SP',
  'SL',
  'SR',
  'TC',
  'TS',
  'TL',
  'VZ',
  'YN',
  'ZS',
] as const;

/**
 * Datos de prueba aleatorios para completar el checkout. La fecha siempre da
 * una persona mayor de edad (entre 18 y 70 años).
 */
export function datosCheckoutDePrueba(
  hoy: Date = new Date(),
  aleatorio: () => number = Math.random,
): DatosCheckout {
  const indice = (largo: number) => {
    const valor = Math.floor(aleatorio() * largo);
    return Math.min(largo - 1, Math.max(0, valor));
  };

  const nombre = NOMBRES_PRUEBA[indice(NOMBRES_PRUEBA.length)]!;
  const apellidoPaterno =
    APELLIDOS_PATERNO_PRUEBA[indice(APELLIDOS_PATERNO_PRUEBA.length)]!;
  const apellidoMaterno =
    APELLIDOS_MATERNO_PRUEBA[indice(APELLIDOS_MATERNO_PRUEBA.length)]!;
  const sexo: SexoCheckout = aleatorio() < 0.5 ? 'H' : 'M';
  const entidad = ENTIDADES_PRUEBA[indice(ENTIDADES_PRUEBA.length)]!;

  // Un día antes del cumpleaños 18 para no depender de la hora.
  const hasta = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
  hasta.setDate(hasta.getDate() - 1);
  const desde = new Date(hoy.getFullYear() - 70, 0, 1);
  const nacimiento = new Date(
    desde.getTime() + aleatorio() * (hasta.getTime() - desde.getTime()),
  );

  const dos = (numero: number) => String(numero).padStart(2, '0');
  const fechaNacimiento = `${dos(nacimiento.getDate())}/${dos(
    nacimiento.getMonth() + 1,
  )}/${nacimiento.getFullYear()}`;

  const correo = `${sinAcentos(nombre).split(' ')[0]}.${sinAcentos(
    apellidoPaterno,
  )}${indice(90) + 10}@gmail.com`;

  const telefono = `55${String(indice(100_000_000)).padStart(8, '0')}`;

  return {
    nombre,
    apellidoPaterno,
    apellidoMaterno,
    fechaNacimiento,
    sexo,
    entidad,
    correo,
    telefono,
  };
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function textoOpcional(valor: unknown): boolean {
  return valor === undefined || typeof valor === 'string';
}

export function esDatosCheckout(valor: unknown): valor is DatosCheckout {
  if (!esObjeto(valor)) return false;

  return (
    typeof valor.nombre === 'string' &&
    valor.nombre.trim().length > 0 &&
    typeof valor.apellidoPaterno === 'string' &&
    typeof valor.apellidoMaterno === 'string' &&
    typeof valor.fechaNacimiento === 'string' &&
    parsearFechaCheckout(valor.fechaNacimiento) !== null &&
    (valor.sexo === undefined || valor.sexo === 'H' || valor.sexo === 'M') &&
    textoOpcional(valor.entidad) &&
    textoOpcional(valor.correo) &&
    textoOpcional(valor.telefono)
  );
}

export function esResultadoCheckout(valor: unknown): valor is ResultadoCheckout {
  if (!esObjeto(valor)) return false;

  if (valor.ok === true) {
    return (
      Array.isArray(valor.rellenados) &&
      valor.rellenados.every((item) => typeof item === 'string') &&
      Array.isArray(valor.avisos) &&
      valor.avisos.every((item) => typeof item === 'string')
    );
  }

  return valor.ok === false && typeof valor.motivo === 'string';
}
