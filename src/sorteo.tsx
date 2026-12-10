import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Accion, Campo } from "./controles";
import { filas, rpc, numero, type Premio, type Rifa, type Fila } from "./datos";
import { juegoInicial, juegos } from "./catalogo-juegos";
import { SelectorJuegos } from "./selector-juegos";
import { useControladorJuegos, VisorJuegos } from "./controlador-juegos";
import { BarraSorteo, usePresentacion } from "./presentacion-sorteo";
import { relojVisible } from "./reloj-sorteo";
import { useSonidoSorteo } from "./sonido-sorteo";
import { fraccionGiro } from "./ruleta-geometria";
import type { Calidad, FotogramaJuego, Juego } from "./juegos-sorteo";
import "./sorteo-oficial.css";

type Seleccion = {
  id_extraccion: string;
  id_premio_rifa: string;
  id_numero_rifa: string;
  orden_extraccion: number;
  es_ganadora: boolean;
  numero?: number;
  numeros_elegibles?: number[];
  participantes_elegibles?: number;
  juego_sorteo?: string | null;
  presentada_en?: string | null;
};
type Intento = { id: string; premio: string; orden: number; juego: string };
type Resumen = {
  estado_rifa: string;
  extracciones: number;
  ultimo_premio?: string;
  vendidos: number;
  abiertas: boolean;
  puede_vender?: boolean;
  motivo_venta?: string | null;
  participantes_bloqueados?: boolean;
  numeros: number;
  participantes: number;
  muestra: number[] | null;
  juego_sorteo?: string;
};

const tituloJuego = (id: unknown) => juegos.find((j) => j.id === id)?.nombre;
const leerIntento = (clave: string): Intento | undefined => {
  try {
    const dato = JSON.parse(
      localStorage.getItem(clave) || "null",
    ) as Intento | null;
    if (dato?.id && dato.premio && dato.orden > 0 && tituloJuego(dato.juego))
      return dato;
  } catch {
    // El historial oficial permite reconstruir el último resultado.
  }
};

