# Respond.io — mapa del DOM

> Relevado el **24/11/2026** desde el HTML real del panel. No hace falta volver a pegar el HTML completo: acá están los selectores y fragmentos mínimos que usa la extensión.
>
> **Privacidad:** los ejemplos están sanitizados. **No guardar en el repo HTML con datos reales** (CURP, nombres, teléfonos, correos). Si necesitás el HTML completo para depurar, guardalo fuera del repo y compartí solo el fragmento del contenedor.

## 1. Hilo y mensajes

| Elemento | Selector |
|---|---|
| Scroll del hilo | `[data-pw="messages-thread-scroll"]` |
| Fila del hilo | `.message--item` |
| Mensaje entrante | `[data-pw="incoming-message"]`, burbuja `[is-incoming="true"]` |
| Mensaje saliente | `[data-pw="outgoing-message"]` |
| Texto del mensaje | `[class~="dls:whitespace-pre-wrap"]` |
| Adjunto sin texto | `img, video, audio` → se marca `(adjunto)` |

Los eventos de workflow/lifecycle también son `.message--item`, pero **no tienen burbuja `[is-incoming]`**; por eso se descartan.

> **Ojo con las respuestas citadas:** la cita también tiene `is-incoming`, pero **no tiene `message-id`**. Por eso el selector del mensaje real es `[is-incoming][message-id]`; si se usa solo `[is-incoming]`, se toma la cita y se invierte la dirección (cliente/agente).

```html
<div class="message--item" data-pw="incoming-message">
  <div is-incoming="true" message-id="123" contact-id="456">
    <div class="dls:whitespace-pre-wrap">Hola</div>
  </div>
</div>
```

## 1b. Lista de conversaciones (hora del último mensaje)

| Elemento | Selector |
|---|---|
| Ítem seleccionado | `a.conversation-list--item[selected="true"], a.conversation-list--item[aria-current="page"]` |
| Contenedor interno | `[data-pw="link-convo-item"]` |
| ID del contacto | `data-id` en el `<a>` |
| Hora del último mensaje | texto corto `HH:MM AM/PM` dentro del ítem |

**Ojo:** `data-pw="link-convo-item"` está en el `<div>` interno, no en el `<a>`. El `<a>` es el que lleva `selected="true"`, `aria-current="page"` y `data-id`.

```html
<a class="conversation-list--item" selected="true" aria-current="page" data-id="123456">
  <div data-pw="link-convo-item" data-id="123456">
    ...
    <span data-ui-component="text" class="dls:txt-caption dls:min-w-max">10:56 AM</span>
    <p data-ui-component="text">…</p>
  </div>
</a>
```

La extensión usa esa hora para el **último mensaje del chat seleccionado** y de ahí mide los 5 minutos del follow. El `preview` también puede ser una hora, pero la hora real aparece antes en el ítem.

## 2. Comentarios internos (clave)

| Elemento | Selector |
|---|---|
| Burbuja de comentario | `[data-pw="comment-bubble"]` |
| Texto del comentario | `[data-pw="comment-bubble"] [class*="max-w-sm"]` |
| Editor de comentario | `[data-pw="comment-composer"] .ql-editor[contenteditable="true"]` |
| Abrir editor de comentario | `[data-pendo="messages-open-comment-composer"]` |
| Enviar comentario | `[data-pendo="messages-comment-composer-send"]` |

Detalles importantes:

- El comentario está dentro de un `.message--item` con `data-pw="outgoing-message"`, pero **no tiene `[is-incoming]`**. Por eso `leerMensajes` lo ignora y se lee aparte con `leerComentarios(hilo)`.
- El texto usa **`<br>`**, no `\n`. Hay que convertir `<br>` a salto de línea antes de parsear el bloque de CURP.
- Los **correos largos se recortan en el texto visible** del enlace (`yesenia.ramos292302@gma…`), pero el `<a>` conserva `href="mailto:…"` y `title="mailto:…"` con la dirección completa. `leerComentarios`/`leerMensajes` reemplazan el enlace por el correo del `mailto:` antes de leer el texto; sin eso los detectores no ven el correo y el agente tendría que copiarlo a mano.
- Los comentarios son **internos**: solo los ve el equipo. **Nunca** insertar un mensaje para el cliente en el editor de comentarios.

