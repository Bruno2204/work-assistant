# Asistente de ventas Movistar

Extensión de navegador (Manifest V3, Chromium/Brave) que asiste en la venta de planes de línea pospago por chat en Respond.io. El agente siempre revisa y envía; la extensión nunca envía mensajes por su cuenta.

El detalle completo está en `SPEC_asistente_ventas_movistar.md` (el documento fuente).

El flujo operativo real —pasos, ramas, mensajes literales y reglas de entrega— está en **`docs/flujo-venta.md`**. Ese archivo manda cuando difiera del SPEC. Lo que falta decidir o implementar está en **`docs/pendientes.md`**. El mapa del DOM de Respond.io (mensajes, comentarios, compositor y contact fields) está en **`docs/respondio-dom.md`**.

## Requisitos

- Node.js 20 o superior
- Brave (o cualquier Chromium) con el modo desarrollador habilitado

## Instalación

```powershell
npm install
```

> En Windows, si `npm` está bloqueado por la política de PowerShell, usá `npm.cmd`.

## Desarrollo

```powershell
npm run dev      # compila y abre Brave con la extensión recargándose sola
```

## Compilar

```powershell
npm run build    # genera .output/chrome-mv3
npm run zip      # empaqueta la extensión
```

## Cargar la extensión en Brave

1. Ejecutá `npm run build`.
2. Abrí `brave://extensions`.
3. Activá **Modo de desarrollador**.
4. **Cargar descomprimida** → elegí la carpeta `.output/chrome-mv3`.
5. Fijá la extensión en la barra y hacé clic en su ícono: se abre el panel lateral.

## Tests y tipos

```powershell
npm test         # Vitest (una pasada)
npm run compile  # chequeo de tipos con TypeScript
```

## Estructura

```
src/
  entrypoints/
    background.ts          # service worker: enruta mensajes y sigue la pestaña activa
    respondio.content.ts   # content script de Respond.io
    sidepanel/             # panel lateral (React)
      componentes/         # chat, lista/editor/importador de planes
  content/
    selectores.ts          # ÚNICO archivo con selectores del DOM de Respond.io
    leerEstado.ts          # lee chat, mensajes y estado de selectores
    insertar.ts            # escribe en el editor Quill sin enviar
    gobmx.ts               # rellena el CURP, presiona Buscar y lee el resultado en gob.mx
  lib/
    types.ts               # tipos Plan / FaqItem / DatosCapturados
    respondio.ts           # tipos del chat y de la inserción
    protocolo.ts           # mensajes entre content scripts, worker y panel
    normalizar.ts          # helpers puros de normalización (SPEC §7)
    patrones.ts            # regex compartidas de CURP/correo/DN
    curp.ts                # búsqueda y enmascarado de CURP con separadores
    detecciones.ts         # detectores por reglas (SPEC §7)
    gobmx.ts               # datos y resultado de la consulta de CURP
    chat.ts                # ChatState y ClientProfile
    maquinaEstados.ts      # pasos, transiciones, sugerencias y tipificación (SPEC §5)
    perfiles.ts            # IndexedDB: fichas, notas, resumen, retención, export/import
    resumen.ts             # prompt del resumen IA (enmascarado, ≤120 palabras)
    planes.ts              # creación, duplicado, export/import (puro)
    planesSeed.ts          # los 6 planes iniciales del SPEC §8.3
    almacenamiento.ts      # lectura/escritura en chrome.storage.local
    ajustes.ts             # clave(s), proveedor y privacidad
    ajustesBase.ts         # tipos y normalización puros de Ajustes
    prompt.ts              # armado del prompt (SPEC §9)
    enmascarar.ts          # quita NIP/códigos y enmascara datos personales
    flujo.ts               # pasos y tipificaciones del flujo (SPEC §5)
    tipificaciones.ts      # lista exacta del SPEC §6
    llm/                   # interfaz LLMProvider, OpenCode Go, Anthropic y zod
    faqs.ts                # importación, filtrado y formato de FAQ para el prompt
```

## Planes (M1)

