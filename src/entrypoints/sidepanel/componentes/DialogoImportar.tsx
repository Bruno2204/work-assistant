import type { ResultadoImportacion } from '@/lib/planes';

type Props = {
  nombreArchivo: string;
  resultado: ResultadoImportacion;
  onCombinar: () => void;
  onReemplazar: () => void;
  onCancelar: () => void;
};

const MAXIMO_ADVERTENCIAS = 5;
const MAXIMO_ERRORES = 8;

export function DialogoImportar({
  nombreArchivo,
  resultado,
  onCombinar,
  onReemplazar,
  onCancelar,
}: Props) {
  const total = resultado.planes.length;
  const hayErrores = resultado.errores.length > 0;

  return (
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-importar">
      <div className="modal">
        <h2 id="titulo-importar">Importar planes</h2>
        <p className="modal__archivo">{nombreArchivo}</p>

        <p className="resumen">
          {total} {total === 1 ? 'plan válido' : 'planes válidos'}
          {hayErrores && ` · ${resultado.errores.length} con error`}
        </p>

        {resultado.advertencias.length > 0 && (
          <div>
            <h3 className="modal__subtitulo">Avisos</h3>
            <ul className="lista-mensajes">
              {resultado.advertencias.slice(0, MAXIMO_ADVERTENCIAS).map((aviso) => (
                <li key={aviso}>{aviso}</li>
              ))}
              {resultado.advertencias.length > MAXIMO_ADVERTENCIAS && (
                <li>y {resultado.advertencias.length - MAXIMO_ADVERTENCIAS} avisos más…</li>
              )}
            </ul>
          </div>
        )}

        {hayErrores && (
          <div>
            <h3 className="modal__subtitulo">Errores</h3>
            <ul className="lista-mensajes lista-mensajes--error">
              {resultado.errores.slice(0, MAXIMO_ERRORES).map((error) => (
                <li key={error}>{error}</li>
              ))}
              {resultado.errores.length > MAXIMO_ERRORES && (
                <li>y {resultado.errores.length - MAXIMO_ERRORES} errores más…</li>
              )}
            </ul>
          </div>
        )}

        <p className="campo__ayuda">
          <strong>Combinar</strong> sobrescribe los planes con el mismo id y agrega los nuevos.{' '}
          <strong>Reemplazar</strong> borra todos los planes actuales.
        </p>

        <div className="modal__acciones">
          <button type="button" className="boton" onClick={onCancelar}>
            Cancelar
          </button>
          <button
            type="button"
            className="boton boton--peligro"
            onClick={onReemplazar}
            disabled={total === 0 || hayErrores}
          >
            Reemplazar todo
          </button>
          <button
            type="button"
            className="boton boton--primario"
            onClick={onCombinar}
            disabled={total === 0}
          >
            Combinar
          </button>
        </div>
      </div>
    </div>
  );
}
