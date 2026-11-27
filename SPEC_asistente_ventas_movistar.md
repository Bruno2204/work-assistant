# Asistente de ventas Movistar — Spec para el agente de código

> Documento para pasar a OpenCode (o cualquier agente de código). Guardalo en la raíz del repo como `SPEC.md` y empezá con: *"Leé SPEC.md completo y empezá por el hito M0. No avances al siguiente hito sin que yo lo pruebe."*

---

## 0. Instrucciones para el agente de código

- Construí **por hitos** (sección 11). Al terminar cada uno: explicá cómo probarlo y esperá confirmación.
- **No inventes selectores** del DOM de Respond.io ni de gob.mx. Hacé un "modo descubrimiento" (sección 4.3) y pedime fragmentos de HTML si algo no se encuentra.
- Si algo es ambiguo, **preguntá antes de asumir** (ver sección 12).
- Lenguaje: TypeScript estricto. Comentarios y UI en español (México, trato de "tú" en los mensajes a clientes; UI para mí en español neutro).
- Los detectores (CURP, CP, correo, DN, NIP) deben tener **tests unitarios** (Vitest).
- Nada de enviar mensajes automáticamente. Siempre un humano revisa y presiona enviar.

## 1. Contexto

Soy agente de ventas por chat de Movistar México (vendo planes de línea). Atiendo hasta **6 chats activos a la vez** en **Respond.io** (`app.respond.io`), desde Brave (Chromium). Todo el trabajo ocurre en el mismo navegador, en pestañas distintas.

Necesito una herramienta que me ayude a:

1. Leer lo que escribe el cliente y **proponerme una respuesta** (borrador) usando la información real de los planes y el flujo de venta.
2. **Detectar datos** que manda el cliente (CURP, código postal, correo, DN, NIP) y, en el caso del CURP, **cargarlo en la página de consulta** `https://www.gob.mx/curp/` en otra pestaña.
3. Saber **en qué paso del flujo** está cada chat y qué pedir a continuación, junto con la **tipificación** que corresponde.
4. Mantener una **base de conocimiento editable** (planes, promos, FAQs), porque las promociones cambian seguido.

## 2. Alcance del MVP (demo rápida)

Dentro:
- Extensión MV3 con panel lateral.
- Editor de planes/FAQ.
- Botón "Sugerir respuesta" → borrador insertado en el cuadro de Respond.io (sin enviar).
- Detección de CURP/CP/correo y botón "Consultar CURP" que rellena gob.mx.
- Paso actual del flujo + tipificación sugerida por chat.
- **Ficha de cliente persistente** por ID de contacto de Respond.io (datos capturados, notas, resumen automático, historial mínimo). Ver 4.5.

Fuera por ahora (v2):
- Escribir los datos detectados en los *Contact fields* de Respond.io (CURP, Código postal, etc. — existen en la barra lateral derecha del contacto).
- Aplicar tipificaciones automáticamente.
- Leer el resultado de la consulta de CURP.
- API/webhooks de Respond.io.

## 3. Stack propuesto

- Extensión **Manifest V3** para Chromium/Brave.
- **TypeScript + Vite + React** para el panel lateral. Para el empaquetado usá **WXT** o **@crxjs/vite-plugin** (elegí uno y justificá en una línea).
- `chrome.storage.local` para planes, FAQ, ajustes y estado por chat.
- Proveedor de LLM **abstraído** detrás de una interfaz (`LLMProvider`) para poder cambiar de modelo. Por defecto: API de Anthropic (Claude), clave guardada en `chrome.storage.local` (uso personal).
- Vitest para tests.

## 4. Arquitectura

### 4.1 Piezas

| Pieza | Responsabilidad |
|---|---|
| Content script **Respond.io** (`https://app.respond.io/*`) | Identificar el chat activo (ID del contacto), leer los últimos N mensajes, detectar mensajes entrantes nuevos, insertar texto en el cuadro de respuesta. |
| Content script **gob.mx** (`https://www.gob.mx/curp/*`) | Rellenar el campo CURP y presionar Buscar. |
| **Service worker** | Orquestar mensajes entre piezas, llamar al LLM, abrir/enfocar la pestaña de gob.mx. |
| **Side panel** (React) | UI: chat actual, paso del flujo, datos detectados, borrador, planes, FAQ, ajustes. |