export function Sorteo({
  r,
  premios,
  version,
  recargar,
  volver,
}: {
  r: Rifa;
  premios: Premio[];
  version: number;
  recargar: () => void;
  volver?: () => void;
}) {
  const integrada = r.juego_sorteo !== undefined;
  const clave = "premio-en-pantalla:" + r.id_rifa;
  const claveIntento = "extraccion-por-verificar:" + r.id_rifa;
  const [intento, guardarIntento] = useState(() => leerIntento(claveIntento));
  const [reabrir, pedirContinuacion] = useState(
    () => integrada && r.estado === "en_sorteo",
  );
  const [visible, seleccionar] = useState(
    () => sessionStorage.getItem(clave) || "",
  );
  const [historial, registrarHistorial] = useState<{
    e: Seleccion[];
    g: Fila[];
    version: number;
  }>();
  const [lectura, registrarLectura] = useState<{
    resumen: Resumen;
    premio?: string;
    version: number;
  }>();
  const [preferencia, preferir] = useState<string>();
  const [memoria] = useState(() => new Map<string, number>());
  const [err, error] = useState("");
  const [presentada, marcarPresentada] = useState<string>();
  const [confirmando, confirmar] = useState(false);
  const confirmacion = useRef(false);
  const [errorLectura, avisarLectura] = useState("");
  const [enLinea, conectar] = useState(() => navigator.onLine);
  const [solicitando, solicitar] = useState(false);
  const [selector, abrirSelector] = useState(false);
  const [configuracion, configurar] = useState(false);
  const [sonido, cambiarSonido] = useState(true);
  const [confeti, cambiarConfeti] = useState(true);
  const [calidad, cambiarCalidad] = useState<Calidad>("automatica");
  const [duracionMs, duracion] = useState(6500);
  const [reproduccion, reproducir] = useState<{
    dato: Seleccion;
    reloj: ReturnType<typeof relojVisible>;
    ms: number;
  }>();
  const [etapa, avanzarEtapa] = useState<"mezcla" | "salida" | "resultado">(
    "resultado",
  );
  const [pausada, pausar] = useState(false);
  const [celebracion, celebrar] = useState<string>();
  const visto = useRef<Set<number> | undefined>(undefined);
  const operacion = useRef<AbortController | null>(null);
  const escenario = useRef<HTMLDivElement>(null);
  const historialCompleto = useRef<HTMLDetailsElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const presentacion = usePresentacion(escenario);
  const refrescar = useEffectEvent(() => recargar());

  const extracciones = historial?.e ?? [];
  const ganadores = historial?.g ?? [];
  const listo = historial?.version === version;
  const animando = etapa !== "resultado";
  const resultado = reproduccion?.dato;
  const terminado = r.estado === "terminada" || r.estado === "anulada";
  const pendiente = premios.find(
    (premio) =>
      !ganadores.some((g) => Number(g.orden_sorteo) === premio.orden_sorteo) &&
      !(
        resultado?.es_ganadora &&
        resultado.id_premio_rifa === premio.id_premio_rifa
      ),
  );
  const ultima = extracciones.at(-1);
  const recuperacion = extracciones.find(
    (e) => e.juego_sorteo && !e.presentada_en && presentada !== e.id_extraccion,
  );
  const premio =
    premios.find(
      (x) =>
        x.id_premio_rifa ===
        (intento?.premio || recuperacion?.id_premio_rifa || visible),
    ) ??
    (integrada
      ? premios.find((x) => x.id_premio_rifa === ultima?.id_premio_rifa)
      : undefined) ??
    pendiente ??
    premios.at(-1);
  const premioId = premio?.id_premio_rifa;
  const pasos = extracciones.filter((x) => x.id_premio_rifa === premioId);
  const jugada = resultado?.id_premio_rifa === premioId ? resultado : undefined;
  const ultimo = jugada ?? pasos.at(-1);
  const ganador =
    !animando &&
    (jugada?.es_ganadora ||
      ganadores.some((g) => Number(g.orden_sorteo) === premio?.orden_sorteo));
  const porConfirmar =
    ultimo?.juego_sorteo &&
    !ultimo.presentada_en &&
    presentada !== ultimo.id_extraccion
      ? ultimo.id_extraccion
      : undefined;
  const rondaOculta = animando
    ? resultado
    : intento
      ? { id_premio_rifa: intento.premio, orden_extraccion: intento.orden }
      : undefined;
  const ordenOculto = premios.find(
    (p) => p.id_premio_rifa === rondaOculta?.id_premio_rifa,
  )?.orden_sorteo;
  const ganadoresVisibles = ganadores.filter(
    (g) => Number(g.orden_sorteo) !== ordenOculto,
  );
  const ganadorReal = ganadores.find(
    (g) => Number(g.orden_sorteo) === premio?.orden_sorteo,
  );
  const resumen = lectura?.resumen;
  const resumenPremio =
    listo && lectura?.version === version && lectura?.premio === premioId
      ? resumen
      : undefined;
  const orden =
    Math.max(pasos.length, Number(jugada?.orden_extraccion ?? 0)) + 1;
  const rondaAbierta = !!pasos.length && !ganador;
  const puedeCambiar =
    integrada &&
    !terminado &&
    !animando &&
    !solicitando &&
    !intento &&
    !!pendiente &&
    !rondaAbierta &&
    !reabrir &&
    !porConfirmar;
  const visual = useControladorJuegos(
    juegoInicial,
    !animando && !solicitando && !intento,
  );
  const preferido =
    preferencia ?? resumen?.juego_sorteo ?? r.juego_sorteo ?? "balls";
  const deseado = String(
    ultimo?.juego_sorteo ?? (ultimo || !integrada ? "balls" : preferido),
  );
  const sincronizarJuego = useEffectEvent(() => {
    const ficha = juegos.find((x) => x.id === deseado);
    if (ficha && visual.activo.juego.id !== deseado) void visual.cambiar(ficha);
  });
  useEffect(() => {
    sincronizarJuego();
  }, [deseado, animando, solicitando, intento]);

  function mostrar(id: string) {
    seleccionar(id);
    sessionStorage.setItem(clave, id);
  }
  function persistir(siguiente?: Intento) {
    guardarIntento(siguiente);
    try {
      if (siguiente)
        localStorage.setItem(claveIntento, JSON.stringify(siguiente));
      else localStorage.removeItem(claveIntento);
    } catch {
      // En una reapertura, el servidor sigue imponiendo la unicidad por premio y ronda.
    }
  }
  useEffect(() => () => operacion.current?.abort(), []);
  useEffect(() => {
    const actualizar = () => conectar(navigator.onLine);
    window.addEventListener("online", actualizar);
    window.addEventListener("offline", actualizar);
    return () => {
      window.removeEventListener("online", actualizar);
      window.removeEventListener("offline", actualizar);
    };
  }, []);
  useEffect(() => {
    if (!configuracion) return;
    const elemento = dialogo.current!;
    elemento.showModal();
    return () => elemento.close();
  }, [configuracion]);

  useEffect(() => {
    let viva = true;
    const filtro: [string, string] = ["id_rifa", r.id_rifa];
    void Promise.all([
      filas<Seleccion>("vw_selecciones_rifa", filtro, "fecha_extraccion"),
      filas<Fila>("vw_historial_ganadores", filtro, "orden_sorteo"),
    ])
      .then(([e, g]) => {
        if (!viva) return;
        const nuevo =
          visto.current &&
          g
            .filter((fila) => !visto.current?.has(Number(fila.orden_sorteo)))
            .at(-1);
        if (nuevo) {
          const registro = e.find(
            (x) =>
              x.es_ganadora &&
              Number(x.numero) === Number(nuevo.numero) &&
              premios.some(
                (p) =>
                  p.orden_sorteo === Number(nuevo.orden_sorteo) &&
                  p.id_premio_rifa === x.id_premio_rifa,
              ),
          );
          if (registro) celebrar(String(registro.id_extraccion));
        }
        visto.current = new Set(g.map((fila) => Number(fila.orden_sorteo)));
        registrarHistorial({ e, g, version });
        avisarLectura("");
      })
      .catch(() => {
        if (viva) avisarLectura("No se pudo consultar el historial oficial.");
      });
    return () => {
      viva = false;
    };
  }, [r.id_rifa, version, premios]);

  useEffect(() => {
    if (
      !listo ||
      solicitando ||
      animando ||
      terminado ||
      !enLinea ||
      visual.ocupado
    )
      return;
    let viva = true;
    let timer: ReturnType<typeof setTimeout>;
    const control = new AbortController();
    async function consultar() {
      try {
        const estado = await rpc<Resumen | null>(
          integrada ? "resumen_presentacion_sorteo" : "resumen_candidatos",
          {
            p_rifa: r.id_rifa,
            p_premio: premioId ?? null,
          },
          AbortSignal.any([control.signal, AbortSignal.timeout(10000)]),
        );
        if (!viva || operacion.current) return;
        if (!estado) throw new Error("Estado no disponible");
        if (
          estado.estado_rifa !== r.estado ||
          estado.extracciones !== extracciones.length
        ) {
          if (
            estado.ultimo_premio &&
            estado.extracciones > extracciones.length &&
            !resultado
          ) {
            seleccionar(estado.ultimo_premio);
            sessionStorage.setItem(clave, estado.ultimo_premio);
          }
          refrescar();
        } else {
          registrarLectura((anterior) =>
            anterior?.version === version &&
            anterior.premio === premioId &&
            JSON.stringify(anterior.resumen) === JSON.stringify(estado)
              ? anterior
              : { resumen: estado, premio: premioId, version },
          );
          preferir(undefined);
          avisarLectura("");
        }
      } catch {
        if (viva) {
          registrarLectura(undefined);
          avisarLectura("No se pudo comprobar el estado del sorteo.");
        }
      }
      if (viva) timer = setTimeout(consultar, 1800);
    }
    void consultar();
    return () => {
      viva = false;
      control.abort();
      clearTimeout(timer);
    };
  }, [
    listo,
    solicitando,
    animando,
    terminado,
    enLinea,
    integrada,
    visual.ocupado,
    r.id_rifa,
    r.estado,
    premioId,
    version,
    extracciones.length,
    resultado,
    clave,
  ]);

  const { prepararAudio, sonar } = useSonidoSorteo(
    sonido,
    !!jugada && etapa === "resultado",
    !!jugada?.es_ganadora,
    error,
    pausada,
  );
  async function confirmarResultado(id: string) {
    if (confirmacion.current) return;
    confirmacion.current = true;
    confirmar(true);
    try {
      await rpc(
        "confirmar_presentacion_sorteo",
        { p_rifa: r.id_rifa, p_extraccion: id },
        AbortSignal.timeout(9000),
      );
      marcarPresentada(id);
      error("");
      recargar();
    } catch {
      error(
        "El número está guardado. Confirma la presentación cuando vuelva la conexión.",
      );
    } finally {
      confirmacion.current = false;
      confirmar(false);
    }
  }

  const concluir = useEffectEvent((dato: Seleccion) => {
    avanzarEtapa("resultado");
    celebrar(dato.id_extraccion);
    if (dato.juego_sorteo && !dato.presentada_en && navigator.onLine)
      void confirmarResultado(dato.id_extraccion);
    else recargar();
  });
  useEffect(() => {
    if (!reproduccion) return;
    const ms = reproduccion.ms;
    const giro =
      reproduccion.dato.juego_sorteo === "wheel"
        ? ms * fraccionGiro
        : ms - Math.min(850, ms / 2);
    return reproduccion.reloj.iniciar([
      { ms: giro, ejecutar: () => avanzarEtapa("salida") },
      {
        ms,
        ejecutar: () => concluir(reproduccion.dato),
      },
    ]);
  }, [reproduccion]);

  function presentar(dato: Seleccion, animar: boolean) {
    mostrar(String(dato.id_premio_rifa));
    persistir(undefined);
    registrarLectura(undefined);
    pausar(false);
    const reducida = matchMedia("(prefers-reduced-motion: reduce)").matches;
    avanzarEtapa("mezcla");
    reproducir({
      dato,
      reloj: relojVisible(),
      ms: reducida || !animar ? 0 : integrada ? duracionMs : 3050,
    });
    error("");
  }

  async function ejecutar(solicitud: Intento, consulta: boolean) {
    if (operacion.current || !enLinea || visual.ocupado) return;
    const control = new AbortController();
    operacion.current = control;
    solicitar(true);
    const signal = AbortSignal.any([
      control.signal,
      AbortSignal.timeout(12000),
    ]);
    const args = {
      p_rifa: r.id_rifa,
      p_premio: solicitud.premio,
      p_orden: solicitud.orden,
    };
    try {
      let dato: Seleccion | null;
      if (consulta) {
        dato = integrada
          ? await rpc<Seleccion | null>(
              "consultar_extraccion_presentacion",
              args,
              signal,
            )
          : ((
              await filas<Seleccion>(
                "vw_selecciones_rifa",
                ["id_rifa", r.id_rifa],
                "fecha_extraccion",
              )
            ).find(
              (x) =>
                x.id_premio_rifa === solicitud.premio &&
                Number(x.orden_extraccion) === solicitud.orden,
            ) ?? null);
        if (!dato) {
          error(
            "Todavía no hay un resultado confirmado. Puedes reintentar la misma operación.",
          );
          return;
        }
      } else if (integrada) {
        dato = await rpc<Seleccion>(
          "extraer_presentacion_sorteo",
          {
            ...args,
            p_solicitud: solicitud.id,
            p_juego: solicitud.juego,
          },
          signal,
        );
      } else {
        dato = await rpc<Seleccion>(
          "extraer_numero_sorteo",
          { ...args, p_solicitud: solicitud.id, p_elegibles: null },
          signal,
        );
      }
      if (!dato || dato.id_premio_rifa !== solicitud.premio ||
        dato.orden_extraccion !== solicitud.orden)
        throw new Error("Resultado sin confirmar");
      if (dato.numero == null) {
        const [n] = await filas<Fila>("numero_rifa", [
          "id_numero_rifa",
          String(dato.id_numero_rifa),
        ]);
        if (n?.numero == null)
          throw new Error("Falta el número de la extracción");
        dato = { ...dato, numero: Number(n.numero) };
      }
      if (!control.signal.aborted) presentar(dato, !consulta);
    } catch {
      if (!control.signal.aborted)
        error(
          "El resultado está pendiente de verificación. Consulta el estado o reintenta la misma operación.",
        );
    } finally {
      operacion.current = null;
      if (!control.signal.aborted) solicitar(false);
    }
  }

  const numeroConfirmado =
    ultimo?.numero == null ? undefined : Number(ultimo.numero);
  const muestra =
    ((animando || ganador) && ultimo?.numeros_elegibles) ||
    resumenPremio?.muestra ||
    ultimo?.numeros_elegibles ||
    [];
  const recuperado = numeroConfirmado !== undefined;
  const puedeMostrar =
    recuperado &&
    visual.activo.juego.id === deseado &&
    (deseado === "balls" || muestra.includes(numeroConfirmado));
  const fotograma: FotogramaJuego = puedeMostrar
    ? etapa === "mezcla"
      ? { fase: "mezcla", numero: numeroConfirmado }
      : {
          fase: etapa,
          numero: numeroConfirmado,
          ganador: etapa === "resultado" && !!ultimo?.es_ganadora,
        }
    : { fase: "reposo" };
  const guardia =
    !porConfirmar &&
    !confirmando &&
    enLinea &&
    !errorLectura &&
    !animando &&
    !solicitando &&
    !intento &&
    !visual.ocupado &&
    !reabrir;
  const consistente =
    !!resumenPremio &&
    resumenPremio.estado_rifa === r.estado &&
    resumenPremio.numeros > 0 &&
    resumenPremio.numeros === resumenPremio.muestra?.length &&
    new Set(resumenPremio.muestra).size === resumenPremio.numeros &&
    visual.activo.juego.id === deseado;
  const titulo =
    premio?.es_sorpresa && !ganador ? "Premio sorpresa" : premio?.nombre;
  const cantidad =
    (animando || ganador ? muestra.length : resumenPremio?.numeros) ??
    muestra.length;
  const sorteados = Math.min(
    premios.length,
    ganadoresVisibles.length + Number(!!ganador && !ganadorReal),
  );
  const operacionApertura =
    resumen?.puede_vender === false ? "cobros" : "ventas";

  function prepararSiguiente() {
    if (!pendiente || !guardia) return;
    preferir(resumen?.juego_sorteo ?? preferido);
    reproducir(undefined);
    mostrar(pendiente.id_premio_rifa);
  }
  async function cambiarJuego(juego: Juego) {
    abrirSelector(false);
    if (!puedeCambiar || !guardia || !pendiente) return;
    if (juego.id === visual.activo.juego.id && juego.id === preferido) {
      if (ganador) prepararSiguiente();
      return;
    }
    const validar = () =>
      rpc<void>(
        "configurar_juego_sorteo",
        {
          p_rifa: r.id_rifa,
          p_premio: pendiente.id_premio_rifa,
          p_juego: juego.id,
        },
        AbortSignal.timeout(8000),
      );
    try {
      const cambiado =
        juego.id === visual.activo.juego.id
          ? (await validar(), true)
          : await visual.cambiar(juego, validar);
      if (!cambiado) return;
      preferir(juego.id);
      reproducir(undefined);
      registrarLectura(undefined);
      mostrar(pendiente.id_premio_rifa);
      recargar();
    } catch {
      error(
        "No se pudo confirmar el juego. Consulta el estado y vuelve a intentarlo.",
      );
    }
  }

  return (
    <div className="sorteo-oficial">
      <div className="sorteo-oficial-titulo">
        <h2>Sorteo oficial</h2>
        <span>
          {r.estado === "en_sorteo"
            ? "En progreso"
            : r.estado === "activa"
              ? "Por iniciar"
              : r.estado === "anulada"
                ? "Rifa anulada"
                : "Sorteo terminado"}
        </span>
        {!presentacion.activa && (
          <button onClick={presentacion.alternar}>Pantalla completa</button>
        )}
      </div>
      <dl className="sorteo-indicadores">
        <div>
          <dt>Números elegibles</dt>
          <dd>{cantidad}</dd>
        </div>
        <div>
          <dt>Premios sorteados</dt>
          <dd>
            {sorteados} de {premios.length}
          </dd>
        </div>
        <div>
          <dt>Juego actual</dt>
          <dd>{visual.activo.juego.nombre}</dd>
        </div>
        <div>
          <dt>Premio actual</dt>
          <dd>{titulo ?? "—"}</dd>
        </div>
      </dl>
      <div className="sorteo-distribucion">
        <div
          className="transmision escenario-oficial"
          ref={escenario}
          data-presentacion={presentacion.activa || undefined}
          data-ampliada={presentacion.ampliada || undefined}
          {...presentacion.interaccion}
        >
          {presentacion.activa && (
            <p className="ceja">RifaPes · Sorteo oficial</p>
          )}
          {presentacion.activa && <h2>{r.nombre}</h2>}
          {premio && (
            <>
              <p>
                Premio {premio.orden_sorteo} de {premios.length}
              </p>
              <h2>{titulo}</h2>
            </>
          )}
          {premio && (premio.imagen_url || premio.es_sorpresa) && (
            <img
              className="foto-sorteo"
              src={
                (premio.es_sorpresa && !ganador) || !premio.imagen_url
                  ? "/regalo-sorpresa.svg"
                  : premio.imagen_url
              }
              alt={titulo ?? ""}
            />
          )}
          <div className="juego-oficial">
            {presentacion.activa && (
              <p className="elegibles-presentacion">
                <strong>{cantidad}</strong>
                <span>Números elegibles</span>
              </p>
            )}
            {!!premio && (
              <VisorJuegos
                control={visual}
                elegiblesPendientes={resumenPremio?.muestra ?? muestra}
                escena={{
                  elegibles: muestra,
                  calidad,
                  pausada,
                  duracionMs: reproduccion?.ms ?? duracionMs,
                  fotograma,
                  transcurrido: reproduccion?.reloj.leer,
                  memoria,
                  sonar,
                  confeti:
                    confeti && !!ultimo && celebracion === ultimo.id_extraccion,
                }}
              />
            )}
          </div>
          {r.estado === "activa" && (
            <p>
              {r.permitir_ventas_sorteo
                ? "Las ventas seguirán abiertas."
                : "Al iniciar se cierran las ventas."}{" "}
              {r.incluir_numeros_sin_pagar
                ? "Participan los números de ventas y reservas vigentes, incluso con saldo pendiente."
                : "Participan solo los números pagados al 100 %."}
            </p>
          )}
          {r.estado === "en_sorteo" &&
            !ganador &&
            (animando || resumenPremio) && (
              <>
                <p className="estado-participantes-oficial">
                  {resumenPremio?.vendidos ?? 0} vendidos vigentes ·{" "}
                  {muestra.length} pelotas en el sorteo · {muestra.length}{" "}
                  números habilitados
                  {resumenPremio?.participantes !== undefined && (
                    <> · {resumenPremio.participantes} participantes</>
                  )}
                </p>
                <p role="status" className="estado-participantes-oficial">
                  {animando || resumenPremio?.participantes_bloqueados
                    ? "Participantes bloqueados"
                    : "Participantes abiertos"}
                </p>
              </>
            )}
          {!ganador &&
            !animando &&
            premio &&
            premio.numero_extraccion_ganadora > 1 && (
              <p>
                {orden === premio.numero_extraccion_ganadora
                  ? "Esta ronda elige al ganador."
                  : "Ronda " +
                    orden +
                    " de " +
                    premio.numero_extraccion_ganadora}
              </p>
            )}
          {animando && (
            <p role="status">
              {pausada ? "Extracción pausada" : "Mezclando los números…"}
            </p>
          )}
          {!animando && recuperado && (
            <div
              role="status"
              className={
                ganador
                  ? "resultado-oficial resultado-oficial-ganador"
                  : "resultado-oficial"
              }
            >
              <p>{ganador ? "Número ganador" : "Número no ganador"}</p>
              <strong className="pelota-seleccionada">
                {numero(numeroConfirmado)}
              </strong>
              {ganador && ganadorReal?.participante && (
                <p>{ganadorReal.participante}</p>
              )}
            </div>
          )}
          {reabrir && (
            <div className="reapertura-sorteo">
              <p>Tienes un sorteo en progreso · {r.nombre}</p>
              <p>
                {sorteados} de {premios.length} premios sorteados · {premios.length - sorteados} pendientes · {cantidad}{" "}
                elegibles · {tituloJuego(preferido)}
              </p>
            </div>
          )}
          {!enLinea && (
            <p role="alert">
              {animando || ganador
                ? "Resultado guardado. Espera la conexión para continuar."
                : "Espera la conexión para continuar."}
            </p>
          )}
          {intento && (
            <p role="status">
              {solicitando
                ? "Consultando el servidor…"
                : "Resultado pendiente de verificación"}
            </p>
          )}
          {(err || errorLectura || visual.error) && (
            <p role="alert">{err || errorLectura || visual.error}</p>
          )}
          {resumen && !presentacion.activa && (
            <p>
              {resumen.motivo_venta ||
                (resumen.abiertas ? "Ventas abiertas" : "Ventas cerradas")}
            </p>
          )}

          <BarraSorteo
            presentacion={presentacion}
            fija={
              !!(
                ganador ||
                selector ||
                configuracion ||
                intento ||
                (porConfirmar && !animando) ||
                pausada ||
                reabrir ||
                err ||
                visual.error ||
                errorLectura ||
                !enLinea
              )
            }
          >
            {reabrir && volver && (
              <button
                onClick={() => {
                  if (presentacion.activa) void presentacion.alternar();
                  volver();
                }}
              >
                Volver a la administración
              </button>
            )}
            {reabrir && (
              <button
                className="principal"
                onClick={() => pedirContinuacion(false)}
              >
                Continuar sorteo
              </button>
            )}
            {!animando && !reabrir && porConfirmar && !intento && (
              <button
                className="principal"
                disabled={confirmando || !enLinea}
                onClick={() => void confirmarResultado(porConfirmar)}
              >
                {confirmando
                  ? "Confirmando presentación…"
                  : "Confirmar resultado presentado"}
              </button>
            )}
            {intento && (
              <>
                <button
                  className="principal"
                  disabled={!enLinea || solicitando}
                  onClick={() => void ejecutar(intento, true)}
                >
                  Consultar estado
                </button>
                <button
                  disabled={!enLinea || solicitando}
                  onClick={() => void ejecutar(intento, false)}
                >
                  Reintentar la misma operación
                </button>
              </>
            )}
            {errorLectura && (
              <button onClick={recargar}>Reintentar historial</button>
            )}
            {r.estado === "activa" && !intento && listo && (
              <Accion
                texto="Iniciar sorteo oficial"
                deshabilitado={!guardia || (integrada && !resumenPremio)}
                ejecutar={async () => {
                  if (
                    !confirm(
                      "¿Iniciar el sorteo oficial con la configuración actual?",
                    )
                  )
                    return;
                  await rpc("iniciar_sorteo", { p_rifa: r.id_rifa });
                  recargar();
                }}
              />
            )}
            {r.estado === "en_sorteo" &&
              !intento &&
              (!porConfirmar || animando) &&
              !reabrir &&
              (animando ? (
                <button
                  className="principal"
                  onClick={() => {
                    reproduccion?.reloj.pausar(!pausada);
                    pausar(!pausada);
                  }}
                >
                  {pausada ? "Reanudar" : "Pausar"}
                </button>
              ) : ganador ? (
                pendiente ? (
                  <button
                    className="principal"
                    disabled={!guardia}
                    onClick={prepararSiguiente}
                  >
                    {integrada
                      ? "Continuar con el mismo juego"
                      : "Siguiente premio"}
                  </button>
                ) : (
                  <Accion
                    texto="Finalizar sorteo"
                    deshabilitado={!guardia || !listo || !ganadorReal}
                    ejecutar={async () => {
                      await rpc("finalizar_sorteo", { p_rifa: r.id_rifa });
                      recargar();
                    }}
                  />
                )
              ) : (
                <button
                  className="principal"
                  disabled={!guardia || !consistente || !premio || solicitando}
                  onClick={() => {
                    if (
                      !guardia ||
                      !consistente ||
                      !premio ||
                      operacion.current
                    )
                      return;
                    if (sonido) prepararAudio();
                    const nueva = {
                      id: crypto.randomUUID(),
                      premio: premio.id_premio_rifa,
                      orden,
                      juego: deseado,
                    };
                    persistir(nueva);
                    void ejecutar(nueva, false);
                  }}
                >
                  {orden > 1
                    ? "Sacar siguiente número"
                    : integrada
                      ? "Iniciar extracción"
                      : "Sortear"}
                </button>
              ))}
            {puedeCambiar && (
              <button disabled={!guardia} onClick={() => abrirSelector(true)}>
                Cambiar juego
              </button>
            )}
            <button
              onClick={() => {
                if (!sonido) prepararAudio();
                cambiarSonido(!sonido);
              }}
            >
              Sonido: {sonido ? "Sí" : "No"}
            </button>
            {!animando && !intento && !terminado && (
              <button onClick={() => configurar(true)}>Ajustes visuales</button>
            )}
          </BarraSorteo>
          {selector && (
            <SelectorJuegos
              catalogo={juegos}
              activo={visual.activo.juego.id}
              alCerrar={() => abrirSelector(false)}
              alConfirmar={cambiarJuego}
            />
          )}
          {configuracion && (
            <dialog
              ref={dialogo}
              className="selector-juegos"
              onCancel={() => configurar(false)}
              aria-label="Ajustes visuales"
            >
              <h3>Ajustes visuales</h3>
              <Campo titulo="Calidad gráfica">
                <select
                  value={calidad}
                  onChange={(e) => cambiarCalidad(e.target.value as Calidad)}
                >
                  <option value="automatica">Automática</option>
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                </select>
              </Campo>
              <Campo titulo="Duración en segundos">
                <input
                  type="number"
                  min="1"
                  max="30"
                  step=".5"
                  defaultValue={duracionMs / 1000}
                  onBlur={(e) =>
                    duracion(
                      1000 *
                        Math.max(
                          1,
                          Math.min(30, Number(e.target.value) || 6.5),
                        ),
                    )
                  }
                />
              </Campo>
              <label>
                <input
                  type="checkbox"
                  checked={confeti}
                  onChange={(e) => cambiarConfeti(e.target.checked)}
                />{" "}
                Confeti
              </label>
              <button onClick={() => configurar(false)}>Cerrar</button>
            </dialog>
          )}
        </div>
        <details className="ganadores-oficial" open>
          <summary>Últimos ganadores</summary>
          <ol>
            {ganadoresVisibles
              .slice(-4)
              .reverse()
              .map((g) => (
                <li key={String(g.orden_sorteo)}>
                  <b>{numero(Number(g.numero))}</b>
                  <span>
                    {g.premio}
                    <small>{g.participante}</small>
                    {tituloJuego(g.juego_sorteo) && (
                      <small>{tituloJuego(g.juego_sorteo)}</small>
                    )}
                  </span>
                </li>
              ))}
          </ol>
          {ganadoresVisibles.length > 0 && (
            <a
              href="#historial-sorteo-oficial"
              onClick={() => {
                if (historialCompleto.current)
                  historialCompleto.current.open = true;
              }}
            >
              Ver historial completo
            </a>
          )}
        </details>
      </div>
      {r.permitir_ventas_sorteo &&
        r.estado === "en_sorteo" &&
        pendiente &&
        resumen && (
          <Accion
            texto={
              (resumen.abiertas ? "Cerrar " : "Reabrir ") + operacionApertura
            }
            deshabilitado={!guardia}
            ejecutar={async () => {
              if (!confirm("¿Cambiar el estado de " + operacionApertura + "?"))
                return;
              await rpc("cambiar_apertura_ventas", {
                p_rifa: r.id_rifa,
                p_abrir: !resumen.abiertas,
              });
              recargar();
            }}
          />
        )}
      <details id="historial-sorteo-oficial" ref={historialCompleto}>
        <summary>Historial completo de ganadores</summary>
        <ol>
          {ganadoresVisibles.map((g) => (
            <li key={String(g.orden_sorteo)}>
              {numero(Number(g.numero))} · {g.premio} · {g.participante}
              {tituloJuego(g.juego_sorteo) && (
                <> · {tituloJuego(g.juego_sorteo)}</>
              )}
            </li>
          ))}
        </ol>
      </details>
      <section aria-label="Historial de números seleccionados">
        <h3>Historial de números seleccionados</h3>
        {extracciones
          .filter(
            (e) =>
              !(
                e.id_premio_rifa === rondaOculta?.id_premio_rifa &&
                e.orden_extraccion === rondaOculta.orden_extraccion
              ),
          )
          .reverse()
          .map((e) => (
            <div key={String(e.id_extraccion)}>
              <p>
                Ronda {e.orden_extraccion} · {numero(Number(e.numero))} ·{" "}
                {e.es_ganadora ? "Ganador" : "No ganador"}
              </p>
              {Number(e.orden_extraccion) === 1 &&
                Array.isArray(e.numeros_elegibles) && (
                  <details>
                    <summary>Números elegibles al iniciar el premio</summary>
                    <p>{e.numeros_elegibles.map(numero).join(", ")}</p>
                  </details>
                )}
            </div>
          ))}
      </section>
    </div>
  );
}
