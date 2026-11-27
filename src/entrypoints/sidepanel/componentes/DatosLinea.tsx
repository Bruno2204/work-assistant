import { useState } from 'react';
import type { ChatState } from '@/lib/chat';
import { formatearDatosLinea } from '@/lib/datosLinea';
import { mensajesDePaso } from '@/lib/flujo';
import { solicitudPortabilidadPendiente } from '@/lib/maquinaEstados';
import type { ResultadoInsercion } from '@/lib/respondio';

type Props = {
  estado: ChatState;
  onCambiarPaso: (pasoId: string) => void;
  onInsertarMensaje: (texto: string) => Promise<ResultadoInsercion>;
};

const ETIQUETAS_SOLICITUD: Record<'p_dn' | 'p_linea_activa' | 'p_nip', string> = {
  p_dn: 'Solicitar número a portar',
  p_linea_activa: 'Solicitar validación de línea activa',
  p_nip: 'Solicitar NIP',
};

/**
 * Datos de línea confirmados: no se muestran en pantalla, solo se copian.
 * También ofrece el botón del siguiente dato de la fase 1 (DN, línea activa o NIP).
 */
export function DatosLinea({ estado, onCambiarPaso, onInsertarMensaje }: Props) {
  const [copiado, setCopiado] = useState(false);
  const [avisoCopia, setAvisoCopia] = useState<string | null>(null);
  const [insertando, setInsertando] = useState(false);
  const [avisoInsercion, setAvisoInsercion] = useState<ResultadoInsercion | null>(null);

  const lineaNueva =
    estado.branch === 'linea_nueva' || estado.producto === 'prepago_nueva_esim';
  const solicitud = solicitudPortabilidadPendiente(estado);
  const mensajeSolicitud = solicitud ? mensajesDePaso(solicitud)[0] : undefined;

  const texto = formatearDatosLinea({
    dn: lineaNueva ? undefined : estado.captured.dn,
    nip: lineaNueva ? undefined : estado.captured.nip,
    dnContacto: estado.captured.dnContacto,
    correo: estado.captured.correo,
  });

  async function copiar() {
    if (!texto) {
      setAvisoCopia('No hay datos de línea confirmados para copiar.');
      return;
    }

    try {
      await navigator.clipboard.writeText(texto);
      setAvisoCopia(null);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1500);
    } catch {
      setAvisoCopia('No se pudo copiar. Copiá a mano.');
    }
  }

  async function solicitar() {
    if (!solicitud || !mensajeSolicitud) return;

    setInsertando(true);
    setAvisoInsercion(null);

    // El mensaje y el paso van juntos: si faltaba validar la línea activa,
    // el panel deja de mostrar datos personales.
    onCambiarPaso(solicitud);

    try {
      setAvisoInsercion(await onInsertarMensaje(mensajeSolicitud));
    } finally {
      setInsertando(false);
    }
  }

  return (
    <section className="tarjeta">
      <h2>Datos de línea</h2>

      {lineaNueva && (
        <p className="aviso aviso--info">Línea nueva: no se piden DN a portar ni NIP.</p>
      )}

      <p className="campo__ayuda">
        Se copian los datos confirmados, uno por línea. No se muestran en el panel.
      </p>

      <div className="acciones-formulario">
        {solicitud && mensajeSolicitud && (
          <button
            type="button"
            className="boton boton--chico"
            onClick={() => void solicitar()}
            disabled={insertando}
            title={mensajeSolicitud}
          >
            {insertando ? 'Insertando…' : ETIQUETAS_SOLICITUD[solicitud]}
          </button>
        )}

        <button
          type="button"
          className="boton boton--chico"
          onClick={() => void copiar()}
          disabled={!texto}
        >
          {copiado ? 'Copiado' : 'Copiar datos de línea'}
        </button>
      </div>

      {avisoInsercion && (
        <p className={`aviso ${avisoInsercion.ok ? 'aviso--ok' : 'aviso--error'}`}>
          {avisoInsercion.ok
            ? 'Mensaje insertado en el cuadro de Respond.io. No se envió.'
            : avisoInsercion.motivo}
        </p>
      )}

      {avisoCopia && <p className="aviso aviso--error">{avisoCopia}</p>}
    </section>
  );
}
