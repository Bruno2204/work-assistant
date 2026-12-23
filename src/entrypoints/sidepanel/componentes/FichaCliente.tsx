import { useState, type FormEvent } from 'react';
import type { ClientProfile, NotaCliente } from '@/lib/chat';
import { datosLineaParaCopiar } from '@/lib/datosLinea';
import {
  NOMBRES_PRODUCTO,
  PRODUCTOS,
  esProducto,
  tituloPaso,
} from '@/lib/flujo';
import type { FollowPendiente } from '@/lib/follows';
import { nombreVisiblePlan } from '@/lib/planes';
import { buscarPlan, etiquetaProducto } from '@/lib/producto';
import type { DatosCapturados, Plan, Producto } from '@/lib/types';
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
  productoTexto: 'Producto',
};

type Props = {
  perfil: ClientProfile;
  nombreChat: string;
  cantidadMensajes: number;
  planes: Plan[];
  /** Follow para copiar cuando pasaron 5 minutos sin respuesta. */
  follow: FollowPendiente | null;
  onActualizar: () => void;
  onAgregarNota: (texto: string) => void;
  onEditarNota: (id: string, texto: string) => void;
  onBorrarNota: (id: string) => void;
  onCambiarPlan: (planElegido: string) => void;
  onCambiarProducto: (producto: Producto | null) => void;
  onCambiarProductoTexto: (texto: string) => void;
  onOlvidar: () => void;
};

export function FichaCliente({
  perfil,
  nombreChat,
  cantidadMensajes,
  planes,
  follow,
  onActualizar,
  onAgregarNota,
  onEditarNota,
  onBorrarNota,
  onCambiarPlan,
  onCambiarProducto,
  onCambiarProductoTexto,
  onOlvidar,
}: Props) {
  const sugerenciaProducto = etiquetaProducto(perfil.state, planes);
  // Las recargas son prepago: en "Plan de interés" basta la opción Prepago.
  const planesPospago = planes.filter((plan) => (plan.tipo ?? 'pospago') === 'pospago');
  const planGuardado = buscarPlan(perfil.state.captured.planElegido, planes);
  const planSeleccionado =
    planGuardado?.tipo && planGuardado.tipo !== 'pospago'
      ? 'Prepago'
      : (perfil.state.captured.planElegido ?? '');
  const [nuevaNota, setNuevaNota] = useState('');
  const [editando, setEditando] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [copiadoProducto, setCopiadoProducto] = useState(false);
  const [copiadoLinea, setCopiadoLinea] = useState(false);
  const [copiadoFollow, setCopiadoFollow] = useState(false);
  const textoDatosLinea = datosLineaParaCopiar(perfil.state);

  async function copiarProducto() {
    const texto = perfil.state.captured.productoTexto;
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoProducto(true);
      window.setTimeout(() => setCopiadoProducto(false), 1500);
    } catch {
      // Se puede copiar a mano desde el input.
    }
  }

  async function copiarDatosLinea() {
    if (!textoDatosLinea) return;
    try {
      await navigator.clipboard.writeText(textoDatosLinea);
      setCopiadoLinea(true);
      window.setTimeout(() => setCopiadoLinea(false), 1500);
    } catch {
      // Sin permiso de portapapeles: el agente puede copiar a mano.
    }
  }

  async function copiarFollow() {
    if (!follow) return;
    try {
      await navigator.clipboard.writeText(follow.texto);
      setCopiadoFollow(true);
      window.setTimeout(() => setCopiadoFollow(false), 1500);
    } catch {
      // Sin permiso de portapapeles: el agente puede copiar a mano.
    }
  }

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

      <div className="acciones-formulario">
        <button
          type="button"
          className="boton boton--chico"
          onClick={() => void copiarDatosLinea()}
          disabled={!textoDatosLinea}
          title="Copia los datos de línea confirmados, uno por línea"
        >
          {copiadoLinea ? 'Copiado' : 'Copiar datos de línea'}
        </button>

        {follow && (
          <button
            type="button"
            className="boton boton--chico boton--follow"
            onClick={() => void copiarFollow()}
            title={`Follow ${follow.numero} de ${follow.maximo}. Se copia al portapapeles: pegalo en Respond.io y envialo.`}
          >
            {copiadoFollow ? 'Follow copiado' : 'Enviar Follow'}
          </button>
        )}
      </div>

      <div className="campo">
        <label htmlFor="plan-ficha">Plan de interés</label>
        <select
          id="plan-ficha"
          value={planSeleccionado}
          onChange={(evento) => onCambiarPlan(evento.target.value)}
        >
          <option value="">Sin definir</option>
          <option value="Prepago">Prepago</option>
          {planesPospago.map((plan) => (
            <option key={plan.id} value={plan.nombre}>
              {nombreVisiblePlan(plan.nombre)}
              {plan.soloLineaNueva ? ' · solo línea nueva' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="campo">
        <label htmlFor="producto-ficha-tipo">Producto</label>
        <select
          id="producto-ficha-tipo"
          value={perfil.state.producto ?? ''}
          onChange={(evento) =>
            onCambiarProducto(
              esProducto(evento.target.value) ? evento.target.value : null,
            )
          }
        >
          <option value="">Sin definir</option>
          {PRODUCTOS.map((producto) => (
            <option key={producto} value={producto}>
              {NOMBRES_PRODUCTO[producto]}
            </option>
          ))}
        </select>
        {perfil.state.producto === 'prepago_porta' &&
          perfil.state.modalidad !== null && (
            <p className="campo__ayuda">
              {perfil.state.modalidad === 'esim'
                ? 'Entrega confirmada: eSIM. En forms: cargar como Portabilidad Prepago y en forma de envío elegir Esim.'
                : 'Entrega confirmada: SIM física en CAC.'}
            </p>
          )}
      </div>

      <div className="campo">
        <label htmlFor="producto-ficha">Producto (campo de Respond.io)</label>
        <input
          id="producto-ficha"
          type="text"
          value={perfil.state.captured.productoTexto ?? ''}
          onChange={(evento) => onCambiarProductoTexto(evento.target.value)}
          placeholder="porta 30 eSIM"
          autoComplete="off"
        />
        <div className="acciones-formulario">
          <button
            type="button"
            className="boton-icono"
            onClick={() => onCambiarProductoTexto(sugerenciaProducto)}
            disabled={!sugerenciaProducto}
          >
            {sugerenciaProducto
              ? `Usar etiqueta: ${sugerenciaProducto}`
              : 'Completá plan, rama y entrega'}
          </button>
          <button
            type="button"
            className="boton-icono"
            onClick={() => void copiarProducto()}
            disabled={!perfil.state.captured.productoTexto}
          >
            {copiadoProducto ? 'Copiado' : 'Copiar producto'}
          </button>
        </div>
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
