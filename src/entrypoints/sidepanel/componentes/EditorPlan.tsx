import { useState, type FormEvent } from 'react';
import { NOMBRES_PRODUCTO, type Producto } from '@/lib/flujo';
import type { Plan } from '@/lib/types';

type Props = {
  plan: Plan;
  esNuevo: boolean;
  onGuardar: (plan: Plan) => Promise<boolean>;
  onCancelar: () => void;
};

export function EditorPlan({ plan, esNuevo, onGuardar, onCancelar }: Props) {
  const [borrador, setBorrador] = useState<Plan>(plan);
  const [errores, setErrores] = useState<{ nombre?: string; textoCliente?: string }>({});
  const [guardando, setGuardando] = useState(false);

  function cambiar<K extends keyof Plan>(campo: K, valor: Plan[K]) {
    setBorrador((actual) => ({ ...actual, [campo]: valor }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const nuevosErrores: typeof errores = {};
    if (!borrador.nombre.trim()) nuevosErrores.nombre = 'El nombre es obligatorio.';
    if (!borrador.textoCliente.trim()) {
      nuevosErrores.textoCliente = 'El texto para el cliente es obligatorio.';
    }
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    setGuardando(true);
    const guardado = await onGuardar({ ...borrador, nombre: borrador.nombre.trim() });
    if (!guardado) setGuardando(false);
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <div className="barra-titulo">
        <button type="button" className="boton-icono" onClick={onCancelar}>
          ← Volver
        </button>
        <h2>{esNuevo ? 'Nuevo plan' : 'Editar plan'}</h2>
      </div>

      {!esNuevo && <p className="plan__meta">id: {plan.id}</p>}

      <div className="campo">
        <label htmlFor="plan-nombre">Nombre del plan</label>
        <input
          id="plan-nombre"
          type="text"
          value={borrador.nombre}
          onChange={(evento) => cambiar('nombre', evento.target.value)}
          placeholder="Ej. Plan PRO 20"
          autoComplete="off"
        />
        {errores.nombre && <p className="campo__error">{errores.nombre}</p>}
      </div>

      <div className="campo">
        <label htmlFor="plan-tipo">Tipo de oferta</label>
        <select
          id="plan-tipo"
          value={borrador.tipo ?? 'pospago'}
          onChange={(evento) => cambiar('tipo', evento.target.value as Producto)}
        >
          {(Object.keys(NOMBRES_PRODUCTO) as Producto[]).map((producto) => (
            <option key={producto} value={producto}>
              {NOMBRES_PRODUCTO[producto]}
            </option>
          ))}
        </select>
        <p className="campo__ayuda">
          La IA solo recibe las ofertas que corresponden al producto del chat.
        </p>
      </div>

      <div className="campos-fila">
        <div className="campo">
          <label htmlFor="plan-precio-promo">Precio promocional</label>
          <input
            id="plan-precio-promo"
            type="text"
            value={borrador.precioPrimerMes}
            onChange={(evento) => cambiar('precioPrimerMes', evento.target.value)}
            placeholder="Ej. $155/mes (2 meses)"
            autoComplete="off"
          />
        </div>
        <div className="campo">
          <label htmlFor="plan-precio-despues">Precio después</label>
          <input
            id="plan-precio-despues"
            type="text"
            value={borrador.precioDespues}
            onChange={(evento) => cambiar('precioDespues', evento.target.value)}
            placeholder="Ej. $309/mes"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="campo">
        <label htmlFor="plan-texto">Texto para el cliente</label>
        <textarea
          id="plan-texto"
          rows={12}
          value={borrador.textoCliente}
          onChange={(evento) => cambiar('textoCliente', evento.target.value)}
          placeholder="Mensaje listo para enviar, tal cual, con emojis."
        />
        <p className="campo__ayuda">
          Se conserva literal y la IA no reescribe precios ni condiciones. Se envía tal cual a
          quien lo revise. {borrador.textoCliente.length} caracteres.
        </p>
        {errores.textoCliente && <p className="campo__error">{errores.textoCliente}</p>}
      </div>

      <div className="campo">
        <label htmlFor="plan-notas">Notas internas (opcional)</label>
        <textarea
          id="plan-notas"
          rows={3}
          value={borrador.notasInternas ?? ''}
          onChange={(evento) => cambiar('notasInternas', evento.target.value)}
          placeholder="Solo para ti. No se envía al cliente."
        />
      </div>

      <label className="interruptor">
        <input
          type="checkbox"
          checked={borrador.activo}
          onChange={(evento) => cambiar('activo', evento.target.checked)}
        />
        <span>Plan activo (disponible para las respuestas sugeridas)</span>
      </label>

      <label className="interruptor">
        <input
          type="checkbox"
          checked={borrador.soloLineaNueva === true}
          onChange={(evento) => cambiar('soloLineaNueva', evento.target.checked)}
        />
        <span>Solo para línea nueva (no ofrecer en portabilidad)</span>
      </label>

      <div className="acciones-formulario">
        <button type="button" className="boton" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </button>
        <button type="submit" className="boton boton--primario" disabled={guardando}>
          {guardando ? 'Guardando…' : esNuevo ? 'Crear plan' : 'Guardar plan'}
        </button>
      </div>
    </form>
  );
}