```html
<div class="message--item" data-pw="outgoing-message">
  <div data-pw="comment-bubble">
    <span>
      <div class="dls:max-w-sm dls:p-4">
        <div>CURP: GODE561231HDFRRT09<br>Nombre(s): JUAN<br>Primer apellido: PEREZ<br>Segundo apellido: GARCIA</div>
      </div>
    </span>
  </div>
</div>
```

Comentario con correo recortado (caso real):

```html
<div class="dls:max-w-sm dls:p-4 dls:line-clamp-10">
  <div>
    <a href="mailto:yesenia.ramos292302@gmail.com" title="mailto:yesenia.ramos292302@gmail.com">yesenia.ramos292302@gma…</a><br> 8993048468
  </div>
</div>
```

## 3. Compositor de mensajes

| Elemento | Selector |
|---|---|
| Editor de respuesta | `[data-cw="div-message-composer"] .ql-editor[contenteditable="true"]` |
| Botón Enviar | `[data-pendo="messages-message-composer-send"]` |
| Aviso de ventana de WhatsApp cerrada | `[data-pw="composer-callout"][data-pw-type="expired_whatsapp"]` |

El editor es Quill. Se escribe con `insertarTextoEnCompositor`; el botón Enviar solo se usa para verificar que el editor aceptó el texto. **Nunca se presiona.**

## 4. Ficha de contacto (barra derecha)

| Elemento | Selector |
|---|---|
| Drawer de contacto | `[data-pw="div-contact-drawer"]` |
| Nombre | `[data-pw="lbl-contact-name"]` |
| ID | atributos `[contact-id]` y texto `ID: …` del drawer |
| Etapa del ciclo de vida | `[data-pw="btn-lifecycle-stage"]` |
| Campo del contacto | `[data-read-only-field-id]` |
| Label del campo | `span.dls:txt-caption` |
| Valor del campo | `span.dls:txt-body` |

Campos vistos en el workspace (los IDs pueden variar; es más estable buscar por el texto del label):

| Campo | `data-read-only-field-id` |
|---|---|
| CURP | `85171` |
| DN a Portar | `85172` |
| Elección de Plan Prepago | `89781` |
| Lista negra | `112450` |
| Calle | `76117` |
| Número exterior | `76942` |
| Número interior | `78814` |
| Colonia | `76119` |
| Código postal | `76120` |
| Municipio | `76121` |
| Estado | `76122` |
| Referencias | `76123` |
| Nombre | `82262` |
| Producto | `82264` |
| Folio alfanumérico | `163432` |
| CNS | `161202` |
| Voz IA | `166008` |

> El drawer también trae un campo **Producto** (`porta pro 13 esim`, etc.). En el futuro puede usarse para inferir el producto y la modalidad sin preguntarlos.

## 5. Notas técnicas

- Respond.io es una SPA Vue 3 + Vuetify + Tailwind. Las clases con `dls:` incluyen dos puntos; si se usan en CSS hay que escaparlas. Preferir atributos (`data-pw`, `data-pendo`, `data-read-only-field-id`) o `[class*="…"]`.
- El panel ya observa cambios con `MutationObserver`; los comentarios nuevos disparan la actualización.
- Los selectores viven **solo** en `src/content/selectores.ts`. Este documento es la referencia para actualizarlos.
- El fixture sanitizado está en [`docs/fixtures/respondio-comentarios.html`](fixtures/respondio-comentarios.html).

## 6. Cómo actualizar esto

1. Abrí el elemento en DevTools.
2. Copiá el `outerHTML` del **contenedor más chico** que lo contenga.
3. Sanitizá datos personales (nombres, CURP, teléfono, correo) por placeholders.
4. Actualizá este documento + `src/content/selectores.ts` + el test de `leerEstado`.
5. No guardes el HTML completo de la página en el repo.
