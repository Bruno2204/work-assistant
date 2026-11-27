# Flujo de venta — fuente de verdad operativa

> Relevado con Bruno el **24/11/2026**. Describe el flujo real que se usa hoy por chat en Respond.io.
>
> **Jerarquía de documentos:** este archivo manda sobre la sección 5 del `SPEC_asistente_ventas_movistar.md` cuando haya diferencias. El SPEC sigue siendo la fuente para arquitectura, privacidad e hitos.
>
> **Si cambia un paso o un mensaje:** actualizar este archivo **y** `src/lib/flujo.ts` (ver §13). No duplicar el texto en componentes de React.

---

## 0. Resumen en una imagen

```mermaid
flowchart TD
  A[Saludar] --> B[Confirmar plan y producto]
  B --> C{¿Portabilidad?}
  C -->|Sí| D[Pedir número a portar]
  D --> E{¿Línea activa?}
  E -->|No| X[Ofrecer línea nueva]
  E -->|Sí| G[Pedir NIP]
  C -->|No, línea nueva| F[Datos personales]
  X --> F
  G --> F

  F --> H{¿Prepago con portabilidad?}
  H -->|Sí| I[SIM física / CAC]
  H -->|No| J[eSIM: ofrecer y validar equipo]
  J -->|Compatible| K[Facturación y cierre]
  J -->|No compatible| I
  I --> K
  K --> L[Registro interno: Venta]
```

**Regla de oro:** un solo flujo para todos los productos. Los pasos no cambian; **lo que cambia es el mensaje** (datos personales, CAC y cierre) según producto, rama y entrega. Cada paso tiene mensajes canónicos que se copian **literales** (sin IA) y un botón para insertarlos cuando se confirma el dato anterior.

**Cierre:** el mensaje de cierre vive dentro del paso **Facturación y cierre**. En pospago se piden primero los datos de facturación y, si están bien, se manda el cierre. En prepago el mismo paso muestra solo el cierre (no se piden datos de facturación). Después queda el registro interno (`c_registro`, tipificación **Venta**), que no es mensaje al cliente.


---

## 1. Vocabulario

| Término | Significado |
|---|---|
| **DN** | Número de línea que se quiere portar (10 dígitos). |
| **NIP** | Código de 4 dígitos que se obtiene marcando/enviando `NIP` al `051` desde la línea a portar. Llega con fecha de vigencia. **Nunca se manda al modelo.** Se guarda en la ficha para no pedírselo de nuevo al cliente. |
| **CAC** | Centro de Atención al Cliente Movistar. Ahí se recoge la SIM física. |
| **eSIM** | SIM digital. Se activa con un código QR; no requiere ir a un CAC. |
| **Portabilidad** | Se conserva el número actual y se cambia de compañía. |
| **Línea nueva** | Se asigna un número nuevo; no hay DN a portar ni NIP. |
| **Pospago** | Plan de renta mensual (PRO 11 a PRO ILIMITADO). |
| **Prepago** | Sin renta mensual; se usan recargas. Tiene dos ofertas distintas: portabilidad y línea nueva eSIM. |
| **Titular** | Persona a cuyo nombre queda la línea. Debe estar en México con INE o pasaporte original y vigente al recoger/activar. |
| **FVC** | **Fecha de entrega de la SIM.** Es la misma fecha que se usa en el mensaje de CAC y en las plantillas internas (`ccps`, `ccpr`, `ccln`). |

---

## 2. Punto de partida: confirmar plan, producto y modalidad

Antes de pedir cualquier dato hay que dejar cerrado:

1. **Plan** (pospago) u **oferta prepago**.
2. **Modalidad:** portabilidad o línea nueva.

De esto dependen los **mensajes** y los **pasos que se omiten**, no la estructura del flujo.

| Producto | Modalidad | Rama |
|---|---|---|
| Pospago (PRO 11 / 13 / 16 / 20 / 30 / ILIMITADO) | Portabilidad | `A` |
| Pospago | Línea nueva | `B` |
| Prepago (recargas) | Portabilidad | `D` |
| Prepago línea nueva eSIM | Línea nueva | `E` |

### Planes pospago vigentes (6)

Están en `src/lib/planesSeed.ts` y en `json/shortcuts.json`:

En la interfaz se muestran sin "PLAN" y con "Pro" (el nombre guardado puede seguir siendo el completo):

- Pro 11
- Pro 13 ILIMITADO — **es el único Pro 13 vigente**. En la conversación se lo llama simplemente **"Plan Pro 13"**; el texto comercial dice "PRO 13 ILIMITADO".
- Pro 16
- Pro 20
- Pro 30
- Pro ILIMITADO

El texto del plan se cita **literal** desde la base de planes. La IA no reescribe precios, gigas ni vigencias. El cierre usa el nombre corto ("Plan Pro 13"), no el nombre completo del seed.

Si en el chat o en un comentario aparece una mención como "Pro 30", "Pro 13" o "Pro ilimitado", el panel la detecta contra la base de planes y muestra un botón **Confirmar plan**. También se puede elegir el plan a mano en la ficha.

**Rama automática:** al confirmar un **DN a portar** sin rama marcada, se asume **portabilidad** y la etiqueta pasa a `porta …`. **Confirmar un dato no pisa lo ya confirmado:** si la rama ya está marcada (portabilidad o línea nueva), confirmar el plan, **Es prepago**, **Es eSIM** o **Es CAC** no la cambia. La variante de prepago sigue a la rama: portabilidad → `prepago` (CAC); línea nueva → `prepago eSIM`. Al marcar **Es línea nueva** después de prepago, la variante pasa sola a `prepago eSIM`. Al confirmar el plan o marcar **Es prepago**, el campo **Producto (campo de Respond.io)** se completa solo y después se puede editar.

