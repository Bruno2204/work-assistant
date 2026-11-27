import { useEffect, useRef, useState } from 'react';
import { cargarReglas, guardarReglas } from '@/lib/almacenamiento';
import {
  exportarReglasJSON,
  parsearReglas,
  TIPOS_REGLA,
  type ReglaFlujo,
  type TipoRegla,
} from '@/lib/reglas';
import { fechaParaArchivo } from '../formato';

/**
 * Editor de reglas de negocio. Se guardan en chrome.storage.local, entran al
 * prompt de la IA y alimentan los avisos de elegibilidad del panel.
 */
export function Reglas() {
  const [reglas, setReglas] = useState<ReglaFlujo[] | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const entradaArchivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let activo = true;

    cargarReglas()
      .then((cargadas) => {
        if (activo) setReglas(cargadas);
      })
      .catch(() => {
        if (activo) setError('No se pudieron cargar las reglas.');
      });

    return () => {
      activo = false;
    };
  }, []);

  function actualizar<K extends keyof ReglaFlujo>(
    id: string,
    campo: K,
    valor: ReglaFlujo[K],
  ) {
    setReglas((previo) =>
      previo
        ? previo.map((regla) =>
            regla.id === id
              ? { ...regla, [campo]: valor, actualizadoEn: new Date().toISOString() }
              : regla,
          )
        : previo,
    );
  }

  function nueva() {
    const ahora = new Date().toISOString();
    setReglas((previo) => [
      ...(previo ?? []),
      {
        id: `regla-${Date.now()}`,
        titulo: 'Nueva regla',
        cuando: '',
        tipo: 'manual',
        mensaje: '',
        activa: true,
        actualizadoEn: ahora,
      },
    ]);
  }

  function borrar(regla: ReglaFlujo) {
    const confirmado = window.confirm(
      `¿Borrar la regla "${regla.titulo}"? Esta acción no se puede deshacer.`,
    );
    if (!confirmado) return;
    setReglas((previo) => previo?.filter((item) => item.id !== regla.id) ?? previo);
  }

  async function guardar() {
    if (!reglas) return;
    setGuardando(true);
    setAviso(null);
    setError(null);

    try {
      await guardarReglas(reglas);
      setAviso('Reglas guardadas. La IA y los avisos del panel ya las usan.');
    } catch {
      setError('No se pudieron guardar las reglas.');
    } finally {
      setGuardando(false);
    }
  }

  function exportar() {
    if (!reglas) return;
    const contenido = exportarReglasJSON(reglas);
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `reglas-movistar-${fechaParaArchivo()}.json`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setAviso('Reglas exportadas.');
  }

  async function importar(archivo: File) {
    try {
      const contenido = await archivo.text();
      const resultado = parsearReglas(contenido);
      setReglas(resultado.reglas);
      setAviso(
        `Se cargaron ${resultado.reglas.length} reglas. Revisalas y presioná "Guardar cambios".`,
      );
      setError(
        [...resultado.errores, ...resultado.advertencias].join(' ') || null,
      );
    } catch {
      setError('No se pudo leer el archivo.');
    }
  }

  return (
    <>
      <div className="barra-herramientas">
        <button type="button" className="boton boton--primario" onClick={nueva}>
          + Nueva regla
        </button>
        <button
          type="button"
          className="boton"
          onClick={() => void guardar()}
          disabled={!reglas || guardando}
        >
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
        <button
          type="button"
          className="boton"
          onClick={exportar}
          disabled={!reglas || reglas.length === 0}
        >
          Exportar
        </button>
        <button
          type="button"
          className="boton"
          onClick={() => entradaArchivo.current?.click()}
        >
          Importar
        </button>
        <input
          ref={entradaArchivo}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(evento) => {
            const archivo = evento.target.files?.[0];
            evento.target.value = '';
            if (archivo) void importar(archivo);
          }}
        />
      </div>

      <p className="campo__ayuda">
        Estas reglas entran al prompt de la IA y a los avisos automáticos del panel.
        Los tipos “Nacionalidad extranjera”, “Menor de edad” y “Titular distinto”
        activan los chequeos con los datos del bloque de CURP.
      </p>

      {aviso && <p className="aviso aviso--ok">{aviso}</p>}
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}

      {reglas === null ? (
        error ? null : (
          <p className="cargando">Cargando reglas…</p>
        )
      ) : reglas.length === 0 ? (
        <section className="tarjeta">
          <p className="vacio">
            No hay reglas. Creá una o importá un respaldo en JSON.
          </p>
        </section>
      ) : (
        <div className="lista-planes">
          {reglas.map((regla) => (
            <section className="tarjeta" key={regla.id}>
              <div className="card-cabecera">
                <h2>{regla.titulo || 'Regla sin título'}</h2>
                <button
                  type="button"
                  className="boton-icono boton-icono--peligro"
                  onClick={() => borrar(regla)}
                >
                  Borrar
                </button>
              </div>

              <div className="campo">
                <label htmlFor={`regla-titulo-${regla.id}`}>Título</label>
                <input
                  id={`regla-titulo-${regla.id}`}
                  type="text"
                  value={regla.titulo}
                  onChange={(evento) =>
                    actualizar(regla.id, 'titulo', evento.target.value)
                  }
                />
              </div>

              <div className="campo">
                <label htmlFor={`regla-tipo-${regla.id}`}>Tipo</label>
                <select
                  id={`regla-tipo-${regla.id}`}
                  value={regla.tipo}
                  onChange={(evento) =>
                    actualizar(regla.id, 'tipo', evento.target.value as TipoRegla)
                  }
                >
                  {TIPOS_REGLA.map((tipo) => (
                    <option key={tipo.id} value={tipo.id}>
                      {tipo.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="campo">
                <label htmlFor={`regla-cuando-${regla.id}`}>
                  Cuándo aplica (lo lee la IA)
                </label>
                <textarea
                  id={`regla-cuando-${regla.id}`}
                  rows={2}
                  value={regla.cuando}
                  onChange={(evento) =>
                    actualizar(regla.id, 'cuando', evento.target.value)
                  }
                  placeholder="Ej. Cuando la nacionalidad del CURP no es mexicana…"
                />
              </div>

              <div className="campo">
                <label htmlFor={`regla-mensaje-${regla.id}`}>
                  Mensaje para el cliente (literal)
                </label>
                <textarea
                  id={`regla-mensaje-${regla.id}`}
                  rows={5}
                  value={regla.mensaje}
                  onChange={(evento) =>
                    actualizar(regla.id, 'mensaje', evento.target.value)
                  }
                  placeholder="Texto que se inserta con el botón del aviso."
                />
                <p className="campo__ayuda">
                  Se inserta sin enviar. La IA lo recibe como mensaje canónico.
                </p>
              </div>

              <div className="campo">
                <label htmlFor={`regla-notas-${regla.id}`}>
                  Notas internas (opcional)
                </label>
                <textarea
                  id={`regla-notas-${regla.id}`}
                  rows={2}
                  value={regla.notasInternas ?? ''}
                  onChange={(evento) =>
                    actualizar(regla.id, 'notasInternas', evento.target.value)
                  }
                />
              </div>

              <label className="interruptor">
                <input
                  type="checkbox"
                  checked={regla.activa}
                  onChange={(evento) =>
                    actualizar(regla.id, 'activa', evento.target.checked)
                  }
                />
                <span>Regla activa (entra al prompt y a los avisos)</span>
              </label>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