### 4.2 Estado por chat

Clave: ID del contacto de Respond.io. Guardar:

```ts
type ChatState = {
  contactId: string;
  stepId: string;            // paso actual del flujo (sección 5)
  branch: "portabilidad" | "linea_nueva" | null;
  captured: {
    curp?: string; correo?: string; cp?: string;
    dn?: string; contactoAdicional?: string;
    nombreTitular?: string; planElegido?: string;
  };
  lastSuggestionAt?: number;
  tipificacionSugerida?: string;
};
```

### 4.2b Ficha de cliente (persistente)

El `ChatState` de 4.2 pasa a formar parte de una ficha más completa, que **sobrevive** entre sesiones y se identifica por el ID del contacto de Respond.io (visible en el panel de detalles del contacto).

```ts
type ClientProfile = {
  contactId: string;               // ID de Respond.io, clave primaria
  creadoEn: string;                // ISO
  ultimoContactoEn: string;        // ISO
  state: ChatState;                // ver 4.2
  notas: { id: string; texto: string; creadaEn: string }[]; // escritas por mí
  resumen: string;                 // resumen IA, ya enmascarado (4.5)
  resumenActualizadoEn?: string;
  historial: { en: string; stepId: string; tipificacion?: string }[]; // cambios de paso
  etiquetas?: string[];
};
```

### 4.5 Ficha de cliente: comportamiento

- **Almacenamiento:** IndexedDB (usar `idb` o Dexie), una tabla `clients` indexada por `contactId`, con índices por `ultimoContactoEn` y búsqueda de texto simple sobre notas y datos capturados. El estado liviano del chat activo puede seguir en `chrome.storage.local`.
- **Al abrir un chat:** el panel carga la ficha por `contactId`; si no existe, la crea vacía. Mostrar arriba un bloque "Resumen del cliente": paso actual, datos capturados, notas y resumen IA.
- **Notas manuales:** agregar, editar y borrar desde el panel.
- **Resumen automático:**
  - Se actualiza tras cada borrador que **inserto** (no en cada mensaje entrante), con una llamada aparte al LLM, barata y con pocos tokens.
  - Entrada: resumen anterior + últimos mensajes nuevos, **ya enmascarados** (sección 10).
  - Salida: máximo ~120 palabras con: qué busca, plan de interés, objeciones, qué se le ofreció, qué falta.
  - Nunca incluir NIP/códigos ni datos personales en claro.
- **Uso por la IA:** el resumen y las notas entran al prompt de la sección 9 como `{{FICHA_CLIENTE}}`.
- **Búsqueda:** campo de búsqueda en el panel por ID, nombre, nota o plan.
- **Retención y borrado:**
  - Ajuste "Borrar fichas sin actividad en N días" (por defecto 30; 0 = nunca).
  - Botón "Olvidar a este cliente" (borra la ficha completa, con confirmación).
  - Botón "Exportar/Importar fichas" en JSON (respaldo).
- **Ajuste "Guardar datos sensibles en la ficha":** **desactivado por defecto**. Si está desactivado, `captured` no guarda CURP, correo, DN ni dirección en disco (solo resumen, notas, paso y plan). En memoria se conservan mientras el panel esté abierto, para no perderlos al cambiar de chat; al cerrar o recargar el panel se descartan. Lo activo yo en Ajustes, después de verificar la política de la empresa. **El NIP sí se guarda en la ficha** (decisión 2026-11-26), con el ajuste activado o no: sobrevive al cambio de chat y a recargar el panel, para no tener que pedírselo de nuevo al cliente. Los códigos SMS **nunca** se guardan.

### 4.3 Modo descubrimiento de selectores

Los selectores van en un único archivo `selectors.ts` (o configurable desde Ajustes). El agente debe:
1. Intentar encontrar: lista de mensajes, burbujas entrantes/salientes, cuadro de redacción, ID del contacto.
2. Si falla, mostrar en el panel un aviso con qué elemento no encontró y pedirme que pegue el HTML del contenedor.
3. El cuadro de respuesta probablemente es `contenteditable` (editor tipo ProseMirror/Tiptap): insertar con `document.execCommand("insertText")` y/o disparando eventos `input`, y verificar que el editor reconozca el texto (que el botón de enviar se habilite).

