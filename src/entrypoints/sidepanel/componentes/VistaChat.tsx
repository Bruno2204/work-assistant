import { useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { cargarAjustes, type Ajustes } from '@/lib/ajustes';
import { cargarPlanes, cargarReglas } from '@/lib/almacenamiento';
import { esResultadoCp, type ResultadoCp } from '@/lib/cac';
import { type ChatState, type ClientProfile } from '@/lib/chat';
import {
  detectarDatos,
  detectarEnMensajes,
  modalidadConfirmadaDeTexto,
  pasoConfirmadoDeTexto,
  type Deteccion,
} from '@/lib/detecciones';
import { enmascarar } from '@/lib/enmascarar';
import {
  MENSAJE_CORREO_ESIM,
  MENSAJE_EXTRANJERO,
  MENSAJE_MENOR_EDAD,
  MENSAJE_PASAPORTE,
  MENSAJE_TITULAR_ALTERNO,
  MENSAJE_TITULAR_DISTINTO,
  esPrepagoPorta,
  esPasoDeCac,
  renderMensaje,
  tituloPaso,
} from '@/lib/flujo';
import { esCorreoEsimValido } from '@/lib/correoEsim';
import { edadDesdeTexto } from '@/lib/edad';
import { detectarFollowsEnviados, followPendiente } from '@/lib/follows';
import type { Identificacion } from '@/lib/identificacion';
import { esExtranjero } from '@/lib/nacionalidad';
import type { ReglaFlujo } from '@/lib/reglas';
import { extraerReplyParcial } from '@/lib/llm/parcial';
import type { SugerenciaLLM } from '@/lib/llm/sugerencia';
import {
  aplicarTransicion,
  cambiarModalidad,
  cambiarPaso,
  cambiarProducto,
  cambiarRama,
  corregirRamaPorDn,
  PASOS_FASE1,
  pasoPorDatosCapturados,
  productoDeOferta,
  productoPrepagoParaEstado,
  solicitudPortabilidadPendiente,
  sugerirPaso,
  tipificacionSugerida,
  type Transicion,
} from '@/lib/maquinaEstados';
import { cargarPerfil, guardarPerfil, olvidarPerfil, textoFichaParaPrompt } from '@/lib/perfiles';
import { detectarPlanes } from '@/lib/planes';
import { buscarPlan, esEsim, etiquetaProducto } from '@/lib/producto';
import {
  esEstadoPanel,
  esResultadoCurp,
  esResultadoInsercion,
  esResultadoResumen,
  esResultadoSugerencia,
  esSugerenciaParcial,
  type EstadoPanel,
} from '@/lib/protocolo';
import type { DatosCurpPagina, ResultadoCurp } from '@/lib/gobmx';
import type { ResultadoInsercion } from '@/lib/respondio';
import type { Plan, Producto } from '@/lib/types';
import { AvisoRegla } from './AvisoRegla';
import {
  CLAVE_POR_TIPO,
  deteccionesVisibles,
  pideCodigoPostal,
  type ClaveCapturada,
} from '@/lib/deteccionesVisibles';
import { DatosCac } from './DatosCac';
import { DatosDetectados } from './DatosDetectados';
import { DatosManuales, type ClaveDatoManual } from './DatosManuales';
import { FichaCliente } from './FichaCliente';
import { PasoFlujo } from './PasoFlujo';

type SeccionSinRespondio = 'planes' | 'clientes' | 'reglas' | 'faq' | 'ajustes';

/** Última consulta de CURP hecha desde el panel. */
type CurpConsultada = {
  curp: string;
  /** Chat en el que se consultó: no se aplica en otro chat. */
  contacto: string | null;
  resultado: ResultadoCurp;
};

/** Pasos de datos personales que no pueden ir antes de la fase 1. */
const PASOS_DE_DATOS = new Set(['s_datos_personales']);

type Props = {
  onIrASeccion?: (seccion: SeccionSinRespondio) => void;
};

/**
 * Vista de chat: estado de Respond.io, borrador sugerido por IA y inserción
 * en el cuadro de respuesta (M2 + M3).
 */
export function VistaChat({ onIrASeccion }: Props = {}) {
  const [estadoPanel, setEstadoPanel] = useState<EstadoPanel | null>(null);
  const [contactoActual, setContactoActual] = useState<string | null>(null);

  const [borrador, setBorrador] = useState('');
  const [instruccionIA, setInstruccionIA] = useState('');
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
  const [planes, setPlanes] = useState<Plan[]>([]);
  const [reglas, setReglas] = useState<ReglaFlujo[]>([]);
  const [consultandoCurp, setConsultandoCurp] = useState<string | null>(null);
  const [recargandoCurp, setRecargandoCurp] = useState(false);
  const [resultadoCurp, setResultadoCurp] = useState<CurpConsultada | null>(null);
  const [consultandoCp, setConsultandoCp] = useState<string | null>(null);
  const [resultadoCp, setResultadoCp] = useState<{
    cp: string;
    resultado: ResultadoCp;
  } | null>(null);
  const [insertandoCorreoEsim, setInsertandoCorreoEsim] = useState(false);
  const [resultadoCorreoEsim, setResultadoCorreoEsim] =
    useState<ResultadoInsercion | null>(null);
  const [copiadoDato, setCopiadoDato] = useState<string | null>(null);
  const [ahoraFollow, setAhoraFollow] = useState(() => Date.now());

  const listaMensajes = useRef<HTMLDivElement>(null);
  const solicitudActual = useRef<string | null>(null);
  const curpAplicada = useRef<CurpConsultada | null>(null);
  const modalidadAplicada = useRef<string | null>(null);
  const pasoSincronizado = useRef<string | null>(null);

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
  const correoEsimInvalido =
    estadoChat &&
    esEsim(estadoChat) &&
    estadoChat.captured.correo &&
    !esCorreoEsimValido(estadoChat.captured.correo)
      ? estadoChat.captured.correo
      : null;

  // El CP solo aplica a entrega en CAC. En eSIM no se muestra nada de CAC,
  // aunque quede una consulta anterior en memoria.
  const necesitaCp = pideCodigoPostal(
    estadoChat?.producto ?? null,
    estadoChat?.modalidad ?? null,
  );
  const resultadoCpVisible = necesitaCp ? resultadoCp : null;
  // Una consulta de CURP solo vale para el chat en el que se hizo.
  const resultadoCurpVisible =
    resultadoCurp && resultadoCurp.contacto === contactId ? resultadoCurp : null;
  const cantidadCacs =
    resultadoCpVisible?.resultado.ok === true
      ? resultadoCpVisible.resultado.cacs.length
      : null;

  // Follow de seguimiento: solo después de 5 minutos sin respuesta del cliente.
  const follow = estadoChat
    ? followPendiente({
        mensajes: estado?.mensajes ?? [],
        captured: estadoChat.captured,
        producto: estadoChat.producto,
        planElegido: estadoChat.captured.planElegido,
        enviados: estadoChat.followsEnviados,
        ahora: ahoraFollow,
      })
    : null;

  useEffect(() => {
    if (!necesitaCp) setResultadoCp(null);
  }, [necesitaCp]);

  const detecciones = useMemo(() => {
    const paso = estadoChat?.stepId ?? null;
    const mensajes = estado?.mensajes ?? [];
    const comentarios = estado?.comentarios ?? [];
    const deMensajes = detectarEnMensajes(mensajes, paso);
    const deComentarios = [...comentarios]
      .reverse()
      .flatMap((texto) => detectarDatos(texto, { pasoActual: paso }));

    const vistos = new Set(
      deMensajes.map((deteccion) => `${deteccion.tipo}:${deteccion.valor}`),
    );
    const extras = deComentarios.filter((deteccion) => {
      const clave = `${deteccion.tipo}:${deteccion.valor}`;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    });

    // El plan se busca contra la base editable, no con una lista fija.
    const planesEncontrados = new Map<string, Plan>();
    for (const texto of [
      ...mensajes.map((mensaje) => mensaje.texto),
      ...comentarios,
    ]) {
      for (const plan of detectarPlanes(texto, planes)) {
        planesEncontrados.set(plan.id, plan);
      }
    }

    const dePlanes: Deteccion[] = [...planesEncontrados.values()].map((plan) => ({
      tipo: 'plan',
      valor: plan.nombre,
      contextual: false,
    }));

    return [...deMensajes, ...extras, ...dePlanes];
  }, [estado?.mensajes, estado?.comentarios, estadoChat?.stepId, planes]);

  // El mensaje canónico más reciente que ya define la modalidad ("equipo
  // compatible con eSIM" o "no contamos con compatibilidad... SIM física").
  const modalidadConfirmada = useMemo(() => {
    for (const mensaje of [...(estado?.mensajes ?? [])].reverse()) {
      const modalidad = modalidadConfirmadaDeTexto(mensaje.texto);
      if (modalidad) return { modalidad, mensajeId: mensaje.id };
    }
    return null;
  }, [estado?.mensajes]);

  // Detección del mensaje de datos de facturación: el paso pasa solo a
  // Facturación y cierre cuando el agente lo envía.
  const pasoConfirmado = useMemo(() => {
    for (const mensaje of [...(estado?.mensajes ?? [])].reverse()) {
      if (mensaje.direccion !== 'saliente') continue;
      const paso = pasoConfirmadoDeTexto(mensaje.texto);
      if (paso) return { paso, mensajeId: mensaje.id };
    }
    return null;
  }, [estado?.mensajes]);

  const hayNip = detecciones.some(
    (deteccion) => deteccion.tipo === 'nip' || deteccion.tipo === 'codigo',
  );
  const hayDeteccionesPendientes =
    deteccionesVisibles(
      detecciones,
      capturadosActuales,
      estadoChat?.producto ?? null,
      estadoChat?.branch ?? null,
      estadoChat?.modalidad ?? null,
    ).length > 0;
  // Si ya hay datos personales en el chat, no se retrocede a la fase 1.
  const hayDatosPersonalesDetectados = detecciones.some((deteccion) =>
    ['curp', 'nombre', 'nacionalidad', 'fechaNacimiento', 'correo', 'cp'].includes(
      deteccion.tipo,
    ),
  );
  const sugerenciaPaso = estadoChat ? sugerirPaso(estadoChat, { hayNip }) : null;
  const tipificacionFlujo = estadoChat ? tipificacionSugerida(estadoChat) : null;
  // El comentario de CURP viene formateado del gobierno: se confirma solo.
  const bloqueCurpDetectado = detecciones.find(
    (deteccion) => deteccion.tipo === 'curp' && deteccion.bloqueCurp,
  )?.bloqueCurp;

  // Nacionalidad y fecha de nacimiento se guardan solas, sin pedir confirmar.
  const nacionalidadDetectada = detecciones.find(
    (deteccion) => deteccion.tipo === 'nacionalidad',
  )?.valor;
  const fechaNacimientoDetectada = detecciones.find(
    (deteccion) => deteccion.tipo === 'fechaNacimiento',
  )?.valor;

  const nacionalidad =
    estadoChat?.captured.nacionalidad ?? nacionalidadDetectada;
  const fechaNacimiento =
    estadoChat?.captured.fechaNacimiento ?? fechaNacimientoDetectada;
  const extranjero = esExtranjero(nacionalidad);
  const edad = fechaNacimiento ? edadDesdeTexto(fechaNacimiento) : null;
  const menorEdad = edad !== null && edad < 18;
  const identificacion = estadoChat?.captured.identificacion;
  const sinIdentificacion = !extranjero && identificacion === 'ninguna';
  const extranjeroSinResidencia = extranjero && identificacion === 'ninguna';
  const extranjeroSoloResidencia = extranjero && identificacion === 'residencia';

  const reglaExtranjero = reglas.find(
    (regla) => regla.tipo === 'nacionalidad_extranjera',
  );
  const reglaMenor = reglas.find((regla) => regla.tipo === 'menor_edad');
  const reglaTitular = reglas.find((regla) => regla.tipo === 'titular_distinto');
  const reglaSinIdentificacion = reglas.find(
    (regla) => regla.tipo === 'sin_identificacion',
  );
  const reglaAlterno = reglas.find((regla) => regla.tipo === 'titular_alterno');

  const mensajeExtranjero =
    reglaExtranjero?.mensaje.trim() || MENSAJE_EXTRANJERO;
  const mensajeMenor = reglaMenor?.mensaje.trim() || MENSAJE_MENOR_EDAD;
  const mensajeTitular = renderMensaje(
    reglaTitular?.mensaje.trim() || MENSAJE_TITULAR_DISTINTO,
    { nombreTitular: estadoChat?.captured.nombreTitular },
  );
  const mensajePasaporte =
    reglaSinIdentificacion?.mensaje.trim() || MENSAJE_PASAPORTE;
  const mensajeAlterno = reglaAlterno?.mensaje.trim() || MENSAJE_TITULAR_ALTERNO;

  const mostrarTitular = estadoChat?.captured.titularDistinto === true;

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

  useEffect(() => {
    let activo = true;

    cargarReglas()
      .then((cargadas) => {
        if (activo) setReglas(cargadas.filter((regla) => regla.activa));
      })
      .catch(() => {
        // Sin reglas se usan los mensajes por defecto.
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

  // Los follows que ya aparecen en el chat se recuerdan en la ficha para no
  // volver a ofrecerlos aunque queden fuera de los últimos 20 mensajes.
  const followsDetectados = useMemo(
    () => detectarFollowsEnviados(estado?.mensajes ?? []),
    [estado?.mensajes],
  );

  useEffect(() => {
    if (!perfil || followsDetectados.length === 0) return;

    const guardados = new Set(perfil.state.followsEnviados ?? []);
    const faltan = followsDetectados.filter((clave) => !guardados.has(clave));
    if (faltan.length === 0) return;

    actualizarEstado((previo) => ({
      ...previo,
      followsEnviados: [
        ...new Set([...(previo.followsEnviados ?? []), ...faltan]),
      ],
    }));
  }, [perfil, followsDetectados]);

  // Los mensajes canónicos del agente ("equipo compatible con eSIM" o "no
  // contamos con compatibilidad... SIM física") ya confirman la modalidad: se
  // aplican solos, sin pedir confirmación, y el paso sigue el flujo.
  useEffect(() => {
    if (!perfil || !modalidadConfirmada) return;

    const clave = `${perfil.contactId}:${modalidadConfirmada.mensajeId}`;
    if (modalidadAplicada.current === clave) return;
    modalidadAplicada.current = clave;

    if (perfil.state.modalidad === modalidadConfirmada.modalidad) return;

    actualizarEstado((previo) => {
      const siguiente = conEtiquetaProducto(
        cambiarModalidad(previo, modalidadConfirmada.modalidad),
      );
      const sugerido = sugerirPaso(siguiente);
      return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
    });
  }, [perfil, modalidadConfirmada]);

  // El mensaje canónico de datos de facturación ya pide el cierre: el paso
  // pasa solo a Facturación y cierre, sin esperar confirmación manual.
  useEffect(() => {
    if (!perfil || !pasoConfirmado) return;

    const clave = `${perfil.contactId}:${pasoConfirmado.mensajeId}`;
    if (pasoSincronizado.current === clave) return;
    pasoSincronizado.current = clave;

    if (perfil.state.stepId === pasoConfirmado.paso) return;

    actualizarEstado((previo) =>
      previo.stepId === pasoConfirmado.paso
        ? previo
        : cambiarPaso(previo, pasoConfirmado.paso),
    );
  }, [perfil, pasoConfirmado]);

  // El bloque de CURP pegado (comentario naranja) se confirma directamente:
  // son datos del gobierno y no hace falta que el agente los revise uno por uno.
  useEffect(() => {
    if (!perfil || !bloqueCurpDetectado) return;

    const actual = perfil.state.captured;
    if (actual.curp && actual.curp !== bloqueCurpDetectado.curp) return;

    const yaCompleto =
      actual.curp === bloqueCurpDetectado.curp &&
      Boolean(actual.nombreTitular) &&
      (!bloqueCurpDetectado.nacionalidad || Boolean(actual.nacionalidad)) &&
      (!bloqueCurpDetectado.fechaNacimiento || Boolean(actual.fechaNacimiento));
    if (yaCompleto) return;

    actualizarEstado((previo) => {
      const previoCapturado = previo.captured;
      if (previoCapturado.curp && previoCapturado.curp !== bloqueCurpDetectado.curp) {
        return previo;
      }

      const captured = { ...previoCapturado, curp: bloqueCurpDetectado.curp };

      if (!captured.nombreTitular) {
        captured.nombreTitular = bloqueCurpDetectado.nombreCompleto;
      }
      if (bloqueCurpDetectado.nacionalidad && !captured.nacionalidad) {
        captured.nacionalidad = bloqueCurpDetectado.nacionalidad;
      }
      if (bloqueCurpDetectado.fechaNacimiento && !captured.fechaNacimiento) {
        captured.fechaNacimiento = bloqueCurpDetectado.fechaNacimiento;
      }

      // Igual que al confirmar a mano: el paso actual sigue a los datos capturados.
      const siguiente: ChatState = { ...previo, captured };
      const sugerido = sugerirPaso(siguiente);

      return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
    });
  }, [perfil, bloqueCurpDetectado]);

  // Los datos de una consulta a gob.mx se aplican una sola vez por consulta,
  // en cuanto la ficha está cargada. No se reaplican para no pisar una
  // corrección manual posterior.
  useEffect(() => {
    if (!perfil || !resultadoCurpVisible) return;
    if (curpAplicada.current === resultadoCurpVisible) return;

    const { resultado } = resultadoCurpVisible;
    if (!resultado.ok || !resultado.datos) return;

    curpAplicada.current = resultadoCurpVisible;
    aplicarDatosCurp(resultado.datos);
  }, [perfil, resultadoCurpVisible]);

  // Nacionalidad y fecha de nacimiento del bloque de CURP se guardan solas:
  // solo sirven para avisar de extranjeros y de menores de edad. Si no aplica
  // ninguna regla, el panel queda callado.
  useEffect(() => {
    if (!perfil) return;

    const actual = perfil.state.captured;
    const faltaNacionalidad =
      Boolean(nacionalidadDetectada) &&
      actual.nacionalidad !== nacionalidadDetectada;
    const faltaFecha =
      Boolean(fechaNacimientoDetectada) &&
      actual.fechaNacimiento !== fechaNacimientoDetectada;
    if (!faltaNacionalidad && !faltaFecha) return;

    actualizarEstado((previo) => {
      const captured = { ...previo.captured };
      if (nacionalidadDetectada) captured.nacionalidad = nacionalidadDetectada;
      if (fechaNacimientoDetectada) {
        captured.fechaNacimiento = fechaNacimientoDetectada;
      }
      return { ...previo, captured };
    });
  }, [perfil, nacionalidadDetectada, fechaNacimientoDetectada]);

  // Corrige fichas viejas que quedaron en datos personales con solo producto y DN.
  useEffect(() => {
    if (!perfil || hayDatosPersonalesDetectados) return;
    if (!PASOS_DE_DATOS.has(perfil.state.stepId)) return;
    if (solicitudPortabilidadPendiente(perfil.state) !== 'p_linea_activa') return;

    actualizarEstado((previo) =>
      previo.stepId === 'p_linea_activa'
        ? previo
        : { ...previo, stepId: 'p_linea_activa' },
    );
  }, [perfil, hayDatosPersonalesDetectados]);

  // Los datos ya confirmados mandan: si la ficha quedó en fase 1 pero ya hay
  // datos personales capturados, el paso se sincroniza solo y no se vuelve a
  // pedir la línea activa ni el NIP.
  useEffect(() => {
    if (!perfil || !PASOS_FASE1.has(perfil.state.stepId)) return;

    const sugerido = pasoPorDatosCapturados(perfil.state);
    if (!sugerido || sugerido === perfil.state.stepId) return;

    actualizarEstado((previo) => {
      const siguiente = pasoPorDatosCapturados(previo);
      return siguiente && siguiente !== previo.stepId
        ? { ...previo, stepId: siguiente }
        : previo;
    });
  }, [perfil]);

  // Al cambiar de chat se limpia el borrador y se descarta una sugerencia en curso.
  useEffect(() => {
    if (contactId === contactoActual) return;
    solicitudActual.current = null;
    setContactoActual(contactId);
    setSugiriendo(false);
    setSegundos(0);
    setBorrador('');
    setInstruccionIA('');
    setSugerencia(null);
    setErrorSugerencia(null);
    setResultado(null);
    setConsultandoCurp(null);
    setRecargandoCurp(false);
    setResultadoCurp(null);
    curpAplicada.current = null;
    setCopiadoDato(null);
    setCopiadoTexto(null);
  }, [contactId, contactoActual]);

  // Escritura de Producto desactivada a pedido (2026-11-25). El escritor
  // seguro queda en `src/content/campoProducto.ts` para una futura reactivación.

  // Reloj para que el botón de follow aparezca solo al cumplirse los 5 minutos.
  useEffect(() => {
    const intervalo = window.setInterval(() => setAhoraFollow(Date.now()), 10_000);
    return () => window.clearInterval(intervalo);
  }, []);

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
        producto: estadoChat?.producto,
        datosCapturados: estadoChat?.captured,
        fichaCliente: perfil ? textoFichaParaPrompt(perfil) : undefined,
        instruccion: instruccionIA.trim() || undefined,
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

  /** Sincroniza la etiqueta visible del campo Producto con el estado. */
  function conEtiquetaProducto(estado: ChatState): ChatState {
    const etiqueta = etiquetaProducto(estado, planes);
    if (!etiqueta) return estado;
    return {
      ...estado,
      captured: { ...estado.captured, productoTexto: etiqueta },
    };
  }

  /** Aplica el plan elegido y, si corresponde, también el tipo de producto. */
  function conPlanElegido(estado: ChatState, planElegido: string): ChatState {
    let siguiente: ChatState = {
      ...estado,
      captured: { ...estado.captured, planElegido },
    };

    const plan = buscarPlan(planElegido, planes);
    if (planElegido.trim().toLowerCase() === 'prepago') {
      // La variante de prepago la decide la rama y la entrega ya confirmadas.
      siguiente = cambiarProducto(siguiente, productoPrepagoParaEstado(siguiente));
    } else if (plan?.tipo) {
      siguiente = cambiarProducto(
        siguiente,
        productoDeOferta(plan.tipo, siguiente),
      );
    }

    return conEtiquetaProducto(siguiente);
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
    // "Recarga/recargas" detecta prepago; se puede cambiar a otra variante después.
    if (deteccion.tipo === 'prepago') {
      actualizarEstado((previo) => {
        let siguiente = cambiarProducto(previo, productoPrepagoParaEstado(previo));
        siguiente = siguiente.captured.planElegido
          ? conEtiquetaProducto(siguiente)
          : conPlanElegido(siguiente, 'Prepago');
        const sugerido = sugerirPaso(siguiente);
        return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
      });
      return;
    }

    if (deteccion.tipo === 'plan') {
      actualizarEstado((previo) => {
        const siguiente = conPlanElegido(previo, deteccion.valor);
        const sugerido = sugerirPaso(siguiente);
        return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
      });
      return;
    }

    if (deteccion.tipo === 'linea_nueva') {
      actualizarEstado((previo) => {
        // `cambiarRama` ajusta sola la variante de prepago si ya estaba marcada.
        const siguiente = conEtiquetaProducto(cambiarRama(previo, 'linea_nueva'));
        const sugerido = sugerirPaso(siguiente);
        return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
      });
      return;
    }

    if (deteccion.tipo === 'esim' || deteccion.tipo === 'cac') {
      actualizarEstado((previo) => {
        const siguiente = conEtiquetaProducto(
          cambiarModalidad(previo, deteccion.tipo === 'esim' ? 'esim' : 'cac'),
        );
        const sugerido = sugerirPaso(siguiente);
        return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
      });
      return;
    }

    const clave = claveForzada ?? CLAVE_POR_TIPO[deteccion.tipo];
    if (!clave) return;

    // Si se confirma una CURP de un bloque formateado, se guardan todos sus datos.
    const bloque =
      deteccion.tipo === 'curp' && !claveForzada ? deteccion.bloqueCurp : undefined;

    actualizarEstado((previo) => {
      const captured = { ...previo.captured, [clave]: deteccion.valor };

      if (bloque) {
        captured.curp = bloque.curp;
        captured.nombreTitular = bloque.nombreCompleto;
        if (bloque.nacionalidad) captured.nacionalidad = bloque.nacionalidad;
        if (bloque.fechaNacimiento) {
          captured.fechaNacimiento = bloque.fechaNacimiento;
        }
      }

      // Tener el NIP implica que la línea está activa.
      if (
        (deteccion.tipo === 'nip' || deteccion.tipo === 'codigo') &&
        (previo.branch === 'portabilidad' || esPrepagoPorta(previo.producto))
      ) {
        captured.lineaActiva = true;
      }

      // Un DN a portar manda sobre la rama: línea nueva se corrige a porta.
      const conDato: ChatState =
        clave === 'dn'
          ? corregirRamaPorDn({ ...previo, captured })
          : { ...previo, captured };

      // Al confirmar un dato, avanza solo si el flujo ya lo pedía.
      const conEtiqueta = conEtiquetaProducto(conDato);
      const sugerido = sugerirPaso(conEtiqueta, {
        hayNip: deteccion.tipo === 'nip' || deteccion.tipo === 'codigo',
      });

      return sugerido ? { ...conEtiqueta, stepId: sugerido } : conEtiqueta;
    });
  }

  function manejarCambioPaso(pasoId: string) {
    actualizarEstado((previo) => cambiarPaso(previo, pasoId));
  }

  function manejarTransicion(transicion: Transicion) {
    actualizarEstado((previo) =>
      conEtiquetaProducto(aplicarTransicion(previo, transicion)),
    );
  }

  function cambiarPlan(planElegido: string) {
    actualizarEstado((previo) => {
      if (!planElegido) {
        const captured = { ...previo.captured };
        delete captured.planElegido;
        return { ...previo, captured };
      }

      const siguiente = conPlanElegido(previo, planElegido);
      const sugerido = sugerirPaso(siguiente);
      return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
    });
  }

  function cambiarProductoManual(producto: Producto | null) {
    actualizarEstado((previo) => {
      // Elegir Porta Prepago o Nueva Prepago eSIM fija la rama; la entrega de
      // Porta Prepago no se aclara acá: el flujo intenta eSIM primero.
      let base = previo;
      if (producto === 'prepago_porta') {
        base = { ...previo, branch: 'portabilidad' };
      } else if (producto === 'prepago_nueva_esim') {
        base = cambiarRama(previo, 'linea_nueva');
      }

      const siguiente = conEtiquetaProducto(cambiarProducto(base, producto));
      const sugerido = sugerirPaso(siguiente);
      return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
    });
  }

  function cambiarProductoTexto(texto: string) {
    actualizarEstado((previo) => {
      const captured = { ...previo.captured };
      if (texto.trim()) captured.productoTexto = texto;
      else delete captured.productoTexto;

      return { ...previo, captured };
    });
  }

  /** Edición manual de datos: corrige lo capturado sin mover el paso. */
  function cambiarDatoManual(clave: ClaveDatoManual, valor: string) {
    actualizarEstado((previo) => {
      const captured = { ...previo.captured };
      if (valor.trim()) captured[clave] = valor;
      else delete captured[clave];

      // Escribir el DN a portar corrige el producto: ya no es línea nueva.
      if (clave === 'dn') {
        return conEtiquetaProducto(corregirRamaPorDn({ ...previo, captured }));
      }

      return { ...previo, captured };
    });
  }

  function cambiarIdentificacionManual(valor: Identificacion | undefined) {
    actualizarEstado((previo) => {
      const captured = { ...previo.captured };
      if (valor) captured.identificacion = valor;
      else delete captured.identificacion;

      return { ...previo, captured };
    });
  }

  function cambiarBanderaManual(
    clave: 'lineaActiva' | 'titularDistinto',
    valor: boolean,
  ) {
    actualizarEstado((previo) => {
      const captured = { ...previo.captured };
      if (valor) captured[clave] = true;
      else delete captured[clave];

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
    if (!perfil || !estado || resumiendo) return;

    setResumiendo(true);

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
        }
      }
    } catch {
      // El resumen es interno; si falla, no bloquea la venta.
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

    try {
      await browser.runtime.sendMessage({ tipo: 'panel:recargarCurp' });
    } catch {
      // El resultado se revisa en la pestaña de gob.mx.
    } finally {
      setRecargandoCurp(false);
    }
  }

  /** Oculta el bloque de resultado y deja limpia la pestaña de gob.mx. */
  function quitarResultadoCurp() {
    const datos =
      resultadoCurp?.resultado.ok === true
        ? resultadoCurp.resultado.datos
        : undefined;

    // Si el agente quitó el bloque antes de que corriera el efecto, se aplican
    // igual los datos para que no vuelva a aparecer la tarjeta de la CURP.
    if (datos && resultadoCurp && curpAplicada.current !== resultadoCurp) {
      curpAplicada.current = resultadoCurp;
      aplicarDatosCurp(datos);
    }

    setResultadoCurp(null);
    if (!datos) return;

    // Si gob.mx sigue mostrando el resultado, se recarga para no dejar los
    // datos en pantalla y que la próxima consulta arranque desde el formulario.
    void browser.runtime
      .sendMessage({ tipo: 'panel:limpiarCurp' })
      .catch(() => {
        // La pestaña puede estar cerrada: no hay nada que limpiar.
      });
  }

  /** Carga en la ficha los datos que devolvió gob.mx (ya verificados). */
  function aplicarDatosCurp(datos: DatosCurpPagina) {
    actualizarEstado((previo) => {
      const captured = {
        ...previo.captured,
        curp: datos.curp,
        nombreTitular: datos.nombreCompleto,
      };

      if (datos.nacionalidad) captured.nacionalidad = datos.nacionalidad;
      if (datos.fechaNacimiento) {
        captured.fechaNacimiento = datos.fechaNacimiento;
      }

      // Igual que al confirmar a mano: el paso actual sigue a los datos
      // capturados (y dispara los avisos de extranjero o menor de edad).
      const siguiente: ChatState = { ...previo, captured };
      const sugerido = sugerirPaso(siguiente);
      return sugerido ? { ...siguiente, stepId: sugerido } : siguiente;
    });
  }

  async function consultarCurp(curp: string) {
    setConsultandoCurp(curp);
    setResultadoCurp(null);

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:consultarCurp',
        curp,
      });

      const resultado: ResultadoCurp = esResultadoCurp(respuesta)
        ? respuesta
        : { ok: false, motivo: 'Respuesta inesperada de la extensión.' };

      setResultadoCurp({ curp, contacto: contactId, resultado });

      // La CURP sola no se confirma: los datos se aplican solos cuando hay
      // ficha cargada (ver efecto de `resultadoCurp`).
    } catch {
      setResultadoCurp({
        curp,
        contacto: contactId,
        resultado: {
          ok: false,
          motivo: 'No se pudo comunicar con la extensión.',
        },
      });
    } finally {
      setConsultandoCurp(null);
    }
  }

  async function consultarCp(cp: string) {
    setConsultandoCp(cp);
    setResultadoCp(null);

    try {
      const respuesta: unknown = await browser.runtime.sendMessage({
        tipo: 'panel:consultarCp',
        cp,
      });

      const resultado: ResultadoCp = esResultadoCp(respuesta)
        ? respuesta
        : { ok: false, motivo: 'Respuesta inesperada de la extensión.' };

      setResultadoCp({ cp, resultado });

      // Buscar CACs define la entrega: el flujo pasa solo al paso de CAC.
      // El CP no se guarda: solo sirvió para consultar los centros.
      if (resultado.ok && resultado.buscarPresionado) {
        actualizarEstado((previo) => {
          const siguiente = conEtiquetaProducto(
            cambiarModalidad(previo, 'cac'),
          );
          return { ...siguiente, stepId: 'n_cac_entrega' };
        });
      }
    } catch {
      setResultadoCp({
        cp,
        resultado: { ok: false, motivo: 'No se pudo comunicar con la extensión.' },
      });
    } finally {
      setConsultandoCp(null);
    }
  }

  async function insertarCorreoEsim() {
    setInsertandoCorreoEsim(true);
    setResultadoCorreoEsim(null);

    try {
      setResultadoCorreoEsim(await insertarEnRespondio(MENSAJE_CORREO_ESIM));
    } finally {
      setInsertandoCorreoEsim(false);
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
    const secciones: { id: SeccionSinRespondio; nombre: string }[] = [
      { id: 'planes', nombre: 'Planes y ofertas' },
      { id: 'reglas', nombre: 'Reglas' },
      { id: 'faq', nombre: 'FAQ' },
      { id: 'clientes', nombre: 'Clientes' },
      { id: 'ajustes', nombre: 'Ajustes' },
    ];

    return (
      <section className="tarjeta">
        <h2>Respond.io no está abierto</h2>
        <p className="vacio">
          El <strong>Chat en vivo</strong> necesita Respond.io para leer mensajes e
          insertar respuestas. El resto de la extensión funciona sin abrirlo.
        </p>

        {onIrASeccion && (
          <div className="acciones-formulario">
            {secciones.map((seccion) => (
              <button
                key={seccion.id}
                type="button"
                className="boton boton--chico"
                onClick={() => onIrASeccion(seccion.id)}
              >
                {seccion.nombre}
              </button>
            ))}
          </div>
        )}

        <p className="campo__ayuda">
          Cuando abras Respond.io en una pestaña, volvé a Chat y el panel se conecta solo.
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
          planes={planes}
          follow={follow}
          onActualizar={actualizar}
          onAgregarNota={agregarNota}
          onEditarNota={editarNota}
          onBorrarNota={borrarNota}
          onCambiarPlan={cambiarPlan}
          onCambiarProducto={cambiarProductoManual}
          onCambiarProductoTexto={cambiarProductoTexto}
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
            <button type="button" className="boton-icono" onClick={actualizar}>
              Actualizar
            </button>
          </div>
        </section>
      )}

      {(hayDeteccionesPendientes || resultadoCpVisible || resultadoCurpVisible) && (
        <section className="tarjeta">
          <h2>Datos detectados</h2>
          <DatosDetectados
            detecciones={detecciones}
            capturados={capturadosActuales}
            producto={estadoChat?.producto ?? null}
            rama={estadoChat?.branch ?? null}
            modalidad={estadoChat?.modalidad ?? null}
            consultandoCurp={consultandoCurp}
            recargandoCurp={recargandoCurp}
            resultadoCurp={resultadoCurpVisible}
            consultandoCp={consultandoCp}
            resultadoCp={resultadoCpVisible}
            copiado={copiadoDato}
            onConfirmar={confirmarDeteccion}
            onCopiar={(texto) => void copiarDato(texto)}
            onConsultarCurp={(curp) => void consultarCurp(curp)}
            onRecargarCurp={() => void recargarCurp()}
            onQuitarCurp={quitarResultadoCurp}
            onConsultarCp={(cp) => void consultarCp(cp)}
          />
        </section>
      )}

      {extranjero && (
        <AvisoRegla
          titulo="Tarjeta de Residencia Permanente"
          detalle={`Nacionalidad: ${nacionalidad}. Preguntá si cuenta con la tarjeta. Si no, ofrecé titular alterno (solo CAC).`}
          mensaje={mensajeExtranjero}
          onInsertarMensaje={insertarEnRespondio}
        />
      )}

      {extranjero && identificacion !== 'residencia_pasaporte' && (
        <AvisoRegla
          titulo="Pasaporte (extranjero)"
          detalle="Si cuenta con pasaporte puede eSIM; si no, solo CAC."
          mensaje={mensajePasaporte}
          onInsertarMensaje={insertarEnRespondio}
        />
      )}

      {extranjeroSoloResidencia && (
        <section className="tarjeta">
          <h2>Extranjero sin pasaporte: solo CAC</h2>
          <p className="aviso aviso--error">
            Con solo Tarjeta de Residencia Permanente puede continuar, pero únicamente
            con SIM física en un Centro de Atención. Para eSIM necesita pasaporte
            original y vigente.
          </p>
        </section>
      )}

      {sinIdentificacion && (
        <AvisoRegla
          titulo="Sin INE: pasaporte"
          detalle="Preguntá si cuenta con pasaporte original y vigente. Si tampoco tiene, ofrecé titular alterno (solo CAC)."
          mensaje={mensajePasaporte}
          onInsertarMensaje={insertarEnRespondio}
        />
      )}

      {(sinIdentificacion || extranjeroSinResidencia) && (
        <AvisoRegla
          titulo="Ofrecer titular alterno (solo CAC)"
          detalle="No hay documentos para el titular. Ofrecé el proceso a nombre de un familiar o amigo; el titular alterno debe estar de acuerdo y recoger la SIM con INE o pasaporte."
          mensaje={mensajeAlterno}
          onInsertarMensaje={insertarEnRespondio}
        />
      )}

      {menorEdad && (
        <AvisoRegla
          titulo="Menor de edad"
          detalle={`Fecha de nacimiento: ${fechaNacimiento} (${edad} años). No se puede vender a menores de edad; ofrecer continuar a nombre de un tutor.`}
          mensaje={mensajeMenor}
          onInsertarMensaje={insertarEnRespondio}
        />
      )}

      {mostrarTitular && (
        <AvisoRegla
          titulo="Titular distinto / tutor"
          detalle="La línea queda a nombre de otra persona. Incluí siempre la frase de presencia y consentimiento."
          mensaje={mensajeTitular}
          onInsertarMensaje={insertarEnRespondio}
        />
      )}

      {correoEsimInvalido && (
        <section className="tarjeta">
          <h2>Correo incompatible con eSIM</h2>
          <p className="aviso aviso--error">
            El correo <strong>{correoEsimInvalido}</strong> no es Gmail ni iCloud. La
            eSIM solo se puede enviar a esos dominios.
          </p>

          <div className="acciones-formulario">
            <button
              type="button"
              className="boton boton--chico"
              onClick={() => void insertarCorreoEsim()}
              disabled={insertandoCorreoEsim}
            >
              {insertandoCorreoEsim
                ? 'Insertando…'
                : 'Insertar mensaje pidiendo correo'}
            </button>
          </div>

          {resultadoCorreoEsim && (
            <p
              className={`aviso ${
                resultadoCorreoEsim.ok ? 'aviso--ok' : 'aviso--error'
              }`}
            >
              {resultadoCorreoEsim.ok
                ? 'Mensaje insertado en Respond.io. No se envió.'
                : resultadoCorreoEsim.motivo}
            </p>
          )}
        </section>
      )}

      {estadoChat ? (
        <PasoFlujo
          estado={estadoChat}
          planes={planes}
          sugerencia={sugerenciaPaso}
          tipificacion={tipificacionFlujo}
          cantidadCacs={cantidadCacs}
          copiado={copiadoTexto}
          onCambiarPaso={manejarCambioPaso}
          onAplicarTransicion={manejarTransicion}
          onUsarSugerencia={usarSugerencia}
          onCopiar={(texto) => void copiarTexto(texto)}
          onInsertarMensaje={insertarEnRespondio}
        />
      ) : (
        <p className="cargando">Cargando paso del flujo…</p>
      )}

      {estadoChat && esPasoDeCac(estadoChat.stepId) && (
        <DatosCac
          key={contactId ?? 'sin-contacto'}
          copiado={copiadoDato}
          onCopiar={(texto) => void copiarDato(texto)}
        />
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
          <label htmlFor="instruccion-ia">Instrucción para la IA (opcional)</label>
          <textarea
            id="instruccion-ia"
            rows={3}
            value={instruccionIA}
            disabled={sugiriendo}
            onChange={(evento) => setInstruccionIA(evento.target.value)}
            placeholder="Ej. Respondé en tono informal, ofrecé el PRO 30 y no menciones el PRO 20. Decile que puede pagar con tarjeta."
          />
          <div className="acciones-formulario">
            <button
              type="button"
              className="boton-icono"
              onClick={() => setInstruccionIA('')}
              disabled={!instruccionIA || sugiriendo}
            >
              Limpiar instrucción
            </button>
          </div>
        </div>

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

      {estadoChat && (
        <DatosManuales
          estado={estadoChat}
          onCambiarDato={cambiarDatoManual}
          onCambiarIdentificacion={cambiarIdentificacionManual}
          onCambiarBandera={cambiarBanderaManual}
        />
      )}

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