### Etiqueta de producto (campo Producto de Respond.io)

Se arma con producto + rama + plan + entrega. El agente puede editarla y copiarla desde la ficha. La escritura en el campo Producto de Respond.io está desactivada por ahora; el escritor seguro queda en `src/content/campoProducto.ts` para una futura reactivación:

| Caso | Etiqueta |
|---|---|
| Pospago, portabilidad, PRO 30, eSIM | `porta 30 eSIM` |
| Pospago, línea nueva, PRO 13, CAC | `nueva 13 CAC` |
| Prepago portabilidad (siempre CAC) | `prepago` |
| Prepago línea nueva eSIM | `prepago eSIM` |
| Pospago con plan pero sin rama definida | `30 eSIM` (solo el número, sin "Pro") |

En prepago no se repite "porta" ni "CAC" porque ya están implícitos.

### Pistas de palabras clave

El panel muestra una tarjeta con botón de confirmación cuando detecta:

| Palabra en el chat/comentario | Botón |
|---|---|
| “nueva” / “nuevo” | **Es línea nueva** |
| “eSIM” | **Es eSIM** |
| “SIM física”, “centro de atención” o “CAC” | **Es CAC** |
| “recarga” / “recargas” | **Es prepago** |

El agente decide si la confirma. Al confirmar, se actualizan rama/modalidad/producto y la etiqueta de Producto.

Las detecciones ya confirmadas dejan de mostrarse. Si aparece un dato nuevo del mismo tipo (otra CURP, otro correo, otro CP…), el panel muestra una tarjeta **Ya tengo este dato** con el valor actual, el nuevo y el botón **Reemplazar**.

**Bloque de CURP:** si el agente pega el comentario naranja ya formateado (`CURP:`, `Nombre(s):`, apellidos, fecha de nacimiento, nacionalidad), el panel confirma solo la CURP, el nombre del titular, la nacionalidad y la fecha de nacimiento; no pide confirmación uno por uno porque son datos del gobierno. Si detecta un bloque nuevo con otra CURP, no lo pisa: ofrece reemplazarlo con el aviso y los datos nuevos.

**Avisos automáticos:** en cuanto el bloque de CURP indica nacionalidad no mexicana o una fecha de nacimiento menor de 18 años, el panel muestra el aviso de extranjero o de menor de edad con el mensaje canónico, sin esperar a que el agente confirme los datos.

**Datos de línea:** la tarjeta no muestra los datos en pantalla. Solo tiene **Copiar datos de línea** y el botón del siguiente dato de la fase 1: **Solicitar número a portar**, **Solicitar validación de línea activa** o **Solicitar NIP**. Al usarlo, también mueve el paso del flujo al paso correcto.

### Elegibilidad: documentos, extranjeros y menores de edad

Se detecta con el **bloque de CURP**:

- `Nacionalidad`: si no es mexicana, el cliente es extranjero.
- `Fecha de nacimiento`: si la edad es menor a 18, es menor de edad.

#### Mexicanos

| Documento | Qué hacer |
|---|---|
| INE original y vigente | Continuar. |
| Sin INE, con pasaporte original y vigente | Continuar con pasaporte. **También sirve para eSIM.** |
| Sin INE ni pasaporte | Ofrecer **titular alterno** (familiar o amigo). Solo **CAC**. |

Mensaje para pedir pasaporte:

```text
¿Cuenta con Pasaporte original y vigente?
```

#### Extranjeros

Se pregunta en dos pasos cortos:

1. **¿Cuenta con Tarjeta de Residencia Permanente?**
   - Sí: continuar.
   - No: ofrecer **titular alterno**. Solo **CAC**.
2. **¿Cuenta con Pasaporte original y vigente?**
   - Sí: puede **eSIM**.
   - No: puede continuar, pero **solo con SIM física (CAC)**.

Mensajes:

```text
¿Cuenta con Tarjeta de Residencia Permanente?
```

```text
¿Cuenta con Pasaporte original y vigente?
```

#### Titular alterno (por falta de documentos, tutor o menor de edad)

Siempre es **solo CAC**. El titular alterno debe estar de acuerdo con que se usen sus datos y recoger la SIM con **INE o pasaporte original y vigente**.

Mensaje para ofrecer titular alterno:

```text
En ese caso, puedo ofrecerte realizar el proceso con una SIM física a nombre de algún familiar o amigo, que siempre y cuando esté de acuerdo con que se utilicen sus datos, acepte quedar como titular de la línea y pueda recoger la SIM en un Centro de Atención presentando su INE o pasaporte original y vigente.
```

**Menores de edad:** no se puede vender. Se ofrece continuar a nombre de un adulto o tutor (padre, madre o tutor; queda en gris). Texto literal:

```text
Disculpe, lamentablemente no podemos continuar con el proceso si eres menor de edad. Pero si quieres, podemos realizar el cambio a nombre de un adulto o tutor, siempre y cuando esté presente y de acuerdo con que se utilicen sus datos.

 Y será esa persona quien deba recoger la SIM Movistar, presentando INE vigente.

 ¿Quieres continuar de esa manera?
```

**Titular distinto / tutor:** siempre incluir la frase:

```text
siempre y cuando esté presente y de acuerdo con que se utilicen sus datos.
```

El panel muestra un aviso automático cuando detecta nacionalidad extranjera, edad menor a 18, “sin identificación” o cuando marcás “La línea queda a nombre de otra persona / tutor” en la ficha. Las reglas y los textos se editan en la pestaña **Reglas** y entran al prompt de la IA.

### Ofertas prepago (recargas)

Confirmadas el 24/11/2026 y cargadas en `src/lib/planesSeed.ts` como ofertas con `tipo` (se editan en la pestaña **Planes**, igual que los planes pospago):

