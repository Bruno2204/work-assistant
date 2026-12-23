# Pendientes

> Actualizado el **05/12/2026**. Acá va todo lo que falta decidir o implementar.
> Cuando se resuelve: se actualiza `docs/flujo-venta.md` (o el código) y se borra de esta lista.
>
> Prioridad: **P0** = bloquea una venta o puede mandar un dato mal · **P1** = falta para que el flujo esté completo · **P2** = mejora.

---

## Negocio y contenido

### P2 — Recargas no confirmadas

Ya están cargadas las tres ofertas confirmadas (ver `docs/flujo-venta.md` §2). `r0` ($100, 4 GB / 14 días) quedó confirmada el 27/11 como **recarga posterior a la promoción** (12 meses en porta, 3 en línea nueva eSIM). Quedan por validar, y **no se ofrecen** hasta entonces:

- `r4` / `r5` — $100, 30 GB / 30 días + 7 GB / 7 días por registrar en la App.
- `re2` — $300 / $400 / $500 con eSIM.
- `ffr` — mensaje promocional sin datos comerciales.

### P1 — Validar reglas de elegibilidad

- **Extranjeros:** se pregunta en dos pasos cortos: “¿Cuenta con Tarjeta de Residencia Permanente?” y “¿Cuenta con Pasaporte original y vigente?”. Confirmar los textos.
- **Mexicano con pasaporte y sin INE:** confirmado que puede continuar y hacer eSIM.
- **Tutor:** se dejó como padre, madre o tutor (gris). Confirmar si hay que pedir parentesco o documento que lo acredite.
- **Titular alterno:** se implementó como solo CAC. Confirmar que el titular alterno puede ser cualquier familiar/amigo y que debe llevar INE o pasaporte.
- **Edad:** confirmado que `Fecha de nacimiento` siempre viene en el bloque de CURP.

### P1 — Textos que faltan

- **Confirmación del plan:** ¿texto fijo ("¿Confirmas el Plan X?") o `plan.textoCliente` + pregunta?
- **Caso no compatible en prepago línea nueva eSIM:** ¿se cae la venta (la oferta es solo eSIM) o se ofrece algo?
- **Cliente que pregunta por envío a domicilio:** desde el 28/11 el envío a domicilio no se ofrece ni se menciona y la entrega es en CAC o eSIM. Falta definir la respuesta literal si el cliente lo pide explícitamente (¿decir que no está disponible? ¿solo repetir el CAC?). Mientras tanto, la IA no lo menciona y contesta con el flujo del CAC.

### P2 — Nombres y datos internos

- **Nombre corto en el cierre:** "Plan Pro 13" para PRO 13 ILIMITADO. Definir el resto (¿PRO ILIMITADO → "Plan Pro Ilimitado"?).
- **Plantilla `espr`:** pide nombre, apellidos, fecha de nacimiento, sexo y estado de nacimiento, pero el mensaje al cliente de línea nueva solo pide correo, contacto y CURP. Definir si esos datos salen de la CURP o se piden después.
- **Adiciones:** existen mensajes de "línea nueva adicional" (`ad0`–`ad3`). ¿Entran en el alcance?
- **Tipificaciones prepago:** ¿se usan las mismas del SPEC §6 o hay etiquetas propias?
- **Dos mensajes del caso no-eSIM:** ¿un botón que inserta los dos o dos botones separados?
- **CP de CAC y CP de facturación:** el CP de CAC ya **no se guarda**: solo se usa para consultar los CACs. El CP de facturación queda en `captured.cp` y se edita en el grupo **Facturación** de los datos manuales.

---

## Producto y extensión

### P0 — Consulta de CP para CACs (en progreso)

**Hecho:**

