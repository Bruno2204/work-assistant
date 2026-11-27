# AGENTS.md

Guía para agentes que trabajen en este repo. Leer antes de tocar código.

## Qué es

Extensión de navegador (Manifest V3, Chromium/Brave) que asiste a un agente de ventas de Movistar México por chat en **Respond.io**. Lee el chat, detecta datos, sugiere borradores con un LLM y guía el flujo de venta. **El humano siempre revisa y envía**: la extensión nunca envía mensajes sola.

## Documentos fuente (en este orden)

1. **`docs/flujo-venta.md`** — flujo operativo real: pasos, ramas, mensajes literales, regla de fecha. **Manda sobre el SPEC §5 cuando difiera.**
2. **`docs/pendientes.md`** — TODO y decisiones abiertas. Consultar antes de implementar algo del flujo.
3. **`docs/respondio-dom.md`** — mapa del DOM real de Respond.io (mensajes, comentarios, compositor, contact fields). Evita volver a pegar el HTML completo.
4. **`SPEC_asistente_ventas_movistar.md`** — arquitectura, privacidad, hitos y criterios de aceptación.

Si cambia un paso o un mensaje del flujo: actualizar **`docs/flujo-venta.md` + `src/lib/flujo.ts`**. No duplicar textos en componentes.

## Comandos

```powershell
npm install
npm run dev       # WXT: compila y abre Brave con recarga automática
npm run build     # .output/chrome-mv3 (es lo que carga Chrome)
npm test          # Vitest, una pasada
npm run compile   # chequeo de tipos (tsc)
npm run zip
```

En Windows, si `npm` está bloqueado por la política de PowerShell, usar `npm.cmd`.

**Build obligatorio:** Chrome carga `.output/chrome-mv3`, no `src/`. Después de cambiar código de la extensión (panel, content scripts, `flujo.ts`, `prompt.ts`, `json/respuestas_guardadas.json`, etc.) hay que ejecutar `npm run build` y avisar que se recargue la extensión. Si se usa `npm run dev`, WXT recompila solo, pero igual hay que recargar la extensión y reabrir el panel. Los cambios solo de documentación (`.md`) no necesitan build.

Antes de dar por terminado un cambio: `npm test`, `npm run compile` y `npm run build`.

## Estructura

```
src/
  entrypoints/
    background.ts            # service worker: mensajes, pestaña activa, LLM
    respondio.content.ts     # content script de Respond.io
    gobmx.content.ts         # content script de gob.mx/curp
    cac.content.ts           # content script de la tienda Movistar (CP → CACs)
    sidepanel/               # panel React (VistaChat, PasoFlujo, Reglas, DatosLinea, Faqs, ...)
  content/
    selectores.ts            # ÚNICO archivo con selectores del DOM externo
    leerEstado.ts            # lee chat, mensajes y comentarios (comment-bubble)
    insertar.ts              # escribe en el editor Quill sin enviar
    gobmx.ts                 # rellena CURP y presiona Buscar
    cac.ts                   # rellena CP (tipeo simulado) y busca CACs
  lib/
    flujo.ts                 # pasos, mensajes canónicos y productos (fuente de verdad)
    maquinaEstados.ts        # transiciones, omisiones por rama/producto, tipificación
    fechaEntrega.ts          # regla de fecha de entrega de SIM (+2 en fin de semana)
    curpBloque.ts            # bloque pegado de CURP → nombre completo del titular
    producto.ts              # etiqueta "porta 30 eSIM" + búsqueda de plan + esEsim
    correoEsim.ts            # valida Gmail/iCloud para eSIM
    reglas.ts                # reglas de negocio editables (extranjeros, menores, tutor)
    edad.ts                  # fecha de nacimiento → edad / menor de edad
    nacionalidad.ts          # nacionalidad del CURP → mexicano/extranjero
    identificacion.ts        # INE/pasaporte/residencia → permite eSIM u obliga CAC
    cac.ts                   # tipos/URL de la consulta de CP → CACs
    datosLinea.ts            # formato de datos de línea (reexporta mensajes)
    prompt.ts                # prompt del LLM
    enmascarar.ts            # quita NIP/códigos y enmascara datos personales
    detecciones.ts           # CURP, correo, CP, DN, NIP, código SMS
    perfiles.ts              # IndexedDB: fichas de cliente
    planesSeed.ts            # 6 planes pospago + 3 recargas (campo tipo)
    llm/                     # LLMProvider, OpenCode Go, Anthropic, zod
json/
  respuestas_guardadas.json  # FAQ estructurada (categoría, paso, cuándo usar)
  shortcuts.json             # JSON crudo de Respond.io (incluye recargas, pendiente)
```

## Convenciones

- **TypeScript estricto.** Comentarios y UI en español (México, "tú" al cliente; UI neutra para el agente).
- Tests con **Vitest** para todo lo que sea lógica pura: detectores, fechas, máquina de estados, prompts, importadores.
- Selectores del DOM **solo** en `src/content/selectores.ts`. Si algo no se encuentra, usar el modo descubrimiento del panel; no inventar selectores.
- Los planes y ofertas se citan **literales**: no reescribir precios, gigas, vigencias ni emojis.
- **Respuestas de precio:** una frase simple ("El Plan X cuesta $… el primer mes, luego $… al mes"), sin pegar el bloque completo ni emojis decorativos.
- Los mensajes de flujo son **plantillas deterministas**: se insertan tal cual, sin pasar por el LLM. La IA se usa para dudas libres, objeciones y reformulaciones.
- Un paso pide **un solo bloque de datos**; no adelantar datos de pasos posteriores.

## Reglas que no se negocian

