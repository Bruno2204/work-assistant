import { useState } from 'react';
import {
  MENSAJE_DIRECCION_FACTURACION,
  MENSAJE_ESIM,
  formatearDatosLinea,
} from '@/lib/datosLinea';
import type { DatosCapturados } from '@/lib/types';
import type { ResultadoInsercion } from '@/lib/respondio';

type Props = {
  capturados: DatosCapturados;
  lineaNueva: boolean;
  onInsertarMensaje: (texto: string) => Promise<ResultadoInsercion>;
};

/**
 * Resumen de los datos de línea confirmados desde las tarjetas de detección.
 * No se editan acá: se confirman arriba y este bloque solo muestra/copia.
 */
export function DatosLinea({ capturados, lineaNueva, onInsertarMensaje }: Props) {
  const [copiado, setCopiado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [insertando, setInsertando] = useState<'esim' | 'facturacion' | null>(null);
  const [resultado, setResultado] = useState<ResultadoInsercion | null>(null);

  const datosParaCopiar = {
    dn: lineaNueva ? undefined : capturados.dn,
    nip: lineaNueva ? undefined : capturados.nip,
    dnContacto: capturados.dnContacto,
    correo: capturados.correo,
  };

  const texto = formatearDatosLinea(datosParaCopiar);

  async function copiar() {
    if (!texto) {
      setAviso('No hay datos de línea confirmados para copiar.');
      return;
    }

    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1500);
    } catch {
      setAviso('No se pudo copiar. Copiá a mano.');
    }
  }

  async function insertar(textoMensaje: string, tipo: 'esim' | 'facturacion') {
    setInsertando(tipo);
    setResultado(null);
    try {
      setResultado(await onInsertarMensaje(textoMensaje));
    } finally {
      setInsertando(null);
    }
  }

  return (
    <section className="tarjeta">
      <h2>Datos de línea</h2>

      {lineaNueva && (
        <p className="aviso aviso--info">Línea nueva: no se piden DN a portar ni NIP.</p>
      )}

      {texto ? (
        <pre className="datos-linea-texto">{texto}</pre>
      ) : (
        <p className="vacio">Sin datos de línea confirmados todavía.</p>
      )}

      <div className="acciones-formulario">
        <button
          type="button"
          className="boton boton--chico"
          onClick={() => void copiar()}
          disabled={!texto}
        >
          {copiado ? 'Copiado' : 'Copiar datos de línea'}
        </button>
      </div>

      {aviso && <p className="aviso aviso--ok">{aviso}</p>}

      <div className="bloque-separado">
        <p className="subtitulo">Mensajes del flujo</p>

        <div className="acciones-formulario">
          <button
            type="button"
            className="boton boton--chico"
            onClick={() => void insertar(MENSAJE_ESIM, 'esim')}
            disabled={!capturados.curp || insertando !== null}
            title={capturados.curp ? 'Insertar sin enviar' : 'Primero confirmá la CURP'}
          >
            {insertando === 'esim' ? 'Insertando…' : 'Insertar mensaje eSIM'}
          </button>

          <button
            type="button"
            className="boton boton--chico"
            onClick={() => void insertar(MENSAJE_DIRECCION_FACTURACION, 'facturacion')}
            disabled={insertando !== null}
          >
            {insertando === 'facturacion'
              ? 'Insertando…'
              : 'Insertar solicitud de facturación'}
          </button>
        </div>

        <p className="campo__ayuda">
          Se insertan en Respond.io sin enviar. El mensaje eSIM se habilita al confirmar la CURP.
        </p>

        {resultado && (
          <p className={`aviso ${resultado.ok ? 'aviso--ok' : 'aviso--error'}`}>
            {resultado.ok
              ? 'Mensaje insertado en el cuadro de Respond.io. No se envió.'
              : resultado.motivo}
          </p>
        )}
      </div>
    </section>
  );
}
