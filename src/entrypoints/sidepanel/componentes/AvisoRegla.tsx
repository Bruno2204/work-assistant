import { useState } from 'react';
import type { ResultadoInsercion } from '@/lib/respondio';

type Props = {
  titulo: string;
  detalle: string;
  mensaje: string;
  onInsertarMensaje: (texto: string) => Promise<ResultadoInsercion>;
};

/** Aviso de una regla de negocio con el mensaje canónico listo para insertar. */
export function AvisoRegla({
  titulo,
  detalle,
  mensaje,
  onInsertarMensaje,
}: Props) {
  const [insertando, setInsertando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoInsercion | null>(null);

  async function insertar() {
    setInsertando(true);
    setResultado(null);
    try {
      setResultado(await onInsertarMensaje(mensaje));
    } finally {
      setInsertando(false);
    }
  }

  return (
    <section className="tarjeta">
      <h2>{titulo}</h2>
      <p className="aviso aviso--error">{detalle}</p>
      <p className="campo__ayuda">Mensaje canónico:</p>
      <pre className="datos-linea-texto">{mensaje}</pre>
      <div className="acciones-formulario">
        <button
          type="button"
          className="boton boton--chico"
          onClick={() => void insertar()}
          disabled={insertando}
        >
          {insertando ? 'Insertando…' : 'Insertar mensaje'}
        </button>
      </div>
      {resultado && (
        <p className={`aviso ${resultado.ok ? 'aviso--ok' : 'aviso--error'}`}>
          {resultado.ok
            ? 'Mensaje insertado en Respond.io. No se envió.'
            : resultado.motivo}
        </p>
      )}
    </section>
  );
}