- URL y selectores: `#js_codigo_postal`, `#js_search_cacs_by_postal_code`, `#js_delete_postal_code`, listado `#js_geo_option_cards` y tarjetas `.geo-cac-elocker-option__container` (en `src/content/selectores.ts`).
- El CP se detecta, pero **no se confirma ni se guarda**: la tarjeta solo ofrece **"Consultar CP"**. Al buscar, el flujo pasa solo a **SIM física / CAC** y el botón de fecha queda disponible.
- Botón **"Consultar CP"**: abre o reutiliza la tienda Movistar, escribe el CP **simulando teclado** (la página bloquea pegar y Delete; se borra con Backspace y se tipea dígito por dígito), espera que el botón Buscar se haga visible y lo presiona.
- Solo se reutiliza una pestaña que ya esté en el checkout (`/flujo-ventas/plan-sin-equipo/checkout/`). Otras páginas de la tienda (`/linea-adicional`, etc.) no se tocan: se abre una pestaña nueva.
- **Listado estructurado:** se leen nombre, dirección completa, calle, colonia, municipio, estado y CP de cada tarjeta (`src/lib/cac.ts`). El listado real está en `#js_geo_option_cards`, **fuera** de `#camposmap`; la página no muestra horario.
- Solo se usa el formulario **visible** y se verifica que Knockout conserve el CP (si lo re-renderiza vacío, se reintenta). El click en Buscar no depende de que el botón esté visible.
- El aviso de CP y los resultados **solo se muestran cuando la entrega es CAC** (`pideCodigoPostal`); al pasar a eSIM se descartan.
- El panel muestra la cantidad de CACs encontrados y un solo botón **Copiar lista de CACs** (nombre + dirección de todos, separados por líneas en blanco) para pegarla completa en el chat. Los mensajes de retiro del paso `n_cac_entrega` eligen solos entre "¿en cuál centro…?" (varios CACs) y "¿me confirma si puede recoger… en este centro?" (un solo CAC).
- Respaldo: si no se puede estructurar, se muestra el texto del listado.

**Falta:**

- Probar en la página real con un CP: el input es Knockout y puede necesitar ajustes de eventos.
- Confirmar el texto exacto del aviso cuando el CP no devuelve tiendas (hoy se detecta por "cero tarjetas" y por el icono `#iconPostalCode`).
- Captcha: si aparece, detenerse y avisar (nunca resolverlo automático).

**Aceptación:** con un CP de prueba, el panel abre la página, rellena el CP, busca y muestra los CACs sin que el agente copie y pegue.

### P1 — Relleno del checkout de datos personales

**Hecho:**

- Botón flotante **Rellenar datos** inyectado solo en `/flujo-ventas/plan-sin-equipo/checkout/` (`src/entrypoints/checkout.content.ts` + `src/content/checkout.ts`).
- Completa el paso 1 con **datos de prueba aleatorios**: nombre, apellidos, correo Gmail, teléfono de 10 dígitos, fecha de nacimiento de un adulto (18–70 años), sexo y estado.
- La fecha se elige en el calendario propio del checkout (el input es `readonly`), así la página genera el RFC.
- No escribe ni compara CURP: la página la genera sola.
- Marca el aviso de privacidad (`#acceptPrivacy`); no toca el de marketing. No presiona Continuar.
- Mapa del DOM y comportamiento del calendario/RFC: `docs/checkout-form.md`.

**Falta:**

- Probar en la página real: revisar el calendario, el RFC generado (`#rfc`) y el paso 2.
- Confirmar que no aparece el botón en el resto de la tienda (la ruta se restringe en el manifest).
- Checkout eSIM: con `#tipo_sim` distinto de `SIM Fisica` la página deshabilita los campos personales; el botón no escribe y muestra "No se pudo rellenar" un momento.
- Decidir si más adelante el botón debe usar los datos reales de la ficha del cliente en vez de datos de prueba.

**Aceptación:** el botón completa el paso 1 con datos válidos y deja el RFC/CURP generados, sin que el agente escriba campo por campo.

### P1 — Comentarios de Respond.io

**Hecho:**

- Selector real de comentarios: `[data-pw="comment-bubble"]` dentro del hilo; texto en `[class*="max-w-sm"]`.
- Se convierten los `<br>` a saltos de línea antes de parsear (el bloque de CURP viene con `<br>`, no con `\n`).
- `leerComentarios(hilo)` los lee aparte de los mensajes. Si no hay burbujas, queda el respaldo por contenido (bloques de CURP + plantillas con etiquetas en mayúsculas).
- Los comentarios se suman a las detecciones y **no se envían al LLM**.
- Mapa del DOM y fixture sanitizado: `docs/respondio-dom.md` y `docs/fixtures/respondio-comentarios.html`.

