# Checkout de datos personales (tienda Movistar)

Referencia del HTML real de:

```text
https://tienda.movistar.com.mx/flujo-ventas/plan-sin-equipo/checkout/
```

Capturado el **07/12/2026**. Es la misma página que la consulta de CP → CACs
(`URL_CAC` en `src/lib/cac.ts`), pero acá interesa el **paso 1: Datos
personales**.

## Para qué la usa la extensión

`src/entrypoints/checkout.content.ts` corre **solo** en esa ruta (y sus
subrutas) y monta un botón flotante **Rellenar datos**. En cualquier otra
página de la tienda el botón no se inyecta.

Al hacer clic:

1. Genera **datos de prueba aleatorios** (`datosCheckoutDePrueba()` en
   `src/lib/checkout.ts`): nombre, apellidos, correo, teléfono, fecha de
   nacimiento de un adulto, sexo y estado.
2. `src/content/checkout.ts` completa los campos visibles, marca el **aviso de
   privacidad** (`#acceptPrivacy`), no toca el de marketing (`#acceptAdsPosPago`)
   y **no** presiona Continuar.

No muestra carteles, avisos ni confirmaciones: un clic rellena y listo. Si no
se puede rellenar, el texto del botón dice **"No se pudo rellenar"** por un
momento y vuelve a **"Rellenar datos"**.

No consulta la ficha del cliente ni pide datos al panel: es un relleno de
prueba para avanzar el checkout rápido. En el formulario **no se ingresa
ninguna CURP**; la página la genera sola.

## De dónde sale cada dato

| Campo del checkout    | Generación                                                          |
| --------------------- | ------------------------------------------------------------------- |
| Nombre(s)             | Uno de una lista fija (`JUAN CARLOS`, `MARIA FERNANDA`, …).         |
| Apellido paterno      | Uno de una lista fija (`GARCIA`, `HERNANDEZ`, …).                   |
| Apellido materno      | Uno de una lista fija (`RAMIREZ`, `TORRES`, …).                     |
| Correo electrónico    | `nombre.apellido<2 dígitos>@gmail.com`.                             |
| Teléfono de contacto  | `55` + 8 dígitos aleatorios (10 dígitos).                           |
| Fecha de nacimiento   | Aleatoria entre 18 y 70 años; se elige en el calendario de la página. |
| Sexo                  | `H` o `M` al azar.                                                  |
| Estado de nacimiento  | Uno de los códigos del `<select>` (sin `NE`), al azar.              |

**Edad:** la fecha siempre da 18 años o más. Si por algún motivo diera menos,
el botón **no rellena nada**. El calendario de la propia página también limita
la fecha a `hoy − 18 años` (`limitDate` en `CheckoutSim.js`).

**CURP:** no se escribe ni se compara. La página la genera sola a partir de
nombre, fecha, sexo y estado (queda en el input oculto `#valid-curp`).

## Selectores

Todos en `SELECTORES_CHECKOUT` (`src/content/selectores.ts`).

| Selector                  | Elemento                                                     |
| ------------------------- | ------------------------------------------------------------ |
| `#userData`               | Contenedor del paso 1 (se oculta al avanzar).                |
| `#nombre`                 | `<input>` Nombre(s).                                         |
| `#apellido-paterno`       | `<input>` Apellido paterno.                                  |
| `#apellido-materno`       | `<input>` Apellido materno.                                  |
| `#correo`                 | `<input type="email">`.                                      |
| `#telefono`               | `<input type="tel">` (10 dígitos, `validarDn`).              |
| `#fecha-nacimiento`       | `<input readonly>`; solo se llena desde el calendario.       |
| `#select-gender`          | Sexo: `0`, `H` (Masculino), `M` (Femenino).                  |
| `#select-state`           | Entidad: `AS`, `BC`, …, `MC`, `NE` (Extranjeros).            |
| `#acceptPrivacy`          | Aviso de privacidad (obligatorio para Continuar).            |
| `#calendar-desktop`       | Calendario de escritorio (también existe en mobile).         |
| `#year-select`            | Año del calendario.                                          |
| `#month-select`           | Mes del calendario (`0` = Enero).                            |
| `#days-container`         | Días que pinta el calendario.                                |
| `.day:not(.inactive)`     | Día seleccionable; los que darían menos de 18 años llevan `inactive`. |

