import type { ChatState } from '@/lib/chat';
import { normalizarNip, normalizarNumero } from '@/lib/datosLinea';
import {
  ETIQUETAS_IDENTIFICACION,
  esIdentificacion,
  type Identificacion,
} from '@/lib/identificacion';
import { soloDigitos } from '@/lib/normalizar';

/** Campos de texto que el agente puede corregir a mano desde el panel. */
export type ClaveDatoManual =
  | 'curp'
  | 'nombreTitular'
  | 'nacionalidad'
  | 'fechaNacimiento'
  | 'correo'
  | 'contactoAdicional'
  | 'dn'
  | 'dnContacto'
  | 'nip'
  | 'cp'
  | 'cac'
  | 'fechaEntrega'
  | 'calle'
  | 'numeroExterior'
  | 'numeroInterior'
  | 'colonia';

type CampoManual = {
  clave: ClaveDatoManual;
  etiqueta: string;
  placeholder?: string;
  tipo?: 'text' | 'email';
  /** Normaliza lo que se escribe antes de guardarlo. */
  normalizar?: (valor: string) => string;
};

type GrupoManual = {
  titulo: string;
  campos: CampoManual[];
};

const GRUPOS: GrupoManual[] = [
  {
    titulo: 'Línea',
    campos: [
      {
        clave: 'dn',
        etiqueta: 'DN a portar',
        placeholder: '5512345678',
        normalizar: normalizarNumero,
      },
      {
        clave: 'dnContacto',
        etiqueta: 'DN de contacto',
        placeholder: '5512345678',
        normalizar: normalizarNumero,
      },
      {
        clave: 'nip',
        etiqueta: 'NIP',
        placeholder: '1234',
        normalizar: normalizarNip,
      },
    ],
  },
  {
    titulo: 'Titular',
    campos: [
      {
        clave: 'curp',
        etiqueta: 'CURP',
        normalizar: (valor) => valor.toUpperCase().replace(/\s+/g, ''),
      },
      { clave: 'nombreTitular', etiqueta: 'Nombre del titular' },
      { clave: 'nacionalidad', etiqueta: 'Nacionalidad' },
      {
        clave: 'fechaNacimiento',
        etiqueta: 'Fecha de nacimiento',
        placeholder: 'dd/mm/aaaa',
      },
      {
        clave: 'correo',
        etiqueta: 'Correo',
        tipo: 'email',
        normalizar: (valor) => valor.trim(),
      },
      { clave: 'contactoAdicional', etiqueta: 'Contacto adicional' },
    ],
  },
  {
    titulo: 'Entrega',
    campos: [
      { clave: 'cac', etiqueta: 'CAC elegido' },
      {
        clave: 'fechaEntrega',
        etiqueta: 'Fecha de entrega (FVC)',
        placeholder: 'lunes 30/11/2026',
      },
    ],
  },
  {
    titulo: 'Facturación',
    campos: [
      { clave: 'calle', etiqueta: 'Calle' },
      { clave: 'numeroExterior', etiqueta: 'Número exterior' },
      { clave: 'numeroInterior', etiqueta: 'Número interior' },
      {
        clave: 'cp',
        etiqueta: 'Código postal (facturación)',
        placeholder: '03100',
        normalizar: (valor) => soloDigitos(valor).slice(0, 5),
      },
      { clave: 'colonia', etiqueta: 'Colonia' },
    ],
  },
];

type Props = {
  estado: ChatState;
  onCambiarDato: (clave: ClaveDatoManual, valor: string) => void;
  onCambiarIdentificacion: (valor: Identificacion | undefined) => void;
  onCambiarBandera: (
    clave: 'lineaActiva' | 'titularDistinto',
    valor: boolean,
  ) => void;
};

/**
 * Corrección manual de los datos capturados. Sirve cuando la detección leyó
 * mal un dato o el agente ya lo tenía por otra vía. No mueve el paso del flujo.
 */
export function DatosManuales({
  estado,
  onCambiarDato,
  onCambiarIdentificacion,
  onCambiarBandera,
}: Props) {
  const capturados = estado.captured;

  return (
    <details className="tarjeta datos-manuales">
      <summary>Datos del cliente (manual)</summary>

      <p className="campo__ayuda">
        Editá lo que haga falta. Se guarda en la ficha al escribir y no mueve el
        paso del flujo.
      </p>

      <div className="datos-manuales__contenido">
        {GRUPOS.map((grupo) => (
          <fieldset className="datos-manuales__grupo" key={grupo.titulo}>
            <legend className="subtitulo">{grupo.titulo}</legend>

            {grupo.campos.map((campo) => (
              <div className="campo" key={campo.clave}>
                <label htmlFor={`manual-${campo.clave}`}>{campo.etiqueta}</label>
                <input
                  id={`manual-${campo.clave}`}
                  type={campo.tipo ?? 'text'}
                  value={capturados[campo.clave] ?? ''}
                  placeholder={campo.placeholder}
                  autoComplete="off"
                  onChange={(evento) => {
                    const valor = evento.target.value;
                    onCambiarDato(
                      campo.clave,
                      campo.normalizar ? campo.normalizar(valor) : valor,
                    );
                  }}
                />
              </div>
            ))}
          </fieldset>
        ))}

        <fieldset className="datos-manuales__grupo">
          <legend className="subtitulo">Documentos</legend>

          <div className="campo">
            <label htmlFor="manual-identificacion">Identificación del titular</label>
            <select
              id="manual-identificacion"
              value={capturados.identificacion ?? ''}
              onChange={(evento) =>
                onCambiarIdentificacion(
                  esIdentificacion(evento.target.value)
                    ? evento.target.value
                    : undefined,
                )
              }
            >
              <option value="">Sin definir</option>
              {Object.entries(ETIQUETAS_IDENTIFICACION).map(([valor, etiqueta]) => (
                <option key={valor} value={valor}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </div>

          <label className="interruptor">
            <input
              type="checkbox"
              checked={capturados.lineaActiva === true}
              onChange={(evento) =>
                onCambiarBandera('lineaActiva', evento.target.checked)
              }
            />
            Línea activa confirmada
          </label>

          <label className="interruptor">
            <input
              type="checkbox"
              checked={capturados.titularDistinto === true}
              onChange={(evento) =>
                onCambiarBandera('titularDistinto', evento.target.checked)
              }
            />
            Titular distinto / tutor
          </label>
        </fieldset>
      </div>
    </details>
  );
}