| Oferta | Tipo | Beneficio |
|---|---|---|
| `recarga-100-porta` | `prepago_porta` | $100: 30 GB / 30 días la 1.ª recarga; 10 GB del mes 2 al 12. Apps ilimitadas. |
| `recarga-200-porta` | `prepago_porta` | $200: 120 GB / 30 días la 1.ª recarga; 20 GB del mes 2 al 12. Apps ilimitadas. |
| `recarga-100-esim` | `prepago_nueva_esim` | $100: 16 GB / 28 días; 8 GB del mes 2 al 3. Apps ilimitadas. |

Si en el chat o en un comentario aparece la palabra **“recarga” o “recargas”**, el panel muestra una tarjeta **Prepago detectado** con botón **Es prepago**. Al confirmarla, el producto queda como prepago y la variante sigue a la rama ya confirmada: portabilidad → `prepago` (CAC); línea nueva → `prepago eSIM`. Si todavía no hay rama, se asume portabilidad y después se puede cambiar con **Es línea nueva**. En la ficha, **Plan de interés** también tiene la opción **Prepago**: las recargas no se listan una por una porque el cliente hace la recarga; basta con marcar el producto prepago.

El texto de cada una va literal en `textoCliente`. La IA recibe solo las ofertas del producto del chat:

- Pospago → solo planes pospago.
- Prepago portabilidad → recargas de portabilidad **y** la de línea nueva eSIM (por si la línea no está activa).
- Prepago línea nueva eSIM → solo `recarga-100-esim`.

**No confirmadas todavía** (no se ofrecen hasta que Bruno las valide): `r0` ($100 / 4 GB / 14 días), `r4` (30 GB + 7 GB por registrar en la App), `re2` ($300 / $400 / $500 con eSIM) y `ffr` (mensaje promocional).

### Promociones exclusivas del canal

Las promociones son **exclusivas de este canal**. Si la gestión se hace en sucursal u otro medio, el cliente **pierde las promociones** y debe pagar la **fianza ($220)** y el **costo de la SIM**. Nosotros gestionamos el proceso y asignamos el retiro en sucursal o la eSIM.

Mensaje literal (FAQ `promo1`):

```text
Le recomiendo continuar con tu trámite por aquí para disfrutar de beneficios exclusivos de este canal.

🎁 50% de descuento.
💰 Sin pago inicial ni fianza de $220.
📱 SIM sin costo.
🚀 Sin plazo forzoso.
Si lo realizas en sucursal u otro medio, perderías estas promociones y tendrías que pagar la fianza y el costo de la SIM.

¿Continuamos por este medio?
```

---

## 3. Flujo único — pasos

Desde el **25/11/2026** hay **un solo flujo**. Los pasos son los mismos para
pospago y prepago; lo que cambia es el **mensaje del paso** (datos personales,
CAC y cierre). En la tarjeta del panel los mensajes se filtran solos según
producto, rama y entrega (`mensajesParaEstado` en `src/lib/flujo.ts`).

| # | id | Paso | Se completa cuando | Tipificación | Mensaje que cambia |
|---|---|---|---|---|---|
| 1 | `p_saludo` | Saludar al cliente | El cliente dice qué busca. | — | — |
| 2 | `p_confirmo_plan` | Confirmar plan y producto | Confirma plan + portabilidad o línea nueva. | Lead Calificado | Texto del plan. |
| 3 | `p_dn` | Pedir número a portar | Llega un número de 10 dígitos. **Omitir en línea nueva.** | Lead Calificado | — |
| 4 | `p_linea_activa` | Confirmar línea activa | Responde que sí recibe llamadas/SMS. **Omitir en línea nueva.** | Prospecto – validación línea activa | — |
| 4b | `p_linea_no_activa` | Línea no activa: ofrecer línea nueva | Acepta pasar a línea nueva. | — | En prepago ofrece prepago eSIM. |
| 5 | `p_nip` | Pedir NIP + vigencia | Llegan 4 dígitos + fecha. **Omitir en línea nueva.** | Prospecto – NIP | — |
| 6 | `s_datos_personales` | Datos personales | Llegan correo, contacto y CURP (y CP en prepago porta). | Prospecto – datos personales | 3 variantes: porta pospago, línea nueva y prepago porta. |
| 7 | `s_valida_equipo` | eSIM: ofrecer y validar equipo | El cliente manda la captura con el **EID**. **Omitir en prepago con portabilidad.** | Prospecto – Validación eSIM | 3 mensajes: oferta, EID y equipo compatible. |
| 8 | `n_cac_entrega` | SIM física / CAC | El cliente elige CAC y se acuerda la entrega. | Prospecto – CAC | Sin CP: ofrecer SIM física + pedir CP. Con CP: CAC + fecha. |
| 9 | `c_facturacion` | Facturación y cierre | Llegan los datos de facturación (pospago) y se manda el cierre. | Prospecto – datos facturación | Pospago: facturación + cierre. Prepago: solo cierre. |
| 10 | `c_registro` | Registro interno | Se llena la plantilla interna. **No es mensaje al cliente.** | **Venta** | — |

> **Excepciones:** `n_cac_no_acepta`, `n_pide_domicilio`, `n_ofrece_domicilio` y
> `n_sin_cobertura` viven en un grupo aparte del selector. No tienen mensaje
> canónico y no forman parte del camino normal.

> **Cierre:** ya no es un paso aparte. El mensaje de cierre está dentro de
> `c_facturacion`: se piden los datos, se confirman y se manda el cierre. Al
> pasar a `c_registro` la venta queda como **Venta**.

### 3.1 Mensajes literales

**3. Pedir número a portar**

```text
Okay, para empezar su cambio, ¿me compartes el número que deseas pasar a Movistar?
```

**4. Línea activa**