**Falta:**

1. Probar con comentarios reales en Respond.io (varios comentarios, incluido el de CURP).
2. Decidir si los comentarios se muestran en el panel como sección aparte.
3. Opcional: leer los **Contact fields** de la barra derecha (CURP, DN a Portar, Producto, CP) para prefill sin depender de que el agente los pegue.

**Aceptación:** con un chat real, el panel muestra el nombre del titular desde el comentario de CURP, sin copiarlo a mano.

### P2 — Plantillas internas autocompletadas

`ccps`, `ccpr`, `ccln`, `espr` ya están en `json/shortcuts.json`. Se pueden llenar con los datos capturados y copiar con un botón. No se envían al cliente.

---

## Deuda técnica

- Ampliar los tests de snapshot de mensajes canónicos (hoy se cubren NIP, eSIM, no-eSIM, cierre y CAC).
- Probar en la extensión el flujo completo con los tres productos.
- **Incidente 2026-11-25 (campo Producto):** la escritura en contact fields quedó **desactivada**, sin botón ni autocompletado en la UI. El escritor seguro queda en `src/content/campoProducto.ts` para una futura reactivación: valida la tarjeta exacta (`data-read-only-field-id="82264"` o label exacto "Producto"), hace click únicamente dentro de esa tarjeta y rechaza `phone`, `type="tel"` y `placeholder*="Phone Number"`. El error anterior fue buscar el input subiendo desde la etiqueta hasta el primer ancestro con un solo `<input>`: en modo lectura el único input era **Phone Number**. Nunca usar búsquedas por ancestros genéricos.
- Revisar `filtrarPerfil` y la importación de fichas con `producto` (ya se normaliza, falta probarlo con fichas viejas reales).
- Actualizar el README cuando el modelo nuevo esté implementado. *(Hecho el 24/11.)*

---

## Hecho el 07/12/2026

- **NIP y vigencia en la misma línea:** si el cliente manda "5531 12-12-2026" (o `12/12/26`, `5531, 12-12-2026`, `NIP 9357 12-12-2026`), el panel detecta el NIP y la vigencia. Antes solo funcionaba con cada dato en su propia línea. `src/lib/detecciones.ts` + tests.
- **Follows de seguimiento:** si el último mensaje es del agente y pasan **5 minutos sin respuesta**, la ficha muestra **Enviar Follow** al lado de **Copiar datos de línea** (azul claro). Copia el follow al portapapeles; no envía nada. Ofrece hasta 3 follows si el cliente ya brindó un dato y 1 si no brindó nada, uno cada 5 minutos, sin repetir los que ya aparecen en el chat. Orden: genéricos de planes; específicos para 11/16, 13 y 20/30; lista de recargas para prepago. El beneficio de la app (10 GB x 3 meses) es un solo follow compartido. `src/lib/follows.ts` + tests; el content script marca `recibidoEn` al ver cada mensaje (`src/content/seguimientoMensajes.ts`).
- **Hora real del mensaje:** los 5 minutos se cuentan con la hora y el minuto que muestra Respond.io. La referencia principal es el **ítem seleccionado de la lista de conversaciones** (`a.conversation-list--item[selected="true"]`, verificando `data-id`); si no se encuentra, se intenta `datetime`, `title` o el texto de la fila del mensaje, y queda `recibidoEn` como respaldo. Probar con un chat real para confirmar que la hora se lee bien.

---

## Hecho el 05/12/2026

