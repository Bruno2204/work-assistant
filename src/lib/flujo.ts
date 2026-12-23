import { siguienteDiaEntrega } from './fechaEntrega';
import { esExtranjero } from './nacionalidad';
import type { DatosCapturados, Plan, Producto, TipoOferta } from './types';
import type { Tipificacion } from './tipificaciones';

export type { Producto, TipoOferta } from './types';

/**
 * Flujo de venta real (docs/flujo-venta.md).
 *
 * Este archivo es la fuente de verdad en código: pasos, orden, tipificación y
 * mensajes canónicos. Cuando cambie un paso o un mensaje, actualizar también
 * `docs/flujo-venta.md`.
 *
 * Desde el 25/11/2026 hay **un solo flujo**: los pasos son los mismos para
 * todos los productos y lo que cambia es el mensaje (datos personales, CAC y
 * cierre). El cierre vive dentro de `c_facturacion`.
 */

export const NOMBRES_PRODUCTO: Record<Producto, string> = {
  pospago: 'Pospago',
  prepago_porta: 'Porta Prepago',
  prepago_nueva_esim: 'Nueva Prepago eSIM',
};

export const NOMBRES_OFERTA: Record<TipoOferta, string> = {
  pospago: 'Pospago (plan mensual)',
  prepago_porta: 'Prepago con portabilidad (recargas, misma oferta para eSIM o SIM física)',
  prepago_nueva_esim: 'Prepago línea nueva eSIM (recargas)',
};

export const PRODUCTOS: Producto[] = [
  'pospago',
  'prepago_porta',
  'prepago_nueva_esim',
];

export function esProducto(valor: unknown): valor is Producto {
  return typeof valor === 'string' && (PRODUCTOS as string[]).includes(valor);
}

/** Porta Prepago: primero se intenta eSIM; si no acepta o no es compatible, CAC. */
export function esPrepagoPorta(producto: Producto | null | undefined): boolean {
  return producto === 'prepago_porta';
}

/** Cualquier variante de prepago (recargas). */
export function esProductoPrepago(producto: Producto | null | undefined): boolean {
  return esPrepagoPorta(producto) || producto === 'prepago_nueva_esim';
}

/** Tipo de oferta comercial que corresponde al producto del chat. */
export function ofertaDeProducto(producto: Producto | null | undefined): TipoOferta | null {
  if (!producto) return null;
  if (producto === 'pospago') return 'pospago';
  if (esPrepagoPorta(producto)) return 'prepago_porta';
  return 'prepago_nueva_esim';
}

/** Ofertas activas que ve la IA según el producto del chat. */
export function ofertasParaProducto(
  planes: Plan[],
  producto?: Producto | null,
): Plan[] {
  if (!producto) return planes;

  const oferta = ofertaDeProducto(producto);
  if (oferta === 'pospago') {
    return planes.filter((plan) => (plan.tipo ?? 'pospago') === 'pospago');
  }

  if (oferta === 'prepago_porta') {
    // Si la línea no está activa se ofrece la Nueva Prepago eSIM.
    return planes.filter((plan) => {
      const tipo = plan.tipo ?? 'pospago';
      return tipo === 'prepago_porta' || tipo === 'prepago_nueva_esim';
    });
  }

  return planes.filter(
    (plan) => (plan.tipo ?? 'pospago') === 'prepago_nueva_esim',
  );
}

/**
 * Nombre del plan para el mensaje de cierre: "Plan Pro 13", "Plan Pro 20".
 * PRO 13 ILIMITADO se dice "Plan Pro 13" (docs/flujo-venta.md §2).
 */
export function nombrePlanParaCierre(nombre: string): string {
  const base = nombre
    .replace(/^plan\s+/i, '')
    .replace(/^pro\s+/i, 'Pro ')
    .replace(/\bILIMITADO\b/g, 'Ilimitado');

  const sinIlimitado = base.replace(
    /\s+Ilimitado$/,
    (match, _offset: number, texto: string) => (/\d/.test(texto) ? '' : match),
  );

  return `Plan ${sinIlimitado}`.trim();
}

export type MensajeCliente = {
  /** Texto literal que se copia al cliente. */
  texto: string;
  /** Etiqueta del botón para copiar. */
  etiqueta: string;
  /** Cuándo aplica, para el prompt y la documentación. */
  cuando?: string;
};

export type PasoFlujo = {
  id: string;
  titulo: string;
  descripcion: string;
  tipificacion: Tipificacion | null;
  /** Mensajes canónicos al cliente, en orden. Vacío = paso sin mensaje fijo. */
  mensajesCliente: MensajeCliente[];
  /** Paso interno: no se muestra en el selector del panel. */
  interno?: boolean;
};