```text
¿La línea que quieres portar está activa en este momento? (es decir, ¿recibe llamadas y SMS normalmente?)
```

**4b. Línea no activa**

```text
Disculpe, necesitamos que cuente con linea activa para poder realizar el cambio conservando su numero.
Si desea, le puedo ofrecer una linea nueva con un numero nuevo ¿Le parece bien?
```

**5. NIP**

```text
Bien, ahora llama o envía un SMS con la palabra *NIP* al 051 desde la línea que deseas pasar a Movistar. Una vez que recibas el código, por favor, compártelo conmigo junto con la fecha de vigencia.
```

**6. Datos personales.** El mismo paso cambia el mensaje según el producto y la rama.

Portabilidad pospago:

```text
Genial, ahora para continuar con tu cambio requerimos:

➡️Correo electrónico:
➡️N° de contacto adicional: (distinto al número que desea pasar a Movistar):
➡️CURP:
```

Línea nueva (pospago o prepago eSIM):

```text
Bien, para activar tu línea nueva, necesitamos que nos proporciones:

➡️Correo electrónico:
➡️Número de contacto:
➡️CURP:
```

Prepago con portabilidad (incluye CP para buscar CACs):

```text
Genial, ahora para continuar con tu cambio requerimos:

➡️Correo electrónico:
➡️N° de contacto adicional: (distinto al número que desea pasar a Movistar):
➡️CURP:
➡️Código Postal:
```

**7. eSIM: ofrecer y validar equipo.** El paso muestra los tres mensajes; se copian en orden según la respuesta.

```text
¿Te gustaría realizar el proceso en modalidad eSIM? Así podrás activar tu línea de forma digital y sin necesidad de acudir a una sucursal.

📱 Para verificar si tu equipo es compatible con nuestra eSIM, por favor sigue estos pasos:

1️⃣ Abre la aplicación de llamadas de tu teléfono.

2️⃣ Marca *#06# como si fueras a realizar una llamada.

3️⃣ Envíame una captura de pantalla de la información que aparezca para verificar la compatibilidad de tu equipo.
```

La captura debe mostrar el **código EID**; el IMEI 1/IMEI 2 por sí solo **no** confirma compatibilidad. Si no aparece, pedir que deslice el cuadro hacia abajo. No enviar el mensaje de "no compatible" hasta confirmar que no hay EID. Si el cliente dice que ya tenía eSIM Movistar, igual pedir el EID.

```text
En el cuadro que le aparece al marcar el codigo solicitado, ¿cuenta con un codigo EID? Y si es asi, ¿podria brindarme una captura del codigo?

Puede deslizar el cuadro hacia abajo y verificar si se encuentra un codigo que dice "EID".
```

Cuando ya se confirmó el EID:

```text
Perfecto, tu equipo es compatible con eSIM, por lo que podemos continuar con el proceso. 😊
Ten en cuenta que, para finalizar la contratación y activar tu línea, es indispensable estar en México y contar con tu INE original y vigente.
```

Si el cliente dice que no encuentra el EID o que ya deslizó el cuadro:

```text
¿Puede deslizar el cuadro hacia abajo? Necesito verificar que cuentes con el codigo EID para continuar con eSIM.
```

**8. SIM física / CAC.** Sin CP muestra dos mensajes seguidos; con CP muestra el de la fecha de entrega.

Sin CP — mensaje 1 (solo si el equipo no es compatible con eSIM):

```text
Disculpe, no contamos con compatibilidad con eSIM con su equipo, ¿Le gustaria continuar con una SIM fisica?
```

Sin CP — mensaje 2 (se manda inmediatamente después, sin esperar respuesta):

```text
Si me comparte su codigo postal, le compartiré los centros cercanos que tenemos disponibles para que pueda recoger su SIM
```

Con CP (la lista de CACs se comparte antes; cómo se obtiene, ver `docs/pendientes.md`):

```text
¿Me indica en cuál centro de atención puede recoger su SIM {cuandoEntrega}?

Debe acudir ÚNICAMENTE el Titular de la línea con su INE o Pasaporte original y vigente

*El día asignado a recoger el SIM, se le da de baja con su compañía actual automáticamente (No debe dar de baja la línea actual), dejando de tener línea ese único día hasta insertar el SIM Movistar.*
```

> El último párrafo (baja automática) **solo va en portabilidad**. En línea nueva no se incluye. En prepago con portabilidad tampoco se anuncia la incompatibilidad: la SIM física es la única entrega.

**9. Facturación y cierre.** En pospago se piden los datos y después se manda el cierre. En prepago no se piden datos: el paso muestra solo el cierre.

Pospago — datos de facturación:

```text
Ahora para continuar, nos podria brindar los siguientes datos en el siguiente orden:

➡️ CALLE:
➡️ NUMERO EXTERIOR:
➡️ NÚMERO INTERIOR:
➡️ CÓDIGO POSTAL:
➡️ COLONIA:
```

Cierre — portabilidad pospago:

```text
Bien, haremos el cambio de compañía a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS} con el {plan}
```

Cierre — línea nueva pospago:

```text
Bien, haremos la línea nueva (con número nuevo) a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS} con el {plan}
```

Cierre — prepago con portabilidad:

```text
Bien, haremos el cambio de compañía a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS}
```

Cierre — prepago línea nueva eSIM:

```text
Bien, haremos la línea nueva (con número nuevo) a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS}
```

> En prepago el cierre **no menciona plan ni recargas**: solo el nombre del titular. El panel elige solo la variante de cierre según producto y rama.

**10. Registro interno (no es mensaje al cliente).** Se usan las plantillas `ccps` (pospago CAC), `ccpr` (prepago portabilidad), `ccln` (línea nueva CAC) y `espr` (línea nueva prepago eSIM) que ya están en `json/shortcuts.json`. Se pueden autocompletar con los datos capturados. **No se envían al cliente.**

