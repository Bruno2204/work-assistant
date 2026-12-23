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

  F --> J[eSIM: ofrecer y validar equipo]
  J -->|Compatible y acepta| K[Facturación y cierre]
  J -->|No compatible o no acepta| I[SIM física / CAC]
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
| **Prepago** | Sin renta mensual; se usan recargas. **Porta Prepago** (misma oferta para eSIM y SIM física: primero se intenta eSIM; si no acepta o el equipo no es compatible, sigue SIM física en CAC) y **Nueva Prepago eSIM** (solo línea nueva). En el campo Producto, Porta Prepago se aclara como `porta prepago eSIM` o `porta prepago CAC` recién cuando el flujo confirma la entrega. |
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
| Pospago (PRO 9 / 11 / 13 / 16 / 20 / 30 / ILIMITADO) | Portabilidad | `A` |
| Pospago (incluye PRO 10 ANUAL) | Línea nueva | `B` |
| Porta Prepago (recargas) | Portabilidad: primero eSIM; si no acepta o no es compatible, SIM física en CAC | `D` |
| Nueva Prepago eSIM (recargas) | Línea nueva | `E` |

### Planes pospago vigentes (8)

Están en `src/lib/planesSeed.ts` y en `json/shortcuts.json`:

En la interfaz se muestran sin "PLAN" y con "Pro" (el nombre guardado puede seguir siendo el completo):

- Pro 9
- Pro 11
- Pro 13 ILIMITADO — **es el único Pro 13 vigente**. En la conversación se lo llama simplemente **"Plan Pro 13"**; el texto comercial dice "PRO 13 ILIMITADO".
- Pro 16
- Pro 20
- Pro 30
- Pro ILIMITADO
- Pro 10 Anual — **solo para línea nueva**; se detecta con solo decir **"Pro 10"**. Es anual: $1,990 de pago único por 12 meses (20 GB x 12 meses + apps, llamadas y hotspot).

El texto del plan se cita **literal** desde la base de planes. La IA no reescribe precios, gigas ni vigencias. El cierre usa el nombre corto ("Plan Pro 13"), no el nombre completo del seed.

**PRO 13 ILIMITADO:** incluye **datos ilimitados por 12 meses para todas las apps** (incluye TikTok y Maps); después de los 12 meses, **13 GB mensuales con WhatsApp, Instagram y Facebook ilimitados permanentemente** (FAQ `pro13post`). Si preguntan por una app puntual, responder que sí porque el beneficio es para todas las apps (FAQ `pro13apps`). **No decir "bono ilimitado":** decir "datos ilimitados". Si preguntan si pasa a 13 GB por mes, responder que sí: datos ilimitados por 12 meses y después 13 GB mensuales.

**PUJ = Política de Uso Justo:** 60 GB al mes para todas las apps, bajada de hasta 12 Mbps y subida de hasta 50 Mbps. Al superar los 60 GB se puede seguir navegando a 1 Mbps, sin cargos extra hasta la renovación mensual (FAQ `puj1`).

**Plan anual:** solo el **PRO 10**, exclusivo para **línea nueva**. Los planes mensuales (PRO 9 a PRO ILIMITADO) solo se pagan mensualmente, con cargo recurrente. Si preguntan si un plan mensual se puede pagar anual, responder que no (FAQ `anual1`); si preguntan por planes anuales, mencionar el PRO 10 solo para línea nueva (FAQ `anual2`).

Si en el chat o en un comentario aparece una mención como "Pro 30", "Pro 13" o "Pro ilimitado", el panel la detecta contra la base de planes y muestra un botón **Confirmar plan**. También se puede elegir el plan a mano en la ficha.

**Rama automática:** al confirmar un **DN a portar** sin rama marcada, se asume **portabilidad** y la etiqueta pasa a `porta …`. El **DN manda sobre la rama**: si ya estaba marcada **línea nueva** y después se captura el número a portar, la rama se corrige sola a portabilidad (y `nueva 11` pasa a `porta 11`; en prepago, `nueva prepago eSIM` pasa a `porta prepago`). Al revés no: marcar **Es línea nueva** descarta el DN a portar, porque una línea nueva no porta número. **Confirmar un dato no pisa lo ya confirmado:** confirmar el plan, **Es prepago**, **Es eSIM** o **Es CAC** no cambia la rama. La variante de prepago sigue a la rama: portabilidad → `porta prepago` (sin aclarar entrega); línea nueva → `nueva prepago eSIM`. En **Porta Prepago** el campo Producto arranca como `porta prepago` sin aclarar el envío; cuando el flujo confirma la entrega pasa solo a `porta prepago eSIM` o `porta prepago CAC`. Al marcar **Es línea nueva** después de prepago, pasa sola a `nueva prepago eSIM`. Al confirmar el plan o marcar **Es prepago**, el campo **Producto (campo de Respond.io)** se completa solo y después se puede editar. En la ficha, el selector **Producto** permite elegir **Porta Prepago** (la entrega se decide en el flujo, primero eSIM) o **Nueva Prepago eSIM**.

> **Forms:** cuando la entrega de **Porta Prepago** ya se confirmó como eSIM, la venta se carga como **Portabilidad Prepago** y en **forma de envío** se elige **Esim**. La oferta de recargas es la misma que para SIM física (CAC).

### Etiqueta de producto (campo Producto de Respond.io)

Se arma con producto + rama + plan + entrega. El agente puede editarla y copiarla desde la ficha. La escritura en el campo Producto de Respond.io está desactivada por ahora; el escritor seguro queda en `src/content/campoProducto.ts` para una futura reactivación:

| Caso | Etiqueta |
|---|---|
| Pospago, portabilidad, PRO 30, eSIM | `porta 30 eSIM` |
| Pospago, línea nueva, PRO 13, CAC | `nueva 13 CAC` |
| Porta Prepago sin entrega confirmada | `porta prepago` |
| Porta Prepago confirmada como eSIM | `porta prepago eSIM` |
| Porta Prepago confirmada como SIM física (CAC) | `porta prepago CAC` |
| Nueva Prepago eSIM | `nueva prepago eSIM` |
| Pospago con plan pero sin rama definida | `30 eSIM` (solo el número, sin "Pro") |

En Porta Prepago la entrega no se aclara al inicio: primero se intenta eSIM y, si no acepta o no es compatible, sigue CAC. Recién con la entrega confirmada se pasa a `porta prepago eSIM` o `porta prepago CAC`. En **forms**, cuando se confirma eSIM, se carga como **Portabilidad Prepago** y forma de envío **Esim**.

### Pistas de palabras clave

El panel muestra una tarjeta con botón de confirmación cuando detecta:

| Palabra en el chat/comentario | Botón |
|---|---|
| “nueva” / “nuevo” | **Es línea nueva** |
| “eSIM” | **Es eSIM** |
| “SIM física”, “centro de atención” o “CAC” | **Es CAC** |
| “recarga” / “recargas” | **Es prepago** |

El agente decide si la confirma. Al confirmar, se actualizan rama/modalidad/producto y la etiqueta de Producto.

Las detecciones ya confirmadas dejan de mostrarse. Si aparece un dato nuevo del mismo tipo (otra CURP, otro correo…), el panel muestra una tarjeta **Ya tengo este dato** con el valor actual, el nuevo y el botón **Reemplazar**.

