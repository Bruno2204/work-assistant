import { useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { cargarAjustes, type Ajustes } from '@/lib/ajustes';
import { cargarPlanes } from '@/lib/almacenamiento';
import { type ChatState, type ClientProfile, type Rama } from '@/lib/chat';
import { detectarEnMensajes, type Deteccion } from '@/lib/detecciones';
import { enmascarar } from '@/lib/enmascarar';
import { tituloPaso } from '@/lib/flujo';
import type { ResultadoCurp } from '@/lib/gobmx';
import { extraerReplyParcial } from '@/lib/llm/parcial';
import type { SugerenciaLLM } from '@/lib/llm/sugerencia';
import {
  aplicarTransicion,
  cambiarPaso,
  cambiarRama,
  sugerirPaso,
  tipificacionSugerida,
  type Transicion,
} from '@/lib/maquinaEstados';
import { cargarPerfil, guardarPerfil, olvidarPerfil, textoFichaParaPrompt } from '@/lib/perfiles';
import {
  esEstadoPanel,
  esResultadoCurp,
  esResultadoInsercion,
  esResultadoRecarga,
  esResultadoResumen,
  esResultadoSugerencia,
  esSugerenciaParcial,
  type EstadoPanel,
} from '@/lib/protocolo';
import type { ResultadoInsercion } from '@/lib/respondio';
import type { Plan } from '@/lib/types';
import { CLAVE_POR_TIPO, DatosDetectados, type ClaveCapturada } from './DatosDetectados';
import { DatosLinea } from './DatosLinea';
import { FichaCliente } from './FichaCliente';
import { PasoFlujo } from './PasoFlujo';

/**
 * Vista de chat: estado de Respond.io, borrador sugerido por IA y inserción
 * en el cuadro de respuesta (M2 + M3).
 */
export function VistaChat() {
  const [estadoPanel, setEstadoPanel] = useState<EstadoPanel | null>(null);
  const [contactoActual, setContactoActual] = useState<string | null>(null);

  const [borrador, setBorrador] = useState('');
  const [sugiriendo, setSugiriendo] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [sugerencia, setSugerencia] = useState<SugerenciaLLM | null>(null);
  const [errorSugerencia, setErrorSugerencia] = useState<string | null>(null);
  const [copiadoTexto, setCopiadoTexto] = useState<string | null>(null);

  const [insertando, setInsertando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoInsercion | null>(null);

  const [perfil, setPerfil] = useState<ClientProfile | null>(null);
  const [ajustes, setAjustes] = useState<Ajustes | null>(null);
  const [resumiendo, setResumiendo] = useState(false);
  const [errorResumen, setErrorResumen] = useState<string | null>(null);
  const [planes, setPlanes] = useState<Plan[]>([]);
  const [consultandoCurp, setConsultandoCurp] = useState<string | null>(null);
  const [recargandoCurp, setRecargandoCurp] = useState(false);
  const [avisoRecarga, setAvisoRecarga] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );
  const [resultadoCurp, setResultadoCurp] = useState<{
    curp: string;
    resultado: ResultadoCurp;
  } | null>(null);
  const [copiadoDato, setCopiadoDato] = useState<string | null>(null);

  const listaMensajes = useRef<HTMLDivElement>(null);
  const solicitudActual = useRef<string | null>(null);

  useEffect(() => {
    let activo = true;

    browser.runtime
      .sendMessage({ tipo: 'panel:pedirEstado' })
      .then((respuesta: unknown) => {
        if (activo && esEstadoPanel(respuesta)) setEstadoPanel(respuesta);
      })
      .catch(() => {
        // El service worker arranca solo; el próximo evento trae el estado.
      });

    const escuchar = (mensaje: unknown) => {
      if (esEstadoPanel(mensaje)) {
        setEstadoPanel(mensaje);
        return;
      }
      if (esSugerenciaParcial(mensaje) && mensaje.solicitudId === solicitudActual.current) {
        setBorrador(extraerReplyParcial(mensaje.texto));
      }
    };
    browser.runtime.onMessage.addListener(escuchar);

    return () => {
      activo = false;
      browser.runtime.onMessage.removeListener(escuchar);
    };
  }, []);

  const estado = estadoPanel?.estado ?? null;
  const contactId = estado?.chat?.contactId ?? null;
  const estadoChat = perfil?.state ?? null;
  const capturadosActuales = estadoChat?.captured ?? {};

  const detecciones = useMemo(
    () => detectarEnMensajes(estado?.mensajes ?? [], estadoChat?.stepId ?? null),
    [estado?.mensajes, estadoChat?.stepId],
  );

  const hayNip = detecciones.some(
    (deteccion) => deteccion.tipo === 'nip' || deteccion.tipo === 'codigo',
  );
  const sugerenciaPaso = estadoChat ? sugerirPaso(estadoChat, { hayNip }) : null;
  const tipificacionFlujo = estadoChat ? tipificacionSugerida(estadoChat) : null;

  // Ajustes (privacidad y retención de la ficha).
  useEffect(() => {
    let activo = true;

    cargarAjustes()
      .then((cargados) => {
        if (activo) setAjustes(cargados);
      })
      .catch(() => {
        // Se usan los valores por defecto.
      });

    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    let activo = true;

    cargarPlanes()
      .then((cargados) => {
        if (activo) setPlanes(cargados.filter((plan) => plan.activo));
      })
      .catch(() => {
        // Sin planes el selector queda vacío.
      });

    return () => {
      activo = false;
    };
  }, []);

  // Cargar la ficha persistente del chat.
  useEffect(() => {
    if (!contactId) {
      setPerfil(null);
      return;
    }

    let activo = true;
    setPerfil(null);

    cargarPerfil(contactId, estado?.chat?.nombre)
      .then((cargado) => {
        if (activo) setPerfil(cargado);
      })
      .catch(() => {
        if (activo) setPerfil(null);
      });

    return () => {
      activo = false;
    };
  }, [contactId, estado?.chat?.nombre]);

  // Persistir la ficha. No se guarda hasta tener los ajustes.
  useEffect(() => {
    if (!perfil || !ajustes) return;

    void guardarPerfil(perfil, {
      guardarDatosSensibles: ajustes.guardarDatosSensibles,
    }).catch(() => {
      // Si falla, el estado sigue funcionando en memoria.
    });
  }, [perfil, ajustes]);

  // Al cambiar de chat se limpia el borrador y se descarta una sugerencia en curso.
  useEffect(() => {
    if (contactId === contactoActual) return;
    solicitudActual.current = null;
    setContactoActual(contactId);
    setSugiriendo(false);
    setSegundos(0);
    setBorrador('');
    setSugerencia(null);
    setErrorSugerencia(null);
    setResultado(null);
    setConsultandoCurp(null);
    setRecargandoCurp(false);
    setAvisoRecarga(null);
    setResultadoCurp(null);
    setCopiadoDato(null);
    setCopiadoTexto(null);
  }, [contactId, contactoActual]);

  // Cronómetro mientras el modelo genera.
  useEffect(() => {
    if (!sugiriendo) {
      setSegundos(0);
      return;
    }

    const inicio = Date.now();
    const intervalo = window.setInterval(() => {
      setSegundos(Math.floor((Date.now() - inicio) / 1000));
    }, 500);

    return () => window.clearInterval(intervalo);
  }, [sugiriendo]);

  // Atajos: Alt+S sugerir, Alt+I insertar (solo con el panel enfocado).
  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if (!evento.altKey || evento.ctrlKey || evento.metaKey) return;

      const objetivo = evento.target;
      if (
        objetivo instanceof HTMLElement &&
        (objetivo.tagName === 'INPUT' ||
          objetivo.tagName === 'TEXTAREA' ||
          objetivo.isContentEditable)
      ) {
        return;
      }

      const tecla = evento.key.toLowerCase();

      if (tecla === 's') {
        evento.preventDefault();
        if (!sugiriendo && estado && estadoChat) void sugerir();
      }

      if (tecla === 'i') {
        evento.preventDefault();
        if (!insertando && borrador.trim()) void insertar();
      }
    }

    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  });

  // Mantener la conversación pegada al mensaje más reciente.
  useEffect(() => {
    const lista = listaMensajes.current;
    if (lista) lista.scrollTop = lista.scrollHeight;
  }, [estado?.mensajes.length, contactId]);

  function actualizar() {
    void browser.runtime
      .sendMessage({ tipo: 'panel:pedirEstado' })
      .then((respuesta: unknown) => {
        if (esEstadoPanel(respuesta)) setEstadoPanel(respuesta);
      })
      .catch(() => {});
  }

  async function enfocar() {
    try {
      const enfocada: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:enfocarPestana',
      });
      if (enfocada !== true) {
        setResultado({
          ok: false,
          motivo: 'No se encontró la pestaña de Respond.io para enfocar.',
        });
      }
    } catch {
      setResultado({ ok: false, motivo: 'No se pudo comunicar con la extensión.' });
    }
  }

  async function sugerir() {
    if (!estado) return;

    const solicitudId = crypto.randomUUID();
    solicitudActual.current = solicitudId;

    setSugiriendo(true);
    setSegundos(0);
    setSugerencia(null);
    setErrorSugerencia(null);
    setResultado(null);
    setBorrador('');

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:sugerir',
        mensajes: estado.mensajes,
        sesion: estado.chat?.contactId ?? 'sin-contacto',
        solicitudId,
        pasoActual: estadoChat?.stepId,
        datosCapturados: estadoChat?.captured,
        fichaCliente: perfil ? textoFichaParaPrompt(perfil) : undefined,
      });

      // Si se cambió de chat mientras tanto, se descarta la respuesta.
      if (solicitudActual.current !== solicitudId) return;

      if (!esResultadoSugerencia(respuesta)) {
        setErrorSugerencia('Respuesta inesperada de la extensión.');
      } else if (respuesta.ok) {
        setSugerencia(respuesta.sugerencia);
        setBorrador(respuesta.sugerencia.reply);
      } else {
        setErrorSugerencia(respuesta.motivo);
        setBorrador('');
      }
    } catch {
      if (solicitudActual.current !== solicitudId) return;
      setErrorSugerencia('No se pudo consultar el modelo.');
      setBorrador('');
    } finally {
      if (solicitudActual.current === solicitudId) {
        solicitudActual.current = null;
        setSugiriendo(false);
      }
    }
  }

  async function copiarTexto(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoTexto(texto);
      window.setTimeout(() => setCopiadoTexto(null), 1500);
    } catch {
      // Si el portapapeles no está disponible, se puede copiar a mano.
    }
  }

  function actualizarPerfil(cambios: Partial<ClientProfile>) {
    setPerfil((previo) =>
      previo
        ? { ...previo, ...cambios, ultimoContactoEn: new Date().toISOString() }
        : previo,
    );
  }

  function actualizarEstado(mutador: (estado: ChatState) => ChatState) {
    setPerfil((previo) => {
      if (!previo) return previo;

      const estadoSiguiente = mutador(previo.state);
      const ahora = new Date().toISOString();
      const cambioPaso = estadoSiguiente.stepId !== previo.state.stepId;
      const tipificacion = cambioPaso ? tipificacionSugerida(estadoSiguiente) : null;

      const historial = cambioPaso
        ? [
            ...previo.historial,
            {
              en: ahora,
              stepId: estadoSiguiente.stepId,
              ...(tipificacion ? { tipificacion } : {}),
            },
          ].slice(-100)
        : previo.historial;

      return {
        ...previo,
        state: estadoSiguiente,
        historial,
        ultimoContactoEn: ahora,
      };
    });
  }

  function confirmarDeteccion(deteccion: Deteccion, claveForzada?: ClaveCapturada) {
    const clave = claveForzada ?? CLAVE_POR_TIPO[deteccion.tipo];
    if (!clave) return;

    actualizarEstado((previo) => {
      const conDato = {
        ...previo,
        captured: { ...previo.captured, [clave]: deteccion.valor },
      };

      // Al confirmar un dato, avanza solo si el flujo ya lo pedía.
      const sugerido = sugerirPaso(conDato, {
        hayNip: deteccion.tipo === 'nip' || deteccion.tipo === 'codigo',
      });

      return sugerido ? { ...conDato, stepId: sugerido } : conDato;
    });
  }

  function manejarCambioPaso(pasoId: string) {
    actualizarEstado((previo) => cambiarPaso(previo, pasoId));
  }

  function manejarCambioRama(rama: Rama | null) {
    actualizarEstado((previo) => cambiarRama(previo, rama));
  }

  function manejarTransicion(transicion: Transicion) {
    actualizarEstado((previo) => aplicarTransicion(previo, transicion));
  }

  function cambiarPlan(planElegido: string) {
    actualizarEstado((previo) => {
      const captured = { ...previo.captured };
      if (planElegido) captured.planElegido = planElegido;
      else delete captured.planElegido;

      return { ...previo, captured };
    });
  }

  function usarSugerencia() {
    if (!sugerenciaPaso) return;
    actualizarEstado((previo) => ({ ...previo, stepId: sugerenciaPaso }));
  }

  function agregarNota(texto: string) {
    const limpia = enmascarar(texto, { enviarDatosPersonales: true }).trim();
    if (!limpia) return;

    setPerfil((previo) =>
      previo
        ? {
            ...previo,
            notas: [
              ...previo.notas,
              {
                id: crypto.randomUUID(),
                texto: limpia,
                creadaEn: new Date().toISOString(),
              },
            ],
            ultimoContactoEn: new Date().toISOString(),
          }
        : previo,
    );
  }

  function editarNota(id: string, texto: string) {
    const limpia = enmascarar(texto, { enviarDatosPersonales: true }).trim();
    if (!limpia) return;

    setPerfil((previo) =>
      previo
        ? {
            ...previo,
            notas: previo.notas.map((nota) =>
              nota.id === id ? { ...nota, texto: limpia } : nota,
            ),
            ultimoContactoEn: new Date().toISOString(),
          }
        : previo,
    );
  }

  function borrarNota(id: string) {
    setPerfil((previo) =>
      previo
        ? {
            ...previo,
            notas: previo.notas.filter((nota) => nota.id !== id),
            ultimoContactoEn: new Date().toISOString(),
          }
        : previo,
    );
  }

  function olvidarCliente() {
    if (!perfil) return;

    const confirmado = window.confirm(
      `¿Olvidar a ${perfil.nombreContacto ?? perfil.contactId}? Se borra la ficha completa y no se puede deshacer.`,
    );
    if (!confirmado) return;

    const contactIdPerfil = perfil.contactId;
    setPerfil(null);
    void olvidarPerfil(contactIdPerfil).catch(() => {});
  }

  async function actualizarResumen(incluirBorrador = false) {
    if (!perfil || !estado) return;

    setResumiendo(true);
    setErrorResumen(null);

    const mensajes =
      incluirBorrador && borrador.trim()
        ? [
            ...estado.mensajes,
            {
              id: `borrador-${Date.now()}`,
              direccion: 'saliente' as const,
              autor: 'agente' as const,
              texto: borrador,
            },
          ]
        : estado.mensajes;

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:resumirPerfil',
        resumenAnterior: perfil.resumen,
        mensajes,
        pasoActual: perfil.state.stepId,
        sesion: perfil.contactId,
      });

      if (esResultadoResumen(respuesta)) {
        if (respuesta.ok) {
          actualizarPerfil({
            resumen: respuesta.resumen,
            resumenActualizadoEn: new Date().toISOString(),
          });
        } else {
          setErrorResumen(respuesta.motivo);
        }
      }
    } catch {
      setErrorResumen('No se pudo actualizar el resumen.');
    } finally {
      setResumiendo(false);
    }
  }

  async function copiarDato(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoDato(texto);
      window.setTimeout(() => setCopiadoDato(null), 1500);
    } catch {
      // Copia manual como alternativa.
    }
  }

  async function recargarCurp() {
    setRecargandoCurp(true);
    setAvisoRecarga(null);

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:recargarCurp',
      });

      if (esResultadoRecarga(respuesta)) {
        if (respuesta.ok) {
          setAvisoRecarga({ ok: true, texto: 'Página de gob.mx recargada.' });
        } else {
          setAvisoRecarga({ ok: false, texto: respuesta.motivo });
        }
      } else {
        setAvisoRecarga({
          ok: false,
          texto: 'No se pudo recargar la página de CURP.',
        });
      }
    } catch {
      setAvisoRecarga({
        ok: false,
        texto: 'No se pudo comunicar con la extensión.',
      });
    } finally {
      setRecargandoCurp(false);
    }
  }

  async function consultarCurp(curp: string) {    setConsultandoCurp(curp);
    setResultadoCurp(null);

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:consultarCurp',
        curp,
      });

      setResultadoCurp({
        curp,
        resultado: esResultadoCurp(respuesta)
          ? respuesta
          : { ok: false, motivo: 'Respuesta inesperada de la extensión.' },
      });
    } catch {
      setResultadoCurp({
        curp,
        resultado: { ok: false, motivo: 'No se pudo comunicar con la extensión.' },
      });
    } finally {
      setConsultandoCurp(null);
    }
  }

  async function insertarEnRespondio(texto: string): Promise<ResultadoInsercion> {
    setInsertando(true);
    setResultado(null);

    let resultadoInsercion: ResultadoInsercion;

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:insertar',
        texto,
      });

      resultadoInsercion = esResultadoInsercion(respuesta)
        ? respuesta
        : { ok: false, motivo: 'Respuesta inesperada de la extensión.' };
    } catch {
      resultadoInsercion = { ok: false, motivo: 'No se pudo comunicar con la extensión.' };
    } finally {
      setInsertando(false);
    }

    setResultado(resultadoInsercion);
    return resultadoInsercion;
  }

  async function insertar() {
    const resultadoInsercion = await insertarEnRespondio(borrador);

    // El resumen se actualiza solo cuando el borrador se insertó.
    if (resultadoInsercion.ok) void actualizarResumen(true);
  }

  if (!estadoPanel) {
    return <p className="cargando">Conectando con Respond.io…</p>;
  }

  if (!estadoPanel.esRespondio) {
    return (
      <section className="tarjeta">
        <h2>Chat actual</h2>
        <p className="vacio">
          Abrí Respond.io en la pestaña activa. El panel muestra el chat que estás mirando.
        </p>
      </section>
    );
  }

  if (!estado) {
    return (
      <section className="tarjeta">
        <h2>Chat actual</h2>
        <p className="vacio">
          No pude leer la página de Respond.io. Puede estar cargando o el content script no está
          conectado.
        </p>
        <p className="campo__ayuda">Si el problema sigue, recargá la pestaña (F5).</p>
        <button type="button" className="boton" onClick={actualizar}>
          Reintentar
        </button>
      </section>
    );
  }

  return (
    <>
      {perfil ? (
        <FichaCliente
          perfil={perfil}
          nombreChat={estado.chat?.nombre ?? ''}
          cantidadMensajes={estado.mensajes.length}
          esPestanaActiva={estadoPanel.esPestanaActiva}
          resumiendo={resumiendo}
          errorResumen={errorResumen}
          planes={planes}
          onEnfocar={() => void enfocar()}
          onActualizar={actualizar}
          onAgregarNota={agregarNota}
          onEditarNota={editarNota}
          onBorrarNota={borrarNota}
          onCambiarPlan={cambiarPlan}
          onActualizarResumen={() => void actualizarResumen()}
          onOlvidar={olvidarCliente}
        />
      ) : (
        <section className="tarjeta chat-cabecera">
          <div>
            <p className="chat-nombre">{estado.chat?.nombre ?? 'Chat sin identificar'}</p>
            <p className="plan__meta">
              ID {estado.chat?.contactId ?? '—'} · {estado.mensajes.length} mensajes
            </p>
          </div>
          <div className="chat-acciones">
            {!estadoPanel.esPestanaActiva && (
              <button type="button" className="boton-icono" onClick={() => void enfocar()}>
                Ir a Respond.io
              </button>
            )}
            <button type="button" className="boton-icono" onClick={actualizar}>
              Actualizar
            </button>
          </div>
        </section>
      )}

      <section className="tarjeta">
        <h2>Datos detectados</h2>
        <DatosDetectados
          detecciones={detecciones}
          capturados={capturadosActuales}
          consultandoCurp={consultandoCurp}
          recargandoCurp={recargandoCurp}
          resultadoCurp={resultadoCurp}
          avisoRecarga={avisoRecarga}
          copiado={copiadoDato}
          onConfirmar={confirmarDeteccion}
          onCopiar={(texto) => void copiarDato(texto)}
          onConsultarCurp={(curp) => void consultarCurp(curp)}
          onRecargarCurp={() => void recargarCurp()}
        />
      </section>

      {estadoChat && (
        <>
          <DatosLinea
            key={`linea-${estadoChat.contactId}`}
            capturados={estadoChat.captured}
            lineaNueva={estadoChat.branch === 'linea_nueva'}
            onInsertarMensaje={insertarEnRespondio}
          />
        </>
      )}

      {estadoChat ? (
        <PasoFlujo
          estado={estadoChat}
          sugerencia={sugerenciaPaso}
          tipificacion={tipificacionFlujo}
          copiado={copiadoTexto}
          onCambiarPaso={manejarCambioPaso}
          onCambiarRama={manejarCambioRama}
          onAplicarTransicion={manejarTransicion}
          onUsarSugerencia={usarSugerencia}
          onCopiar={(texto) => void copiarTexto(texto)}
        />
      ) : (
        <p className="cargando">Cargando paso del flujo…</p>
      )}

      {estado.problemas.length > 0 && (
        <div className="aviso aviso--error" role="alert">
          <strong>Modo descubrimiento:</strong> no encontré algunos elementos.
          <ul className="aviso__lista">
            {estado.problemas.map((problema) => (
              <li key={problema}>{problema}</li>
            ))}
          </ul>
          <p className="aviso__nota">
            Pegame el HTML del contenedor que falta y ajusto los selectores.
          </p>
        </div>
      )}

      <section className="tarjeta">
        <div className="card-cabecera">
          <h2>Borrador de respuesta</h2>
          <button
            type="button"
            className="boton boton--chico"
            onClick={() => void sugerir()}
            disabled={sugiriendo || estado.mensajes.length === 0 || !estadoChat}
            title="Sugerir respuesta (Alt+S)"
          >
            {sugiriendo ? `Generando… ${segundos}s` : 'Sugerir respuesta'}
          </button>
        </div>

        {estado.mensajes.length === 0 && (
          <p className="campo__ayuda">Necesito al menos un mensaje visible para poder sugerir.</p>
        )}

        {errorSugerencia && (
          <p className="aviso aviso--error" role="alert">
            {errorSugerencia}
          </p>
        )}

        <div className="campo">
          <label htmlFor="borrador">Borrador editable</label>
          <textarea
            id="borrador"
            rows={6}
            value={borrador}
            readOnly={sugiriendo}
            onChange={(evento) => setBorrador(evento.target.value)}
            placeholder="Generá una sugerencia o escribí el mensaje a mano. No se envía hasta que lo insertes y presiones Enviar en Respond.io."
          />
          {sugiriendo && (
            <p className="campo__ayuda">Vista previa: el texto se completa mientras llega.</p>
          )}
        </div>

        {sugerencia?.needs_human_review && (
          <p className="aviso aviso--error">
            <strong>Revisar antes de enviar:</strong>{' '}
            {sugerencia.review_reason || 'el modelo pidió revisión humana.'}
          </p>
        )}

        {sugerencia && sugerencia.alternativas.length > 0 && (
          <div className="alternativas">
            <span className="campo__ayuda">Alternativas:</span>
            {sugerencia.alternativas.map((alternativa) => (
              <button
                key={alternativa}
                type="button"
                className="boton boton--chico"
                title={alternativa}
                onClick={() => setBorrador(alternativa)}
              >
                {alternativa.length > 60 ? `${alternativa.slice(0, 60)}…` : alternativa}
              </button>
            ))}
          </div>
        )}

        {sugerencia && (
          <div className="meta-sugerencia">
            <p>
              <strong>Paso sugerido:</strong> {tituloPaso(sugerencia.paso_sugerido)}
              <button
                type="button"
                className="boton-icono"
                onClick={() => manejarCambioPaso(sugerencia.paso_sugerido)}
              >
                Usar este paso
              </button>
            </p>
            {sugerencia.tipificacion_sugerida && (
              <p>
                <strong>Tipificación:</strong> {sugerencia.tipificacion_sugerida}
                <button
                  type="button"
                  className="boton-icono"
                  onClick={() =>
                    void copiarTexto(sugerencia.tipificacion_sugerida ?? '')
                  }
                >
                  {copiadoTexto === sugerencia.tipificacion_sugerida ? 'Copiado' : 'Copiar'}
                </button>
              </p>
            )}
          </div>
        )}

        <div className="acciones-formulario">
          <button
            type="button"
            className="boton boton--primario"
            onClick={() => void insertar()}
            disabled={insertando || !borrador.trim() || !estado.selectores.cuadroRedaccion}
            title="Insertar en Respond.io (Alt+I)"
          >
            {insertando ? 'Insertando…' : 'Insertar en Respond.io'}
          </button>
        </div>

        <p className="campo__ayuda">
          Solo escribe en el cuadro; no envía. Verificamos que el botón Enviar se habilite.
          Atajos: <strong>Alt+S</strong> sugerir · <strong>Alt+I</strong> insertar.
        </p>

        {resultado &&
          (resultado.ok ? (
            <p className={`aviso ${resultado.enviarHabilitado ? 'aviso--ok' : 'aviso--error'}`}>
              {resultado.enviarHabilitado
                ? 'Texto insertado. El botón Enviar quedó habilitado.'
                : 'Texto insertado, pero el botón Enviar no se habilitó. Revisá el cuadro.'}
            </p>
          ) : (
            <p className="aviso aviso--error">{resultado.motivo}</p>
          ))}
      </section>

      <details
        className="tarjeta mensajes-recientes"
        onToggle={(evento) => {
          if (!evento.currentTarget.open) return;
          const lista = listaMensajes.current;
          if (lista) lista.scrollTop = lista.scrollHeight;
        }}
      >
        <summary>Mensajes recientes ({estado.mensajes.length})</summary>
        <div className="mensajes" ref={listaMensajes}>
          {estado.mensajes.length === 0 ? (
            <p className="vacio">No hay mensajes visibles todavía.</p>
          ) : (
            estado.mensajes.map((mensaje) => (
              <div key={mensaje.id} className={`burbuja burbuja--${mensaje.direccion}`}>
                <span className="burbuja__autor">
                  {mensaje.direccion === 'entrante' ? 'Cliente' : 'Tú'}
                </span>
                <p>{mensaje.texto}</p>
              </div>
            ))
          )}
        </div>
      </details>

      <details className="detalle-selectores">
        <summary>Estado de selectores</summary>
        <ul className="lista-estado">
          <li className={estado.selectores.contacto ? 'ok' : ''}>Chat activo</li>
          <li className={estado.selectores.mensajes ? 'ok' : ''}>Hilo de mensajes</li>
          <li className={estado.selectores.cuadroRedaccion ? 'ok' : ''}>Cuadro de redacción</li>
          <li className={estado.selectores.botonEnviar ? 'ok' : ''}>Botón de enviar</li>
        </ul>
      </details>
    </>
  );
}