---

## 4. Qué cambia en cada producto y entrega

El flujo es el mismo; solo se omiten pasos y cambian mensajes:

| Producto / entrega | Pasos que se omiten | Mensaje de datos | Entrega | Facturación |
|---|---|---|---|---|
| Pospago + portabilidad | — | Portabilidad pospago | eSIM o CAC según equipo | Sí |
| Pospago + línea nueva | `p_dn`, `p_linea_activa`, `p_linea_no_activa`, `p_nip` | Línea nueva | eSIM o CAC según equipo | Sí |
| Prepago + portabilidad | `s_valida_equipo` | Prepago (incluye CP) | Siempre SIM física en CAC | No: el paso solo muestra el cierre |
| Prepago + línea nueva eSIM | `p_dn`, `p_linea_activa`, `p_linea_no_activa`, `p_nip` | Línea nueva | Solo eSIM | No: el paso solo muestra el cierre |

**Línea no activa:** se ofrece continuar con línea nueva. En prepago con portabilidad la oferta pasa a prepago línea nueva eSIM (mismo paso de confirmación de plan).

**Correo de eSIM:** solo Gmail o iCloud. Si no lo es, el panel muestra una alerta y el mensaje canónico de `MENSAJE_CORREO_ESIM`.

---

## 5. Requisitos del retiro en CAC

Aplican a toda entrega en CAC:

- Acude **únicamente el titular** de la línea.
- Con **INE o pasaporte original y vigente**.
- En portabilidad, la línea actual se da de baja automáticamente a las 00:00 del día asignado. El cliente **no** debe darla de baja.
- Ese día se queda sin línea hasta insertar la SIM Movistar.

---

## 6. Prepago con portabilidad: recarga y activación

La SIM se entrega en un CAC y **la recarga se hace en ese momento, al recoger el chip**: es lo que activa la línea.

- **Cuándo recargar:** al recoger la SIM en el CAC. No antes ni después.
- **Recarga mínima:** **$60**.
- **Costo del cambio:** no tiene costo ni pago inicial. Solo se paga la recarga que activa la línea (FAQ `prp3`).
- Si el cliente pregunta por la recarga, responder **solo lo que preguntó**: si pregunta cuándo, decir que al recoger la SIM; si pregunta el mínimo, decir $60. No adelantar montos ni condiciones que no preguntó.
- **No hay mensaje canónico nuevo** en el flujo: la info vive en la FAQ (`prp1` y `prp2`) para que la IA la use solo cuando el cliente pregunte.
- Ojo al responder: las respuestas de portabilidad pospago que dicen "sin pago inicial" se refieren al trámite/SIM, no a la recarga prepago.

> Mensaje de apoyo ya existente (`es1`): *"Disculpe, si desea su cambio con recargas, gestionamos el proceso con una SIM física y al momento de retirar tu SIM, luego de activarla y en el mismo momento, puedes hacer el cambio a E-SIM en el centro de atención, sin costo adicional. ¿Le parece bien?"*

---

## 7. Prepago línea nueva eSIM

Es una oferta **distinta** de la prepago con portabilidad: **solo eSIM y solo línea nueva**.

- No hay plan mensual: es una oferta de **recargas**.
- **No se piden datos de facturación**: en el paso `c_facturacion` solo se muestra el cierre.
- Si el equipo **no** es compatible, ¿se cae la venta (porque la oferta es solo eSIM) o se ofrece otra cosa? Ver [`docs/pendientes.md`](pendientes.md).

La plantilla interna `espr` ("Línea Nueva Prepago ESIM") ya existe y pide:

```text
EQUIPO: EID
CORREO:

NOMBRE:
PRIMER APELLIDO:
SEGUNDO APELLIDO:

DN CONTACTO:
FECHA NACIM:
SEXO:
Estado de nacimiento:
```

> **Ojo:** la plantilla interna pide nombre, apellidos, fecha de nacimiento, sexo y estado de nacimiento, pero el mensaje al cliente de línea nueva solo pide correo, contacto y CURP. Falta definir si esos datos se obtienen de la CURP o se piden después. Ver pendientes.

---

## 8. Regla de la fecha de entrega de SIM

La entrega es **para el día siguiente**. Si **hoy** es **sábado o domingo**, la entrega se corre **dos días** (confirmado):

| Hoy | Entrega |
|---|---|
| Lunes | Martes |
| Martes | Miércoles |
| Miércoles | Jueves |
| Jueves | Viernes |
| Viernes | Sábado |
| Sábado | Lunes |
| Domingo | Martes |

**Formato:** `miércoles 25/11/2026` (día de la semana en minúscula + `dd/mm/aaaa`).

**Redacción de `{cuandoEntrega}`:**

- Si la entrega es **mañana**: `mañana miércoles 25/11/2026`.
- Si la entrega **no** es mañana (sábado o domingo): `el día lunes 30/11/2026`. **No** usar "mañana" en ese caso.

Implementación propuesta (función pura, con tests):

```ts
// siguienteDiaEntrega(hoy):
//   si hoy es sábado o domingo -> hoy + 2 días
//   si no -> hoy + 1 día
// devuelve {
//   fecha: Date,
//   texto: "lunes 30/11/2026",
//   cuandoEntrega: "mañana lunes 30/11/2026" | "el día lunes 30/11/2026",
//   esManana: boolean
// }
```

---

## 9. Tipificaciones

Se mantiene la lista del SPEC §6:

- Lead Calificado
- Prospecto confirmación de plan
- Prospecto – validación línea activa
- Prospecto – NIP
- Prospecto – datos personales
- Prospecto – Validación eSIM
- Prospecto – datos facturación
- Prospecto – CAC
- Prospecto domicilio
- Prospecto caído equipo no apto
- Prospecto caído domicilio sin cobertura
- Venta