**Bloque de CURP:** si el agente pega el comentario naranja ya formateado (`CURP:`, `Nombre(s):`, apellidos, fecha de nacimiento, nacionalidad), el panel confirma solo la CURP, el nombre del titular, la nacionalidad y la fecha de nacimiento; no pide confirmación uno por uno porque son datos del gobierno. Si detecta un bloque nuevo con otra CURP, no lo pisa: ofrece reemplazarlo con el aviso y los datos nuevos.

**CURP suelta:** si el cliente manda solo la CURP, la tarjeta **no ofrece Confirmar**. El agente presiona **Consultar CURP**: la extensión abre o reutiliza gob.mx, escribe la CURP, presiona Buscar y lee la tabla **Datos del solicitante**. Cuando el resultado coincide con la CURP consultada, se cargan solos en la ficha el nombre del titular, la nacionalidad y la fecha de nacimiento (y se disparan los avisos de extranjero o menor de edad). El panel muestra el bloque completo con un botón **Copiar datos del CURP**, con el mismo formato de gob.mx y **sin el documento probatorio**. Si gob.mx no devuelve datos o pide captcha, no se confirma nada y se avisa.

**Avisos automáticos:** en cuanto el bloque de CURP indica nacionalidad no mexicana o una fecha de nacimiento menor de 18 años, el panel muestra el aviso de extranjero o de menor de edad con el mensaje canónico, sin esperar a que el agente confirme los datos.

**Datos de línea:** se copian desde la ficha del cliente con **Copiar datos de línea**, sin mostrarlos en una tarjeta aparte. En **línea nueva** se copian solo el DN de contacto y el correo (si existen); en portabilidad se copian DN, NIP, DN de contacto y correo, uno por línea.

**Edición manual:** arriba de **Mensajes recientes**, el desplegable **Datos del cliente (manual)** permite corregir a mano línea (DN, DN de contacto, NIP), titular (CURP, nombre, nacionalidad, fecha de nacimiento, correo, contacto adicional), entrega (CAC, FVC) y facturación (incluye CP), además de la identificación y las banderas de línea activa y titular distinto. Los cambios se guardan en la ficha al escribir y no mueven el paso del flujo.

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

Si en el chat o en un comentario aparece la palabra **“recarga” o “recargas”**, el panel muestra una tarjeta **Prepago detectado** con botón **Es prepago**. Al confirmarla, la variante sigue a la rama: portabilidad → `porta prepago` (sin aclarar entrega; el flujo intenta eSIM primero y luego CAC si no acepta o no es compatible); línea nueva → `nueva prepago eSIM`. Si todavía no hay rama, se asume portabilidad y después se puede cambiar con **Es línea nueva** o el selector **Producto** de la ficha. En la ficha, **Plan de interés** también tiene la opción **Prepago**: las recargas no se listan una por una porque el cliente hace la recarga; **Producto** elige entre Porta Prepago y Nueva Prepago eSIM.

El texto de cada oferta va literal en `textoCliente`. La IA recibe solo las ofertas del producto del chat:

- Pospago → solo planes pospago.
- Porta Prepago → recargas de portabilidad **y** la de Nueva Prepago eSIM (por si la línea no está activa).
- Nueva Prepago eSIM → solo `recarga-100-esim`.

**Después de la promoción (`r0`):** cuando terminan los **12 meses de portabilidad** o los **3 meses de línea nueva eSIM**, la recarga de $100 da **4 GB / 14 días**, con las mismas apps y llamadas ilimitadas. No está en `planesSeed` porque no se ofrece durante la promoción; se responde desde la FAQ (`prp4`). La recarga **no es obligatoria inmediatamente** al terminar la anterior (`prp5`).

**No confirmadas todavía** (no se ofrecen hasta que Bruno las valide): `r4` (30 GB + 7 GB por registrar en la App), `re2` ($300 / $400 / $500 con eSIM) y `ffr` (mensaje promocional).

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
| 4b | `p_linea_no_activa` | Línea no activa: ofrecer línea nueva | Acepta pasar a línea nueva. | — | En prepago ofrece Nueva Prepago eSIM. |
| 5 | `p_nip` | Pedir NIP + vigencia | Llegan 4 dígitos + fecha. **Omitir en línea nueva.** | Prospecto – NIP | — |
| 6 | `s_datos_personales` | Datos personales | Llegan correo, contacto y CURP (sin CP; el CP se pide en el paso CAC). | Prospecto – datos personales | 2 variantes: portabilidad (pospago o Porta Prepago) y línea nueva (pospago o Nueva Prepago eSIM). |
| 7 | `s_valida_equipo` | eSIM: ofrecer y validar equipo | El cliente manda la captura con el **EID** o no acepta eSIM. En Porta Prepago se intenta primero eSIM; si no acepta o el equipo no es compatible, sigue SIM física en CAC. | Prospecto – Validación eSIM | 2 mensajes: oferta y pedido de captura con EID. |
| 8 | `n_cac_entrega` | SIM física / CAC | El cliente elige CAC y se acuerda la entrega. | Prospecto – CAC | Sin búsqueda: ofrecer SIM física, pedir CP y fecha. Con CACs: lista + fecha. |
| 9 | `c_facturacion` | Facturación y cierre | Llegan los datos de facturación (pospago) y se manda el cierre. | Prospecto – datos facturación | Pospago: facturación + cierre. Prepago: solo cierre. |
| 10 | `c_registro` | Registro interno | Se llena la plantilla interna. **No es mensaje al cliente.** | **Venta** | — |

> **Excepciones:** solo queda `n_cac_no_acepta`. La rama de **envío a
> domicilio** (`n_pide_domicilio`, `n_ofrece_domicilio`, `n_sin_cobertura`) se
> retiró el 2026-11-28: **el envío a domicilio no se menciona nunca**. Si el
> cliente no puede el día asignado, se ofrece un día posterior.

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

Línea nueva (pospago o Nueva Prepago eSIM):

```text
Bien, para activar tu línea nueva, necesitamos que nos proporciones:

➡️Correo electrónico:
➡️Número de contacto:
➡️CURP:
```

> **Porta Prepago** usa el mismo mensaje de portabilidad (sin CP), igual que pospago: primero se intenta eSIM y el CP recién se pide en el paso CAC si el cliente no acepta o el equipo no es compatible.

**7. eSIM: ofrecer y validar equipo.** El paso muestra los tres mensajes; se copian en orden según la respuesta.

```text
¿Te gustaría realizar el proceso en modalidad eSIM? Así podrás activar tu línea de forma digital y sin necesidad de acudir a una sucursal.

📱 Para verificar si tu equipo es compatible con nuestra eSIM, por favor sigue estos pasos:

1️⃣ Abre la aplicación de llamadas de tu teléfono.

2️⃣ Marca *#06# como si fueras a realizar una llamada.

3️⃣ Envíame una captura de pantalla de la información que aparezca para verificar la compatibilidad de tu equipo.
```

La captura debe mostrar el **código EID**; el IMEI 1/IMEI 2 por sí solo **no** confirma compatibilidad. Si no aparece, pedir que deslice el cuadro hacia abajo. No enviar el mensaje de "no compatible" hasta confirmar que no hay EID. Si el cliente dice que ya tenía eSIM Movistar, igual pedir el EID.

