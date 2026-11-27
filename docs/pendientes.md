# Pendientes

> Actualizado el **24/11/2026**. Acá va todo lo que falta decidir o implementar.
> Cuando se resuelve: se actualiza `docs/flujo-venta.md` (o el código) y se borra de esta lista.
>
> Prioridad: **P0** = bloquea una venta o puede mandar un dato mal · **P1** = falta para que el flujo esté completo · **P2** = mejora.

---

## Negocio y contenido

### P2 — Recargas no confirmadas

Ya están cargadas las tres ofertas confirmadas (ver `docs/flujo-venta.md` §2). Quedan por validar, y **no se ofrecen** hasta entonces:

- `r0` — $100, 4 GB / 14 días.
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

### P2 — Nombres y datos internos

- **Nombre corto en el cierre:** "Plan Pro 13" para PRO 13 ILIMITADO. Definir el resto (¿PRO ILIMITADO → "Plan Pro Ilimitado"?).
- **Plantilla `espr`:** pide nombre, apellidos, fecha de nacimiento, sexo y estado de nacimiento, pero el mensaje al cliente de línea nueva solo pide correo, contacto y CURP. Definir si esos datos salen de la CURP o se piden después.
- **Adiciones:** existen mensajes de "línea nueva adicional" (`ad0`–`ad3`). ¿Entran en el alcance?
- **Tipificaciones prepago:** ¿se usan las mismas del SPEC §6 o hay etiquetas propias?
- **Dos mensajes del caso no-eSIM:** ¿un botón que inserta los dos o dos botones separados?
- **Separar CP de CAC y CP de facturación:** hoy ambos se guardan en `captured.cp`. En pospago sin eSIM se pide un CP para CAC y después otro en facturación; conviene un `cpFacturacion` aparte.

---

## Producto y extensión

### P0 — Consulta de CP para CACs (en progreso)

**Hecho:**

- URL y selectores: `#js_codigo_postal`, `#js_search_cacs_by_postal_code`, `#js_delete_postal_code`, listado `#js_geo_option_cards` y tarjetas `.geo-cac-elocker-option__container` (en `src/content/selectores.ts`).
- Botón **"Confirmar CP"** en la tarjeta de detección.
- Botón **"Consultar CP"**: abre o reutiliza la tienda Movistar, escribe el CP **simulando teclado** (la página bloquea pegar y Delete; se borra con Backspace y se tipea dígito por dígito), espera que el botón Buscar se haga visible y lo presiona.
- Solo se reutiliza una pestaña que ya esté en el checkout (`/flujo-ventas/plan-sin-equipo/checkout/`). Otras páginas de la tienda (`/linea-adicional`, etc.) no se tocan: se abre una pestaña nueva.
- **Listado estructurado:** se leen nombre, dirección completa, calle, colonia, municipio, estado y CP de cada tarjeta (`src/lib/cac.ts`). El listado real está en `#js_geo_option_cards`, **fuera** de `#camposmap`; la página no muestra horario.
- Solo se usa el formulario **visible** y se verifica que Knockout conserve el CP (si lo re-renderiza vacío, se reintenta). El click en Buscar no depende de que el botón esté visible.
- El aviso de CP y los resultados **solo se muestran cuando la entrega es CAC** (`pideCodigoPostal`); al pasar a eSIM se descartan.
- Cada CAC del panel tiene **Copiar CAC** (nombre + dirección) y **Copiar nombre** para pegarlo en el mensaje de entrega.
- Respaldo: si no se puede estructurar, se muestra el texto del listado.

**Falta:**

- Probar en la página real con un CP: el input es Knockout y puede necesitar ajustes de eventos.
- Confirmar el texto exacto del aviso cuando el CP no devuelve tiendas (hoy se detecta por "cero tarjetas" y por el icono `#iconPostalCode`).
- Captcha: si aparece, detenerse y avisar (nunca resolverlo automático).

**Aceptación:** con un CP de prueba, el panel abre la página, rellena el CP, busca y muestra los CACs sin que el agente copie y pegue.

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

### P1 — Leer el resultado de CURP (nombre del titular)

Hoy la extensión rellena el CURP y presiona Buscar, pero **no lee el resultado**. El nombre del titular para el cierre sale de ahí.

- Parsear nombre completo del resultado de gob.mx.
- Pasarlo a mayúsculas para el cierre.
- Guardarlo solo si el ajuste de datos sensibles está activo.
- Si el resultado no se puede leer, avisar y permitir cargarlo a mano.

**Aceptación:** al consultar un CURP válido, el panel muestra el nombre y el botón de cierre lo usa.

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
