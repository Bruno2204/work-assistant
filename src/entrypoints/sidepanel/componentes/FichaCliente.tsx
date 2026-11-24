import { useState, type FormEvent } from 'react';
import type { ClientProfile, NotaCliente } from '@/lib/chat';
import { tituloPaso } from '@/lib/flujo';
import type { DatosCapturados, Plan } from '@/lib/types';
import { formatearFecha } from '../formato';

const ETIQUETAS_CAPTURADO: Partial<Record<keyof DatosCapturados, string>> = {
  curp: 'CURP',
  correo: 'Correo',
  cp: 'CP',
  dn: 'DN',
  dnContacto: 'DN contacto',
  nip: 'NIP',
  contactoAdicional: 'Contacto adicional',
  nombreTitular: 'Titular',
  planElegido: 'Plan',
};

type Props = {
  perfil: ClientProfile;
  nombreChat: string;
  cantidadMensajes: number;
  esPestanaActiva: boolean;
  resumiendo: boolean;
  errorResumen: string | null;
  planes: Plan[];
  onEnfocar: () => void;
  onActualizar: () => void;
  onAgregarNota: (texto: string) => void;
  onEditarNota: (id: string, texto: string) => void;
  onBorrarNota: (id: string) => void;
  onCambiarPlan: (planElegido: string) => void;
  onActualizarResumen: () => void;
  onOlvidar: () => void;
};

export function FichaCliente({
  perfil,
  nombreChat,
  cantidadMensajes,
  esPestanaActiva,
  resumiendo,
  errorResumen,
  planes,
  onEnfocar,
  onActualizar,
  onAgregarNota,
  onEditarNota,
  onBorrarNota,
  onCambiarPlan,
  onActualizarResumen,
  onOlvidar,
}: Props) {
  const [nuevaNota, setNuevaNota] = useState('');
  const [editando, setEditando] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState('');

  function agregar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!nuevaNota.trim()) return;
    onAgregarNota(nuevaNota);
    setNuevaNota('');
  }

  function comenzarEdicion(nota: NotaCliente) {
    setEditando(nota.id);
    setTextoEdicion(nota.texto);
  }

  function guardarEdicion() {
    if (!editando || !textoEdicion.trim()) return;
    onEditarNota(editando, textoEdicion);
    setEditando(null);
    setTextoEdicion('');
  }

  return (
    <section className="tarjeta">
      <div className="chat-cabecera">
        <div>
          <p className="chat-nombre">
            {nombreChat || perfil.nombreContacto || 'Chat sin identificar'}
          </p>
          <p className="plan__meta">
            ID {perfil.contactId} · {cantidadMensajes} mensajes ·{' '}
            {tituloPaso(perfil.state.stepId)}
          </p>
        </div>
        <div className="chat-acciones">
          {!esPestanaActiva && (
            <button type="button" className="boton-icono" onClick={onEnfocar}>
              Ir a Respond.io
            </button>
          )}
          <button type="button" className="boton-icono" onClick={onActualizar}>
            Actualizar
          </button>
          <button
            type="button"
            className="boton-icono boton-icono--peligro"
            onClick={onOlvidar}
          >
            Olvidar
          </button>
        </div>
      </div>

      {(() => {
        const capturados = Object.entries(perfil.state.captured).filter(
          ([, valor]) => Boolean(valor),
        );

        if (capturados.length === 0) return null;

        return (
          <p className="campo__ayuda">
            <strong>Datos:</strong>{' '}
            {capturados
              .map(([clave, valor]) => {
                const etiqueta = ETIQUETAS_CAPTURADO[clave as keyof DatosCapturados];
                return etiqueta ? `${etiqueta}: ${String(valor)}` : null;
              })
              .filter((linea): linea is string => linea !== null)
              .join(' · ')}
          </p>
        );
      })()}

      <div className="campo">
        <label htmlFor="plan-ficha">Plan de interés</label>
        <select
          id="plan-ficha"
          value={perfil.state.captured.planElegido ?? ''}
          onChange={(evento) => onCambiarPlan(evento.target.value)}
        >
          <option value="">Sin definir</option>
          {planes.map((plan) => (
            <option key={plan.id} value={plan.nombre}>
              {plan.nombre}
            </option>
          ))}
        </select>
      </div>

      <div className="ficha-resumen">
        <div className="ficha-resumen__cabecera">
          <strong>Resumen</strong>
          <button
            type="button"
            className="boton-icono"
            onClick={onActualizarResumen}
            disabled={resumiendo}
          >
            {resumiendo ? 'Actualizando…' : 'Actualizar resumen'}
          </button>
        </div>
        {perfil.resumen ? (
          <p className="ficha-resumen__texto">{perfil.resumen}</p>
        ) : (
          <p className="vacio">
            Se genera automáticamente cuando insertás un borrador. También podés pedirlo con
            “Actualizar resumen”.
          </p>
        )}
        {perfil.resumenActualizadoEn && (
          <p className="campo__ayuda">
            Actualizado {formatearFecha(perfil.resumenActualizadoEn)}
          </p>
        )}
        {errorResumen && (
          <p className="aviso aviso--error" role="alert">
            {errorResumen}
          </p>
        )}
      </div>

      <details className="ficha-notas">
        <summary>Notas ({perfil.notas.length})</summary>
        <div className="ficha-notas__contenido">
        {perfil.notas.length === 0 ? (
          <p className="vacio">Sin notas todavía.</p>
        ) : (
          <ul className="ficha-notas__lista">
            {perfil.notas.map((nota) => (
              <li key={nota.id} className="ficha-nota">
                {editando === nota.id ? (
                  <>
                    <textarea
                      rows={3}
                      value={textoEdicion}
                      onChange={(evento) => setTextoEdicion(evento.target.value)}
                    />
                    <div className="ficha-nota__acciones">
                      <button
                        type="button"
                        className="boton-icono"
                        onClick={guardarEdicion}
                        disabled={!textoEdicion.trim()}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        className="boton-icono"
                        onClick={() => {
                          setEditando(null);
                          setTextoEdicion('');
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p>{nota.texto}</p>
                    <div className="ficha-nota__acciones">
                      <span className="plan__meta">{formatearFecha(nota.creadaEn)}</span>
                      <button
                        type="button"
                        className="boton-icono"
                        onClick={() => comenzarEdicion(nota)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="boton-icono boton-icono--peligro"
                        onClick={() => onBorrarNota(nota.id)}
                      >
                        Borrar
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <form className="ficha-nota-nueva" onSubmit={agregar}>
          <textarea
            rows={2}
            value={nuevaNota}
            onChange={(evento) => setNuevaNota(evento.target.value)}
            placeholder="Agregar una nota (solo la ves vos)."
          />
          <div className="acciones-formulario">
            <button
              type="submit"
              className="boton boton--chico"
              disabled={!nuevaNota.trim()}
            >
              Agregar nota
            </button>
          </div>
        </form>
        </div>
      </details>
    </section>
  );
}
