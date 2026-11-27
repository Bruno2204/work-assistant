import { useEffect, useState } from 'react';
import { cargarAjustes } from '@/lib/ajustes';
import { aplicarRetencion } from '@/lib/perfiles';
import { cargarPlanes, guardarPlanes } from '@/lib/almacenamiento';
import {
  crearPlanVacio,
  duplicarPlan,
  exportarPlanesJSON,
  fusionarPlanes,
  idUnico,
  parsearImportacion,
  slugDeNombre,
  type ResultadoImportacion,
} from '@/lib/planes';
import type { Plan } from '@/lib/types';
import { DialogoImportar } from './componentes/DialogoImportar';
import { EditorPlan } from './componentes/EditorPlan';
import { ListaPlanes } from './componentes/ListaPlanes';
import { VistaChat } from './componentes/VistaChat';
import { Ajustes } from './componentes/Ajustes';
import { Clientes } from './componentes/Clientes';
import { Faqs } from './componentes/Faqs';
import { Reglas } from './componentes/Reglas';
import { fechaParaArchivo } from './formato';

type Vista = { tipo: 'lista' } | { tipo: 'editor'; plan: Plan; esNuevo: boolean };

type Importacion = { nombreArchivo: string; resultado: ResultadoImportacion };

type Seccion = 'chat' | 'planes' | 'clientes' | 'reglas' | 'faq' | 'ajustes';

/**
 * Panel lateral del asistente.
 *
 * M1: editor de planes con seed, export/import JSON. Las secciones de chat y
 * flujo llegan en los hitos siguientes.
 */
