import { useEffect, useState, type FormEvent } from 'react';
import {
  cargarAjustes,
  guardarAjustes,
  MODELO_OPENCODE_POR_DEFECTO,
  type Ajustes as AjustesApp,
  type ProveedorLLM,
} from '@/lib/ajustes';
import { listarModelosOpenCode } from '@/lib/llm/opencodeGo';

/** Ajustes de la extensión: proveedor de IA, claves, modelo y privacidad. */
export function Ajustes() {
  const [ajustes, setAjustes] = useState<AjustesApp | null>(null);
  const [mostrarClave, setMostrarClave] = useState(false);

  const [modelos, setModelos] = useState<string[]>([]);
  const [cargandoModelos, setCargandoModelos] = useState(false);
  const [errorModelos, setErrorModelos] = useState<string | null>(null);

  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    cargarAjustes()
      .then((cargados) => {
        if (activo) setAjustes(cargados);
      })
      .catch(() => {
        if (activo) setError('No se pudieron cargar los ajustes.');
      });

    return () => {
      activo = false;
    };
  }, []);

  if (!ajustes) {
    return <p className="cargando">Cargando ajustes…</p>;
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!ajustes) return;

    setGuardando(true);
    setMensaje(null);
    setError(null);

    try {
      await guardarAjustes(ajustes);
      setMensaje('Ajustes guardados.');
    } catch {
      setError('No se pudieron guardar los ajustes.');
    } finally {
      setGuardando(false);
    }
  }

  async function cargarModelos() {
    if (!ajustes) return;

    if (!ajustes.opencodeApiKey) {
      setErrorModelos('Ingresá primero la clave de OpenCode Go.');
      return;
    }

    setCargandoModelos(true);
    setErrorModelos(null);

    try {
      const lista = await listarModelosOpenCode(ajustes.opencodeApiKey);
      setModelos(lista);
      if (lista.length === 0) {
        setErrorModelos('El servicio no devolvió modelos para esta clave.');
      }
    } catch (motivo) {
      setErrorModelos(
        motivo instanceof Error ? motivo.message : 'No se pudieron cargar los modelos.',
      );
    } finally {
      setCargandoModelos(false);
    }
  }

  function cambiarProveedor(proveedor: ProveedorLLM) {
    if (!ajustes) return;
    setAjustes({ ...ajustes, proveedor });
    setMensaje(null);
    setError(null);
    setErrorModelos(null);
  }

  return (
    <form className="formulario" onSubmit={(evento) => void guardar(evento)}>
      <section className="tarjeta">
        <h2>Proveedor de IA</h2>

        <div className="campo">
          <label htmlFor="proveedor">Proveedor</label>
          <select
            id="proveedor"
            value={ajustes.proveedor}
            onChange={(evento) =>
              cambiarProveedor(evento.target.value === 'anthropic' ? 'anthropic' : 'opencode-go')
            }
          >
            <option value="opencode-go">OpenCode Go (incluido en la suscripción)</option>
            <option value="anthropic">Anthropic (API key propia)</option>
          </select>
        </div>

        {ajustes.proveedor === 'opencode-go' ? (
          <>
            <div className="campo">
              <label htmlFor="opencode-key">Clave de API de OpenCode</label>
              <input
                id="opencode-key"
                type={mostrarClave ? 'text' : 'password'}
                value={ajustes.opencodeApiKey}
                onChange={(evento) =>
                  setAjustes({ ...ajustes, opencodeApiKey: evento.target.value })
                }
                placeholder="oc_sk_…"
                autoComplete="off"
                spellCheck={false}
              />
              <p className="campo__ayuda">
                Se crea en opencode.ai/console → Account → Personal API keys. El uso se descuenta
                de tu plan Go.
              </p>
            </div>

            <div className="campo">
              <label htmlFor="opencode-modelo">Modelo</label>
              <div className="fila-campo">
                <input
                  id="opencode-modelo"
                  type="text"
                  list="modelos-opencode"
                  value={ajustes.opencodeModelo}
                  onChange={(evento) =>
                    setAjustes({ ...ajustes, opencodeModelo: evento.target.value })
                  }
                  placeholder={MODELO_OPENCODE_POR_DEFECTO}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="boton boton--chico"
                  onClick={() => void cargarModelos()}
                  disabled={cargandoModelos}
                >
                  {cargandoModelos ? 'Cargando…' : 'Ver modelos'}
                </button>
              </div>
              <datalist id="modelos-opencode">
                {modelos.map((modelo) => (
                  <option key={modelo} value={modelo} />
                ))}
              </datalist>
              <p className="campo__ayuda">
                Por defecto {MODELO_OPENCODE_POR_DEFECTO}: barato, con retención cero y buen
                seguimiento de instrucciones. Podés elegir otro de la lista.
              </p>
              <label className="interruptor">
                <input
                  type="checkbox"
                  checked={ajustes.reducirRazonamiento}
                  onChange={(evento) =>
                    setAjustes({ ...ajustes, reducirRazonamiento: evento.target.checked })
                  }
                />
                <span>Reducir razonamiento (respuestas más rápidas)</span>
              </label>
              <p className="campo__ayuda">
                Pide esfuerzo bajo al modelo. Si el modelo o el gateway no lo admiten, se
                reintenta sin ese ajuste.
              </p>
              {errorModelos && (
                <p className="aviso aviso--error" role="alert">
                  {errorModelos}
                </p>
              )}
              {modelos.length > 0 && !errorModelos && (
                <p className="campo__ayuda">{modelos.length} modelos disponibles.</p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="campo">
              <label htmlFor="anthropic-key">Clave de API de Anthropic</label>
              <input
                id="anthropic-key"
                type={mostrarClave ? 'text' : 'password'}
                value={ajustes.anthropicApiKey}
                onChange={(evento) =>
                  setAjustes({ ...ajustes, anthropicApiKey: evento.target.value })
                }
                placeholder="sk-ant-…"
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            <div className="campo">
              <label htmlFor="anthropic-modelo">Modelo</label>
              <input
                id="anthropic-modelo"
                type="text"
                value={ajustes.anthropicModelo}
                onChange={(evento) =>
                  setAjustes({ ...ajustes, anthropicModelo: evento.target.value })
                }
                placeholder="claude-sonnet-5-5"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </>
        )}

        <label className="interruptor">
          <input
            type="checkbox"
            checked={mostrarClave}
            onChange={(evento) => setMostrarClave(evento.target.checked)}
          />
          <span>Mostrar las claves</span>
        </label>

        <p className="campo__ayuda">
          Las claves se guardan solo en este navegador (`chrome.storage.local`) y nunca se envían
          a un servidor propio.
        </p>
      </section>

      <section className="tarjeta">
        <h2>Consultar CURP</h2>

        <label className="interruptor">
          <input
            type="checkbox"
            checked={ajustes.presionarBuscar}
            onChange={(evento) =>
              setAjustes({ ...ajustes, presionarBuscar: evento.target.checked })
            }
          />
          <span>Presionar "Buscar" automáticamente</span>
        </label>
        <p className="campo__ayuda">
          La extensión rellena la CURP, presiona "Buscar" y lee los datos del
          solicitante. Una CURP suelta no se confirma hasta consultarla. Si aparece un
          captcha, el script se detiene y te avisa: lo resolvés vos a mano.
        </p>
      </section>

      <section className="tarjeta">
        <h2>Ficha de cliente</h2>

        <label className="interruptor">
          <input
            type="checkbox"
            checked={ajustes.guardarDatosSensibles}
            onChange={(evento) =>
              setAjustes({ ...ajustes, guardarDatosSensibles: evento.target.checked })
            }
          />
          <span>Guardar datos sensibles en la ficha (CURP, correo, DN, CP)</span>
        </label>
        <p className="campo__ayuda">
          Desactivado por defecto. Los datos confirmados se mantienen mientras el panel
          esté abierto; activá esta opción para conservarlos al cerrarlo o recargarlo. El
          NIP se guarda en la ficha siempre, para no tener que pedírselo de nuevo al
          cliente; los códigos SMS no se guardan.
        </p>

        <div className="campo campo--separado">
          <label htmlFor="dias-retencion">Borrar fichas sin actividad en</label>
          <div className="fila-campo">
            <input
              id="dias-retencion"
              type="number"
              min={0}
              value={ajustes.diasRetencion}
              onChange={(evento) => {
                const valor = Number.parseInt(evento.target.value, 10);
                setAjustes({
                  ...ajustes,
                  diasRetencion: Number.isNaN(valor) || valor < 0 ? 0 : valor,
                });
              }}
            />
            <span className="campo__ayuda">días (0 = nunca)</span>
          </div>
        </div>
      </section>

      <section className="tarjeta">
        <h2>Privacidad</h2>

        <label className="interruptor">
          <input
            type="checkbox"
            checked={ajustes.enviarDatosPersonales}
            onChange={(evento) =>
              setAjustes({ ...ajustes, enviarDatosPersonales: evento.target.checked })
            }
          />
          <span>Enviar datos personales al modelo (CURP, correo, DN)</span>
        </label>
        <p className="campo__ayuda">
          Desactivado por defecto. Si está desactivado, esos datos se reemplazan por marcadores
          antes de llamar al modelo. El NIP y los códigos SMS nunca se envían, con este ajuste
          activado o no.
        </p>
      </section>

      <div className="acciones-formulario">
        <button type="submit" className="boton boton--primario" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar ajustes'}
        </button>
      </div>

      {mensaje && <p className="aviso aviso--ok">{mensaje}</p>}
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