## Comportamiento del checkout que hay que respetar

- **La fecha es `readonly` y usa un calendario propio.** Al cargar la página se
  arma `#calendar-desktop` (`populateMonthYearSelectors()` + `renderCalendar()`),
  con años desde `hoy − 18` hasta 100 años atrás. Al hacer clic en un día se
  asigna el valor con `formatDisplayDate()` → **`dd/Mmm/aaaa`** (ej.
  `12/Feb/1999`), se oculta el calendario y se llama a `generateRFC()`.
  Por eso el botón mueve `#year-select` y `#month-select` y hace clic en el día;
  escribir el input a mano no dispara el RFC.
- **El RFC se genera por servidor.** `generateRFC()` hace `POST
  /flujo-ventas/common/rfc/` cuando hay nombre, apellidos, fecha y correo, y
  llena `#rfc` y `#homoclave` (ocultos). Sin correo no hay RFC y Continuar queda
  deshabilitado.
- **La CURP también la genera la página.** `generaCurp()` corre al cambiar sexo
  o estado cuando ya hay fecha y escribe `#valid-curp`. La extensión no escribe
  ni compara CURP: solo llena los campos visibles.
- **`#tipo_sim` distinto de `SIM Fisica` deshabilita los campos personales.**
  Es el caso del checkout eSIM. El content script lo detecta y no escribe; el
  botón muestra **"No se pudo rellenar"** por un momento.
- **El aviso de privacidad sí se marca; el de marketing no.** El botón activa
  `#acceptPrivacy` (con `click()`, para que la página reciba `input`/`change`)
  si todavía no está marcado, y nunca toca `#acceptAdsPosPago`. **No se presiona
  Continuar.**

## HTML de referencia (fragmentos)

El fixture completo y sanitizado está en
**`docs/fixtures/checkout-datos-personales.html`** y se usa en
`src/content/checkout.test.ts` para verificar que los selectores sigan
existiendo.

### Paso 1: campos personales

