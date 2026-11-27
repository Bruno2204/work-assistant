import type { ResultadoCp } from '@/lib/cac';
import { textoCac } from '@/lib/cac';
import type { Modalidad, Producto, Rama } from '@/lib/chat';
import { ETIQUETAS_DATO, type Deteccion } from '@/lib/detecciones';
import {
  claveDe,
  deteccionesVisibles,
  type ClaveCapturada,
} from '@/lib/deteccionesVisibles';
import type { DatosCapturados } from '@/lib/types';

type Props = {
  detecciones: Deteccion[];
  capturados: DatosCapturados;
  producto: Producto | null;
  rama: Rama | null;
  modalidad: Modalidad | null;
  consultandoCurp: string | null;
  recargandoCurp: boolean;
  consultandoCp: string | null;
  resultadoCp: { cp: string; resultado: ResultadoCp } | null;
  copiado: string | null;
  onConfirmar: (deteccion: Deteccion, clave?: ClaveCapturada) => void;
  onCopiar: (texto: string) => void;
  onConsultarCurp: (curp: string) => void;
  onRecargarCurp: () => void;
  onConsultarCp: (cp: string) => void;
};

/** Valor capturado que corresponde a la detección (el DN puede ser de contacto). */
function valorCapturado(
  deteccion: Deteccion,
  capturados: DatosCapturados,
): string | undefined {
  if (deteccion.tipo === 'dn') {
    return capturados.dn ?? capturados.dnContacto;
  }

  const clave = claveDe(deteccion);
  return clave ? capturados[clave] : undefined;
}