### 4.4 Página de CURP (gob.mx)

- Ruta: `https://www.gob.mx/curp/`. Pestaña "Clave Única de Registro de Población", input placeholder "Ingresa tu CURP", botón "Buscar".
- Flujo: el panel pide al service worker "consultar CURP X" → abre o enfoca la pestaña de gob.mx (reusar si ya existe) → el content script escribe el CURP (disparando eventos `input`/`change`) → hace clic en **Buscar**.
- **Si aparece un captcha**, el script se detiene y me avisa: lo resuelvo yo a mano. No intentar saltearlo ni resolverlo automáticamente.
- Opción en Ajustes: "Presionar Buscar automáticamente" (activada por defecto).

## 5. Flujo de venta (máquina de estados)

Origen: diagrama "Flujo Pospago". Son dos diagramas: uno **"sin datos"** (fase 1, portabilidad) que termina enlazando con el otro, **"sin datos personales brindados"** (fase 2). *(Interpretación mía, confirmar en la sección 12.)* Cada paso tiene una **tipificación** (etiqueta que aplico en Respond.io).

> **Actualización 2026-11-24:** el flujo real relevado (incluye prepago portabilidad, prepago línea nueva eSIM, mensajes literales y regla de fecha de entrega) está en **`docs/flujo-venta.md`**. Ese documento manda sobre esta sección cuando haya diferencias.
>
> **Actualización 2026-11-25:** el flujo quedó **unificado**. Los pasos de las ramas separadas que aparecen abajo se reemplazaron por un solo camino (`p_saludo` → `p_confirmo_plan` → `p_dn` → `p_linea_activa` → `p_nip` → `s_datos_personales` → `s_valida_equipo` → `n_cac_entrega` → `c_facturacion` → `c_registro`), con mensajes que cambian según producto y entrega. El cierre vive dentro de `c_facturacion`. Ver `docs/flujo-venta.md` §3.

### 5.1 Fase 1 — Plan y portabilidad

| id | Paso | Qué hace el agente | Tipificación |
|---|---|---|---|
| `p_saludo` | Saludo al cliente | Saludar y entender qué busca. | — |
| `p_confirmo_plan` | Confirmo plan | Presentar/confirmar el plan elegido. | Lead Calificado |
| `p_dn` | Solicito DN a portar | Pedir el número a portar. *Omitir en línea nueva.* | Lead Calificado |
| `p_linea_activa` | Confirmo si la línea está activa | Verificar que la línea esté activa. *Omitir en línea nueva.* | Prospecto – validación línea activa |
| `p_nip` | Solicito NIP | Pedir el NIP de portabilidad. *Omitir en línea nueva.* | Prospecto – NIP |

Caso especial: si el cliente **brindó el DN pero quedó en confirmar el plan** → tipificación **Prospecto confirmación de plan**.

Al terminar la fase 1 se pasa a `s_datos_personales`.

### 5.2 Fase 2 — Datos, equipo y cierre

| id | Paso | Qué hace el agente | Tipificación |
|---|---|---|---|
| `s_saludo` | Saludo al cliente | (Si el cliente llega sin pasar por fase 1.) | — |
| `s_datos_personales` | Solicitar CURP / datos personales y correo | Pedir CURP, correo y demás datos. | Prospecto – datos personales |
| `s_valida_equipo` | Validar equipo compatible | Verificar compatibilidad con eSIM. | Prospecto – Validación eSIM |

**Rama compatible:**

| id | Paso | Tipificación |
|---|---|---|
| `c_esim_mx` | Indicar que debe estar en MX para activar la eSIM | — |
| `c_facturacion` | Solicitar datos de facturación | Prospecto – datos facturación |
| `c_titular_plan` | Indicar a nombre de quién quedará la línea y con qué plan | — |
| `c_registro` | Mensaje de registro + mensaje de "orden en proceso" | **Venta** |

**Rama no compatible:**

| id | Paso | Tipificación |
|---|---|---|
| `n_ofrece_cac` | Ofrecer CAC y solicitar código postal | — |
| `n_cac_acepta` | Si acepta: compartir CACs disponibles e indicar la FVC más próxima | Prospecto – CAC |
| `n_cac_no_acepta` | Si no acepta | Prospecto caído equipo no apto |
| `n_pide_domicilio` | Si no acepta CAC / pide domicilio: validar envío a domicilio | — |
| `n_ofrece_domicilio` | Con cobertura: ofrecer entrega a domicilio | Prospecto domicilio |
| `n_sin_cobertura` | Sin cobertura: indicar que no podemos continuar | Prospecto caído domicilio sin cobertura |