export function App() {
  const [planes, setPlanes] = useState<Plan[] | null>(null);
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' });
  const [seccion, setSeccion] = useState<Seccion>('chat');
  const [importacion, setImportacion] = useState<Importacion | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    cargarPlanes()
      .then((cargados) => {
        if (!cancelado) setPlanes(cargados);
      })
      .catch((motivo: unknown) => {
        if (cancelado) return;
        setError(
          motivo instanceof Error ? motivo.message : 'No se pudieron cargar los planes.',
        );
      });

    return () => {
      cancelado = true;
    };
  }, []);

  // Retención de fichas al abrir el panel (0 = nunca).
  useEffect(() => {
    void (async () => {
      try {
        const ajustes = await cargarAjustes();
        await aplicarRetencion(ajustes.diasRetencion);
      } catch {
        // La retención no debe bloquear la apertura del panel.
      }
    })();
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const temporizador = window.setTimeout(() => setAviso(null), 2500);
    return () => window.clearTimeout(temporizador);
  }, [aviso]);

  async function persistir(nuevos: Plan[], mensaje: string): Promise<boolean> {
    try {
      await guardarPlanes(nuevos);
      setPlanes(nuevos);
      setAviso(mensaje);
      setError(null);
      return true;
    } catch {
      setError('No se pudieron guardar los cambios en el almacenamiento local.');
      return false;
    }
  }

  async function guardarPlan(planEditado: Plan): Promise<boolean> {
    if (!planes || vista.tipo !== 'editor') return false;

    const ahora = new Date().toISOString();
    let nuevos: Plan[];

    if (vista.esNuevo) {
      nuevos = [
        {
          ...planEditado,
          id: idUnico(slugDeNombre(planEditado.nombre), planes),
          actualizadoEn: ahora,
        },
        ...planes,
      ];
    } else {
      nuevos = planes.map((plan) =>
        plan.id === planEditado.id ? { ...planEditado, actualizadoEn: ahora } : plan,
      );
    }

    const guardado = await persistir(nuevos, vista.esNuevo ? 'Plan creado.' : 'Plan guardado.');
    if (guardado) setVista({ tipo: 'lista' });
    return guardado;
  }

  function alternarActivo(plan: Plan) {
    if (!planes) return;
    const nuevos = planes.map((actual) =>
      actual.id === plan.id
        ? { ...actual, activo: !actual.activo, actualizadoEn: new Date().toISOString() }
        : actual,
    );
    void persistir(
      nuevos,
      plan.activo ? `"${plan.nombre}" desactivado.` : `"${plan.nombre}" activado.`,
    );
  }

  function duplicar(plan: Plan) {
    if (!planes) return;
    const copia = duplicarPlan(plan, planes);
    const indice = planes.findIndex((actual) => actual.id === plan.id);
    const nuevos = [...planes];
    nuevos.splice(indice + 1, 0, copia);
    void persistir(nuevos, 'Plan duplicado. Queda inactivo hasta que lo revises.');
  }

  function borrar(plan: Plan) {
    if (!planes) return;
    const confirmado = window.confirm(
      `¿Borrar el plan "${plan.nombre}"? Esta acción no se puede deshacer.`,
    );
    if (!confirmado) return;
    void persistir(
      planes.filter((actual) => actual.id !== plan.id),
      'Plan borrado.',
    );
  }

  function exportar() {
    if (!planes) return;

    const contenido = exportarPlanesJSON(planes);
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `planes-movistar-${fechaParaArchivo()}.json`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setAviso('Planes exportados.');
  }

  async function importar(archivo: File) {
    try {
      const contenido = await archivo.text();
      setImportacion({
        nombreArchivo: archivo.name,
        resultado: parsearImportacion(contenido),
      });
    } catch {
      setError('No se pudo leer el archivo.');
    }
  }

  async function confirmarCombinar() {
    if (!planes || !importacion) return;

    const ids = new Set(planes.map((plan) => plan.id));
    const agregados = importacion.resultado.planes.filter((plan) => !ids.has(plan.id)).length;
    const actualizados = importacion.resultado.planes.length - agregados;

    const guardado = await persistir(
      fusionarPlanes(planes, importacion.resultado.planes),
      `Importación combinada: ${agregados} nuevos, ${actualizados} actualizados.`,
    );
    if (guardado) setImportacion(null);
  }

  async function confirmarReemplazar() {
    if (!importacion) return;

    const guardado = await persistir(
      importacion.resultado.planes,
      `Importación: ${importacion.resultado.planes.length} planes reemplazados.`,
    );
    if (guardado) setImportacion(null);
  }

  return (
    <div className="panel">
      <nav className="pestanas" aria-label="Secciones">
        <button
          type="button"
          className={`pestana${seccion === 'chat' ? ' pestana--activa' : ''}`}
          aria-current={seccion === 'chat' ? 'page' : undefined}
          onClick={() => setSeccion('chat')}
        >
          Chat
        </button>
        <button
          type="button"
          className={`pestana${seccion === 'planes' ? ' pestana--activa' : ''}`}
          aria-current={seccion === 'planes' ? 'page' : undefined}
          onClick={() => setSeccion('planes')}
        >
          Planes
        </button>
        <button
          type="button"
          className={`pestana${seccion === 'clientes' ? ' pestana--activa' : ''}`}
          aria-current={seccion === 'clientes' ? 'page' : undefined}
          onClick={() => setSeccion('clientes')}
        >
          Clientes
        </button>
        <button
          type="button"
          className={`pestana${seccion === 'reglas' ? ' pestana--activa' : ''}`}
          aria-current={seccion === 'reglas' ? 'page' : undefined}
          onClick={() => setSeccion('reglas')}
        >
          Reglas
        </button>
        <button
          type="button"
          className={`pestana${seccion === 'faq' ? ' pestana--activa' : ''}`}
          aria-current={seccion === 'faq' ? 'page' : undefined}
          onClick={() => setSeccion('faq')}
        >
          FAQ
        </button>
        <button
          type="button"
          className={`pestana${seccion === 'ajustes' ? ' pestana--activa' : ''}`}
          aria-current={seccion === 'ajustes' ? 'page' : undefined}
          onClick={() => setSeccion('ajustes')}
        >
          Ajustes
        </button>
      </nav>

      <main className="contenido">
        {seccion === 'chat' && (
          <VistaChat onIrASeccion={(siguiente) => setSeccion(siguiente)} />
        )}

        {seccion === 'clientes' && <Clientes />}

        {seccion === 'reglas' && <Reglas />}

        {seccion === 'faq' && <Faqs />}

        {seccion === 'ajustes' && <Ajustes />}

        {seccion === 'planes' && (
          <>
            {error && (
              <p className="aviso aviso--error" role="alert">
                {error}
              </p>
            )}
            {aviso && <p className="aviso aviso--ok">{aviso}</p>}

            {planes === null ? (
              error ? null : (
                <p className="cargando">Cargando planes…</p>
              )
            ) : vista.tipo === 'editor' ? (
              <EditorPlan
                key={vista.plan.id || 'nuevo'}
                plan={vista.plan}
                esNuevo={vista.esNuevo}
                onGuardar={guardarPlan}
                onCancelar={() => setVista({ tipo: 'lista' })}
              />
            ) : (
              <ListaPlanes
                planes={planes}
                onNuevo={() => setVista({ tipo: 'editor', plan: crearPlanVacio(), esNuevo: true })}
                onEditar={(plan) => setVista({ tipo: 'editor', plan, esNuevo: false })}
                onDuplicar={duplicar}
                onAlternarActivo={alternarActivo}
                onBorrar={borrar}
                onExportar={exportar}
                onImportar={(archivo) => void importar(archivo)}
              />
            )}
          </>
        )}
      </main>

      <footer className="pie">
        Nada se envía automáticamente: siempre revisas y presionas enviar.
      </footer>

      {importacion && (
        <DialogoImportar
          nombreArchivo={importacion.nombreArchivo}
          resultado={importacion.resultado}
          onCombinar={() => void confirmarCombinar()}
          onReemplazar={() => void confirmarReemplazar()}
          onCancelar={() => setImportacion(null)}
        />
      )}
    </div>
  );
}