export const PASO_INICIAL = 'p_saludo';

// ---------------------------------------------------------------------------
// Mensajes literales (docs/flujo-venta.md §3–§7)
// No corregir tildes ni emojis sin confirmarlo: son los textos que se envían.
// ---------------------------------------------------------------------------

export const MENSAJE_DN = `Okay, para empezar su cambio, ¿me compartes el número que deseas pasar a Movistar?`;

export const MENSAJE_LINEA_ACTIVA = `¿La línea que quieres portar está activa en este momento? (es decir, ¿recibe llamadas y SMS normalmente?)`;

export const MENSAJE_NIP = `Bien, ahora llama o envía un SMS con la palabra *NIP* al 051 desde la línea que deseas pasar a Movistar. Una vez que recibas el código, por favor, compártelo conmigo junto con la fecha de vigencia.`;

export const MENSAJE_DATOS_PERSONALES = `Genial, ahora para continuar con tu cambio requerimos:

➡️Correo electrónico:
➡️N° de contacto adicional: (distinto al número que desea pasar a Movistar):
➡️CURP:`;

export const MENSAJE_DATOS_PERSONALES_LINEA_NUEVA = `Bien, para activar tu línea nueva, necesitamos que nos proporciones:

➡️Correo electrónico:
➡️Número de contacto:
➡️CURP:`;

/** Mismo mensaje que ya usaba la extensión: ofrecer eSIM + pedir captura de *#06#. */
export const MENSAJE_ESIM = `¿Te gustaría realizar el proceso en modalidad eSIM? Así podrás activar tu línea de forma digital y sin necesidad de acudir a una sucursal.

📱 Para verificar si tu equipo es compatible con nuestra eSIM, por favor sigue estos pasos:

1️⃣ Abre la aplicación de llamadas de tu teléfono.

2️⃣ Marca *#06# como si fueras a realizar una llamada.

3️⃣ Envíame una captura de pantalla de la información que aparezca para verificar la compatibilidad de tu equipo.`;

export const MENSAJE_ESIM_COMPATIBLE = `Perfecto, tu equipo es compatible con eSIM, por lo que podemos continuar con el proceso. 😊
Ten en cuenta que, para finalizar la contratación y activar tu línea, es indispensable estar en México y contar con tu INE original y vigente.`;

/**
 * Seguimiento cuando la captura de *#06# muestra IMEI pero no el EID.
 * El IMEI solo no confirma compatibilidad con eSIM.
 */
export const MENSAJE_ESIM_EID = `En el cuadro que le aparece al marcar el codigo solicitado, ¿cuenta con un codigo EID? Y si es asi, ¿podria brindarme una captura del codigo?

Puede deslizar el cuadro hacia abajo y verificar si se encuentra un codigo que dice "EID".`;

export const MENSAJE_NO_ESIM_1 = `Disculpe, no contamos con compatibilidad con eSIM con su equipo, ¿Le gustaria continuar con una SIM fisica?`;

export const MENSAJE_NO_ESIM_2 = `Si me comparte su codigo postal, le compartiré los centros cercanos que tenemos disponibles para que pueda recoger su SIM`;

/** Mismo mensaje que ya usaba la extensión. */
export const MENSAJE_DIRECCION_FACTURACION = `Ahora para continuar, nos podria brindar los siguientes datos en el siguiente orden:

➡️ CALLE:
➡️ NUMERO EXTERIOR:
➡️ NÚMERO INTERIOR:
➡️ CÓDIGO POSTAL:
➡️ COLONIA:`;

const PARRAFO_BAJA_AUTOMATICA = `*El día asignado a recoger el SIM, se le da de baja con su compañía actual automáticamente (No debe dar de baja la línea actual), dejando de tener línea ese único día hasta insertar el SIM Movistar.*`;

export const MENSAJE_CORREO_ESIM = `Disculpe, el sistema solo nos permite el envio de la eSIM a correos Gmail o Icloud, ¿nos puede brindar algun correo con alguno de estos dominios?`;

export const MENSAJE_MENOR_EDAD = `Disculpe, lamentablemente no podemos continuar con el proceso si eres menor de edad. Pero si quieres, podemos realizar el cambio a nombre de un adulto o tutor, siempre y cuando esté presente y de acuerdo con que se utilicen sus datos.

 Y será esa persona quien deba recoger la SIM Movistar, presentando INE vigente.

 ¿Quieres continuar de esa manera?`;

export const MENSAJE_EXTRANJERO = `¿Cuenta con Tarjeta de Residencia Permanente?`;