**Pendiente:** confirmar si las ventas prepago usan las mismas tipificaciones o hay etiquetas propias.

---

## 10. Reglas transversales

1. **Un paso, un pedido.** No pedir CP si el paso es CURP, ni dirección si es prepago. El único paso con dos momentos es **Facturación y cierre**: primero los datos de facturación y, cuando están bien, el cierre.
2. **No avanzar sin el dato.** El paso cambia cuando el dato está confirmado en el panel (o el agente lo fuerza).
3. **Mensajes de flujo = plantillas deterministas.** El texto del paso se inserta literal, sin pasar por el LLM. La IA se usa para responder dudas libres y para redactar cuando no hay plantilla.
4. **Un solo flujo, mensajes que cambian.** La tarjeta muestra los mensajes que corresponden al producto, la rama y la entrega. Se copian al portapapeles y el agente los pega en Respond.io. Para SIM física sin CP son **dos mensajes seguidos**.
5. **Nunca auto-enviar.** Todo se inserta en Respond.io y lo envía el humano.
6. **NIP y códigos SMS:** el NIP se guarda en la ficha (nunca se manda al LLM); los códigos SMS nunca se persisten.
7. **Datos personales:** se enmascaran antes del LLM salvo que el ajuste esté activo.
8. **Precios y condiciones:** se citan literales del plan o de la oferta. La IA no los reescribe.
9. **Portabilidad vs línea nueva:** el párrafo de baja automática y el pedido de DN/NIP son exclusivos de portabilidad.
10. **Prepago:** no se pide dirección de facturación; en portabilidad no se ofrece eSIM. En prepago portabilidad la recarga se hace al recoger la SIM (mínimo $60) y es lo que activa la línea.
11. **eSIM solo Gmail o iCloud:** si la entrega es eSIM, el correo debe ser `@gmail.com` o `@icloud.com`. Si no lo es, el panel muestra una alerta y un botón para insertar el mensaje que pide otro correo. Texto literal:

```text
Disculpe, el sistema solo nos permite el envio de la eSIM a correos Gmail o Icloud, ¿nos puede brindar algun correo con alguno de estos dominios?
```

12. **Mexicanos:** con INE original y vigente se continúa; sin INE se pide pasaporte original y vigente, que también sirve para eSIM; sin ninguno se ofrece titular alterno (solo CAC).
13. **Extranjeros:** preguntar si cuenta con Tarjeta de Residencia Permanente; si no, ofrecer titular alterno (solo CAC). Luego preguntar si cuenta con pasaporte; si no, puede continuar solo con CAC.
14. **Menores de edad:** no vender. Ofrecer continuar a nombre de un adulto o tutor (padre, madre o tutor) presente y de acuerdo; solo CAC.
15. **Titular alterno / tutor:** si la línea queda a nombre de otra persona, incluir siempre la frase de presencia y consentimiento y recordar que es **solo CAC**.
16. **Origen de los datos:** pueden venir en mensajes o en comentarios de Respond.io. El bloque de CURP (`CURP:`, `Nombre(s):`, apellidos…) se parsea con `curpBloque.ts` y de ahí sale el **nombre del titular**, la **nacionalidad** y la **fecha de nacimiento**. Si el bloque viene completo, se confirma solo y dispara los avisos de extranjero o menor de edad; un bloque nuevo con otra CURP se ofrece como reemplazo y no se aplica sin confirmación. Los comentarios se leen con `[data-pw="comment-bubble"]`, se convierten sus `<br>` a saltos de línea y se suman a las detecciones; no se envían al LLM. Mapa del DOM en `docs/respondio-dom.md`.
17. **Volver a Movistar:** si el cliente era Movistar y se cambió a otra compañía, debe esperar **30 días** desde el cambio para volver a portarse. Si dice que era Movistar pero se cambió, preguntar **hace cuánto tiempo** realizó el cambio; si fue hace menos de 30 días, avisar que debe esperar a cumplir el plazo.
18. **eSIM y EID:** la captura de `*#06#` debe mostrar el **código EID**. El IMEI 1/IMEI 2 por sí solo no confirma compatibilidad. Si no se ve el EID, pedir que deslice el cuadro hacia abajo y no declarar el equipo incompatible hasta confirmarlo.
19. **Tono directo:** no empezar con "Disculpe" si no hay un error. Usar las palabras del cliente ("chip" en vez de "SIM", "recoger" en vez de "retirar", "número" en vez de "DN"). Responder solo lo preguntado y no agregar advertencias que el cliente no pidió.
20. **Precios:** si preguntan solo el costo, responder en una frase simple con el nombre del plan y los precios ("El Plan X cuesta $… el primer mes, luego $… al mes"). No pegar el bloque completo del plan ni sus emojis decorativos.
21. **Promociones exclusivas del canal:** si el cliente duda o quiere ir a la sucursal, recordar que las promociones son solo por este canal. En sucursal u otro medio pierde las promociones y paga la fianza ($220) y el costo de la SIM. Nosotros gestionamos el proceso y asignamos el retiro o la eSIM.

---

## 11. Cómo lo consume la IA

Para que el asistente no improvise el flujo:

- El prompt del sistema recibe, por cada paso: `id`, título, qué pedir, **mensaje canónico** y tipificación. `FLUJO_TEXTO` ya incluye todas las variantes de mensaje con su condición.
- El estado incluye `producto` (`pospago` | `prepago_porta` | `prepago_nueva_esim`) además de `rama` (`portabilidad` | `linea_nueva`).
- La tarjeta del panel usa `mensajesParaEstado` para mostrar solo el mensaje que corresponde al producto, la rama y la entrega.
- La IA no debe "redactar de nuevo" los mensajes de flujo; el panel los inserta desde la plantilla. La IA entra cuando el cliente pregunta algo fuera del guion (FAQ) o cuando hay que reformular por una objeción.
- Las FAQ siguen siendo el lugar para dudas sueltas: requisitos, tiempos, costos, recargas, etc.