- Al abrir el panel por primera vez se cargan los **ocho planes pospago** (incluye el **PRO 10 ANUAL**, exclusivo de línea nueva) y las **tres recargas confirmadas** (dos de portabilidad y una de línea nueva eSIM), con el `textoCliente` **literal**.
- Cada oferta tiene un **tipo** (`pospago`, `prepago_porta`, `prepago_nueva_esim`) que se elige en el editor. La IA solo recibe las ofertas del producto del chat; `prepago_porta` cubre Porta Prepago tanto en eSIM como en SIM física (la misma oferta).
- Crear, editar, duplicar, activar/desactivar y borrar ofertas desde el panel. Los duplicados quedan inactivos.
- Exportar descarga `planes-movistar-AAAA-MM-DD.json`; importar acepta ese archivo o un arreglo de planes, permite **combinar** (sobrescribe por id) o **reemplazar todo**, y avisa qué no pudo mapear.
- Todo persiste en `chrome.storage.local`.

## Chat de Respond.io (M2)

- El panel sigue a la **pestaña activa**: si abrís otro chat (en otra pestaña o en la lista de Respond.io), el panel cambia solo.
- **Funciona con Respond.io en otra ventana**: recuerda la última pestaña de Respond.io que estuvo activa, así podés tener el panel en una ventana y Respond en otra. El botón "Ir a Respond.io" trae esa pestaña al frente.
- Muestra nombre e ID del contacto y los últimos 20 mensajes reales (los eventos de workflow y los comentarios se descartan del hilo).
- La dirección se toma del **mensaje real** (`[is-incoming][message-id]`), no de la cita de una respuesta.
- **Insertar texto de prueba** escribe en el editor Quill del cuadro de respuesta y verifica que el botón Enviar se habilite. Nunca envía.
- Si un selector deja de funcionar, aparece el **modo descubrimiento**: dice qué elemento falta y pide el HTML del contenedor. Los selectores viven solo en `src/content/selectores.ts`.

> Después de instalar o recargar la extensión, recargá también la pestaña de Respond.io: el content script se inyecta al cargar la página.

## Sugerir respuesta con IA (M3)

- **Proveedor por defecto: OpenCode Go** (`https://opencode.ai/inference/go`), cubierto por la suscripción Go. La clave se crea en Console → Account → Personal API keys (`oc_sk_…`) y se pega en Ajustes.
- Modelo por defecto: `deepseek-v4.1-flash` (retención cero, buen seguimiento de instrucciones y el mayor cupo del plan Go). El botón "Ver modelos" carga la lista vigente de tu plan.
- También podés usar Anthropic con clave propia (`claude-sonnet-5-5`) eligiéndolo en el selector de proveedor.
- **Sugerir respuesta** manda al modelo el prompt del SPEC §9: reglas, flujo con mensajes canónicos, ofertas activas del producto (texto literal) y los últimos 15 mensajes. Cada chat envía un `x-opencode-session` estable para que el proveedor reutilice caché.
- **Instrucción para la IA**: campo libre antes del borrador para indicar tono, contexto o qué decir ("respondé informal", "ofrecé el PRO 30", etc.). Se manda al prompt, se enmascara y no se envía al cliente.
- **Streaming**: el borrador aparece mientras el modelo escribe, con cronómetro. En Ajustes se puede activar/desactivar **“Reducir razonamiento”**, que pide `reasoning_effort: low`; si el gateway lo rechaza, se reintenta sin ese campo.
- El panel muestra el borrador en un textarea editable, alternativas, paso y tipificación sugeridos (con botón copiar) y un aviso si el modelo pide revisión humana.
- **Respuestas cortas**: el prompt pide máximo 3 oraciones (~320 caracteres), un solo llamado a la acción y no listar todas las características del plan.
- **Insertar en Respond.io** escribe el borrador sin enviarlo. Nada se envía solo.
- Privacidad: NIP y códigos SMS nunca salen del navegador; CURP, correo y DN se enmascaran salvo que actives el ajuste en Ajustes. Las claves quedan solo en `chrome.storage.local`.
- La salida se valida con zod y se reintenta una vez si el modelo devuelve JSON malformado.

## Detección de datos y Consultar CURP (M4)

