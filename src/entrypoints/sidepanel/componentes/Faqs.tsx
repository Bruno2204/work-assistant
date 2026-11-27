import { useEffect, useMemo, useRef, useState } from 'react';
import {
  cargarFaqs,
  faqUtilizable,
  fusionarFaqs,
  guardarFaqs,
  parsearFaqs,
} from '@/lib/faqs';
import type { FaqItem } from '@/lib/types';
import { fechaParaArchivo } from '../formato';

export function Faqs() {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [cuandoEdicion, setCuandoEdicion] = useState('');
  const [tipoEdicion, setTipoEdicion] = useState('mensaje');
  const entradaArchivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let activo = true;

    cargarFaqs()
      .then((cargadas) => {
        if (activo) setFaqs(cargadas);
      })
      .catch(() => {
        if (activo) setError('No se pudieron cargar las FAQ.');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const utilizables = useMemo(
    () => faqs.filter((faq) => faqUtilizable(faq)).length,
    [faqs],
  );

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return faqs;

    return faqs.filter((faq) =>
      [
        faq.id,
        faq.categoria ?? '',
        faq.pasoFlujo ?? '',
        faq.cuandoUsar ?? '',
        faq.respuesta,
        ...faq.preguntas,
      ]
        .join('\n')
        .toLowerCase()
        .includes(texto),
    );
  }, [faqs, busqueda]);

  async function persistir(nuevas: FaqItem[], aviso: string) {
    setFaqs(nuevas);
    setMensaje(null);
    setError(null);

    try {
      await guardarFaqs(nuevas);
      setMensaje(aviso);
    } catch {
      setError('No se pudieron guardar las FAQ.');
    }
  }

  async function importar(archivo: File) {
    setMensaje(null);
    setError(null);

    try {
      const contenido = await archivo.text();
      const resultado = parsearFaqs(contenido);

      if (resultado.faqs.length === 0) {
        setError(resultado.errores[0] ?? 'No se encontraron FAQ en el archivo.');
        return;
      }

      const idsExistentes = new Set(faqs.map((faq) => faq.id));
      const nuevas = resultado.faqs.filter((faq) => !idsExistentes.has(faq.id)).length;
      const actualizadas = resultado.faqs.length - nuevas;

      await persistir(
        fusionarFaqs(faqs, resultado.faqs),
        `Importadas ${resultado.faqs.length} FAQ (${nuevas} nuevas, ${actualizadas} actualizadas).`,
      );

      const avisos = [
        ...resultado.errores,
        ...resultado.advertencias,
      ].slice(0, 4);

      if (avisos.length > 0) setError(avisos.join(' · '));
    } catch {
      setError('No se pudo leer el archivo.');
    }
  }

  function exportar() {
    if (faqs.length === 0) return;

    const contenido = JSON.stringify(
      { version: 1, exportadoEn: new Date().toISOString(), faqs },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `faqs-movistar-${fechaParaArchivo()}.json`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMensaje(`Exportadas ${faqs.length} FAQ.`);
  }

  function comenzarEdicion(faq: FaqItem) {
    setEditando(faq.id);
    setTextoEdicion(faq.respuesta);
    setCuandoEdicion(faq.cuandoUsar ?? '');
    setTipoEdicion(faq.tipo ?? 'mensaje');
  }

  function guardarEdicion() {
    if (!editando || !textoEdicion.trim()) return;

    const cuando = cuandoEdicion.trim();
    const nuevas = faqs.map((faq) =>
      faq.id === editando
        ? {
            ...faq,
            respuesta: textoEdicion.trim(),
            tipo: tipoEdicion,
            revisado: true,
            revisar: undefined,
            ...(cuando ? { cuandoUsar: cuando, preguntas: [cuando] } : {}),
          }
        : faq,
    );

    void persistir(nuevas, 'FAQ guardada.');
    setEditando(null);
    setTextoEdicion('');
    setCuandoEdicion('');
  }

  function alternarEstado(faq: FaqItem) {
    const nuevas: FaqItem[] = faqs.map((actual) =>
      actual.id === faq.id
        ? {
            ...actual,
            estado: actual.estado === 'inactivo' ? ('activo' as const) : ('inactivo' as const),
          }
        : actual,
    );
    void persistir(
      nuevas,
      faq.estado === 'inactivo' ? 'FAQ activada.' : 'FAQ desactivada.',
    );
  }

  function marcarRevisada(faq: FaqItem) {
    const nuevas = faqs.map((actual) =>
      actual.id === faq.id ? { ...actual, revisado: true, revisar: undefined } : actual,
    );
    void persistir(nuevas, 'FAQ marcada como revisada.');
  }

  function borrar(faq: FaqItem) {
    if (!window.confirm(`¿Borrar la FAQ "${faq.id}"?`)) return;
    void persistir(
      faqs.filter((actual) => actual.id !== faq.id),
      'FAQ borrada.',
    );
  }

  if (cargando) {
    return <p className="cargando">Cargando FAQ…</p>;
  }

  return (
    <>
      <div className="barra-herramientas">
        <button
          type="button"
          className="boton boton--primario"
          onClick={() => entradaArchivo.current?.click()}
        >
          Importar JSON
        </button>
        <button type="button" className="boton" onClick={exportar} disabled={faqs.length === 0}>
          Exportar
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
        Las FAQ se cargan solas desde <strong>json/respuestas_guardadas.json</strong> al
        instalar. Importá ese archivo solo para restaurar o actualizar desde un respaldo. El
        <strong> shortcuts.json</strong> crudo también se acepta, pero se importa sin contexto y
        se saltean planes y plantillas de registro.
      </p>

      <div className="campo">
        <label htmlFor="buscar-faqs">Buscar</label>
        <input
          id="buscar-faqs"
          type="text"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
          placeholder="ID, categoría, paso o texto"
          autoComplete="off"
        />
      </div>

      <p className="resumen">
        {filtradas.length} de {faqs.length} FAQ · {utilizables} se usan en la IA
      </p>

      {mensaje && <p className="aviso aviso--ok">{mensaje}</p>}
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}

      <p className="campo__ayuda">
        La IA sólo usa FAQ activas, revisadas y de tipo “mensaje”. Los fragmentos y las notas
        internas quedan fuera del prompt.
      </p>

      {filtradas.length === 0 ? (
        <section className="tarjeta">
          <p className="vacio">
            {faqs.length === 0
              ? 'No hay FAQ cargadas. Importá respuestas_guardadas.json para recuperarlas.'
              : 'Ninguna FAQ coincide con la búsqueda.'}
          </p>
        </section>
      ) : (
        <div className="lista-faqs">
          {filtradas.map((faq) => (
            <article className="faq-item" key={faq.id}>
              <div className="card-cabecera">
                <div>
                  <p className="chat-nombre">
                    [{faq.id}] {faq.categoria ?? 'FAQ'}
                  </p>
                  <p className="plan__meta">
                    {faq.pasoFlujo ?? 'cualquiera'}
                    {faq.tipo === 'fragmento' ? ' · fragmento' : ''}
                    {faq.tipo === 'nota_interna' ? ' · nota interna' : ''}
                  </p>
                </div>
                <div className="faq-insignias">
                  {faq.estado === 'inactivo' && (
                    <span className="insignia insignia--inactivo">Inactiva</span>
                  )}
                  {faq.revisado === false && (
                    <span className="insignia insignia--revisar">Revisar</span>
                  )}
                </div>
              </div>

              {faq.cuandoUsar && (
                <p className="faq-item__cuando">{faq.cuandoUsar}</p>
              )}

              {editando === faq.id ? (
                <div className="faq-editor">
                  <label htmlFor={`cuando-${faq.id}`}>Cuándo usar</label>
                  <input
                    id={`cuando-${faq.id}`}
                    type="text"
                    value={cuandoEdicion}
                    onChange={(evento) => setCuandoEdicion(evento.target.value)}
                  />
                  <label htmlFor={`tipo-${faq.id}`}>Tipo</label>
                  <select
                    id={`tipo-${faq.id}`}
                    value={tipoEdicion}
                    onChange={(evento) => setTipoEdicion(evento.target.value)}
                  >
                    <option value="mensaje">Mensaje (lo usa la IA)</option>
                    <option value="fragmento">Fragmento (no se usa)</option>
                    <option value="nota_interna">Nota interna (no se usa)</option>
                  </select>
                  <label htmlFor={`texto-${faq.id}`}>Respuesta</label>
                  <textarea
                    id={`texto-${faq.id}`}
                    rows={5}
                    value={textoEdicion}
                    onChange={(evento) => setTextoEdicion(evento.target.value)}
                  />
                  <div className="acciones-formulario">
                    <button
                      type="button"
                      className="boton boton--chico"
                      onClick={() => setEditando(null)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="boton boton--chico boton--primario"
                      onClick={guardarEdicion}
                      disabled={!textoEdicion.trim()}
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="faq-item__texto">{faq.respuesta}</p>
              )}

              <div className="faq-acciones">
                {editando !== faq.id && (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => comenzarEdicion(faq)}
                  >
                    Editar
                  </button>
                )}
                <button
                  type="button"
                  className="boton-icono"
                  onClick={() => alternarEstado(faq)}
                >
                  {faq.estado === 'inactivo' ? 'Activar' : 'Desactivar'}
                </button>
                {faq.revisado === false && (
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => marcarRevisada(faq)}
                  >
                    Marcar revisada
                  </button>
                )}
                <button
                  type="button"
                  className="boton-icono boton-icono--peligro"
                  onClick={() => borrar(faq)}
                >
                  Borrar
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
