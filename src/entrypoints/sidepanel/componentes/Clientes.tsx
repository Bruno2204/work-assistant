import { useEffect, useMemo, useRef, useState } from 'react';
import { cargarAjustes } from '@/lib/ajustes';
import type { ClientProfile } from '@/lib/chat';
import { tituloPaso } from '@/lib/flujo';
import { nombreVisiblePlan } from '@/lib/planes';
import {
  aplicarRetencion,
  importarPerfiles,
  listarPerfiles,
  olvidarPerfil,
  serializarPerfiles,
} from '@/lib/perfiles';
import { fechaParaArchivo, formatearFecha } from '../formato';

export function Clientes() {
  const [perfiles, setPerfiles] = useState<ClientProfile[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const entradaArchivo = useRef<HTMLInputElement>(null);

  async function recargar() {
    const lista = await listarPerfiles();
    setPerfiles(lista);
  }

  useEffect(() => {
    let activo = true;

    void (async () => {
      try {
        const ajustes = await cargarAjustes();
        const eliminadas = await aplicarRetencion(ajustes.diasRetencion);
        const lista = await listarPerfiles();

        if (!activo) return;
        setPerfiles(lista);
        if (eliminadas > 0) {
          setMensaje(`Retención: se eliminaron ${eliminadas} fichas sin actividad.`);
        }
      } catch {
        if (activo) setError('No se pudieron cargar las fichas.');
      } finally {
        if (activo) setCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, []);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return perfiles;

    return perfiles.filter((perfil) => {
      const contenido = [
        perfil.contactId,
        perfil.nombreContacto ?? '',
        perfil.resumen,
        perfil.state.captured.planElegido ?? '',
        tituloPaso(perfil.state.stepId),
        ...perfil.notas.map((nota) => nota.texto),
      ]
        .join('\n')
        .toLowerCase();

      return contenido.includes(texto);
    });
  }, [perfiles, busqueda]);

  function exportar() {
    if (perfiles.length === 0) return;

    const contenido = serializarPerfiles(perfiles);
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `fichas-movistar-${fechaParaArchivo()}.json`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMensaje(`Exportadas ${perfiles.length} fichas.`);
  }

  async function importar(archivo: File) {
    setError(null);
    setMensaje(null);

    try {
      const contenido = await archivo.text();
      const ajustes = await cargarAjustes();
      const resultado = await importarPerfiles(contenido, {
        guardarDatosSensibles: ajustes.guardarDatosSensibles,
      });

      await recargar();

      const detalles = [
        `${resultado.importados} fichas importadas.`,
        resultado.errores.length > 0 ? `${resultado.errores.length} con error.` : '',
      ]
        .filter(Boolean)
        .join(' ');

      setMensaje(detalles);
      if (resultado.errores.length > 0) {
        setError(resultado.errores.slice(0, 5).join(' · '));
      }
    } catch {
      setError('No se pudo importar el archivo.');
    }
  }

  async function olvidar(perfil: ClientProfile) {
    const nombre = perfil.nombreContacto ?? perfil.contactId;
    if (!window.confirm(`¿Olvidar a ${nombre}? Se borra la ficha completa.`)) return;

    try {
      await olvidarPerfil(perfil.contactId);
      await recargar();
      setMensaje(`Ficha de ${nombre} eliminada.`);
    } catch {
      setError('No se pudo borrar la ficha.');
    }
  }

  if (cargando) {
    return <p className="cargando">Cargando fichas…</p>;
  }

  return (
    <>
      <div className="barra-herramientas">
        <button
          type="button"
          className="boton"
          onClick={exportar}
          disabled={perfiles.length === 0}
        >
          Exportar fichas
        </button>
        <button
          type="button"
          className="boton"
          onClick={() => entradaArchivo.current?.click()}
        >
          Importar fichas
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

      <div className="campo">
        <label htmlFor="buscar-clientes">Buscar</label>
        <input
          id="buscar-clientes"
          type="text"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
          placeholder="ID, nombre, nota o plan"
          autoComplete="off"
        />
      </div>

      <p className="resumen">
        {filtrados.length} de {perfiles.length} fichas
      </p>

      {mensaje && <p className="aviso aviso--ok">{mensaje}</p>}
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}

      {filtrados.length === 0 ? (
        <section className="tarjeta">
          <p className="vacio">
            {perfiles.length === 0
              ? 'Todavía no hay fichas. Se crean al abrir un chat.'
              : 'Ninguna ficha coincide con la búsqueda.'}
          </p>
        </section>
      ) : (
        <div className="lista-fichas">
          {filtrados.map((perfil) => (
            <article className="ficha-lista" key={perfil.contactId}>
              <div className="card-cabecera">
                <div>
                  <p className="chat-nombre">
                    {perfil.nombreContacto ?? `Contacto ${perfil.contactId}`}
                  </p>
                  <p className="plan__meta">
                    ID {perfil.contactId} · {formatearFecha(perfil.ultimoContactoEn)}
                  </p>
                </div>
                <button
                  type="button"
                  className="boton-icono boton-icono--peligro"
                  onClick={() => void olvidar(perfil)}
                >
                  Olvidar
                </button>
              </div>

              <p className="ficha-lista__paso">{tituloPaso(perfil.state.stepId)}</p>
              {perfil.state.captured.planElegido && (
                <p className="plan__meta">
                  Plan: {nombreVisiblePlan(perfil.state.captured.planElegido)}
                </p>
              )}
              <p className="ficha-lista__resumen">
                {perfil.resumen || 'Sin resumen todavía.'}
              </p>

              <details>
                <summary>Ver ficha</summary>
                {perfil.notas.length > 0 && (
                  <>
                    <strong>Notas</strong>
                    <ul className="ficha-lista__notas">
                      {perfil.notas.map((nota) => (
                        <li key={nota.id}>{nota.texto}</li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="campo__ayuda">
                  {perfil.historial.length > 0
                    ? `${perfil.historial.length} cambios de paso registrados.`
                    : 'Sin cambios de paso registrados.'}
                  {perfil.resumenActualizadoEn
                    ? ` Resumen actualizado ${formatearFecha(perfil.resumenActualizadoEn)}.`
                    : ''}
                </p>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