---

## 12. Decisiones tomadas y pendientes

### Decisiones cerradas

| Tema | Decisión |
|---|---|
| **Flujo único (25/11/2026)** | Un solo flujo para todos los productos. Los pasos no cambian; cambian los mensajes según producto/rama/entrega. El cierre vive dentro de **Facturación y cierre** y el paso interno `c_registro` queda como **Venta**. Los flujos A–E separados se retiraron. |
| **Nombre del titular** | Sale de la **consulta de CURP** en gob.mx (hoy la extensión solo rellena y busca; leer el resultado es un pendiente). |
| **Línea no activa** | Se ofrece **continuar con línea nueva**. |
| **Datos de facturación** | En **pospago se piden siempre** (eSIM y SIM física). En **prepago nunca**. |
| **Prepago línea nueva eSIM** | Mismo flujo que línea nueva pospago, pero **sin plan** (es recargas) y **sin datos de facturación**. |
| **PRO 13** | El único vigente es **PRO 13 ILIMITADO**; en la conversación se dice **"Plan Pro 13"**. |
| **Fecha de entrega** | Día siguiente; si hoy es sábado o domingo, **+2 días**. "Mañana" solo si la entrega es al día siguiente; si no, "el día lunes 30/11/2026". |
| **FVC** | **Fecha de entrega de la SIM** (la misma que se calcula y se pone en el mensaje de CAC). |
| **CACs** | Se obtienen desde una **página** ingresando el CP. Implementado: botón **"Confirmar CP"** y **"Consultar CP"** (abre la tienda, escribe el CP simulando teclado y presiona Buscar). El panel lista cada CAC con nombre y dirección y permite **copiar** el que elija el cliente. |

### Pendientes

Están en **[`docs/pendientes.md`](pendientes.md)**: recargas vigentes, página de CACs, textos que faltan, adiciones y tipificaciones prepago.

---

## 13. Dónde vive cada cosa (propuesta)

| Información | Dónde debería vivir | Estado |
|---|---|---|
| Pasos, orden, transiciones | `src/lib/flujo.ts` + `src/lib/maquinaEstados.ts` | Implementado (incluye prepago) |
| Mensajes canónicos por paso | `src/lib/flujo.ts` (`mensajesCliente` + `mensajesParaEstado`) | Implementado; `datosLinea.ts` solo reexporta |
| Regla de fecha de entrega | `src/lib/fechaEntrega.ts` (con tests) | Implementado |
| Botón "Copiar mensaje" | `src/entrypoints/sidepanel/componentes/PasoFlujo.tsx` | Implementado (copia al portapapeles; no envía) |
| Detección de plan y etiqueta de producto | `src/lib/planes.ts` (`detectarPlanes`), `src/lib/producto.ts` | Implementado |
| Validación de correo eSIM | `src/lib/correoEsim.ts` + aviso en `VistaChat` | Implementado |
| Elegibilidad (extranjeros, menores, tutor) | `src/lib/edad.ts`, `nacionalidad.ts` + avisos en `VistaChat` | Implementado |
| Reglas de negocio editables | `src/lib/reglas.ts` + `Reglas.tsx` + `chrome.storage` | Implementado |
| Planes pospago | `src/lib/planesSeed.ts` / `chrome.storage` | Existe |
| Ofertas prepago/recargas | `src/lib/ofertasSeed.ts` + entidad `OfertaRecarga` (nuevo) | Pendiente |
| FAQ y respuestas sueltas | `json/respuestas_guardadas.json` (semilla) + `chrome.storage.local` (copia editable) | Implementado: se siembra sola y suma FAQ nuevas sin pisar ediciones |
| Plantillas internas de registro | KB (no se envían al cliente) | En `shortcuts.json` |
| Pendientes y TODO | `docs/pendientes.md` | Nuevo |
| Este documento | `docs/flujo-venta.md` | Nuevo |

---

## 14. Changelog