- Detectores por reglas (sin IA, con tests): CURP, **nombre del titular**, correo, CP, DN, NIP y código SMS con vigencia.
- El **bloque de CURP** que se pega (`CURP: … / Nombre(s): … / Primer apellido: …`) se parsea y genera el nombre completo (ej. `NANCY PAOLA ARROYO GUERRERO`) para el cierre.
- Los **comentarios** de Respond.io se leen con `[data-pw="comment-bubble"]`, se convierten sus `<br>` a saltos de línea y se procesan con los mismos detectores. Queda un respaldo por contenido (bloques de CURP y plantillas con etiquetas en mayúsculas). Se muestran como detecciones y no se envían al modelo.
- Las detecciones aparecen como tarjetas con **Copiar**, **Confirmar** y, para CURP, **Consultar CURP**; para CP, **Confirmar CP** y **Consultar CP**. La CURP suelta **no se confirma a mano**: hay que consultarla en gob.mx. El NIP se guarda en la ficha (los códigos SMS no) y ninguno se envía al modelo.
- Tras consultar la CURP, el panel carga solos el nombre del titular, la nacionalidad y la fecha de nacimiento, y muestra un botón **Copiar datos del CURP** con el mismo formato de gob.mx (sin el documento probatorio).
- Un CP se toma si el mensaje es solo 5 dígitos; un DN si el mensaje es solo el número (la detección por paso del flujo se activa en M5).
- **Consultar CURP** abre o reutiliza `https://www.gob.mx/curp/`, rellena el campo, presiona "Buscar" (configurable en Ajustes) y lee la tabla "Datos del solicitante". Si hay un resultado anterior, la pestaña se recarga para consultar desde cero. Si aparece un captcha, se detiene y avisa: nunca se intenta resolver.
- **Consultar CP** abre o reutiliza la tienda Movistar, escribe el CP **simulando teclado** (la página bloquea pegar y Delete) y presiona Buscar. Devuelve el texto del listado de CACs; falta parsearlo estructurado.
- Los datos confirmados se guardan en la ficha del cliente (IndexedDB).
- Si gob.mx o la tienda cambian y no se encuentra el campo o el botón, el panel muestra el aviso de descubrimiento.

## Flujo de venta (M5)

- **Máquina de estados** explícita con el flujo unificado de `docs/flujo-venta.md`: **pospago**, **Porta Prepago** y **Nueva Prepago eSIM**. Los pasos son los mismos; cambian los mensajes y se omiten los que no aplican (DN/NIP en línea nueva). Porta Prepago se trata como porta pospago: intenta eSIM primero y, si no acepta o el equipo no es compatible, sigue SIM física en CAC; la entrega se refleja en el campo Producto al confirmarse.
- Por chat se guardan **paso, rama, producto y datos permitidos** en la ficha (IndexedDB).
- El panel muestra el paso actual, la **tipificación del paso** (con botón copiar) y botones con las transiciones posibles, filtradas por producto.
- **Override manual** con los selectores de producto, plan y paso; los pasos que no aplican se marcan como omitidos.
- **Sugerencias automáticas**: con CURP capturada propone validar equipo (o pasar directo al CAC si la modalidad ya está marcada como CAC); con CP en CAC propone compartir CACs; con NIP propone el paso de datos personales que corresponde al producto.
- Caso especial: DN capturado con el paso en “Confirmar plan” → tipificación **Prospecto confirmación de plan**.
- **Detección de plan**: si el chat o un comentario menciona "Pro 30", "Pro 13" o "Pro ilimitado", aparece una tarjeta con **Confirmar plan**.
- **Etiqueta de producto**: se arma automáticamente (`porta 30 eSIM`, `nueva 13 CAC`, `porta prepago`, `porta prepago eSIM`, `porta prepago CAC`, `nueva prepago eSIM`) y se puede editar en la ficha.
- **eSIM solo Gmail/iCloud**: si el correo no es de esos dominios, aparece una alerta con un botón para insertar el mensaje que pide otro correo.
- El prompt de la IA usa el paso real, el producto, los datos capturados (enmascarados) y los **mensajes canónicos** del flujo.

## Mensajes canónicos y fecha de entrega

- Los mensajes del flujo viven en `src/lib/flujo.ts` (texto literal, con variables `{plan}`, `{nombreTitular}` y `{cuandoEntrega}`).
- La tarjeta **Paso del flujo** muestra los mensajes que corresponden al producto y la entrega, con un botón para copiar cada uno al portapapeles. Puede haber dos seguidos (por ejemplo, ofrecer SIM física + pedir CP).
- El párrafo de **baja automática** del mensaje de CAC solo se incluye en portabilidad.
- **Fecha de entrega** (`src/lib/fechaEntrega.ts`): día siguiente; si hoy es sábado o domingo, dos días. El mensaje dice “mañana miércoles 25/11/2026” o “el día lunes 30/11/2026” según corresponda.
- El **FVC** de las plantillas internas es esa misma fecha de entrega.

## Reglas de negocio y elegibilidad