Al confirmar **Es eSIM** en Datos detectados (o usar **Equipo compatible con eSIM**), el equipo queda como apto para eSIM y el flujo pasa directo a **Facturación y cierre**. Si el agente envía el mensaje **Perfecto, tu equipo es compatible con eSIM…**, el panel lo detecta y aplica **eSIM** solo, sin pedir confirmación.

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

**Cómo saber que ya no hay línea (eSIM).** Cuando la línea actual deje de tener señal y no pueda hacer llamadas, enviar SMS ni usar datos móviles. En ese momento se activa la eSIM con el QR (FAQ `esl1`).

**8. SIM física / CAC.** El CP **no se confirma ni se guarda**: solo sirve para consultar los CACs. Sin consulta, el paso ofrece SIM física y pide el CP; además, el botón de la fecha está siempre visible. Al consultar los CACs, el flujo pasa solo al paso **SIM física / CAC** y el botón de fecha queda disponible.

Sin CP — mensaje 1 (solo si el equipo no es compatible con eSIM):

```text
Disculpe, no contamos con compatibilidad con eSIM con su equipo, ¿Le gustaria continuar con una SIM fisica?
```

Si el panel detecta ese mensaje, su variante **"…continuamos con una SIM fisica"** o **"Okay, continuamos con SIM fisica"**, marca la modalidad como **CAC** sola (sin pedir confirmación) y el paso pasa a **SIM física / CAC**.

Sin CP — mensaje 2 (se manda inmediatamente después, sin esperar respuesta):

```text
Si me comparte su codigo postal, le compartiré los centros cercanos que tenemos disponibles para que pueda recoger su SIM
```

Con CACs consultados (la lista se comparte antes; el panel la copia completa con un solo botón, ver `docs/pendientes.md`). El botón del paso elige la variante sola: varios CACs pregunta cuál elige; un solo CAC pide confirmar ese centro. Sin consulta se usa la variante de varios CACs.

Varios CACs:

```text
¿Me indica en cuál centro de atención puede recoger su SIM {cuandoEntrega}?

Debe acudir ÚNICAMENTE el Titular de la línea con su INE o Pasaporte original y vigente

*El día asignado a recoger el SIM, se le da de baja con su compañía actual automáticamente (No debe dar de baja la línea actual), dejando de tener línea ese único día hasta insertar el SIM Movistar.*
```

Un solo CAC:

```text
¿Me confirma si puede recoger su SIM {cuandoEntrega} en este centro de atencion?

Debe acudir ÚNICAMENTE el Titular de la línea con su INE o Pasaporte original y vigente

*El día asignado a recoger el SIM, se le da de baja con su compañía actual automáticamente (No debe dar de baja la línea actual), dejando de tener línea ese único día hasta insertar el SIM Movistar.*
```

> El último párrafo (baja automática) **solo va en portabilidad**. En línea nueva no se incluye. En Porta Prepago es igual que en pospago: se ofrece SIM física y se pide el CP; si el equipo no es compatible o el cliente no acepta eSIM, se continúa con SIM física en CAC manteniendo la misma oferta de recargas.

Si el cliente **no puede el día asignado** (por ejemplo, "el lunes no"), se corre la fecha y se pregunta qué día le acomoda; nunca se ofrece envío a domicilio:

```text
En ese caso, ¿qué día le acomoda para recoger su SIM? También podemos asignarle un día posterior si lo prefiere.
```

La lista de CACs ya se compartió, así que solo se ajusta la fecha. El mensaje se copia desde el mismo paso `n_cac_entrega` (botón **Ofrecer otro día**).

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

Si el cliente no puede dar su dirección (por ejemplo, no tiene calle o es ejido), pedir la dirección que aparece en su INE (FAQ `dir1`):

```text
En ese caso, ¿me puede brindar la dirección que aparece en su INE?
```

Cierre — portabilidad pospago:

```text
Bien, haremos el cambio de compañía a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS} con el {plan}
```

Cierre — línea nueva pospago:

```text
Bien, haremos la línea nueva (con número nuevo) a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS} con el {plan}
```

Cierre — Porta Prepago (eSIM o CAC):

```text
Bien, haremos el cambio de compañía a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS}
```

Cierre — Nueva Prepago eSIM:

```text
Bien, haremos la línea nueva (con número nuevo) a nombre de {NOMBRE COMPLETO DEL CLIENTE, EN MAYÚSCULAS}
```

> En prepago el cierre **no menciona plan ni recargas**: solo el nombre del titular. El panel elige solo la variante de cierre según producto y rama.

> En eSIM, el mensaje **Equipo compatible** (`MENSAJE_ESIM_COMPATIBLE`) se copia desde este paso, no desde el de eSIM.

El orden de los botones del paso es: **Equipo compatible** (solo eSIM), **Datos de facturación** (solo pospago), **Mensaje de cierre**, **Registro** y **Gestión**. Las etiquetas ya no llevan el prefijo "Copiar".

Además, este paso tiene dos botones internos, **Registro** y **Gestión** (no se envían al cliente). **A un extranjero no se le inserta ninguno de los dos**: usa otros textos.

| Botón | Caso | Texto |
|---|---|---|
| Registro | eSIM | Mensaje de vinculación de la línea para eSIM (abajo) |
| Registro | CAC | Mensaje de vinculación de la línea para CAC (abajo) |
| Registro | Extranjero | No se muestra |
| Gestión | Pospago CAC | Mensaje de gestión (abajo) |
| Gestión | Portabilidad eSIM | Mensaje de gestión eSIM de portabilidad (abajo) |
| Gestión | Línea nueva eSIM pospago | Mensaje de gestión eSIM de línea nueva (abajo) |
| Gestión | Línea nueva eSIM prepago | Igual al de línea nueva eSIM, **sin cargo por apertura** |
| Gestión | Porta Prepago (eSIM) | Mensaje de gestión de portabilidad eSIM, **sin cargo por apertura** |
| Gestión | Porta Prepago (CAC) | Mensaje de gestión sin cargo por apertura |

Registro — eSIM:

```text
Antes de finalizar, te comento que por disposición oficial será necesario vincular tu línea móvil.

1º: Activa tu línea, una vez que te llegue el QR al correo que nos has proporcionado.
2º. Una vez completada la activación, debes:
* Ingresar a https://movistar.registrotelefonico.com/registro
o al enlace recibido por mensaje de texto, y vincular tu línea con INE o pasaporte original y vigente.
* Registrar tus datos asociados a tu número de teléfono.
* Recibirás un código vía SMS (OTP) que será necesario para validar tu identidad.
3º: Una vez finalizado el registro, marca al *611 para validar que la línea esté activa (envío de SMS, llamadas, uso de datos).
```

Registro — CAC:

```text
Antes de finalizar, te comento que por disposición oficial será necesario vincular tu línea móvil.

Para la activación de la línea:

1º: Activa tu línea.
2º. Una vez completada la activación, debes:
* Ingresar a https://movistar.registrotelefonico.com/registro o al enlace recibido por mensaje de texto, y vincular tu línea con INE o pasaporte original y vigente.
* Registrar tus datos asociados a tu número de teléfono.
* Recibirás un código vía SMS (OTP) que será necesario para validar tu identidad.
3º: Una vez finalizado el registro, marca al *611 para validar que la línea esté activa (envío de SMS, llamadas, uso de datos).
```