- **2026-11-24:** relevamiento inicial del flujo real (pospago porta/nueva, prepago porta, prepago nueva eSIM, regla de fecha, caso no-eSIM). Se detectaron diferencias con el SPEC §5: falta rama prepago, falta `producto` en el estado, los mensajes canónicos están dispersos y la regla de fecha no existe.
- **2026-11-24 (cierre de preguntas):** titular desde CURP; línea no activa → línea nueva; pospago siempre pide facturación; prepago nunca; prepago nueva eSIM definido; PRO 13 = PRO 13 ILIMITADO; fecha +2 si hoy es fin de semana; FVC = fecha de entrega; consulta de CP para CACs. Pendientes movidos a `docs/pendientes.md`.
- **2026-11-24 (implementación):** `fechaEntrega.ts` con tests; `producto` en el estado; pasos y transiciones prepago; mensajes canónicos en `flujo.ts`; botón "Insertar mensaje" en la tarjeta del paso; el prompt recibe producto y mensajes.
- **2026-11-24 (segunda tanda):** mensaje de línea no activa; recargas confirmadas como ofertas con `tipo`; parser del bloque de CURP (nombre del titular); "Consultar CP" con tipeo simulado en la tienda Movistar (listado aún como texto).
- **2026-11-24 (tercera tanda):** corregida la dirección de mensajes con cita (`[is-incoming][message-id]`); detección de plan con botón **Confirmar plan**; etiqueta de producto (`porta 30 eSIM`, etc.); alerta y mensaje si la eSIM tiene correo que no es Gmail/iCloud; comentarios leídos con `comment-bubble` y `<br>` convertidos.
- **2026-11-24 (cuarta tanda):** reglas de negocio editables (pestaña **Reglas**); elegibilidad automática por nacionalidad y edad desde el bloque de CURP; avisos y mensajes para extranjeros, menores de edad y titular distinto/tutor; el prompt recibe las reglas activas.
- **2026-11-24 (quinta tanda):** documentos del titular (INE, pasaporte, residencia, residencia + pasaporte, ninguna); mexicanos sin INE → pasaporte; extranjeros con solo residencia → CAC; sin documentos → titular alterno; todo titular alterno/tutor es solo CAC; instrucción libre del agente para la IA en “Sugerir respuesta”.
- **2026-11-25:** prepago portabilidad: la recarga se hace al recoger la SIM en el CAC y es lo que activa la línea; recarga mínima $60. Sin mensaje canónico nuevo: queda documentado en §6 y en la FAQ (`prp1`, `prp2`), para responder solo lo que el cliente pregunte.
- **2026-11-25 (semilla de FAQ):** `cargarFaqs` siembra `json/respuestas_guardadas.json` la primera vez y, cuando cambia el archivo, agrega las FAQ nuevas por id sin pisar las editadas. Ya no hace falta importar a mano.
- **2026-11-25 (volver a Movistar):** regla editable nueva: si el cliente era Movistar y se cambió, preguntar hace cuánto; debe esperar 30 días desde el cambio. FAQ `ex1` corregida (sin fechas fijas) y activada.
- **2026-11-25 (EID en eSIM):** el paso `s_valida_equipo` pide verificar el código EID en la captura de `*#06#`; el IMEI solo no confirma compatibilidad. Mensaje canónico, regla editable y FAQ (`eid1`, `eid2`) para pedir que deslice el cuadro.
- **2026-11-25 (rama automática):** al confirmar un DN a portar, la rama se marca como portabilidad y la etiqueta de producto pasa a `porta …`. Sin rama, la etiqueta ya no agrega "Pro".
- **2026-11-25 (tarjeta del paso):** se quitaron los selectores de Producto, Rama y Entrega y la línea de tipificación. El botón "Insertar mensaje" pasó a **"Copiar mensaje"** (portapapeles; el agente pega en Respond.io).
- **2026-11-25 (tono):** la IA no se disculpa si no hay error, usa las palabras del cliente ("chip", "recoger") y no agrega advertencias que no se pidieron. El prompt recibe la fecha exacta de entrega (`mañana jueves 26/11/2026`). FAQ de fechas (`d3`, `fq3`, `fq4`) sin "Disculpe" y con "recoger/chip".
- **2026-11-26 (precios y emojis):** si preguntan solo el costo, la IA responde en una frase simple ("El Plan X cuesta $… el primer mes, luego $… al mes"), sin pegar el bloque completo ni emojis decorativos. Los borradores quitan emojis automáticamente; el agente puede agregarlos a mano.
- **2026-11-26 (promos del canal):** FAQ `promo1` con el mensaje de beneficios exclusivos: 50% de descuento, sin fianza de $220, SIM sin costo y sin plazo forzoso; en sucursal u otro medio se pierden y se paga fianza + SIM. Nosotros gestionamos el retiro o eSIM.
- **2026-11-26 (costo prepago):** FAQ `prp3`: el cambio prepago no tiene costo ni pago inicial; solo se realiza la recarga para activar la línea.
- **2026-11-25 (fase 1 y datos detectados):** la fase 1 manda (DN → línea activa → NIP) aunque el producto se confirme después; `Datos de línea` solo copia y ofrece el botón del siguiente dato; `Plan de interés` no lista recargas; las detecciones confirmadas se ocultan y los datos nuevos se ofrecen como reemplazo; el bloque de CURP se confirma solo y dispara los avisos de extranjero/menor.
- **2026-11-25 (NIP):** se detecta el NIP etiquetado de 4 dígitos aunque no estemos en `p_nip`, por ejemplo **“NIP ES 9357 VIGENTE AL 30-11-26”**, y se muestra su vigencia.
- **2026-11-25 (ficha al cambiar de chat):** los datos confirmados se mantienen en una caché en memoria mientras el panel esté abierto. En disco siguen guardándose solo si el ajuste **Guardar datos sensibles** está activo; el NIP nunca se retiene entre chats.
- **2026-11-25 (producto desactivado):** se sacaron de la UI el botón **Escribir producto en Respond.io** y el autocompletado. El escritor seguro queda en `src/content/campoProducto.ts` (solo Producto, rechaza `phone`/`type="tel"`/“Phone Number”) para reutilizarlo más adelante.
- **2026-11-25 (flujo único):** el selector quedó con 10 pasos de flujo normal (saludo → plan → número → línea activa → NIP → datos → eSIM → CAC → facturación y cierre → registro interno) y las excepciones de domicilio/CAC aparte. Se eliminaron los pasos de datos por producto y los cierres separados (`c_cierre`, `c_cierre_prepago`, `c_cierre_prepago_esim`) y `c_esim_compatible`: ahora `s_datos_personales`, `n_cac_entrega` y `c_facturacion` cambian el mensaje solos según producto, rama y entrega (`mensajesParaEstado`). El cierre se envía dentro de `c_facturacion`; al terminar, `c_registro` marca **Venta**. Las fichas viejas migran sus ids a los pasos nuevos.
- **2026-11-26 (listado de CACs):** con el HTML real se estructuró el listado: se leen las tarjetas de `#js_geo_option_cards` (nombre, dirección, calle, colonia, municipio, estado y CP) y cada CAC se puede copiar desde el panel. El contenedor del formulario (`#camposmap`) no trae las tarjetas y la página no muestra horario. Fixture en `docs/fixtures/cac-listado.html`.