/** Sirve para el mexicano sin INE y para el extranjero que quiere eSIM. */
export const MENSAJE_PASAPORTE = `¿Cuenta con Pasaporte original y vigente?`;

/** Cuando no hay INE/pasaporte o el extranjero no tiene residencia. */
export const MENSAJE_TITULAR_ALTERNO = `En ese caso, puedo ofrecerte realizar el proceso con una SIM física a nombre de algún familiar o amigo, que siempre y cuando esté de acuerdo con que se utilicen sus datos, acepte quedar como titular de la línea y pueda recoger la SIM en un Centro de Atención presentando su INE o pasaporte original y vigente.`;

/** Frase obligatoria cuando la línea queda a nombre de otra persona. */
export const FRASE_TITULAR_PRESENTE = `siempre y cuando esté presente y de acuerdo con que se utilicen sus datos.`;

export const MENSAJE_TITULAR_DISTINTO = `La línea quedará a nombre de {nombreTitular}, ${FRASE_TITULAR_PRESENTE} El proceso será con SIM física en un Centro de Atención.`;

export const MENSAJE_CAC_ENTREGA = `¿Me indica en cuál centro de atención puede recoger su SIM {cuandoEntrega}?

Debe acudir ÚNICAMENTE el Titular de la línea con su INE o Pasaporte original y vigente

{bajaAutomatica}`;

/**
 * Variante cuando la consulta del CP devolvió un solo CAC: se confirma ese
 * centro en vez de preguntar cuál elige.
 */
export const MENSAJE_CAC_CONFIRMAR_UNO = `¿Me confirma si puede recoger su SIM {cuandoEntrega} en este centro de atencion?

Debe acudir ÚNICAMENTE el Titular de la línea con su INE o Pasaporte original y vigente

{bajaAutomatica}`;

/**
 * Si el cliente no puede el día asignado: se ofrece un día posterior. Nunca se
 * ofrece envío a domicilio (decisión 2026-11-28).
 */
export const MENSAJE_CAC_OTRO_DIA = `En ese caso, ¿qué día le acomoda para recoger su SIM? También podemos asignarle un día posterior si lo prefiere.`;

export const MENSAJE_CIERRE = `Bien, haremos el cambio de compañía a nombre de {nombreTitular} con el {plan}`;

export const MENSAJE_CIERRE_LINEA_NUEVA = `Bien, haremos la línea nueva (con número nuevo) a nombre de {nombreTitular} con el {plan}`;

export const MENSAJE_CIERRE_PREPAGO = `Bien, haremos el cambio de compañía a nombre de {nombreTitular}`;

export const MENSAJE_CIERRE_PREPAGO_ESIM = `Bien, haremos la línea nueva (con número nuevo) a nombre de {nombreTitular}`;

/**
 * Registro de la línea. Se copia desde Facturación y cierre.
 * A un extranjero no se le copia registro.
 */
export const MENSAJE_REGISTRO_ESIM = `Antes de finalizar, te comento que por disposición oficial será necesario vincular tu línea móvil.

1º: Activa tu línea, una vez que te llegue el QR al correo que nos has proporcionado.
2º. Una vez completada la activación, debes:
* Ingresar a https://movistar.registrotelefonico.com/registro
o al enlace recibido por mensaje de texto, y vincular tu línea con INE o pasaporte original y vigente.
* Registrar tus datos asociados a tu número de teléfono.
* Recibirás un código vía SMS (OTP) que será necesario para validar tu identidad.
3º: Una vez finalizado el registro, marca al *611 para validar que la línea esté activa (envío de SMS, llamadas, uso de datos).`;

export const MENSAJE_REGISTRO_CAC = `Antes de finalizar, te comento que por disposición oficial será necesario vincular tu línea móvil.

Para la activación de la línea:

1º: Activa tu línea.
2º. Una vez completada la activación, debes:
* Ingresar a https://movistar.registrotelefonico.com/registro o al enlace recibido por mensaje de texto, y vincular tu línea con INE o pasaporte original y vigente.
* Registrar tus datos asociados a tu número de teléfono.
* Recibirás un código vía SMS (OTP) que será necesario para validar tu identidad.
3º: Una vez finalizado el registro, marca al *611 para validar que la línea esté activa (envío de SMS, llamadas, uso de datos).`;

/**
 * Mensajes de gestión según producto y entrega. Se copian desde Facturación y
 * cierre. En prepago portabilidad no aplica.
 */
/**
 * Primer mensaje de la gestión. Cuando ya se envió, la venta está cerrada y no
 * corresponde ofrecer un follow de seguimiento.
 */