Gestión — portabilidad eSIM:

```text
¡Tu gestión está en proceso!

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal, y el codigo QR para activar tu eSIM en un plazo de 24 a 48 horas.

❎ *Si recibes el correo antes de tu fecha de cambio, No escanear el QR hasta quedarte sin línea con tu compañía actual, ya que la esim podría dañarse.*

Ten en cuenta que tu línea tiene un cargo único por apertura de $160, que se dividirá en 4 pagos de $40 durante los primeros meses.
```

Gestión — línea nueva eSIM pospago:

```text
¡Tu gestión está en proceso!

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

En un plazo de 24 horas recibirás un correo con el QR a escanear para Activar tu Esim

Ten en cuenta que tu línea tiene un cargo único por apertura de $160, que se dividirá en 4 pagos de $40 durante los primeros meses.

✅ Si *después de 24 horas* ya verificaste tu casilla de correo electrónico, incluyendo la carpeta de Spam o Correo no deseado, y aún no recibiste tu código QR, comunícate con el siguiente canal de atención para que puedan ayudarte con la recepción del mismo y así completar la activación de tu eSIM (clic en el siguiente enlace)

Atención especializada eSIM:
https://wa.me/message/T674ZWMYIATPK1
```

Gestión — línea nueva eSIM prepago, **sin cargo por apertura**:

```text
¡Tu gestión está en proceso!

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

En un plazo de 24 horas recibirás un correo con el QR a escanear para Activar tu Esim

✅ Si *después de 24 horas* ya verificaste tu casilla de correo electrónico, incluyendo la carpeta de Spam o Correo no deseado, y aún no recibiste tu código QR, comunícate con el siguiente canal de atención para que puedan ayudarte con la recepción del mismo y así completar la activación de tu eSIM (clic en el siguiente enlace)

Atención especializada eSIM:
https://wa.me/message/T674ZWMYIATPK1
```

Gestión — pospago CAC:

```text
¡Tu gestión está en proceso!

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

❗ El registro de línea únicamente lo debe realizar el titular de la línea.

📝 Recuerda que para retirar debes llevar tu INE vigente.

Ten en cuenta que tu línea tiene un cargo único por apertura de $160, que se dividirá en 4 pagos de $40 durante los primeros meses, que se verá reflejado en sus primeras 4 facturas mensuales
```

Gestión — Porta Prepago (CAC), **sin cargo por apertura**:

```text
¡Tu gestión está en proceso!

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal.

❗ El registro de línea únicamente lo debe realizar el titular de la línea.

📝 Recuerda que para retirar debes llevar tu INE vigente.
```

Gestión — Porta Prepago (eSIM), **sin cargo por apertura**:

```text
¡Tu gestión está en proceso!

🔄 En el transcurso del día recibirás tu número de orden por este mismo canal, y el codigo QR para activar tu eSIM en un plazo de 24 a 48 horas.

❎ *Si recibes el correo antes de tu fecha de cambio, No escanear el QR hasta quedarte sin línea con tu compañía actual, ya que la esim podría dañarse.*
```

**10. Registro interno (no es mensaje al cliente).** Se usan las plantillas `ccps` (pospago CAC), `ccpr` (prepago portabilidad), `ccln` (línea nueva CAC) y `espr` (línea nueva prepago eSIM) que ya están en `json/shortcuts.json`. Se pueden autocompletar con los datos capturados. **No se envían al cliente.**

---

## 4. Qué cambia en cada producto y entrega

El flujo es el mismo; solo se omiten pasos y cambian mensajes:

| Producto / entrega | Pasos que se omiten | Mensaje de datos | Entrega | Facturación |
|---|---|---|---|---|
| Pospago + portabilidad | — | Portabilidad pospago | eSIM o CAC según equipo | Sí |
| Pospago + línea nueva | `p_dn`, `p_linea_activa`, `p_linea_no_activa`, `p_nip` | Línea nueva | eSIM o CAC según equipo | Sí |
| Porta Prepago | — | Portabilidad pospago (sin CP) | Primero eSIM; si no acepta o no es compatible, SIM física en CAC (misma oferta) | No: el paso solo muestra el cierre |
| Nueva Prepago eSIM | `p_dn`, `p_linea_activa`, `p_linea_no_activa`, `p_nip` | Línea nueva | Solo eSIM | No: el paso solo muestra el cierre |

**Sin entrega a domicilio:** la SIM se recoge en el CAC o se activa por eSIM. Nunca se ofrece ni se menciona el envío a domicilio. Si el cliente no puede el día asignado, se ofrece un día posterior (ver §3.1, paso 8).

**Línea no activa:** se ofrece continuar con línea nueva. En Porta Prepago (eSIM o CAC) la oferta pasa a **Nueva Prepago eSIM** (mismo paso de confirmación de plan).

**Correo de eSIM:** solo Gmail o iCloud. Si no lo es, el panel muestra una alerta y el mensaje canónico de `MENSAJE_CORREO_ESIM`.

---

## 5. Requisitos del retiro en CAC

Aplican a toda entrega en CAC:

- Acude **únicamente el titular** de la línea.
- Con **INE o pasaporte original y vigente**.
- En portabilidad, la línea actual se da de baja automáticamente a las 00:00 del día asignado. El cliente **no** debe darla de baja.
- Ese día se queda sin línea hasta insertar la SIM Movistar.

---

## 6. Porta Prepago: recarga y activación

La oferta de recargas es la misma para Porta Prepago con eSIM y con SIM física (CAC). En CAC, la SIM se entrega en un centro de atención y **la recarga se hace en ese momento, al recoger el chip**: es lo que activa la línea.

- **Cuándo recargar:** al recoger la SIM en el CAC. No antes ni después.
- **Recarga mínima:** **$60**.
- **Costo del cambio:** no tiene costo ni pago inicial. Solo se paga la recarga que activa la línea (FAQ `prp3`).
- **Primera recarga:** no es gratis; se paga normal (FAQ `prp6`).
- Si el cliente pregunta por la recarga, responder **solo lo que preguntó**: si pregunta cuándo, decir que al recoger la SIM; si pregunta el mínimo, decir $60. No adelantar montos ni condiciones que no preguntó.
- **No hay mensaje canónico nuevo** en el flujo: la info vive en la FAQ (`prp1` y `prp2`) para que la IA la use solo cuando el cliente pregunte.
- Ojo al responder: las respuestas de portabilidad pospago que dicen "sin pago inicial" se refieren al trámite/SIM, no a la recarga prepago.

> Mensaje de apoyo ya existente (`es1`): *"Disculpe, si desea su cambio con recargas, gestionamos el proceso con una SIM física y al momento de retirar tu SIM, luego de activarla y en el mismo momento, puedes hacer el cambio a E-SIM en el centro de atención, sin costo adicional. ¿Le parece bien?"*

---

## 7. Nueva Prepago eSIM

Es una oferta **distinta** de Porta Prepago: **solo eSIM y solo línea nueva**.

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