- Pestaña **Reglas**: reglas editables (título, cuándo aplica, tipo, mensaje, notas y activa). Se guardan en `chrome.storage.local`, entran al prompt de la IA y alimentan los avisos del panel.
- **Mexicanos:** con INE original y vigente se continúa; sin INE se pide pasaporte original y vigente, que **también sirve para eSIM**; sin ninguno se ofrece un titular alterno (solo CAC).
- **Extranjeros:** la **Tarjeta de Residencia Permanente** es obligatoria para el proceso; el **pasaporte** es obligatorio para eSIM. Si solo tiene residencia, solo CAC.
- **Menores de edad:** si la fecha de nacimiento indica menos de 18 años, aviso con el mensaje que ofrece continuar a nombre de un adulto o tutor (padre, madre o tutor).
- **Titular distinto / tutor:** si marcás “La línea queda a nombre de otra persona / tutor” en la ficha, aviso con la frase obligatoria de presencia y consentimiento. **Siempre es solo CAC**.
- **Documentos:** la ficha permite marcar INE, pasaporte, residencia, residencia + pasaporte o ninguna. Residencia sin pasaporte y “ninguna” obligan a CAC.
- La nacionalidad y la fecha de nacimiento salen del mismo bloque de CURP que ya se pega en el chat o en un comentario.

## Ficha de cliente (M5b)

- **IndexedDB** (`clients`, clave `contactId`, índice por último contacto). Se crea al abrir un chat y sobrevive entre sesiones.
- Bloque **Ficha del cliente** arriba del chat: paso, datos capturados, resumen IA y notas (agregar, editar, borrar).
- **Resumen IA**: se actualiza solo al insertar un borrador y también a pedido. Usa resumen anterior + últimos 15 mensajes, todo enmascarado; máximo 120 palabras. Nunca guarda NIP ni códigos.
- La ficha (resumen y notas) entra al prompt de sugerencias como `{{FICHA_CLIENTE}}`, enmascarada.
- Pestaña **Clientes**: búsqueda por ID, nombre, nota o plan; exportar/importar fichas en JSON; **Olvidar** cliente.
- **Retención** configurable (30 días por defecto, 0 = nunca) al abrir el panel.
- Ajuste **“Guardar datos sensibles en la ficha”** desactivado por defecto: si está apagado, solo se persisten paso, rama, plan y NIP. Los códigos SMS nunca se guardan.

## FAQ y atajos (M6)

- Pestaña **FAQ**: la base se siembra sola desde `json/respuestas_guardadas.json` al instalar. También permite importar ese archivo (para restaurar o actualizar) o `json/shortcuts.json` (crudo, sin contexto; se saltean planes y plantillas de registro).
- Las FAQ importadas se pueden buscar, editar, activar/desactivar, borrar y marcar como revisadas.
- La IA sólo recibe FAQ **activas, revisadas y de tipo mensaje**. Las que traen `revisar` quedan fuera hasta que las marques; fragmentos y notas internas nunca se envían.
- Toda la base activa entra al prompt como contexto (se cachea junto con los planes), así puede responder cosas como costo del retiro de la SIM, plazos, requisitos o facturación.
- Atajos con el panel enfocado: **Alt+S** sugerir respuesta, **Alt+I** insertar el borrador.

## Datos de línea, eSIM y facturación

- Tarjeta **Datos de línea** con DN a portar, NIP, DN de contacto (opcional) y correo. Los datos se completan al **confirmar las detecciones** y se copian en ese orden. En **línea nueva** se omiten DN y NIP.
- El **NIP queda en la ficha**: sobrevive al cambio de chat, al recargar el panel y al reiniciar el navegador. Nunca se envía al modelo (los códigos SMS tampoco se guardan).
- **Mensajes del flujo**: la tarjeta del paso los copia al portapapeles (eSIM, datos, CAC, facturación y cierre). El agente los pega en Respond.io y los envía; la extensión nunca envía sola.
- Dirección y datos personales solo se persisten si está activo “Guardar datos sensibles”.

## Hitos

| Hito | Estado |
|---|---|
| M0 — Scaffold, panel lateral, tooling y tests | ✅ |
| M1 — Editor de planes + seed + export/import | ✅ |
| M2 — Content script de Respond.io | ✅ |
| M3 — Sugerir respuesta con LLM | ✅ |
| M4 — Detectores + Consultar CURP | ✅ |
| M5 — Máquina de estados del flujo | ✅ |
| M5b — Ficha de cliente (IndexedDB) | ✅ |
| M6 — Importador de FAQ, atajos y pulido | ✅ |