- **Consulta de CURP completa:** **Consultar CURP** abre o reutiliza gob.mx, rellena `#curpinput`, presiona `#searchButton` y espera el resultado de reCAPTCHA Enterprise + RENAPO (hasta 20 s). Lee la tabla **Datos del solicitante** de `section.results`, verifica que la CURP coincida y carga solos la CURP, el nombre del titular, la nacionalidad y la fecha de nacimiento. Si la pestaña ya mostraba un resultado anterior, se recarga antes de consultar.
- **CURP suelta sin confirmación:** una CURP detectada en un mensaje ya no ofrece **Confirmar** (ni **Reemplazar**): hay que consultarla en gob.mx. El bloque pegado de CURP del comentario se sigue confirmando solo.
- **Copiar datos del CURP:** botón que copia el bloque con el mismo formato de la página (`CURP:`, `Nombre(s):`, apellidos, sexo, fecha de nacimiento, nacionalidad y entidad) y **sin el documento probatorio**.
- **Errores visibles:** si gob.mx no devuelve datos, devuelve otra CURP o pide captcha, el panel avisa y no confirma nada. El captcha se resuelve siempre a mano.

---

## Hecho el 30/11/2026

- **El DN a portar manda sobre la rama:** si el agente marcó **línea nueva** y después captura el **DN a portar**, la rama se corrige sola a portabilidad y la etiqueta del campo Producto pasa de `nueva 11` a `porta 11` (en prepago, `prepago eSIM` → `prepago`). Funciona al confirmar la detección y al escribirlo en **Datos del cliente (manual)**; al abrir una ficha vieja con DN y línea nueva se corrige sola. En sentido contrario, marcar **Es línea nueva** descarta el DN a portar. `corregirRamaPorDn` en `src/lib/maquinaEstados.ts`, con tests.

---

## Hecho el 26/11/2026

- **El NIP se guarda en la ficha:** sobrevive al cambio de chat, a recargar el panel y a reiniciar el navegador, con el ajuste de datos sensibles activado o no. Ya no se borra en `filtrarPerfil` ni en la caché en memoria. Nunca se envía al LLM (`formatearCapturados` no lo incluye) y los códigos SMS siguen sin persistirse. Se actualizaron `AGENTS.md`, `SPEC` §4.5/§10 y `docs/flujo-venta.md`.
- **NIP en un mensaje con varios datos:** si el cliente pega DN, NIP y correo juntos (uno por línea), el NIP se detecta igual. Antes exigía que todo el mensaje fuera de 4 dígitos.
- **DN y correo también se leen de los mensajes del agente:** si el agente confirma la línea ("¿Quieres portar la línea 2227103027?") o pasa el correo, la detección los toma igual que si los escribiera el cliente. CURP, CP y NIP siguen leyéndose solo del cliente y de los comentarios.

---

## Hecho el 25/11/2026

- **Flujo unificado:** un solo flujo de 10 pasos. `s_datos_personales`, `n_cac_entrega` y `c_facturacion` cambian el mensaje según producto, rama y entrega; se retiraron las variantes de datos por producto, `c_esim_compatible` y los cierres separados. El cierre se manda dentro de `c_facturacion` y `c_registro` queda como **Venta**.
- **Pistas también en los mensajes del agente:** "línea nueva", "prepago", "eSIM" y "CAC" se detectan en todo el hilo (entrante y saliente), no solo en lo que escribe el cliente. Los datos personales (CURP, correo, CP, DN, NIP) siguen leyéndose solo de los mensajes del cliente y de los comentarios.
- **Prepago literal:** la palabra "prepago" también dispara **Es prepago**, no solo "recarga/recargas".

---

## Hecho el 24/11/2026