export const INICIO_MENSAJE_GESTION = `¡Tu gestión está en proceso!`;

export const MENSAJE_GESTION_POSPAGO_CAC = `${INICIO_MENSAJE_GESTION}

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

❗ El registro de línea únicamente lo debe realizar el titular de la línea.

📝 Recuerda que para retirar debes llevar tu INE vigente.

Ten en cuenta que tu línea tiene un cargo único por apertura de $160, que se dividirá en 4 pagos de $40 durante los primeros meses, que se verá reflejado en sus primeras 4 facturas mensuales`;

/** Prepago no tiene cargo por apertura: mismo texto sin el párrafo de $160. */
export const MENSAJE_GESTION_PREPAGO_CAC = `${INICIO_MENSAJE_GESTION}

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

❗ El registro de línea únicamente lo debe realizar el titular de la línea.

📝 Recuerda que para retirar debes llevar tu INE vigente.`;

export const MENSAJE_GESTION_PORTA_ESIM = `${INICIO_MENSAJE_GESTION}

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal, y el codigo QR para activar tu eSIM en un plazo de 24 a 48 horas.

❎ *Si recibes el correo antes de tu fecha de cambio, No escanear el QR hasta quedarte sin línea con tu compañía actual, ya que la esim podría dañarse.*

Ten en cuenta que tu línea tiene un cargo único por apertura de $160, que se dividirá en 4 pagos de $40 durante los primeros meses.`;

export const MENSAJE_GESTION_NUEVA_ESIM = `${INICIO_MENSAJE_GESTION}

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

En un plazo de 24 horas recibirás un correo con el QR a escanear para Activar tu Esim

Ten en cuenta que tu línea tiene un cargo único por apertura de $160, que se dividirá en 4 pagos de $40 durante los primeros meses.

✅ Si *después de 24 horas* ya verificaste tu casilla de correo electrónico, incluyendo la carpeta de Spam o Correo no deseado, y aún no recibiste tu código QR, comunícate con el siguiente canal de atención para que puedan ayudarte con la recepción del mismo y así completar la activación de tu eSIM (clic en el siguiente enlace)

Atención especializada eSIM:
https://wa.me/message/T674ZWMYIATPK1`;

/** Prepago eSIM no tiene cargo por apertura: mismo texto sin el párrafo de $160. */
export const MENSAJE_GESTION_PREPAGO_ESIM = `${INICIO_MENSAJE_GESTION}

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

En un plazo de 24 horas recibirás un correo con el QR a escanear para Activar tu Esim

✅ Si *después de 24 horas* ya verificaste tu casilla de correo electrónico, incluyendo la carpeta de Spam o Correo no deseado, y aún no recibiste tu código QR, comunícate con el siguiente canal de atención para que puedan ayudarte con la recepción del mismo y así completar la activación de tu eSIM (clic en el siguiente enlace)

Atención especializada eSIM:
https://wa.me/message/T674ZWMYIATPK1`;

/** Prepago eSIM de portabilidad no tiene cargo por apertura: mismo texto sin $160. */
export const MENSAJE_GESTION_PORTA_PREPAGO_ESIM = `${INICIO_MENSAJE_GESTION}

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal, y el codigo QR para activar tu eSIM en un plazo de 24 a 48 horas.

❎ *Si recibes el correo antes de tu fecha de cambio, No escanear el QR hasta quedarte sin línea con tu compañía actual, ya que la esim podría dañarse.*`;

/**
 * Mensaje de cierre que corresponde según la rama y el producto.
 * En prepago no se menciona plan ni recargas: solo el nombre del titular.
 */
export function mensajeCierre(estado: {
  branch: 'portabilidad' | 'linea_nueva' | null;
  producto: Producto | null;
}): string {
  if (estado.producto === 'prepago_nueva_esim') return MENSAJE_CIERRE_PREPAGO_ESIM;
  if (estado.producto === 'prepago_porta') return MENSAJE_CIERRE_PREPAGO;

  return estado.branch === 'linea_nueva' ? MENSAJE_CIERRE_LINEA_NUEVA : MENSAJE_CIERRE;
}

export const MENSAJE_LINEA_NO_ACTIVA = `Disculpe, necesitamos que cuente con linea activa para poder realizar el cambio conservando su numero.
Si desea, le puedo ofrecer una linea nueva con un numero nuevo ¿Le parece bien?`;

/** Cliente que era Movistar y se cambió: preguntar cuándo fue el cambio. */
export const MENSAJE_VOLVER_MOVISTAR = `¿Hace cuánto tiempo realizó su cambio de compañía?`;