### 5.3 Transiciones

```mermaid
flowchart TD
  P1[Saludo] --> P2[Confirmo plan]
  P2 --> P3[Solicito DN a portar]
  P3 --> P4[Línea activa?]
  P4 --> P5[Solicito NIP]
  P2 -. línea nueva .-> S2
  P5 --> S2[Solicitar CURP / datos y correo]
  S1[Saludo] --> S2
  S2 --> S3[Validar equipo eSIM]
  S3 -->|Compatible| C1[Debe estar en MX para eSIM]
  C1 --> C2[Datos de facturación]
  C2 --> C3[A nombre de quién y qué plan]
  C3 --> C4[Registro + orden en proceso = VENTA]
  S3 -->|No compatible| N1[Ofrecer CAC + pedir CP]
  N1 -->|Acepta| N2[Compartir CACs + FVC más próxima]
  N1 -->|No acepta| X1[Caído: equipo no apto]
  N2 -->|Acepta| C2
  N2 -->|No acepta / pide domicilio| N3[Validar envío a domicilio]
  N3 -->|Con cobertura| N4[Ofrecer a domicilio]
  N4 -->|Acepta| C3
  N3 -->|Sin cobertura| X2[Caído: sin cobertura]
```

Implementar como máquina de estados explícita (por ejemplo con XState o una tabla propia), con:
- El paso actual **sugerido automáticamente** según los datos capturados (ej.: llegó un CURP → `s_datos_personales` cumplido).
- **Override manual** desde el panel (yo puedo mover el paso a mano en cualquier momento).
- Los pasos de fase 1 marcados como omitidos si elijo "línea nueva".

## 6. Tipificaciones (lista exacta)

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

En el MVP: el panel **muestra la tipificación sugerida** con botón "copiar". No se aplica sola.

## 7. Detección de datos (sin IA, con reglas)

Normalizar siempre: mayúsculas y quitar espacios/guiones para CURP.

| Dato | Regla |
|---|---|
| **CURP** | Regex oficial (18 caracteres): `^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]\|1[0-2])(0[1-9]\|[12]\d\|3[01])[HMX](AS\|BC\|BS\|CC\|CL\|CM\|CS\|CH\|DF\|DG\|GT\|GR\|HG\|JC\|MC\|MN\|MS\|NT\|NL\|NE\|OC\|PL\|QT\|QR\|SP\|SL\|SR\|TC\|TS\|TL\|VZ\|YN\|ZS)[B-DF-HJ-NP-TV-Z]{3}[A-Z\d]\d$`. Buscarlo dentro del mensaje (sin `^$`, con límites de palabra). |
| **Código postal** | 5 dígitos. Solo capturar como CP si el paso actual lo está pidiendo (`n_ofrece_cac`) o el mensaje es solo esos 5 dígitos. |
| **Correo** | Regex estándar de email. |
| **DN (número de línea)** | 10 dígitos (permitir espacios/guiones). Solo en pasos de portabilidad. |
| **NIP** | 4 dígitos. Solo en el paso `p_nip`. **Nunca se envía al LLM.** Se guarda en la ficha. |
| **Código de SMS / vigencia** | Mensajes del tipo "6904 con vigencia 28/11/26": tratar como NIP + fecha de vigencia. |

Cada detección aparece en el panel como una "tarjeta" con acciones: *copiar*, *confirmar* (guarda en `captured`) y, para CURP, *Consultar CURP*. Si hay **más de un candidato** del mismo tipo, mostrarlos todos y no elegir por mí.

## 8. Base de conocimiento

### 8.1 Esquema

```ts
type Plan = {
  id: string;            // "pro-11"
  nombre: string;        // "Plan PRO 11"
  precioPrimerMes: string;   // texto tal cual, ej. "$105 primer mes"
  precioDespues: string;     // ej. "$209/mes"
  activo: boolean;
  textoCliente: string;  // mensaje listo para enviar, TAL CUAL (con emojis)
  notasInternas?: string;
  actualizadoEn: string; // ISO
};

type FaqItem = {
  id: string;
  preguntas: string[];   // variantes de la pregunta
  respuesta: string;
  tags?: string[];
};
```