**Si preguntan "¿me lo entregan mañana?":** responder con la fecha real. Si no es mañana, no decir "mañana". Por ejemplo, un **sábado** la fecha más cercana es el **lunes**; un **domingo**, el **martes**. FAQ `fq3`.

**Si preguntan si pueden recoger hoy o mañana y no se puede** (por ejemplo, hoy es sábado o domingo): responder que no es posible hoy ni mañana, dar la fecha más cercana real y preguntar qué día le acomoda. Acá **sí** va "Disculpe" porque es un pedido que no se puede cumplir (FAQ `fq10`):

```text
No disculpe, no podemos asignarle el retiro de su SIM para hoy ni mañana. La fecha más cercana que podemos asignarle es a partir del lunes 21/12/2026. Si no puedes ese día, dime qué día te acomoda.
```

El ejemplo corresponde al sábado 19/12/2026; la fecha se toma siempre de `fechaEntrega.ts`.

**Si el cliente no puede el día asignado:** se ofrece un día posterior y se le pregunta qué día le acomoda. No se ofrece envío a domicilio ni se da la venta por perdida. La fecha se calcula con el mismo formato `día de la semana dd/mm/aaaa` (el mensaje canónico es `MENSAJE_CAC_OTRO_DIA` en `flujo.ts`).

**Sin señal:** si preguntan cuándo se queda sin señal, responder `Te quedarás sin señal {cuandoEntrega} a partir de las 00:00 hs`. Si la entrega es **mañana**, decir `mañana a partir de las 00:00 hs` (sin la fecha); si es otro día, decir `el día [fecha] a partir de las 00:00 hs`. Implementado en la FAQ `fq4` y en el prompt.

> **Ojo con las fechas que no existen:** siempre tomar la fecha de `fechaEntrega.ts`; no escribir a mano (por ejemplo, `31/11/2026` no existe: noviembre tiene 30 días).

**Días sin FVC:** `DIAS_SIN_FVC` en `src/lib/fechaEntrega.ts` (feriados y puentes, en `YYYY-MM-DD`; por ejemplo, el `25/12/2026`) los aplica tanto `siguienteDiaEntrega` (mensajes con `{cuandoEntrega}` y prompt) como `fechaFvc` (bloque "Datos CAC"). Si la FVC por defecto cae en uno de esos días, se corre al siguiente día con entrega: el sábado sí tiene entrega (viernes → sábado), el domingo no. Del jueves 24/12 pasa al sábado 26/12 y, como no es al día siguiente, dice "el día sábado 26/12/2026" (no "mañana"). Si el agente escribe la fecha a mano, se respeta tal cual, aunque caiga en fin de semana o en un día sin FVC. `src/lib/cacBloque.ts` reexporta `DIAS_SIN_FVC`.

**Formateador de "Datos CAC" (pasos de CAC):** debajo del paso del flujo, en `n_cac_entrega` y `n_cac_no_acepta`, aparece **Datos del CAC**. El agente pega el CAC, la dirección y (opcional) la fecha; el panel arma el bloque de tres líneas `CAC / CP / FVC` y lo copia con un botón. La primera línea es el CAC, el CP son los últimos 4-5 dígitos de la línea de dirección y la fecha puede ser `dd/mm` o `dd/mm/aaaa`. Sin fecha se usa la FVC. El bloque es para las plantillas internas, no se envía al cliente. Implementado en `src/lib/cacBloque.ts` (con tests) y `DatosCac.tsx`.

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

> Las dos tipificaciones de domicilio quedan solo como históricas: la rama de
> envío a domicilio se retiró el 2026-11-28.

**Pendiente:** confirmar si las ventas prepago usan las mismas tipificaciones o hay etiquetas propias.

---

## 10. Reglas transversales

1. **Un paso, un pedido.** No pedir CP si el paso es CURP, ni dirección si es prepago. El único paso con dos momentos es **Facturación y cierre**: primero los datos de facturación y, cuando están bien, el cierre.
2. **No avanzar sin el dato.** El paso cambia cuando el dato está confirmado en el panel (o el agente lo fuerza).
3. **Mensajes de flujo = plantillas deterministas.** El texto del paso se inserta literal, sin pasar por el LLM. La IA se usa para responder dudas libres y para redactar cuando no hay plantilla.
4. **Un solo flujo, mensajes que cambian.** La tarjeta muestra los mensajes que corresponden al producto, la rama y la entrega. Se copian al portapapeles y el agente los pega en Respond.io. Para SIM física sin consulta de CACs se ofrecen la SIM y el CP, y el botón de fecha queda disponible igual.
5. **Nunca auto-enviar.** Todo se inserta en Respond.io y lo envía el humano.
6. **NIP y códigos SMS:** el NIP se guarda en la ficha (nunca se manda al LLM); los códigos SMS nunca se persisten.
7. **Datos personales:** se enmascaran antes del LLM salvo que el ajuste esté activo.
8. **Precios y condiciones:** se citan literales del plan o de la oferta. La IA no los reescribe.
9. **Portabilidad vs línea nueva:** el párrafo de baja automática y el pedido de DN/NIP son exclusivos de portabilidad.
10. **Prepago:** no se pide dirección de facturación. En **Porta Prepago** se intenta primero eSIM, tratándolo igual que porta pospago: no se aclara el envío al inicio (el campo Producto queda como `porta prepago`) y, si el cliente no acepta o el equipo no es compatible, sigue SIM física en CAC pidiendo el CP en ese paso. Con la entrega confirmada, el campo Producto se aclara a `porta prepago eSIM` o `porta prepago CAC`. En CAC la recarga se hace al recoger la SIM (mínimo $60) y es lo que activa la línea. **Forms:** cuando la entrega confirmada es eSIM, se carga como Portabilidad Prepago con forma de envío Esim.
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
19. **Tono directo:** no empezar con "Disculpe" si no hay un error. Sí usar "Disculpe" cuando el cliente pide algo que no podemos cumplir (ej. recoger la SIM hoy o mañana fuera de la fecha). Usar las palabras del cliente ("chip" en vez de "SIM", "recoger" en vez de "retirar", "número" en vez de "DN", "recargas" en vez de "prepago"). Responder solo lo preguntado y no agregar advertencias que el cliente no pidió.
20. **Precios:** si preguntan solo el costo, responder en una frase simple con el nombre del plan y los precios ("El Plan X cuesta $… el primer mes, luego $… al mes"). No pegar el bloque completo del plan ni sus emojis decorativos.
21. **Promociones exclusivas del canal:** si el cliente duda o quiere ir a la sucursal, recordar que las promociones son solo por este canal. En sucursal u otro medio pierde las promociones y paga la fianza ($220) y el costo de la SIM. Nosotros gestionamos el proceso y asignamos el retiro o la eSIM.
22. **Sin envío a domicilio:** nunca se ofrece ni se menciona el envío a domicilio (tampoco "te la mandamos a tu casa"). La SIM se recoge en el CAC o se activa por eSIM. Si el cliente no puede el día asignado, se corre la fecha y se pregunta qué día le acomoda o si prefiere uno posterior. Las FAQ `ccd` y `dd9` (domicilio y sin cobertura) quedan **inactivas** y la IA no las usa.
23. **Hotspot:** todos los planes pospago y todas las promociones de recargas incluyen hotspot, sin costo adicional (FAQ `hsp1`).
24. **Plazos y cancelación:** ningún plan tiene plazo forzoso; se puede cancelar cuando el cliente quiera. Recomendar mantener el plan al menos 3 meses para disfrutar todos los beneficios (FAQ `plazo1`).
25. **Para qué la CURP:** se solicita para validar la identidad, comprobar que los datos estén a nombre del titular y realizar el trámite de forma segura (FAQ `curp1`).
26. **GB no acumulables (solo pospago):** en los planes pospago los GB no se acumulan para el siguiente mes; se reinician mes a mes (FAQ `acum1`). La regla no aplica a prepago.
27. **PRO 13 y redes sociales:** incluye WhatsApp, Instagram y Facebook ilimitados permanentemente (FAQ `pro13redes`).

