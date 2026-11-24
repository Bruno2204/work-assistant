import type { ChatState, Rama } from '@/lib/chat';
import { GRUPOS_FLUJO, tituloPaso } from '@/lib/flujo';
import {
  esPasoOmitido,
  transicionesDe,
  type Transicion,
} from '@/lib/maquinaEstados';
import type { Tipificacion } from '@/lib/tipificaciones';

type Props = {
  estado: ChatState;
  sugerencia: string | null;
  tipificacion: Tipificacion | null;
  copiado: string | null;
  onCambiarPaso: (pasoId: string) => void;
  onCambiarRama: (rama: Rama | null) => void;
  onAplicarTransicion: (transicion: Transicion) => void;
  onUsarSugerencia: () => void;
  onCopiar: (texto: string) => void;
};

export function PasoFlujo({
  estado,
  sugerencia,
  tipificacion,
  copiado,
  onCambiarPaso,
  onCambiarRama,
  onAplicarTransicion,
  onUsarSugerencia,
  onCopiar,
}: Props) {
  const transiciones = transicionesDe(estado.stepId);

  return (
    <section className="tarjeta">
      <div className="card-cabecera">
        <h2>Paso del flujo</h2>
        {tipificacion && (
          <button
            type="button"
            className="boton-icono"
            onClick={() => onCopiar(tipificacion)}
          >
            {copiado === tipificacion ? 'Copiado' : 'Copiar tipificación'}
          </button>
        )}
      </div>

      <p className="chat-nombre">{tituloPaso(estado.stepId)}</p>
      <p className="plan__meta">
        Tipificación: <strong>{tipificacion ?? '—'}</strong>
      </p>

      <div className="campo">
        <label htmlFor="rama-flujo">Rama</label>
        <select
          id="rama-flujo"
          value={estado.branch ?? ''}
          onChange={(evento) => {
            const valor = evento.target.value;
            onCambiarRama(
              valor === 'portabilidad' || valor === 'linea_nueva' ? valor : null,
            );
          }}
        >
          <option value="">Sin definir</option>
          <option value="portabilidad">Portabilidad</option>
          <option value="linea_nueva">Línea nueva</option>
        </select>
      </div>

      <div className="campo">
        <label htmlFor="paso-flujo">Paso actual</label>
        <select
          id="paso-flujo"
          value={estado.stepId}
          onChange={(evento) => onCambiarPaso(evento.target.value)}
        >
          {GRUPOS_FLUJO.map((grupo) => (
            <optgroup key={grupo.titulo} label={grupo.titulo}>
              {grupo.pasos.map((paso) => (
                <option key={paso.id} value={paso.id}>
                  {paso.titulo}
                  {esPasoOmitido(paso.id, estado.branch) ? ' · omitido' : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <p className="campo__ayuda">
          Podés mover el paso a mano en cualquier momento (override manual).
        </p>
      </div>

      {estado.branch === 'linea_nueva' && (
        <p className="aviso aviso--info">
          Línea nueva: se omiten DN, validación de línea activa y NIP.
        </p>
      )}

      {transiciones.length > 0 && (
        <div className="transiciones">
          {transiciones.map((transicion) => (
            <button
              key={transicion.id}
              type="button"
              className="boton boton--chico"
              onClick={() => onAplicarTransicion(transicion)}
            >
              {transicion.etiqueta}
            </button>
          ))}
        </div>
      )}

      {sugerencia && (
        <div className="aviso aviso--ok sugerencia-paso">
          <span>
            Sugerencia por los datos capturados: <strong>{tituloPaso(sugerencia)}</strong>
          </span>
          <button type="button" className="boton boton--chico" onClick={onUsarSugerencia}>
            Usar
          </button>
        </div>
      )}
    </section>
  );
}
