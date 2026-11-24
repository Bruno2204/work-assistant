# Asistente de ventas Movistar

Extensión de navegador (Manifest V3, Chromium/Brave) que asiste en la venta de planes de línea pospago por chat en Respond.io. El agente siempre revisa y envía; la extensión nunca envía mensajes por su cuenta.

El detalle completo está en `SPEC_asistente_ventas_movistar.md` (el documento fuente).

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
    gobmx.ts               # rellena el CURP y presiona Buscar en gob.mx
  lib/
    types.ts               # tipos Plan / FaqItem / DatosCapturados
    respondio.ts           # tipos del chat y de la inserción
    protocolo.ts           # mensajes entre content scripts, worker y panel
    normalizar.ts          # helpers puros de normalización (SPEC §7)
    patrones.ts            # regex compartidas de CURP/correo/DN
    curp.ts                # búsqueda y enmascarado de CURP con separadores
    detecciones.ts         # detectores por reglas (SPEC §7)
    gobmx.ts               # resultado de la consulta de CURP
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

- Al abrir el panel por primera vez se cargan los seis planes del SPEC §8.3, con el `textoCliente` **literal**.
- Crear, editar, duplicar, activar/desactivar y borrar planes desde el panel. Los duplicados quedan inactivos.
- Exportar descarga `planes-movistar-AAAA-MM-DD.json`; importar acepta ese archivo o un arreglo de planes, permite **combinar** (sobrescribe por id) o **reemplazar todo**, y avisa qué no pudo mapear.
- Todo persiste en `chrome.storage.local`.

## Chat de Respond.io (M2)

- El panel sigue a la **pestaña activa**: si abrís otro chat (en otra pestaña o en la lista de Respond.io), el panel cambia solo.
- **Funciona con Respond.io en otra ventana**: recuerda la última pestaña de Respond.io que estuvo activa, así podés tener el panel en una ventana y Respond en otra. El botón "Ir a Respond.io" trae esa pestaña al frente.
- Muestra nombre e ID del contacto y los últimos 20 mensajes reales (los eventos de workflow se descartan).
- **Insertar texto de prueba** escribe en el editor Quill del cuadro de respuesta y verifica que el botón Enviar se habilite. Nunca envía.
- Si un selector deja de funcionar, aparece el **modo descubrimiento**: dice qué elemento falta y pide el HTML del contenedor. Los selectores viven solo en `src/content/selectores.ts`.

> Después de instalar o recargar la extensión, recargá también la pestaña de Respond.io: el content script se inyecta al cargar la página.

## Sugerir respuesta con IA (M3)

- **Proveedor por defecto: OpenCode Go** (`https://opencode.ai/inference/go`), cubierto por la suscripción Go. La clave se crea en Console → Account → Personal API keys (`oc_sk_…`) y se pega en Ajustes.
- Modelo por defecto: `deepseek-v4.1-flash` (retención cero, buen seguimiento de instrucciones y el mayor cupo del plan Go). El botón "Ver modelos" carga la lista vigente de tu plan.
- También podés usar Anthropic con clave propia (`claude-sonnet-5-5`) eligiéndolo en el selector de proveedor.
- **Sugerir respuesta** manda al modelo el prompt del SPEC §9: reglas, flujo, planes activos (texto literal) y los últimos 15 mensajes. Cada chat envía un `x-opencode-session` estable para que el proveedor reutilice caché.
- **Streaming**: el borrador aparece mientras el modelo escribe, con cronómetro. En Ajustes se puede activar/desactivar **“Reducir razonamiento”**, que pide `reasoning_effort: low`; si el gateway lo rechaza, se reintenta sin ese campo.
- El panel muestra el borrador en un textarea editable, alternativas, paso y tipificación sugeridos (con botón copiar) y un aviso si el modelo pide revisión humana.
- **Respuestas cortas**: el prompt pide máximo 3 oraciones (~320 caracteres), un solo llamado a la acción y no listar todas las características del plan.
- **Insertar en Respond.io** escribe el borrador sin enviarlo. Nada se envía solo.
- Privacidad: NIP y códigos SMS nunca salen del navegador; CURP, correo y DN se enmascaran salvo que actives el ajuste en Ajustes. Las claves quedan solo en `chrome.storage.local`.
- La salida se valida con zod y se reintenta una vez si el modelo devuelve JSON malformado.