### Follows de seguimiento

Si el último mensaje del hilo es del agente y pasan **5 minutos sin respuesta** del cliente, la ficha muestra el botón **Enviar Follow** al lado de **Copiar datos de línea** (azul claro). El botón **copia** el follow al portapapeles; no envía nada: el agente lo pega en Respond.io y lo manda.

- **Cada 5 minutos** sin respuesta se ofrece el siguiente follow. El reloj se reinicia cuando aparece un mensaje saliente nuevo (incluido el follow que se acaba de mandar).
- **Máximo:** 3 follows si el cliente ya brindó al menos un dato; 1 solo si no brindó nada. La etiqueta de Producto que arma la extensión no cuenta como dato.
- **Sin repetir:** un follow que ya aparece como mensaje saliente del chat no se vuelve a ofrecer. Las claves se recuerdan en la ficha (`followsEnviados`) aunque el mensaje salga de los últimos 20.
- **Gestión enviada:** si el agente ya mandó el mensaje **"¡Tu gestión está en proceso!"** (`MENSAJE_GESTION_*`), no se ofrece follow ni se revisa la hora: la venta ya terminó. Aplica aunque después se mande otro mensaje.
- **Orden según el caso:**
  - **Sin plan confirmado:** follows genéricos de planes (beneficios, 50 %, McAfee, más datos y app Movistar).
  - **Plan 11 o 16:** primero el follow de GB dobles y 50 %; después, los genéricos.
  - **Plan 13:** primero el de datos ilimitados por 12 meses; después, los genéricos.
  - **Plan 20 o 30:** primero el de GB ilimitados los primeros meses; después, los genéricos.
  - **Prepago/recargas:** beneficio de la app, recarga con puntos, proceso rápido sin costo de SIM y más datos.
- El follow del **beneficio de la app Movistar (10 GB x 3 meses)** es **uno solo** y se comparte entre planes y recargas: no se manda dos veces.
- Los textos literales viven en `src/lib/follows.ts`. El reloj usa la **hora que muestra Respond.io** en el chat seleccionado (hora y minuto, sin segundos): se toma la hora del ítem seleccionado en la lista de conversaciones (se verifica que su `data-id` sea el contacto actual) y se guarda en `enviadoEn` para el último mensaje. Si no aparece, se intenta leer de `datetime`, `title` o del texto de la fila y, como último respaldo, `recibidoEn` (el momento en que la extensión vio el mensaje).

---

## 11. Cómo lo consume la IA

Para que el asistente no improvise el flujo:

- El prompt del sistema recibe, por cada paso: `id`, título, qué pedir, **mensaje canónico** y tipificación. `FLUJO_TEXTO` ya incluye todas las variantes de mensaje con su condición.
- El estado incluye `producto` (`pospago` | `prepago_porta` | `prepago_nueva_esim`) además de `rama` (`portabilidad` | `linea_nueva`) y `modalidad` (`esim` | `cac`). En **Porta Prepago** la modalidad arranca sin definir y se confirma en el flujo (primero eSIM, luego CAC si no acepta o no es compatible); la etiqueta del campo Producto la refleja recién cuando está confirmada.
- La tarjeta del panel usa `mensajesParaEstado` para mostrar solo el mensaje que corresponde al producto, la rama y la entrega.
- La IA no debe "redactar de nuevo" los mensajes de flujo; el panel los inserta desde la plantilla. La IA entra cuando el cliente pregunta algo fuera del guion (FAQ) o cuando hay que reformular por una objeción.
- Las FAQ siguen siendo el lugar para dudas sueltas: requisitos, tiempos, costos, recargas, etc.

---

## 12. Decisiones tomadas y pendientes

### Decisiones cerradas

