import { useRef } from 'react';
import { nombreVisiblePlan } from '@/lib/planes';
import type { Plan, TipoOferta } from '@/lib/types';
import { formatearFecha } from '../formato';

const ETIQUETAS_TIPO: Record<TipoOferta, string> = {
  pospago: 'Pospago',
  prepago_porta: 'Porta Prepago (eSIM o CAC)',
  prepago_nueva_esim: 'Nueva Prepago eSIM',
};

type Props = {
  planes: Plan[];
  onNuevo: () => void;
  onEditar: (plan: Plan) => void;
  onDuplicar: (plan: Plan) => void;
  onAlternarActivo: (plan: Plan) => void;
  onBorrar: (plan: Plan) => void;
  onExportar: () => void;
  onImportar: (archivo: File) => void;
};

function resumen(texto: string, maximo = 150): string {
  const plano = texto.replace(/\s+/g, ' ').trim();
  return plano.length > maximo ? `${plano.slice(0, maximo)}…` : plano;
}

export function ListaPlanes({
  planes,
  onNuevo,
  onEditar,
  onDuplicar,
  onAlternarActivo,
  onBorrar,
  onExportar,
  onImportar,
}: Props) {
  const entradaArchivo = useRef<HTMLInputElement>(null);
  const activos = planes.filter((plan) => plan.activo).length;

  return (
    <>
      <div className="barra-herramientas">
        <button type="button" className="boton boton--primario" onClick={onNuevo}>
          + Nuevo plan
        </button>
        <button
          type="button"
          className="boton"
          onClick={onExportar}
          disabled={planes.length === 0}
        >
          Exportar
        </button>
        <button type="button" className="boton" onClick={() => entradaArchivo.current?.click()}>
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
            if (archivo) onImportar(archivo);
          }}
        />
      </div>

      <p className="resumen">
        {planes.length} {planes.length === 1 ? 'plan' : 'planes'} · {activos} activo
        {activos === 1 ? '' : 's'}
      </p>

      {planes.length === 0 ? (
        <section className="tarjeta">
          <p className="vacio">
            No hay planes todavía. Creá uno o importá un respaldo en JSON.
          </p>
        </section>
      ) : (
        <div className="lista-planes">
          {planes.map((plan) => (
            <article
              key={plan.id}
              className={`plan${plan.activo ? '' : ' plan--inactivo'}`}
            >
              <div className="plan__cabecera">
                <h2 className="plan__nombre">{nombreVisiblePlan(plan.nombre)}</h2>
                <span className="insignia">
                  {ETIQUETAS_TIPO[plan.tipo ?? 'pospago']}
                </span>
                {plan.soloLineaNueva && (
                  <span className="insignia">Solo línea nueva</span>
                )}
                <span
                  className={`insignia${plan.activo ? ' insignia--activo' : ' insignia--inactivo'}`}
                >
                  {plan.activo ? 'Activo' : 'Inactivo'}
                </span>
              </div>

              <div className="plan__precios">
                <span>
                  <strong>Promo:</strong> {plan.precioPrimerMes || '—'}
                </span>
                <span>
                  <strong>Después:</strong> {plan.precioDespues || '—'}
                </span>
              </div>

              <p className="plan__texto">{resumen(plan.textoCliente)}</p>

              <div className="plan__pie">
                <span className="plan__meta">
                  Actualizado {formatearFecha(plan.actualizadoEn)}
                </span>
                <div className="plan__acciones">
                  <button
                    type="button"
                    className="boton-icono"
                    aria-label={`Editar ${plan.nombre}`}
                    onClick={() => onEditar(plan)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="boton-icono"
                    aria-label={`Duplicar ${plan.nombre}`}
                    onClick={() => onDuplicar(plan)}
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    className="boton-icono"
                    aria-label={`${plan.activo ? 'Desactivar' : 'Activar'} ${plan.nombre}`}
                    onClick={() => onAlternarActivo(plan)}
                  >
                    {plan.activo ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    className="boton-icono boton-icono--peligro"
                    aria-label={`Borrar ${plan.nombre}`}
                    onClick={() => onBorrar(plan)}
                  >
                    Borrar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