export type VariablesMensaje = {
  /** Nombre corto: "Plan Pro 20". */
  plan?: string;
  /** Nombre completo del titular, en mayúsculas. */
  nombreTitular?: string;
  /** "mañana miércoles 25/11/2026" o "el día lunes 30/11/2026". */
  cuandoEntrega?: string;
  /** true = agregar el párrafo de baja automática (solo portabilidad). */
  bajaAutomatica?: boolean;
};

/**
 * Reemplaza variables y quita el párrafo de baja automática cuando no aplica.
 * Si falta una variable, deja un texto visible para que el agente lo complete.
 */
export function renderMensaje(texto: string, variables: VariablesMensaje = {}): string {
  const nombreTitular = (variables.nombreTitular ?? 'NOMBRE COMPLETO DEL CLIENTE')
    .trim()
    .toUpperCase();

  let salida = texto
    .replaceAll('{plan}', variables.plan ?? 'Plan Pro XX')
    .replaceAll('{nombreTitular}', nombreTitular)
    .replaceAll(
      '{cuandoEntrega}',
      variables.cuandoEntrega ?? siguienteDiaEntrega().cuandoEntrega,
    )
    .replaceAll('{bajaAutomatica}', variables.bajaAutomatica ? PARRAFO_BAJA_AUTOMATICA : '');

  return salida.replace(/\n{3,}/g, '\n\n').trim();
}

// ---------------------------------------------------------------------------
// Pasos
// ---------------------------------------------------------------------------