1. **Nunca auto-enviar.** Insertar en Respond.io y nada más.
2. **NIP y códigos SMS:** nunca se envían al LLM. El NIP se guarda en la ficha (decisión 2026-11-26: sobrevive al cambio de chat y a recargar el panel); los códigos SMS nunca se guardan.
3. **Datos personales** (CURP, correo, DN, dirección): se enmascaran antes del LLM salvo que el ajuste esté activo. Guardado en ficha solo con el ajuste "Guardar datos sensibles" activo.
4. **Captcha de gob.mx:** siempre manual. No intentar resolverlo ni saltearlo.
5. **Claves de API:** solo en `chrome.storage.local`; nunca en código, logs ni commits.
6. **Permisos mínimos** en el manifest: solo los dominios y APIs necesarios.
7. **Contact fields de Respond.io:** la escritura en contact fields está **desactivada por ahora**. El escritor seguro queda en `src/content/campoProducto.ts` para una futura reactivación; si se reactiva, solo puede escribir en Producto (`data-read-only-field-id="82264"` o label exacto "Producto"), rechazar `phone`, `type="tel"` y placeholders "Phone Number", y nunca buscar inputs subiendo por ancestros genéricos.

## Flujo (resumen)

**Un solo flujo** para todos los productos; los pasos no cambian y el mensaje se ajusta según producto, rama y entrega:

- **Orden:** saludar → confirmar plan y producto → pedir número → confirmar línea activa → NIP → datos personales → eSIM → SIM física/CAC (si no es compatible) → facturación y cierre → registro interno (Venta).
- **Línea nueva:** se omiten número, línea activa y NIP.
- **Prepago portabilidad:** sin eSIM; los datos personales incluyen CP y se va directo a CAC.
- **Cierre:** va dentro de **Facturación y cierre**. En pospago se piden los datos y después se manda el cierre; en prepago el mismo paso muestra solo el cierre. Al terminar, `c_registro` queda como **Venta**.
- **Línea no activa:** ofrecer línea nueva.
- **eSIM:** solo se envía a correos **Gmail o iCloud**. Si el correo no es de esos dominios, avisar y pedir otro (mensaje canónico en `flujo.ts`). La captura de `*#06#` debe mostrar el **código EID**; el IMEI solo no confirma compatibilidad — si no aparece, pedir que deslice el cuadro.
- **Promociones exclusivas del canal:** si se gestiona en sucursal u otro medio se pierden; por este canal no hay fianza ($220) ni costo de SIM. Nosotros gestionamos el proceso y asignamos el retiro o eSIM.
- **Mexicanos:** INE original y vigente es el documento estándar; si no tiene, pasaporte original y vigente (también sirve para eSIM). Sin ninguno, ofrecer titular alterno (solo CAC).
- **Extranjeros:** Tarjeta de Residencia Permanente obligatoria; pasaporte obligatorio para eSIM. Solo residencia → CAC. Sin residencia/pasaporte → titular alterno (CAC).
- **Menores de edad:** no vender; ofrecer continuar a nombre de un adulto o tutor (padre, madre o tutor) presente y de acuerdo. Solo CAC.
- **Titular alterno / tutor:** incluir siempre la frase de presencia y consentimiento. Solo CAC.
- **Volver a Movistar:** si era Movistar y se cambió a otra compañía, preguntar hace cuánto; debe esperar 30 días desde el cambio para volver.
- **Etiqueta de producto:** `porta 30 eSIM`, `nueva 13 CAC`, `prepago`, `prepago eSIM`.
- **Detección de plan:** "Pro 30", "Pro 13", "Pro ilimitado" → tarjeta con **Confirmar plan**.
- **Pistas de palabras clave:** "nueva/nuevo" → **Es línea nueva**; "eSIM" → **Es eSIM**; "SIM física/centro de atención/CAC" → **Es CAC**; "recarga/recargas" → **Es prepago**.
- **Fecha de entrega:** +1 día; si hoy es sábado o domingo, +2. "Mañana" solo si es al día siguiente; si no, "el día lunes 30/11/2026".
- **FVC** = fecha de entrega de la SIM.

## Estado actual

- Hitos M0–M6 completos según el README.
- Flujo implementado: `producto` en el estado, un solo flujo con mensajes dinámicos (`mensajesParaEstado`) y pasos omitidos por producto/rama, regla de fecha y botones de copiar mensaje en la tarjeta del paso (copian al portapapeles, no insertan).
- Ofertas: 6 planes pospago + 3 recargas confirmadas, con `tipo` y editor en Planes. La IA recibe solo las del producto.
- Nombre del titular: se extrae del bloque de CURP pegado (`curpBloque.ts`). Los comentarios se leen con `[data-pw="comment-bubble"]` y sus `<br>` se convierten a saltos de línea; queda un respaldo por contenido.
- Dirección de mensajes: se usa `[is-incoming][message-id]` para no confundir la cita de una respuesta con el mensaje real.
- Detección de plan, etiqueta de producto y validación de correo eSIM implementadas.
- Reglas de negocio editables en la pestaña **Reglas** (extranjeros, menores, titular distinto, sin identificación y titular alterno) + avisos automáticos por nacionalidad/edad/documentos del CURP.
- **Instrucción para la IA**: campo libre en “Sugerir respuesta” que se manda al prompt, se enmascara y no se envía al cliente.
- Consulta de CP → CACs: abre la tienda, tipea el CP y presiona Buscar; el listado se parsea estructurado (nombre, dirección, CP) y cada CAC se copia desde el panel.
- FAQ: `json/respuestas_guardadas.json` es la semilla; se copia sola a `chrome.storage.local` al instalar y las FAQ nuevas se suman sin pisar ediciones.
- Pendientes principales: probar la consulta de CP/CACs en la página real, probar comentarios/reglas reales y confirmar las recargas restantes. Ver `docs/pendientes.md`.