El panel debe permitir **crear, editar, duplicar, desactivar y borrar** planes y FAQs, con "última actualización". Los planes inactivos no se usan en respuestas. Exportar/importar todo como JSON.

**Importante:** `textoCliente` se conserva literal. La IA no reescribe precios ni condiciones: los cita de ahí.

### 8.2 FAQ

Ya tengo un JSON con respuestas a preguntas básicas. Hacé un **importador tolerante** (que acepte distintas formas razonables de JSON y avise qué campos no pudo mapear). Te paso el archivo cuando llegues al hito M6; si necesitás el formato antes, preguntame.

### 8.3 Datos iniciales de planes (seed)

Cargar estos seis planes como datos iniciales. El texto va **exactamente** como está:

```text
### pro-11 — Plan PRO 11
Plan PRO 11

📱 11GB + 11GB X3 meses = 22GB AL MES (luego 11GB al mes)
📲 WhatsApp, Instagram y Facebook ilimitados permanentes.
🌎 Roaming en EE. UU., Canadá y Puerto Rico.
💻 Hotspot incluido.
📞 Llamadas y SMS ilimitados.
💸 $105 primer mes, luego $209/mes.

### pro-13 — PLAN PRO 13 ILIMITADO
📦 PLAN *PRO 13 ILIMITADO*

📲 Bono ilimitado por 1 año! (PUJ 60 GB) Despues de los 12 meses 13 GB.
📞 Llamadas y SMS ILIMITADOS
💻 Hotspot incluido
💰 Solo $120 el primer mes, luego $239/mes

### pro-16 — PLAN PRO 16
🎶 PLAN *PRO 16*

📲 16 GB de internet (+ 16 GB extras x 3 meses)
📱 WhatsApp, Instagram y Facebook ilimitadas.
📞 Llamadas y SMS ILIMITADOS
▶️ YouTube y TikTok ilimitado x 3 meses
💻 Hotspot incluido
💰 Solo $135 el primer mes, luego $269/mes

### pro-20 — PLAN PRO 20
Plan PRO 20 y disfruta de:

✅ Meses 1 y 2: Gigas ILIMITADOS + YouTube Premium gratis.
✅ Meses 3 al 6: 40 GB mensuales (Gigas Dobles).
✅ Mes 7 en adelante: 20 GB mensuales.

Además incluye: WhatsApp, Instagram, Facebook, Spotify y llamadas ilimitadas + YouTube y TikTok ilimitados por 3 meses + Hotspot y Pasaporte Movistar.

💰 Solo $155 al mes
📅 Los primeros 2 meses, luego $309/mes

### pro-30 — PLAN PRO 30
🎶 PLAN *PRO 30*

✅ Meses 1 al 3: Gigas ILIMITADOS + YouTube Premium gratis por 2 meses.
✅ Meses 4 al 12: 60 GB mensuales (Gigas Dobles).
✅ Mes 13 en adelante: 30 GB mensuales.

Además incluye: WhatsApp, Instagram, Facebook, Spotify, YouTube, TikTok y llamadas ilimitadas + Hotspot y Pasaporte Movistar.

💰 Solo $185 al mes
📅 Los primeros 2 meses, luego $369/mes

### pro-ilimitado — PLAN PRO ILIMITADO
🌐 PLAN *PRO ILIMITADO*

♾️ TODO ILIMITADO
📱 Apps, llamadas, mensajes... ¡sin límites!
✈️ Para uso en México, Estados Unidos, Canadá y Puerto Rico.
▶️ Licencia de YouTube Premium x 2 meses
🪪 Pasaporte Movistar
💻 Hotspot incluido
💰 Solo $300 al mes
📅 Los primeros 2 meses, luego $599/mes
```

Resumen de precios para la tabla del panel (verificar contra el texto de arriba, que es la fuente de verdad):

| Plan | Primeros meses | Después |
|---|---|---|
| PRO 11 | $105 (1er mes) | $209/mes |
| PRO 13 ILIMITADO | $120 (1er mes) | $239/mes |
| PRO 16 | $135 (1er mes) | $269/mes |
| PRO 20 | $155/mes (2 meses) | $309/mes |
| PRO 30 | $185/mes (2 meses) | $369/mes |
| PRO ILIMITADO | $300/mes (2 meses) | $599/mes |