export const GRUPOS_FLUJO: { titulo: string; pasos: PasoFlujo[] }[] = [
  {
    titulo: 'Flujo normal',
    pasos: [
      {
        id: 'p_saludo',
        titulo: 'Saludar al cliente',
        descripcion: 'Saludar y entender qué busca.',
        tipificacion: null,
        mensajesCliente: [],
      },
      {
        id: 'p_confirmo_plan',
        titulo: 'Confirmar plan y producto',
        descripcion:
          'Presentar o confirmar el plan/oferta y si es portabilidad o línea nueva.',
        tipificacion: 'Lead Calificado',
        mensajesCliente: [],
      },
      {
        id: 'p_dn',
        titulo: 'Pedir número a portar',
        descripcion: 'Pedir el número a portar. Omitir en línea nueva.',
        tipificacion: 'Lead Calificado',
        mensajesCliente: [
          {
            texto: MENSAJE_DN,
            etiqueta: 'Pedir número',
          },
        ],
      },
      {
        id: 'p_linea_activa',
        titulo: 'Confirmar línea activa',
        descripcion: 'Verificar que la línea esté activa. Omitir en línea nueva.',
        tipificacion: 'Prospecto – validación línea activa',
        mensajesCliente: [
          {
            texto: MENSAJE_LINEA_ACTIVA,
            etiqueta: 'Confirmar línea activa',
          },
        ],
      },
      {
        id: 'p_linea_no_activa',
        titulo: 'Línea no activa: ofrecer línea nueva',
        descripcion:
          'Si la línea no está activa, ofrecer continuar con línea nueva. En prepago, ofrecer además la oferta Nueva Prepago eSIM.',
        tipificacion: null,
        mensajesCliente: [
          {
            texto: MENSAJE_LINEA_NO_ACTIVA,
            etiqueta: 'Ofrecer línea nueva',
          },
        ],
      },
      {
        id: 'p_nip',
        titulo: 'Pedir NIP',
        descripcion: 'Pedir el NIP de portabilidad y su fecha de vigencia. Omitir en línea nueva.',
        tipificacion: 'Prospecto – NIP',
        mensajesCliente: [
          {
            texto: MENSAJE_NIP,
            etiqueta: 'Pedir NIP',
          },
        ],
      },
      {
        id: 's_datos_personales',
        titulo: 'Datos personales',
        descripcion:
          'Pedir correo, contacto y CURP. En portabilidad (pospago o Porta Prepago) el CP no se pide acá: solo en CAC si el cliente no acepta eSIM o el equipo no es compatible.',
        tipificacion: 'Prospecto – datos personales',
        mensajesCliente: [
          {
            texto: MENSAJE_DATOS_PERSONALES_LINEA_NUEVA,
            etiqueta: 'Datos (línea nueva)',
            cuando: 'Línea nueva (pospago o Nueva Prepago eSIM)',
          },
          {
            texto: MENSAJE_DATOS_PERSONALES,
            etiqueta: 'Datos (portabilidad)',
            cuando: 'Portabilidad pospago o Porta Prepago',
          },
        ],
      },
      {
        id: 's_valida_equipo',
        titulo: 'eSIM: ofrecer y validar equipo',
        descripcion:
          'Ofrecer eSIM, pedir la captura de *#06# y verificar que aparezca el código EID. El IMEI solo no confirma compatibilidad. Aplica a todos los productos: en Porta Prepago se intenta primero la eSIM; si el cliente no acepta o el equipo no es compatible, sigue SIM física en CAC. Al confirmarlo como apto, sigue Facturación y cierre.',
        tipificacion: 'Prospecto – Validación eSIM',
        mensajesCliente: [
          {
            texto: MENSAJE_ESIM,
            etiqueta: 'Ofrecer eSIM',
          },
          {
            texto: MENSAJE_ESIM_EID,
            etiqueta: 'Pedir EID',
          },
        ],
      },
      {
        id: 'n_cac_entrega',
        titulo: 'SIM física / CAC',
        descripcion:
          'Si el equipo no es compatible o el cliente no acepta eSIM: ofrecer SIM física, pedir CP, compartir los CACs y acordar la fecha de entrega.',
        tipificacion: 'Prospecto – CAC',
        mensajesCliente: [
          {
            texto: MENSAJE_NO_ESIM_1,
            etiqueta: 'Ofrecer SIM física',
            cuando: 'Equipo no compatible con eSIM y todavía sin CP',
          },
          {
            texto: MENSAJE_NO_ESIM_2,
            etiqueta: 'Pedir código postal',
            cuando: 'Todavía no hay CP para buscar los CACs',
          },
          {
            texto: MENSAJE_CAC_ENTREGA,
            etiqueta: 'Confirmar retiro (varios CACs)',
            cuando: 'Cuando ya se compartió la lista con varios CACs',
          },
          {
            texto: MENSAJE_CAC_CONFIRMAR_UNO,
            etiqueta: 'Confirmar retiro (un CAC)',
            cuando: 'Cuando el CP devolvió un solo CAC',
          },
          {
            texto: MENSAJE_CAC_OTRO_DIA,
            etiqueta: 'Ofrecer otro día',
            cuando: 'Si el cliente no puede el día asignado',
          },
        ],
      },
      {
        id: 'c_facturacion',
        titulo: 'Facturación y cierre',
        descripcion:
          'En pospago: pedir calle, números, CP y colonia, y al confirmar mandar el cierre. En prepago: solo el cierre (no se piden datos de facturación).',
        tipificacion: 'Prospecto – datos facturación',
        mensajesCliente: [
          {
            texto: MENSAJE_DIRECCION_FACTURACION,
            etiqueta: 'Datos de facturación',
            cuando: 'Solo pospago',
          },
          {
            texto: MENSAJE_CIERRE,
            etiqueta: 'Mensaje de cierre',
            cuando: 'Cierre de portabilidad pospago',
          },
          {
            texto: MENSAJE_CIERRE_LINEA_NUEVA,
            etiqueta: 'Mensaje de cierre',
            cuando: 'Cierre de línea nueva pospago',
          },
          {
            texto: MENSAJE_CIERRE_PREPAGO,
            etiqueta: 'Mensaje de cierre',
            cuando: 'Cierre de Porta Prepago (eSIM o CAC)',
          },
          {
            texto: MENSAJE_CIERRE_PREPAGO_ESIM,
            etiqueta: 'Mensaje de cierre',
            cuando: 'Cierre de prepago línea nueva eSIM',
          },
          {
            texto: MENSAJE_ESIM_COMPATIBLE,
            etiqueta: 'Equipo compatible',
            cuando: 'Cuando la captura mostró el EID (entrega eSIM)',
          },
        ],
      },
      {
        id: 'c_registro',
        titulo: 'Registro interno (Venta)',
        descripcion:
          'Llenar la plantilla interna (ccps, ccpr, ccln o espr). No es mensaje al cliente.',
        tipificacion: 'Venta',
        mensajesCliente: [],
        interno: true,
      },
    ],
  },
  {
    titulo: 'Excepciones (solo si aplica)',
    pasos: [
      {
        id: 'n_cac_no_acepta',
        titulo: 'No acepta CAC',
        descripcion: 'Si no acepta el CAC. Correr siempre la fecha u ofrecer un día posterior.',
        tipificacion: 'Prospecto caído equipo no apto',
        mensajesCliente: [],
      },
    ],
  },
];

export const PASOS: PasoFlujo[] = GRUPOS_FLUJO.flatMap((grupo) => grupo.pasos);

export function pasoPorId(id: string): PasoFlujo | undefined {
  return PASOS.find((paso) => paso.id === id);
}

/** Pasos en los que se asigna el CAC y se define la fecha de retiro (FVC). */
const PASOS_DE_CAC = new Set(['n_cac_entrega', 'n_cac_no_acepta']);

