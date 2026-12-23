import { useState } from 'react';
import type { ChatState } from '@/lib/chat';
import type { ResultadoInsercion } from '@/lib/respondio';
import { siguienteDiaEntrega } from '@/lib/fechaEntrega';
import {
  GRUPOS_FLUJO,
  mensajesParaEstado,
  nombrePlanParaCierre,
  pasoPorId,
  tituloPaso,
  type VariablesMensaje,
} from '@/lib/flujo';
import { buscarPlan } from '@/lib/producto';
import type { Plan } from '@/lib/types';
import {
  esPasoOmitido,
  transicionesDe,
  type Transicion,
} from '@/lib/maquinaEstados';
import type { Tipificacion } from '@/lib/tipificaciones';

type Props = {
  estado: ChatState;
  planes: Plan[];
  sugerencia: string | null;
  tipificacion: Tipificacion | null;
  /** CACs que devolvió la consulta de CP; null = todavía no hay consulta. */
  cantidadCacs: number | null;
  copiado: string | null;
  onCambiarPaso: (pasoId: string) => void;
  onAplicarTransicion: (transicion: Transicion) => void;
  onUsarSugerencia: () => void;
  onCopiar: (texto: string) => void;
  onInsertarMensaje: (texto: string) => Promise<ResultadoInsercion>;
};

export function PasoFlujo({
  estado,
  planes,
  sugerencia,
  tipificacion,
  cantidadCacs,
  copiado,
  onCambiarPaso,
  onAplicarTransicion,
  onUsarSugerencia,
  onCopiar,
  onInsertarMensaje,
}: Props) {
  const [insertando, setInsertando] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoInsercion | null>(null);

  async function insertarMensaje(texto: string) {
    setInsertando(texto);
    setResultado(null);
    try {
      setResultado(await onInsertarMensaje(texto));
    } finally {
      setInsertando(null);
    }
  }

  const transiciones = transicionesDe(estado.stepId, estado.producto);
  const plan = buscarPlan(estado.captured.planElegido, planes);
  const paso = pasoPorId(estado.stepId);

  const variables: VariablesMensaje = {
    plan: plan ? nombrePlanParaCierre(plan.nombre) : undefined,
    nombreTitular: estado.captured.nombreTitular,
    cuandoEntrega: siguienteDiaEntrega().cuandoEntrega,
    bajaAutomatica: estado.branch === 'portabilidad',
  };

  // Un solo flujo: el mensaje cambia según producto, rama y entrega.
  const mensajes =
    estado.stepId === 'p_confirmo_plan' && plan
      ? [{ texto: plan.textoCliente, etiqueta: 'Oferta del plan' }]
      : mensajesParaEstado({ ...estado, cantidadCacs }, variables);

  const pasoActualVisible = GRUPOS_FLUJO.some((grupo) =>
    grupo.pasos.some((item) => item.id === estado.stepId && !item.interno),
  );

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

      <div className="campo">
        <label htmlFor="paso-flujo">Paso actual</label>
        <select
          id="paso-flujo"
          value={estado.stepId}
          onChange={(evento) => onCambiarPaso(evento.target.value)}
        >
          {!pasoActualVisible && paso && (
            <option value={paso.id}>{paso.titulo}</option>
          )}

          {GRUPOS_FLUJO.map((grupo) => (
            <optgroup key={grupo.titulo} label={grupo.titulo}>
              {grupo.pasos
                .filter((item) => !item.interno)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.titulo}
                    {esPasoOmitido(item.id, estado.branch, estado.producto)
                      ? ' · omitido'
                      : ''}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="bloque-separado">
        <p className="subtitulo">Mensajes del paso</p>

        {mensajes.length === 0 ? (
          <p className="campo__ayuda">
            Este paso no tiene mensaje canónico. Redactá según la conversación.
          </p>
        ) : (
          <>
            <div className="acciones-mensajes">
              {mensajes.map((mensaje, indice) => (
                <button
                  key={`${estado.stepId}-${indice}`}
                  type="button"
                  className="boton boton--chico"
                  onClick={() => void insertarMensaje(mensaje.texto)}
                  disabled={insertando !== null}
                  title={mensaje.texto}
                >
                  {insertando === mensaje.texto ? 'Insertando…' : mensaje.etiqueta}
                </button>
              ))}
            </div>

            <p className="campo__ayuda">
              Se inserta en el cuadro de Respond.io sin enviarlo. Revisalo y envialo vos.
              Si hay más de un mensaje, insertalos en orden.
            </p>

            {resultado &&
              (resultado.ok ? (
                <p className="aviso aviso--ok">
                  Mensaje insertado en Respond.io. No se envió.
                </p>
              ) : (
                <p className="aviso aviso--error">{resultado.motivo}</p>
              ))}
          </>
        )}
      </div>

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