| Tema | Decisión |
|---|---|
| **Flujo único (25/11/2026)** | Un solo flujo para todos los productos. Los pasos no cambian; cambian los mensajes según producto/rama/entrega. El cierre vive dentro de **Facturación y cierre** y el paso interno `c_registro` queda como **Venta**. Los flujos A–E separados se retiraron. |
| **Nombre del titular** | Sale de la **consulta de CURP** en gob.mx. La extensión abre o reutiliza la página, rellena la CURP, presiona Buscar y lee la tabla **Datos del solicitante**; con el resultado se confirman la CURP, el nombre, la nacionalidad y la fecha de nacimiento. Una CURP suelta no se confirma sin consultarla. |
| **Línea no activa** | Se ofrece **continuar con línea nueva**. |
| **Datos de facturación** | En **pospago se piden siempre** (eSIM y SIM física). En **prepago nunca**. |
| **Prepago línea nueva eSIM** | Mismo flujo que línea nueva pospago, pero **sin plan** (es recargas) y **sin datos de facturación**. |
| **PRO 13** | El único vigente es **PRO 13 ILIMITADO**; en la conversación se dice **"Plan Pro 13"**. |
| **Fecha de entrega** | Día siguiente; si hoy es sábado o domingo, **+2 días**. "Mañana" solo si la entrega es al día siguiente; si no, "el día lunes 30/11/2026". |
| **FVC** | **Fecha de entrega de la SIM** (la misma que se calcula y se pone en el mensaje de CAC). |
| **CACs** | Se obtienen desde una **página** ingresando el CP. Implementado: botón **"Consultar CP"** (abre la tienda, escribe el CP simulando teclado y presiona Buscar). El CP **no se confirma ni se guarda**: al consultar, el flujo pasa solo al paso CAC. El panel muestra la cantidad encontrada y un solo botón **"Copiar lista de CACs"** que copia nombre y dirección de todos, listos para pegar en el chat. |
| **Sin envío a domicilio (28/11/2026)** | Nunca se ofrece ni se menciona el envío a domicilio: la SIM se recoge en el CAC o se activa por eSIM. Se oferta el día siguiente; si el cliente no puede, se ofrece un día posterior y se le pregunta qué día le acomoda. Se retiraron los pasos `n_pide_domicilio`, `n_ofrece_domicilio` y `n_sin_cobertura`, y las FAQ `ccd`/`dd9` quedan inactivas. |
| **Porta Prepago eSIM (19/12/2026)** | Se ofrece **Porta Prepago eSIM** con la misma oferta de recargas que con SIM física. El flujo busca la entrega como pospago: no aclara el envío al inicio, intenta eSIM primero y, si el cliente no acepta o el equipo no es compatible, sigue SIM física en CAC. El campo Producto queda `porta prepago` hasta confirmar la entrega y ahí pasa a `porta prepago eSIM` o `porta prepago CAC`. En **forms**, cuando se confirma eSIM, se carga como **Portabilidad Prepago** y forma de envío **Esim**. |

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
| Follows de seguimiento | `src/lib/follows.ts` + botón en `FichaCliente.tsx` | Implementado (copia al portapapeles; no envía) |
| Detección de plan y etiqueta de producto | `src/lib/planes.ts` (`detectarPlanes`), `src/lib/producto.ts` | Implementado |
| Validación de correo eSIM | `src/lib/correoEsim.ts` + aviso en `VistaChat` | Implementado |
| Elegibilidad (extranjeros, menores, tutor) | `src/lib/edad.ts`, `nacionalidad.ts` + avisos en `VistaChat` | Implementado |
| Reglas de negocio editables | `src/lib/reglas.ts` + `Reglas.tsx` + `chrome.storage` | Implementado |
| Consulta de CURP | `src/content/gobmx.ts` + `src/lib/gobmx.ts` + panel | Implementado: rellena, busca, lee **Datos del solicitante** y copia el bloque sin documento probatorio |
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
- **2026-11-27 (post-promo prepago):** FAQ `prp4`: al terminar la promoción (12 meses en porta, 3 en línea nueva eSIM), $100 = 4 GB / 14 días con apps y llamadas ilimitadas. FAQ `prp5`: la recarga no es obligatoria inmediatamente al terminar la anterior.
- **2026-11-27 (PRO 13 apps):** FAQ `pro13apps`: el PRO 13 ILIMITADO incluye datos ilimitados por 12 meses para todas las apps (TikTok, Maps, etc.).
- **2026-11-27 (pago anual):** FAQ `anual1`: los planes mensuales solo se pagan mensualmente, con cargo recurrente. FAQ `anual2`: el único plan anual es el PRO 10 y es exclusivo para línea nueva.
- **2026-11-27 (tono):** si el cliente dice "recargas", la IA usa "recargas" en vez de "prepago".
- **2026-12-03 (sin señal):** FAQ `fq4` y prompt: si preguntan cuándo se queda sin señal, responder con la fecha de entrega a partir de las 00:00 hs; "mañana" si es al día siguiente, "el día …" si no.
- **2026-12-05 (consulta de CURP):** al presionar **Consultar CURP**, la extensión rellena gob.mx, presiona Buscar y lee la tabla **Datos del solicitante** (`section.results`). Si el resultado coincide, carga solos CURP, nombre del titular, nacionalidad y fecha de nacimiento, y muestra **Copiar datos del CURP** con el formato de la página (sin el documento probatorio). Una CURP suelta ya no se puede confirmar sin consultarla; si la página falla o pide captcha, no se confirma nada.
- **2026-12-04 (eSIM sin línea):** FAQ `esl1`: el cliente sabe que se quedó sin línea cuando la línea actual deja de tener señal, llamadas, SMS y datos. Ahí activa la eSIM.
- **2026-12-05 (fecha de entrega):** `fq3`/`d3` ya no dicen "a partir de mañana"; el prompt usa la fecha real. Si preguntan si es mañana y no corresponde, responder "el día [fecha]": sábado → lunes, domingo → martes.
- **2026-12-05 (hotspot):** FAQ `hsp1`: todos los planes pospago y todas las promociones de recargas incluyen hotspot sin costo adicional.
- **2026-12-05 (PRO 13 post 12 meses):** después de los 12 meses, 13 GB mensuales con WhatsApp, Instagram y Facebook ilimitados permanentemente. FAQ `pro13post` y texto del plan actualizado.
- **2026-12-09 (PUJ):** FAQ `puj1`: PUJ = Política de Uso Justo; 60 GB/mes, 12 Mbps de bajada / 50 Mbps de subida, luego 1 Mbps sin cargos extra. Texto del plan PRO 13 actualizado.
- **2026-12-16 (dirección de facturación):** si el cliente no puede dar su dirección (ej. ejido, sin calle), pedir la dirección que aparece en su INE (FAQ `dir1`).
- **2026-12-16 (primera recarga):** FAQ `prp6`: la primera recarga no es gratis.
- **2026-12-17 (plazos):** FAQ `plazo1`: los planes no tienen plazo forzoso; se pueden cancelar cuando el cliente quiera, pero se recomienda mantenerlos al menos 3 meses para disfrutar todos los beneficios.
- **2026-12-17 (PRO 13):** se dice "datos ilimitados por 12 meses", no "bono ilimitado"; después, 13 GB mensuales. FAQ `pro13post` y texto del plan actualizados.
- **2026-12-19 (EID directo en la captura):** al pedir la captura de eSIM se pregunta directamente por el código EID ("¿cuenta con un codigo EID? Y si es asi, ¿podria brindarme una captura del codigo? Puede deslizar el cuadro hacia abajo…"). Mensaje `MENSAJE_ESIM_EID`, regla `esim-eid`, FAQ `eid1`/`eid2` y prompt actualizados.
- **2026-12-17 (CURP):** FAQ `curp1`: para qué se pide la CURP (validar identidad, comprobar que los datos estén a nombre del titular y trámite seguro).
- **2026-12-18 (GB acumulables):** FAQ `acum1`: en los planes pospago los GB no son acumulables para el siguiente mes; se reinician mes a mes. No aplica a prepago.
- **2026-12-18 (PRO 13 guardado):** si el PRO 13 en `chrome.storage` todavía dice "Bono ilimitado", se migra al texto vigente solo si no fue editado. FAQ `pro13redes`: WhatsApp, Instagram y Facebook ilimitados permanentemente.
- **2026-12-19 (retiro hoy/mañana):** si no se puede recoger hoy ni mañana, responder que no es posible, dar la fecha más cercana real y preguntar qué día le acomoda. Con "Disculpe" porque es un pedido que no se puede cumplir. FAQ `fq10` y prompt actualizados.
- **2026-11-25 (fase 1 y datos detectados):** la fase 1 manda (DN → línea activa → NIP) aunque el producto se confirme después; `Datos de línea` solo copia y ofrece el botón del siguiente dato; `Plan de interés` no lista recargas; las detecciones confirmadas se ocultan y los datos nuevos se ofrecen como reemplazo; el bloque de CURP se confirma solo y dispara los avisos de extranjero/menor.
- **2026-11-25 (NIP):** se detecta el NIP etiquetado de 4 dígitos aunque no estemos en `p_nip`, por ejemplo **“NIP ES 9357 VIGENTE AL 30-11-26”**, y se muestra su vigencia.
- **2026-11-25 (ficha al cambiar de chat):** los datos confirmados se mantienen en una caché en memoria mientras el panel esté abierto. En disco siguen guardándose solo si el ajuste **Guardar datos sensibles** está activo; el NIP nunca se retiene entre chats.
- **2026-11-25 (producto desactivado):** se sacaron de la UI el botón **Escribir producto en Respond.io** y el autocompletado. El escritor seguro queda en `src/content/campoProducto.ts` (solo Producto, rechaza `phone`/`type="tel"`/“Phone Number”) para reutilizarlo más adelante.
- **2026-11-25 (flujo único):** el selector quedó con 10 pasos de flujo normal (saludo → plan → número → línea activa → NIP → datos → eSIM → CAC → facturación y cierre → registro interno) y las excepciones de domicilio/CAC aparte. Se eliminaron los pasos de datos por producto y los cierres separados (`c_cierre`, `c_cierre_prepago`, `c_cierre_prepago_esim`) y `c_esim_compatible`: ahora `s_datos_personales`, `n_cac_entrega` y `c_facturacion` cambian el mensaje solos según producto, rama y entrega (`mensajesParaEstado`). El cierre se envía dentro de `c_facturacion`; al terminar, `c_registro` marca **Venta**. Las fichas viejas migran sus ids a los pasos nuevos.
- **2026-11-26 (listado de CACs):** con el HTML real se estructuró el listado: se leen las tarjetas de `#js_geo_option_cards` (nombre, dirección, calle, colonia, municipio, estado y CP) y cada CAC se puede copiar desde el panel. El contenedor del formulario (`#camposmap`) no trae las tarjetas y la página no muestra horario. Fixture en `docs/fixtures/cac-listado.html`.
- **2026-12-03 (registro y gestión en el cierre):** el botón **Equipo compatible** pasó del paso de eSIM a `c_facturacion` (solo cuando la entrega es eSIM). Ese paso suma **Registro** (`/m mx` en eSIM, `/pre y pos` en CAC; no se muestra a extranjeros) y **Gestión** (`/porta esim` en portabilidad eSIM, `/m l` en línea nueva eSIM, mensaje de gestión con el cargo de $160 en pospago CAC y el mismo mensaje **sin cargo por apertura** en prepago CAC).
- **2026-12-03 (lista de CACs y confirmación de retiro):** el panel ya no muestra el listado de CACs: copia toda la lista con un solo botón (`textoCacs`, nombre + dirección separados por líneas en blanco). En `n_cac_entrega`, con CP, el botón de retiro elige solo entre dos mensajes: si la consulta trajo **un solo CAC**, pregunta si confirma ese centro ("en este centro de atencion"); si trajo **varios** (o no hay consulta), pregunta cuál elige ("en cuál centro de atención"). La FVC se calcula igual que siempre: día siguiente y, si hoy es sábado o domingo, +2 ("el día lunes …").
- **2026-11-28 (sin envío a domicilio):** se retiró la rama de envío a domicilio (`n_pide_domicilio`, `n_ofrece_domicilio`, `n_sin_cobertura`): nunca se ofrece ni se menciona. Se ofrece el día siguiente; si el cliente no puede, se pregunta qué día le acomoda o si prefiere uno posterior (`MENSAJE_CAC_OTRO_DIA` / FAQ `dd10`). Las FAQ `ccd` y `dd9` quedan inactivas en la semilla y `cargarFaqs` las apaga también en instalaciones previas. La regla entró al prompt (regla 18) y las fichas con pasos de domicilio migran a `n_cac_entrega`.
- **2026-12-05 (botones del cierre):** en **Facturación y cierre** el orden quedó equipo compatible → datos de facturación → mensaje de cierre → registro → gestión, y se quitó el prefijo "Copiar" de las etiquetas (todas las del flujo, incluidas la oferta del plan, registro y gestión).
- **2026-12-05 (CP solo para buscar CACs):** el CP ya no se confirma ni se guarda en la ficha; la tarjeta solo ofrece **Consultar CP**. Al consultar los CACs, la modalidad pasa sola a **CAC** y el paso a `n_cac_entrega`. El botón de fecha se muestra siempre en ese paso (con o sin consulta); sin consulta, además, se ofrecen la SIM física y el pedido de CP. En prepago con portabilidad ya no se exige CP para avanzar: con la CURP alcanza.
- **2026-12-07 (follows):** si pasan 5 minutos sin respuesta del cliente, la ficha muestra **Enviar Follow** al lado de **Copiar datos de línea**. Copia al portapapeles un follow que no se haya mandado antes: hasta 3 si el cliente ya brindó un dato y 1 si no brindó nada. Los sigue ofreciendo cada 5 minutos hasta el máximo. Orden: genéricos de planes; específicos para 11/16, 13 y 20/30; lista de recargas para prepago. El beneficio de la app (10 GB x 3 meses) es un solo follow compartido. Implementado en `src/lib/follows.ts` con tests.
- **2026-12-07 (Datos CAC):** en los pasos de CAC, debajo del flujo, el panel tiene un formateador de **Datos del CAC**: se pega el CAC con su dirección y, si hace falta, la fecha; el botón copia el bloque `CAC / CP / FVC` en tres líneas. Sin fecha se usa la FVC por defecto (día siguiente; +2 si hoy es sábado o domingo) y se saltan los feriados de `DIAS_SIN_FVC`. Implementado en `src/lib/cacBloque.ts` con tests.
- **2026-12-08 (PRO 10 ANUAL):** se agregó el plan **PRO 10 ANUAL** al seed (`pro-10-anual`): 20 GB x 12 meses, apps, llamadas y hotspot por $1,990 de pago único. Es **solo para línea nueva** (`soloLineaNueva`): el prompt avisa que no se ofrezca en portabilidad y el panel lo marca como "Solo línea nueva". Se detecta con solo decir **"Pro 10"**.
- **2026-12-16 (mensajes de registro y gestión):** se actualizaron los textos literales de `c_facturacion`: Registro eSIM con el mensaje de vinculación de la línea (`MENSAJE_REGISTRO_ESIM`), Gestión de portabilidad eSIM con el aviso de 24 a 48 horas y la advertencia de no escanear antes del cambio (`MENSAJE_GESTION_PORTA_ESIM`), Gestión de línea nueva eSIM pospago con el canal de atención eSIM (`MENSAJE_GESTION_NUEVA_ESIM`) y su variante de **prepago eSIM sin cargo por apertura** (`MENSAJE_GESTION_PREPAGO_ESIM`). A un **extranjero** no se le inserta ni Registro ni Gestión. **Registro CAC** también usa texto literal (antes `/pre y pos`); ya no queda ningún comando de Respond.io en los mensajes del flujo.
- **2026-12-18 (link de registro):** el enlace de registro de línea en `MENSAJE_REGISTRO_ESIM` y `MENSAJE_REGISTRO_CAC` cambió de `https://www.movistar.com.mx/vinculatulinea/` a `https://movistar.registrotelefonico.com/registro`.
- **2026-12-19 (Porta Prepago eSIM):** se puede ofrecer **Porta Prepago eSIM** con la misma oferta de recargas que con SIM física. El flujo es como porta pospago: arranca sin aclarar el envío, intenta eSIM primero y, si el cliente no acepta o el equipo no es compatible, sigue SIM física en CAC. El campo Producto queda `porta prepago` hasta que se confirma la entrega y ahí se aclara a `porta prepago eSIM` o `porta prepago CAC`; `nueva prepago eSIM` sigue siendo la oferta de línea nueva. Los perfiles viejos con productos intermedios `prepago_porta_esim`/`prepago_porta_cac` se migran a `prepago_porta` + modalidad. En **forms**, cuando se confirma eSIM, se carga como **Portabilidad Prepago** y forma de envío **Esim**.