/** true si el paso es de CAC: ahí aplica el formateador de "Datos CAC". */
export function esPasoDeCac(pasoId: string): boolean {
  return PASOS_DE_CAC.has(pasoId);
}

/** "p_confirmo_plan" → "Confirmar plan y producto (p_confirmo_plan)". */
export function nombrePaso(id: string): string {
  const paso = pasoPorId(id);
  return paso ? `${paso.titulo} (${paso.id})` : id;
}

/** Solo el título, para la UI. */
export function tituloPaso(id: string): string {
  return pasoPorId(id)?.titulo ?? id;
}

/** Mensajes canónicos de un paso, ya renderizados con las variables disponibles. */
export function mensajesDePaso(
  pasoId: string,
  variables: VariablesMensaje = {},
): string[] {
  return (pasoPorId(pasoId)?.mensajesCliente ?? []).map((mensaje) =>
    renderMensaje(mensaje.texto, variables),
  );
}

/** Estado mínimo para elegir el mensaje que corresponde al producto y la entrega. */
export type EstadoMensajes = {
  stepId: string;
  branch: 'portabilidad' | 'linea_nueva' | null;
  producto: Producto | null;
  modalidad: 'esim' | 'cac' | null;
  captured: Pick<
    DatosCapturados,
    'nombreTitular' | 'planElegido' | 'nacionalidad'
  >;
  /**
   * CACs que devolvió la consulta de CP. 1 = confirmar ese centro; cualquier
   * otro valor (o null) = preguntar cuál elige. Por defecto, varios.
   */
  cantidadCacs?: number | null;
};

function mensajeDatosPersonales(estado: EstadoMensajes): MensajeCliente {
  // En portabilidad (pospago o Porta Prepago) no se pide CP en este paso:
  // se pide recién en CAC si el cliente no acepta eSIM o el equipo no es
  // compatible.
  if (
    estado.branch === 'linea_nueva' ||
    estado.producto === 'prepago_nueva_esim'
  ) {
    return {
      texto: MENSAJE_DATOS_PERSONALES_LINEA_NUEVA,
      etiqueta: 'Datos (línea nueva)',
    };
  }

  return {
    texto: MENSAJE_DATOS_PERSONALES,
    etiqueta: 'Datos (portabilidad)',
  };
}

function mensajesCac(estado: EstadoMensajes): MensajeCliente[] {
  const mensajes: MensajeCliente[] = [];
  const cacsConsultados =
    typeof estado.cantidadCacs === 'number' && estado.cantidadCacs > 0;

  // Sin búsqueda de CACs todavía: ofrecer SIM física y pedir el CP. El CP no se
  // confirma ni se guarda; solo se usa para consultar los centros.
  if (!cacsConsultados) {
    mensajes.push({
      texto: MENSAJE_NO_ESIM_1,
      etiqueta: 'Ofrecer SIM física',
    });

    mensajes.push({
      texto: MENSAJE_NO_ESIM_2,
      etiqueta: 'Pedir código postal',
    });
  }

  // El mensaje de fecha se muestra siempre en el paso CAC: con o sin búsqueda.
  mensajes.push(
    estado.cantidadCacs === 1
      ? {
          texto: MENSAJE_CAC_CONFIRMAR_UNO,
          etiqueta: 'Confirmar retiro (un CAC)',
        }
      : {
          texto: MENSAJE_CAC_ENTREGA,
          etiqueta: 'Confirmar retiro (varios CACs)',
        },
  );

  mensajes.push({
    texto: MENSAJE_CAC_OTRO_DIA,
    etiqueta: 'Ofrecer otro día',
  });

  return mensajes;
}

/** Entrega efectiva: la guardada o, si falta, la que impone el producto. */
function modalidadEfectiva(
  estado: EstadoMensajes,
): 'esim' | 'cac' | null {
  if (estado.modalidad) return estado.modalidad;
  if (estado.producto === 'prepago_nueva_esim') return 'esim';
  return null;
}

/** Registro interno de la línea; a un extranjero no se le copia. */
function registroDeLinea(estado: EstadoMensajes): MensajeCliente | null {
  if (esExtranjero(estado.captured.nacionalidad)) return null;

  const modalidad = modalidadEfectiva(estado);
  if (modalidad === 'esim') {
    return { texto: MENSAJE_REGISTRO_ESIM, etiqueta: 'Registro' };
  }
  if (modalidad === 'cac') {
    return { texto: MENSAJE_REGISTRO_CAC, etiqueta: 'Registro' };
  }

  return null;
}