> Nota: en PRO 30 el texto dice "YouTube Premium por 2 meses" dentro de un bloque de 3 meses de gigas ilimitados, y los precios promocionales duran 2 meses. Es tal cual lo pasé; no corregir ni "armonizar" sin preguntarme.

## 9. Prompt del LLM en tiempo de ejecución

Plantilla del *system prompt* (las variables `{{...}}` se completan en cada llamada):

```text
Eres un asistente que redacta BORRADORES de respuesta para un agente de ventas por chat de Movistar México (planes de línea pospago). El agente humano revisa y envía; tú nunca hablas directo con el cliente.

REGLAS
1. Responde SOLO con la información de PLANES y FAQ de abajo. Si el cliente pregunta algo que no está ahí (precios, promociones, coberturas, condiciones), NO lo inventes: pon needs_human_review=true y explica qué falta en review_reason.
2. Cuando cites un plan, usa su texto tal cual; no cambies precios, gigas ni duración de promociones.
3. Sigue el flujo: estás en el paso {{PASO_ACTUAL}}. Pide únicamente lo que ese paso requiere; no pidas varios datos que corresponden a pasos posteriores.
4. Tono: amable, claro y breve. Trato de "tú". Mensajes cortos aptos para WhatsApp; emojis con moderación. Un solo llamado a la acción por mensaje.
5. Responde a lo que el cliente preguntó primero y luego avanza el flujo.
6. Si el cliente duda o rechaza, no insistas más de una vez: ofrece resolver su duda o una alternativa.
7. Nunca pidas ni repitas NIP, códigos SMS ni datos sensibles que no correspondan al paso. Los datos personales llegan enmascarados (ej. [CURP], [CORREO]); no intentes adivinarlos.
8. Si el mensaje del cliente es ambiguo, redacta una pregunta aclaratoria corta.

FLUJO (pasos y qué pedir en cada uno)
{{FLUJO}}

PLANES ACTIVOS
{{PLANES}}

FAQ
{{FAQ}}

DATOS YA CAPTURADOS (enmascarados)
{{DATOS_CAPTURADOS}}

FICHA DEL CLIENTE (resumen de contactos anteriores y notas del agente; puede estar vacía)
{{FICHA_CLIENTE}}

CONVERSACIÓN RECIENTE (más antiguo → más reciente)
{{CONVERSACION}}

Devuelve SOLO un JSON válido, sin texto extra:
{
  "reply": "texto del borrador",
  "alternativas": ["variante corta opcional"],
  "paso_sugerido": "id del paso en el que debería quedar el chat tras enviar",
  "tipificacion_sugerida": "una de la lista de tipificaciones o null",
  "needs_human_review": false,
  "review_reason": ""
}
```

Detalles de implementación:
- Validar el JSON de salida (zod) y reintentar una vez si viene malformado.
- Enviar los últimos ~15 mensajes, no toda la conversación.
- Usar *prompt caching* de bloque para la parte estática (reglas + flujo + planes + FAQ) si el proveedor lo soporta.
- Mostrar en el panel el borrador, las alternativas y, si `needs_human_review` es true, un aviso visible con el motivo.

## 10. Seguridad y privacidad

- **Nunca auto-enviar.** Insertar el borrador en el cuadro de Respond.io y nada más.
- **Enmascarar antes de llamar al LLM:** NIP y códigos SMS se **eliminan** siempre. CURP, correo, DN y direcciones se reemplazan por marcadores (`[CURP]`, `[CORREO]`, `[DN]`), y se restauran localmente si hace falta insertarlos. Ajuste "Enviar datos personales al modelo": **desactivado por defecto**.
- La clave de API vive solo en `chrome.storage.local`; nunca en el código ni en logs.
- **No guardar la transcripción completa** de las conversaciones. Lo que persiste es la ficha de cliente (sección 4.5): estado, notas, resumen IA enmascarado e historial de pasos. Datos sensibles (CURP, correo, DN, dirección) solo si el ajuste correspondiente está activado; con el ajuste desactivado se mantienen en memoria mientras el panel esté abierto, para no perderlos al cambiar de chat. El NIP sí se guarda en la ficha; los códigos SMS, nunca.
- Retención configurable y borrado por cliente (sección 4.5). Todo queda **local** en el navegador; nada se sube a ningún servidor propio.
- Permisos mínimos en el manifest: solo `app.respond.io`, `www.gob.mx/curp`, la API del proveedor de LLM, `storage`, `sidePanel`, `tabs`/`scripting` según haga falta.
- Captcha de gob.mx: siempre manual.
- Antes de usar esto con clientes reales, **verificar la política de la empresa** sobre extensiones y servicios de IA externos (lo hago yo).