- `src/lib/fechaEntrega.ts` + tests: +1 día; sábado/domingo +2; `cuandoEntrega`.
- Mensaje de **línea no activa** y transición: en prepago ofrece además la línea nueva eSIM (cambia `producto`).
- **Parser del bloque de CURP** (`curpBloque.ts`): saca nombre completo + datos y se detecta como "Nombre del titular".
- **Recargas confirmadas** cargadas como ofertas (`tipo` en `Plan`): $100/$200 portabilidad y $100 eSIM línea nueva. La IA recibe solo las del producto.
- Botón de confirmación del CP ahora dice **"Confirmar CP"**.
- **Consultar CP**: content script `cac.content.ts` + `src/content/cac.ts`; escribe el CP simulando teclado, espera el botón Buscar y lo presiona. Devuelve el texto del listado (falta estructurarlo).
- **Bloque de CURP**: parser + detección del nombre del titular. Comentarios leídos con `[data-pw="comment-bubble"]` y `<br>` convertidos a saltos de línea; queda el escaneo por contenido como respaldo.
- **Mapa del DOM de Respond.io** en `docs/respondio-dom.md`, con fixture sanitizado.
- **Dirección de mensajes con cita corregida:** el selector ahora usa `[is-incoming][message-id]` y no toma la cita de la respuesta.
- **Detección de plan:** "Pro 30", "Pro 13", "Pro ilimitado" generan una tarjeta con botón **Confirmar plan**.
- **Etiqueta de producto:** `porta 30 eSIM`, `nueva 13 CAC`, `prepago`, `prepago eSIM`, editable en la ficha.
- **Validación de correo eSIM:** si el correo no es Gmail/iCloud, alerta + botón para insertar el mensaje que pide otro correo.
- **Reglas de negocio editables:** pestaña **Reglas** con extranjeros, menores de edad y titular distinto; se guardan en `chrome.storage.local`, entran al prompt y alimentan los avisos del panel.
- **Elegibilidad automática:** nacionalidad y edad desde el bloque de CURP. Avisos con mensaje y botón para extranjeros, menores y titular distinto/tutor.
- **Selector de entrega:** eSIM / SIM física (CAC) en el flujo, con modalidad guardada en la ficha.
- **Documentos del titular:** INE, pasaporte, residencia, residencia + pasaporte o ninguna. Residencia sin pasaporte y “ninguna” obligan a CAC.
- **Mexicanos sin INE:** aviso corto para pedir pasaporte; sin INE ni pasaporte, aviso para ofrecer titular alterno (solo CAC).
- **Extranjeros:** dos preguntas cortas, residencia y pasaporte; sin residencia → titular alterno; sin pasaporte → solo CAC.
- **Instrucción libre para la IA:** campo en “Sugerir respuesta” para indicar tono, contexto o qué decir; se envía al prompt y se enmascara.
- **Plan de interés:** se agregó la opción **Prepago**.
- **Detección de recargas:** si aparece “recarga” o “recargas”, el panel ofrece **Es prepago**; la variante (CAC o eSIM) sigue a la rama confirmada.
- **Ficha simplificada:** se quitaron de la ficha la identificación del titular, el check de titular alterno/tutor y el bloque de resumen. El resumen automático sigue guardándose internamente para la IA.
- **Nombres visibles de planes:** en el selector y en la lista se muestran “Pro 11”, “Pro 13 ILIMITADO”, etc., sin “PLAN” y con “Pro”.
- **Producto automático:** al confirmar un plan o marcar **Es prepago**, se completa el campo Producto con la etiqueta correspondiente. Confirmar un dato no pisa la rama, el producto ni la modalidad ya confirmados.
- **Pistas de palabras clave:** “nueva/nuevo” → **Es línea nueva**; “eSIM” → **Es eSIM**; “SIM física/centro de atención/CAC” → **Es CAC**; “recarga/recargas” → **Es prepago**. Desde el 25/11 también cuentan los mensajes del agente.
- `producto` en `ChatState` y en la ficha; selector en el panel.
- Pasos y transiciones nuevas: `p_linea_no_activa`, `s_datos_personales_linea_nueva`, `s_datos_personales_prepago`, `c_esim_compatible`, `n_esim_incompatible`, `n_cac_entrega`, `c_cierre`, `c_cierre_prepago`, `c_cierre_prepago_esim`.
- Mensajes canónicos en `flujo.ts` (con `{plan}`, `{nombreTitular}`, `{cuandoEntrega}` y baja automática condicional). `datosLinea.ts` solo los reexporta.
- Botón **"Insertar mensaje"** en la tarjeta del paso; inserta el mensaje canónico del paso actual sin enviar.
- El prompt recibe el producto y los mensajes canónicos.
- Importación de fichas: mapea ids viejos (`c_esim_mx`, `c_titular_plan`, `n_ofrece_cac`, `n_cac_acepta`) y `producto`.
