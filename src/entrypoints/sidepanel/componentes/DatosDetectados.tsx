import { ETIQUETAS_DATO, type Deteccion, type TipoDato } from '@/lib/detecciones';
import type { ResultadoCurp } from '@/lib/gobmx';
import type { DatosCapturados } from '@/lib/types';

export type ClaveCapturada = keyof Pick<
  DatosCapturados,
  'curp' | 'correo' | 'cp' | 'dn' | 'dnContacto' | 'nip'
>;

/** Qué detecciones se pueden confirmar en `captured` (códigos SMS no). */
export const CLAVE_POR_TIPO: Partial<Record<TipoDato, ClaveCapturada>> = {
  curp: 'curp',
  correo: 'correo',
  cp: 'cp',
  dn: 'dn',
  nip: 'nip',
};

const ETIQUETAS_CAPTURADO: Record<ClaveCapturada, string> = {
  curp: 'CURP',
  correo: 'Correo',
  cp: 'Código postal',
  dn: 'Número a portar',
  dnContacto: 'DN de contacto',
  nip: 'NIP',
};

type Props = {
  detecciones: Deteccion[];
  capturados: DatosCapturados;
  consultandoCurp: string | null;
  recargandoCurp: boolean;
  resultadoCurp: { curp: string; resultado: ResultadoCurp } | null;
  avisoRecarga: { ok: boolean; texto: string } | null;
  copiado: string | null;
  onConfirmar: (deteccion: Deteccion, clave?: ClaveCapturada) => void;
  onCopiar: (texto: string) => void;
  onConsultarCurp: (curp: string) => void;
  onRecargarCurp: () => void;
};

export function DatosDetectados({
  detecciones,
  capturados,
  consultandoCurp,
  recargandoCurp,
  resultadoCurp,
  avisoRecarga,
  copiado,
  onConfirmar,
  onCopiar,
  onConsultarCurp,
  onRecargarCurp,
}: Props) {
  const capturadosLista = (Object.keys(capturados) as ClaveCapturada[]).filter(
    (clave) => capturados[clave],
  );

  return (
    <div className="detecciones">
      {detecciones.length === 0 ? (
        <p className="vacio">Sin datos detectados en los mensajes recientes.</p>
      ) : (
        detecciones.map((deteccion) => {
          const clave = CLAVE_POR_TIPO[deteccion.tipo];
          const confirmado = Boolean(
            (deteccion.tipo === 'dn' &&
              (capturados.dn === deteccion.valor ||
                capturados.dnContacto === deteccion.valor)) ||
              (clave && capturados[clave] === deteccion.valor),
          );
          const seGuarda = Boolean(clave);

          return (
            <article className="deteccion" key={`${deteccion.tipo}:${deteccion.valor}`}>
              <div className="deteccion__cabecera">
                <span className="deteccion__tipo">{ETIQUETAS_DATO[deteccion.tipo]}</span>
                {deteccion.contextual && (
                  <span className="insignia insignia--inactivo">Contextual</span>
                )}
                {confirmado && <span className="insignia insignia--activo">Capturado</span>}
              </div>

              <p className="deteccion__valor">
                {deteccion.valor}
                {deteccion.vigencia && ` · vigencia ${deteccion.vigencia}`}
              </p>

              <div className="deteccion__acciones">
                <button
                  type="button"
                  className="boton-icono"
                  onClick={() => onCopiar(deteccion.valor)}
                >
                  {copiado === deteccion.valor ? 'Copiado' : 'Copiar'}
                </button>

                {deteccion.tipo === 'dn' ? (
                  <>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onConfirmar(deteccion, 'dn')}
                      disabled={capturados.dn === deteccion.valor}
                    >
                      DN a portar
                    </button>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onConfirmar(deteccion, 'dnContacto')}
                      disabled={capturados.dnContacto === deteccion.valor}
                    >
                      DN contacto
                    </button>
                  </>
                ) : (
                  seGuarda && (
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onConfirmar(deteccion)}
                      disabled={confirmado}
                    >
                      {confirmado ? 'Confirmado' : 'Confirmar'}
                    </button>
                  )
                )}

                {deteccion.tipo === 'curp' && (
                  <>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onConsultarCurp(deteccion.valor)}
                      disabled={consultandoCurp === deteccion.valor}
                    >
                      {consultandoCurp === deteccion.valor ? 'Abriendo…' : 'Consultar CURP'}
                    </button>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={onRecargarCurp}
                      disabled={recargandoCurp}
                    >
                      {recargandoCurp ? 'Recargando…' : 'Recargar gob.mx'}
                    </button>
                  </>
                )}
              </div>

              {!seGuarda && (
                <p className="campo__ayuda">No se guarda ni se envía al modelo.</p>
              )}
            </article>
          );
        })
      )}

      {resultadoCurp && (
        <div
          className={`aviso ${
            resultadoCurp.resultado.ok && resultadoCurp.resultado.captcha
              ? 'aviso--error'
              : resultadoCurp.resultado.ok
                ? 'aviso--ok'
                : 'aviso--error'
          }`}
          role="alert"
        >
          {resultadoCurp.resultado.ok
            ? resultadoCurp.resultado.captcha
              ? 'Se rellenó el CURP, pero apareció un captcha. Resolvelo a mano en la pestaña: no se intentó saltar.'
              : resultadoCurp.resultado.buscarPresionado
                ? 'CURP cargado y "Buscar" presionado. Revisá el resultado en la pestaña de gob.mx.'
                : 'CURP cargado. Presioná "Buscar" en la pestaña de gob.mx.'
            : resultadoCurp.resultado.motivo}
        </div>
      )}

      {avisoRecarga && (
        <p className={`aviso ${avisoRecarga.ok ? 'aviso--ok' : 'aviso--error'}`} role="alert">
          {avisoRecarga.texto}
        </p>
      )}

      {capturadosLista.length > 0 && (
        <div className="capturados">
          <strong>Datos capturados</strong>
          <ul>
            {capturadosLista.map((clave) => (
              <li key={clave}>
                {ETIQUETAS_CAPTURADO[clave]}: {capturados[clave]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