## 11. Hitos

| Hito | Entregable | Cómo lo pruebo |
|---|---|---|
| **M0** | Scaffold: extensión MV3 cargable en Brave, panel lateral vacío, tooling, tests corriendo. | La cargo desde `chrome://extensions` y se abre el panel. |
| **M1** | Editor de planes + seed de planes (sección 8.3), export/import JSON. | Edito un plan, recargo, persiste. |
| **M2** | Content script Respond.io: detectar chat activo, mostrar últimos mensajes en el panel, modo descubrimiento de selectores, insertar texto de prueba en el cuadro. | Abro 2 chats y el panel cambia; inserto "hola" y se habilita enviar. |
| **M3** | "Sugerir respuesta" con LLM (prompt sección 9), borrador editable, botón "Insertar". Ajustes con clave de API. | Pregunto por el PRO 20 y el borrador cita bien el precio. |
| **M4** | Detectores + tarjetas de datos + enmascarado + "Consultar CURP" (gob.mx). | Pego un CURP de prueba, abre gob.mx, rellena y presiona Buscar. |
| **M5** | Máquina de estados del flujo, paso por chat, override manual, tipificación sugerida. | Recorro el flujo de una venta simulada. |
| **M5b** | Ficha de cliente (4.5): IndexedDB, notas, resumen IA enmascarado, búsqueda, retención y "Olvidar cliente", export/import. | Cierro un chat, lo reabro al día siguiente y veo mi resumen, notas y paso; la IA lo usa en el borrador. |
| **M6** | Importador de FAQ (JSON), atajos de teclado (ej. `Alt+S` sugerir, `Alt+I` insertar), pulido y manejo de errores. | Importo mi JSON y las respuestas lo usan. |

**Criterios de aceptación del MVP:**
- Con 6 chats abiertos, el panel siempre muestra el estado del chat que estoy mirando.
- Ningún mensaje se envía sin que yo lo presione.
- Las respuestas con precios coinciden con el texto de los planes activos.
- Un CURP válido detectado puede consultarse con un clic.
- Un NIP nunca sale del navegador hacia el LLM y permanece en la ficha al cambiar de chat o recargar el panel.
- Al reabrir un chat de un cliente anterior, el panel muestra su ficha en menos de 1 segundo.
- "Olvidar a este cliente" elimina todo rastro de esa ficha.

## 12. Preguntas abiertas (el agente debe plantearlas cuando lleguen a ese punto)

> **Actualización 2026-11-24:** varias de estas preguntas ya se resolvieron (interpretación del flujo, FVC = fecha de entrega de la SIM, ramas prepago y línea no activa). La fuente vigente es **`docs/flujo-venta.md`**; lo que sigue pendiente está en **`docs/pendientes.md`**. Esta sección queda como registro histórico.

1. **Interpretación de los diagramas:** ¿la fase 1 ("sin datos") es la entrada para clientes de portabilidad y desemboca en el flujo de "sin datos personales brindados"? ¿Y "línea nueva" omite DN/línea activa/NIP?
2. **FVC:** el diagrama dice "indicar la FVC más próxima" al compartir los CACs. Significado exacto (no asumir).
3. **Formato del JSON de FAQ** (se entrega en M6).
4. **Proveedor/modelo de LLM** y presupuesto mensual aproximado.
5. **Selectores de Respond.io:** el agente me pedirá HTML de la lista de mensajes, el cuadro de redacción y el ID del contacto.
6. **Fichas de cliente:** ¿activo "Guardar datos sensibles"? ¿Cuántos días de retención? (Depende de lo que permita la empresa.)
7. ¿Quiero guardar en v2 los datos detectados en los *Contact fields* de Respond.io (CURP, Código postal, etc.)?