## Detección de datos y Consultar CURP (M4)

- Detectores por reglas (sin IA, con tests): CURP, correo, CP, DN, NIP y código SMS con vigencia.
- Las detecciones aparecen como tarjetas con **Copiar**, **Confirmar** y, para CURP, **Consultar CURP**. El NIP y los códigos nunca se guardan ni se envían al modelo.
- Un CP se toma si el mensaje es solo 5 dígitos; un DN si el mensaje es solo el número (la detección por paso del flujo se activa en M5).
- **Consultar CURP** abre o reutiliza `https://www.gob.mx/curp/`, rellena el campo y presiona "Buscar" (configurable en Ajustes). Si aparece un captcha, se detiene y avisa: nunca se intenta resolver.
- Los datos confirmados se guardan en la ficha del cliente (IndexedDB).
- Si gob.mx cambia y no se encuentra el campo o el botón, el panel muestra el aviso de descubrimiento.

## Flujo de venta (M5)

- Máquina de estados explícita con las transiciones del SPEC §5, incluida la rama **portabilidad / línea nueva**.
- Por chat se guardan **paso, rama y datos permitidos** en la ficha (IndexedDB).
- El panel muestra el paso actual, la **tipificación del paso** (con botón copiar) y botones con las transiciones posibles.
- **Override manual** con el selector de paso; si elegís línea nueva se omiten DN, línea activa y NIP.
- **Sugerencias automáticas**: con una CURP capturada en `s_datos_personales` propone `s_valida_equipo`; con un NIP detectado en `p_nip` propone `s_datos_personales`.
- Caso especial: DN capturado con el paso en “Confirmo plan” → tipificación **Prospecto confirmación de plan**.
- El prompt de la IA ahora usa el paso real y los datos capturados (enmascarados), y los detectores reciben el paso (DN/NIP contextuales).

## Ficha de cliente (M5b)

- **IndexedDB** (`clients`, clave `contactId`, índice por último contacto). Se crea al abrir un chat y sobrevive entre sesiones.
- Bloque **Ficha del cliente** arriba del chat: paso, datos capturados, resumen IA y notas (agregar, editar, borrar).
- **Resumen IA**: se actualiza solo al insertar un borrador y también a pedido. Usa resumen anterior + últimos 15 mensajes, todo enmascarado; máximo 120 palabras. Nunca guarda NIP ni códigos.
- La ficha (resumen y notas) entra al prompt de sugerencias como `{{FICHA_CLIENTE}}`, enmascarada.
- Pestaña **Clientes**: búsqueda por ID, nombre, nota o plan; exportar/importar fichas en JSON; **Olvidar** cliente.
- **Retención** configurable (30 días por defecto, 0 = nunca) al abrir el panel.
- Ajuste **“Guardar datos sensibles en la ficha”** desactivado por defecto: si está apagado, solo se persisten paso, rama y plan. NIP y códigos nunca se guardan.

## FAQ y atajos (M6)

- Pestaña **FAQ**: importa `json/respuestas_guardadas.json` (recomendado: trae categoría, paso y “cuándo usar”) o `json/shortcuts.json` (crudo, sin contexto; se saltean planes y plantillas de registro).
- Las FAQ importadas se pueden buscar, editar, activar/desactivar, borrar y marcar como revisadas.
- La IA sólo recibe FAQ **activas, revisadas y de tipo mensaje**. Las que traen `revisar` quedan fuera hasta que las marques; fragmentos y notas internas nunca se envían.
- Toda la base activa entra al prompt como contexto (se cachea junto con los planes), así puede responder cosas como costo del retiro de la SIM, plazos, requisitos o facturación.
- Atajos con el panel enfocado: **Alt+S** sugerir respuesta, **Alt+I** insertar el borrador.

## Datos de línea, eSIM y facturación

- Tarjeta **Datos de línea** con DN a portar, NIP, DN de contacto (opcional) y correo. Los datos se completan al **confirmar las detecciones** y se copian en ese orden. En **línea nueva** se omiten DN y NIP.
- El **NIP queda solo en memoria**: no se guarda en disco ni se envía al modelo. Se pierde al recargar el panel.
- **Mensajes del flujo**: **Insertar mensaje eSIM** (se habilita al confirmar la CURP) e **Insertar solicitud de facturación**. Ambos se insertan en Respond.io sin enviar.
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