/**
 * Gestión interna: pospago CAC, portabilidad eSIM y línea nueva eSIM.
 * A un extranjero no se le inserta gestión: usa otros textos.
 */
function gestionDeLinea(estado: EstadoMensajes): MensajeCliente | null {
  if (esExtranjero(estado.captured.nacionalidad)) return null;

  const modalidad = modalidadEfectiva(estado);

  if (estado.producto === 'pospago' && modalidad === 'cac') {
    return {
      texto: MENSAJE_GESTION_POSPAGO_CAC,
      etiqueta: 'Gestión',
    };
  }

  if (estado.producto === 'prepago_porta' && modalidad === 'cac') {
    return {
      texto: MENSAJE_GESTION_PREPAGO_CAC,
      etiqueta: 'Gestión',
    };
  }

  if (estado.producto === 'prepago_porta' && modalidad === 'esim') {
    return {
      texto: MENSAJE_GESTION_PORTA_PREPAGO_ESIM,
      etiqueta: 'Gestión',
    };
  }

  if (modalidad === 'esim') {
    if (estado.producto === 'prepago_nueva_esim') {
      return {
        texto: MENSAJE_GESTION_PREPAGO_ESIM,
        etiqueta: 'Gestión',
      };
    }

    return {
      texto:
        estado.branch === 'linea_nueva'
          ? MENSAJE_GESTION_NUEVA_ESIM
          : MENSAJE_GESTION_PORTA_ESIM,
      etiqueta: 'Gestión',
    };
  }

  return null;
}

function mensajesFacturacion(estado: EstadoMensajes): MensajeCliente[] {
  const cierre: MensajeCliente = {
    texto: mensajeCierre(estado),
    etiqueta: 'Mensaje de cierre',
  };

  // Orden de la tarjeta: equipo compatible, datos de facturación, cierre,
  // registro y gestión.
  const mensajes: MensajeCliente[] = [];

  // El mensaje de equipo compatible se manda al cerrar la venta eSIM.
  if (modalidadEfectiva(estado) === 'esim') {
    mensajes.push({
      texto: MENSAJE_ESIM_COMPATIBLE,
      etiqueta: 'Equipo compatible',
    });
  }

  // En prepago no hay facturación: el paso queda solo para el cierre.
  if (!esProductoPrepago(estado.producto)) {
    mensajes.push({
      texto: MENSAJE_DIRECCION_FACTURACION,
      etiqueta: 'Datos de facturación',
    });
  }
  mensajes.push(cierre);

  const registro = registroDeLinea(estado);
  if (registro) mensajes.push(registro);

  const gestion = gestionDeLinea(estado);
  if (gestion) mensajes.push(gestion);

  return mensajes;
}

/**
 * Mensajes que corresponden al paso según producto, rama y entrega. Es lo que
 * usa la tarjeta del panel: un solo flujo, mensajes que cambian solos.
 */
export function mensajesParaEstado(
  estado: EstadoMensajes,
  variables: VariablesMensaje = {},
): MensajeCliente[] {
  const mensajes = (): MensajeCliente[] => {
    switch (estado.stepId) {
      case 's_datos_personales':
        return [mensajeDatosPersonales(estado)];
      case 'n_cac_entrega':
        return mensajesCac(estado);
      case 'c_facturacion':
        return mensajesFacturacion(estado);
      default:
        return pasoPorId(estado.stepId)?.mensajesCliente ?? [];
    }
  };

  return mensajes().map((mensaje) => ({
    ...mensaje,
    texto: renderMensaje(mensaje.texto, variables),
  }));
}

/** Texto del flujo para el prompt: pasos + mensajes canónicos. */
export const FLUJO_TEXTO = GRUPOS_FLUJO.map((grupo) => {
  const pasos = grupo.pasos
    .filter((paso) => !paso.interno)
    .map((paso) => {
      const tipificacion = paso.tipificacion ? ` [tipificación: ${paso.tipificacion}]` : '';
      const mensajes =
        paso.mensajesCliente.length > 0
          ? `\n  Mensaje canónico (literal, las variables entre llaves se completan):\n${paso.mensajesCliente
              .map((mensaje) => {
                const cuando = mensaje.cuando ? ` (${mensaje.cuando})` : '';
                return `  ---${cuando}\n  ${mensaje.texto.replaceAll('\n', '\n  ')}`;
              })
              .join('\n')}`
          : '\n  Sin mensaje canónico: redactar según la conversación.';

      return `- ${paso.id} — ${paso.titulo}: ${paso.descripcion}${tipificacion}${mensajes}`;
    })
    .join('\n');

  return `${grupo.titulo}\n${pasos}`;
}).join('\n\n');