export function DatosDetectados({
  detecciones,
  capturados,
  producto,
  rama,
  modalidad,
  consultandoCurp,
  recargandoCurp,
  consultandoCp,
  resultadoCp,
  copiado,
  onConfirmar,
  onCopiar,
  onConsultarCurp,
  onRecargarCurp,
  onConsultarCp,
}: Props) {
  const visibles = deteccionesVisibles(
    detecciones,
    capturados,
    producto,
    rama,
    modalidad,
  );

  return (
    <div className="detecciones">
      {visibles.length === 0 ? (
        <p className="vacio">No hay datos nuevos por confirmar.</p>
      ) : (
        visibles.map((deteccion) => {
          const clave = claveDe(deteccion);
          const actual = valorCapturado(deteccion, capturados);
          const esDn = deteccion.tipo === 'dn';
          const esReemplazo = !esDn && Boolean(actual && actual !== deteccion.valor);
          const seGuarda = Boolean(clave);

          if (esReemplazo) {
            return (
              <article
                className="deteccion deteccion--reemplazo"
                key={`${deteccion.tipo}:${deteccion.valor}`}
              >
                <div className="deteccion__cabecera">
                  <span className="deteccion__tipo">{ETIQUETAS_DATO[deteccion.tipo]}</span>
                  <span className="insignia insignia--inactivo">Ya tengo este dato</span>
                </div>

                <p className="deteccion__valor">Actual: {actual}</p>
                <p className="deteccion__valor">Nuevo: {deteccion.valor}</p>

                {deteccion.bloqueCurp && (
                  <ul className="campo__ayuda">
                    <li>Nombre: {deteccion.bloqueCurp.nombreCompleto}</li>
                    {deteccion.bloqueCurp.fechaNacimiento && (
                      <li>Fecha de nacimiento: {deteccion.bloqueCurp.fechaNacimiento}</li>
                    )}
                    {deteccion.bloqueCurp.nacionalidad && (
                      <li>Nacionalidad: {deteccion.bloqueCurp.nacionalidad}</li>
                    )}
                  </ul>
                )}

                <div className="deteccion__acciones">
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onConfirmar(deteccion)}
                  >
                    Reemplazar
                  </button>
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onCopiar(deteccion.valor)}
                  >
                    {copiado === deteccion.valor ? 'Copiado' : 'Copiar nuevo'}
                  </button>
                </div>
              </article>
            );
          }

          return (
            <article
              className="deteccion"
              key={`${deteccion.tipo}:${deteccion.valor}`}
            >
              <div className="deteccion__cabecera">
                <span className="deteccion__tipo">{ETIQUETAS_DATO[deteccion.tipo]}</span>
                {deteccion.contextual && (
                  <span className="insignia insignia--inactivo">Contextual</span>
                )}
              </div>

              <p className="deteccion__valor">
                {deteccion.valor}
                {deteccion.vigencia && ` · vigencia ${deteccion.vigencia}`}
              </p>

              {deteccion.tipo === 'nip' && (
                <p className="campo__ayuda">¿Confirmás que este es el NIP?</p>
              )}

              {deteccion.tipo === 'codigo' && (
                <p className="campo__ayuda">¿Usar este código como NIP?</p>
              )}

              {esDn && actual && actual !== deteccion.valor && (
                <p className="campo__ayuda">
                  Ya tengo {capturados.dn ? 'DN a portar' : 'DN de contacto'}: {actual}.
                  Elegí si querés reemplazarlo.
                </p>
              )}

              <div className="deteccion__acciones">
                <button
                  type="button"
                  className="boton-icono"
                  onClick={() => onCopiar(deteccion.valor)}
                >
                  {copiado === deteccion.valor ? 'Copiado' : 'Copiar'}
                </button>

                {deteccion.tipo === 'prepago' ? (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onConfirmar(deteccion)}
                  >
                    Es prepago
                  </button>
                ) : deteccion.tipo === 'linea_nueva' ? (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onConfirmar(deteccion)}
                  >
                    Es línea nueva
                  </button>
                ) : deteccion.tipo === 'esim' ? (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onConfirmar(deteccion)}
                  >
                    Es eSIM
                  </button>
                ) : deteccion.tipo === 'cac' ? (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onConfirmar(deteccion)}
                  >
                    Es CAC
                  </button>
                ) : deteccion.tipo === 'dn' ? (
                  <>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onConfirmar(deteccion, 'dn')}
                    >
                      DN a portar
                    </button>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onConfirmar(deteccion, 'dnContacto')}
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
                    >
                      {deteccion.tipo === 'cp'
                        ? 'Confirmar CP'
                        : deteccion.tipo === 'nombre'
                          ? 'Confirmar nombre'
                          : deteccion.tipo === 'plan'
                            ? 'Confirmar plan'
                            : deteccion.tipo === 'nip'
                              ? 'Confirmar NIP'
                              : deteccion.tipo === 'codigo'
                                ? 'Usar como NIP'
                                : 'Confirmar'}
                    </button>
                  )
                )}

                {deteccion.tipo === 'cp' && (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => onConsultarCp(deteccion.valor)}
                    disabled={consultandoCp === deteccion.valor}
                  >
                    {consultandoCp === deteccion.valor ? 'Buscando…' : 'Consultar CP'}
                  </button>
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

              {!seGuarda &&
                !['prepago', 'linea_nueva', 'esim', 'cac'].includes(deteccion.tipo) && (
                  <p className="campo__ayuda">No se guarda ni se envía al modelo.</p>
                )}
            </article>
          );
        })
      )}

      {resultadoCp && (
        <div
          className={`aviso ${resultadoCp.resultado.ok ? 'aviso--ok' : 'aviso--error'}`}
          role="alert"
        >
          {resultadoCp.resultado.ok
            ? resultadoCp.resultado.cacs.length > 0
              ? `CP ${resultadoCp.cp}: ${resultadoCp.resultado.cacs.length} ${
                  resultadoCp.resultado.cacs.length === 1 ? 'CAC' : 'CACs'
                } encontrado${
                  resultadoCp.resultado.cacs.length === 1 ? '' : 's'
                }. Copiá el que elija el cliente:`
              : resultadoCp.resultado.buscarPresionado
                ? `CP ${resultadoCp.cp} cargado y "Buscar" presionado, pero la página no devolvió CACs.`
                : `CP ${resultadoCp.cp} cargado.`
            : resultadoCp.resultado.motivo}

          {resultadoCp.resultado.ok && resultadoCp.resultado.cacs.length > 0 && (
            <ul className="lista-cacs">
              {resultadoCp.resultado.cacs.map((cac) => (
                <li className="cac" key={cac.id}>
                  <p className="cac__nombre">{cac.nombre}</p>
                  <p className="cac__direccion">{cac.direccion}</p>
                  <div className="deteccion__acciones">
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onCopiar(textoCac(cac))}
                    >
                      {copiado === textoCac(cac) ? 'Copiado' : 'Copiar CAC'}
                    </button>
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onCopiar(cac.nombre)}
                    >
                      {copiado === cac.nombre ? 'Copiado' : 'Copiar nombre'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {resultadoCp.resultado.ok &&
            resultadoCp.resultado.cacs.length === 0 &&
            resultadoCp.resultado.textoResultados && (
              <pre className="datos-linea-texto">
                {resultadoCp.resultado.textoResultados}
              </pre>
            )}
        </div>
      )}
    </div>
  );
}