```html
<div class="userData step" data-step="1" id="userData">
  <input type="hidden" id="valid-curp" />
  <input type="hidden" id="tipo_sim" value="SIM Fisica" />

  <div class="form-floating full-width full-field-mobile">
    <input type="text" id="nombre" class="form-control validacionInputs" placeholder="Nombre(s)" required />
    <label for="nombre">Nombre(s)</label>
  </div>

  <div class="form-floating half-field-mobile">
    <input type="text" id="apellido-paterno" class="form-control validacionInputs" placeholder="Apellido paterno" required />
    <label for="apellido-paterno">Apellido paterno</label>
  </div>

  <div class="form-floating half-field-mobile">
    <input type="text" id="apellido-materno" class="form-control validacionInputs" placeholder="Apellido materno" required />
    <label for="apellido-materno">Apellido materno</label>
  </div>

  <div class="form-floating full-width">
    <input type="email" id="correo" class="form-control" placeholder="Correo electrónico" required />
    <label for="correo">Correo electrónico</label>
  </div>

  <div class="form-floating full-width">
    <input type="tel" id="telefono" class="form-control" placeholder="Teléfono de contacto" required />
    <label for="telefono">Teléfono de contacto</label>
  </div>

  <div class="form-floating half-field-mobile">
    <input
      type="text"
      id="fecha-nacimiento"
      class="form-control"
      placeholder="Nacimiento"
      readonly
      inputmode="none"
      autocomplete="off"
      tabindex="-1"
    />
    <label for="fecha-nacimiento">Nacimiento</label>
  </div>

  <div class="form-floating half-field-mobile">
    <select id="select-gender" class="form__input select-search" required>
      <option value="0">Sexo</option>
      <option value="H">Masculino</option>
      <option value="M">Femenino</option>
    </select>
  </div>

  <div class="form-floating full-width">
    <select id="select-state" class="form__select select-search form__input" required>
      <option value="0">Selecciona tu estado de nacimiento</option>
      <option value="AS">Aguascalientes</option>
      <option value="BC">Baja California</option>
      <option value="BS">Baja California Sur</option>
      <option value="CC">Campeche</option>
      <option value="CL">Coahuila de Zaragoza</option>
      <option value="CM">Colima</option>
      <option value="CS">Chiapas</option>
      <option value="CH">Chihuahua</option>
      <option value="DF">Ciudad de México</option>
      <option value="DG">Durango</option>
      <option value="GT">Guanajuato</option>
      <option value="GR">Guerrero</option>
      <option value="HG">Hidalgo</option>
      <option value="JC">Jalisco</option>
      <option value="MC">México</option>
      <option value="MN">Michoacán de Ocampo</option>
      <option value="MS">Morelos</option>
      <option value="NT">Nayarit</option>
      <option value="NL">Nuevo León</option>
      <option value="OC">Oaxaca</option>
      <option value="PL">Puebla</option>
      <option value="QT">Querétaro</option>
      <option value="QR">Quintana Roo</option>
      <option value="SP">San Luis Potosí</option>
      <option value="SL">Sinaloa</option>
      <option value="SR">Sonora</option>
      <option value="TC">Tabasco</option>
      <option value="TS">Tamaulipas</option>
      <option value="TL">Tlaxcala</option>
      <option value="VZ">Veracruz de Ignacio de la Llave</option>
      <option value="YN">Yucatán</option>
      <option value="ZS">Zacatecas</option>
      <option value="NE">Extranjeros</option>
    </select>
  </div>

  <label class="checkbox-custom-label">
    <input id="acceptPrivacy" type="checkbox" class="checkbox-custom" />
    Acepto el aviso de privacidad
  </label>
  <label class="checkbox-custom-labell">
    <input id="acceptAdsPosPago" type="checkbox" class="checkbox-custom" />
    Acepto que Movistar utilice mi información con fines de marketing
  </label>
</div>
```

### Calendario de escritorio

```html
<div class="calendar" id="calendar-desktop" style="display: none">
  <div class="calendar-header">
    <button class="nav-btn" id="prev-month">…</button>
    <select id="month-select">
      <option value="0">Enero</option>
      …
      <option value="11">Diciembre</option>
    </select>
    <select id="year-select">
      <option value="1908">1908</option>
      …
      <option value="2008">2008</option>
    </select>
    <button class="nav-btn" id="next-month">…</button>
  </div>
  <div class="days" id="days-container">
    <!-- los pinta renderCalendar(): .day / .day.inactive / .day.today -->
  </div>
</div>
```

### Modal de fecha (mobile)

```html
<div class="modal-date-picker" id="modalDatePicker" style="display: none">
  <div class="picker day-picker" id="dayPicker">…</div>
  <div class="picker month-picker" id="monthPicker">…</div>
  <div class="picker year-picker" id="yearPicker">…</div>
  <button class="confirm-button" id="confirmBtn">Confirmar</button>
</div>
```

El botón de la extensión usa el calendario de escritorio también en mobile: sus
días responden al clic sin importar que el contenedor esté oculto.

## Prueba manual

1. Cargar la extensión (`npm run build` + recargar en Chrome/Brave).
2. Abrir `https://tienda.movistar.com.mx/flujo-ventas/plan-sin-equipo/checkout/`
   en una pestaña.
3. Verificar que el botón **Rellenar datos** aparece abajo a la derecha **solo**
   en esa página.
4. Hacer clic y revisar que se completaron nombre, apellidos, correo, teléfono,
   fecha, sexo y estado; que la fecha se eligió en el calendario; y que se marcó
   **Acepto el aviso de privacidad** (`#acceptPrivacy`) sin marcar el de
   marketing (`#acceptAdsPosPago`). No debe aparecer ningún cartel.
5. Revisar que la página generó el RFC después de unos segundos (`#rfc`) y que
   no muestra errores de validación.
6. Probar en otra página de la tienda (ej. `/telefonos.html`): no debe haber
   botón.
