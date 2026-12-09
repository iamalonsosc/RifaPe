import { Tombola } from "./tombola";
import { useState, useEffect, useRef } from "react";
import { Accion } from "./controles";
import { filas, rpc, numero, type Premio, type Rifa, type Fila } from "./datos";

function esperarAnimacion(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolver) => {
    if (!ms || signal.aborted) return resolver();
    function terminar() {
      clearTimeout(timer);
      signal.removeEventListener("abort", terminar);
      resolver();
    }
    const timer = setTimeout(terminar, ms);
    signal.addEventListener("abort", terminar, { once: true });
  });
}
export function Sorteo({
  r,
  premios,
  version,
  recargar,
}: {
  r: Rifa;
  premios: Premio[];
  version: number;
  recargar: () => void;
}) {
  const [extracciones, set] = useState<Fila[]>([]),
    [ganadores, resultados] = useState<Fila[]>([]),
    [err, error] = useState(""),
    [versionHistorial, preparar] = useState<number>();
  const ganadoresVistos = useRef<Set<number> | undefined>(undefined);
  const [celebracion, celebrar] = useState<number>();
  const listo = versionHistorial === version;
  useEffect(() => {
    let vivo = true;
    async function cargar() {
      const f: [string, string] = ["id_rifa", r.id_rifa];
      const [e, g] = await Promise.all([
        filas<Fila>("vw_selecciones_rifa", f, "fecha_extraccion"),
        filas<Fila>("vw_historial_ganadores", f, "orden_sorteo"),
      ]);
      if (vivo) {
        const ordenes = new Set(g.map((fila) => Number(fila.orden_sorteo)));
        const anteriores = ganadoresVistos.current;
        const nuevo =
          anteriores &&
          g.filter((fila) => !anteriores.has(Number(fila.orden_sorteo))).at(-1);
        if (nuevo) celebrar(Number(nuevo.orden_sorteo));
        ganadoresVistos.current = ordenes;
        set(e);
        resultados(g);
        preparar(version);
        error("");
      }
    }
    void cargar().catch((e) => {
      if (vivo) error(e.message);
    });
    return () => {
      vivo = false;
    };
  }, [r.id_rifa, version]);
  const clave = "premio-en-pantalla:" + r.id_rifa;
  const [visible, seleccionar] = useState(
    () => sessionStorage.getItem(clave) || "",
  );
  function mostrar(id: string) {
    seleccionar(id);
    sessionStorage.setItem(clave, id);
  }
  const pendiente = premios.find(
    (p) => !ganadores.some((g) => Number(g.orden_sorteo) === p.orden_sorteo),
  );
  const p =
    premios.find((p) => p.id_premio_rifa === visible) ??
    pendiente ??
    premios.at(-1);
  const ganador = ganadores.find(
    (g) => Number(g.orden_sorteo) === p?.orden_sorteo,
  );
  const pasos = extracciones.filter(
    (e) => e.id_premio_rifa === p?.id_premio_rifa,
  );
  const escenario = useRef<HTMLElement>(null);
  const [salida, extraida] = useState<number>();
  const [extrayendo, extraer] = useState(false);
  const [resumen, candidatos] = useState<{
    estado_rifa: string;
    extracciones: number;
    ultimo_premio?: string;
    premioConsultado?: string;
    versionConsultada?: number;
    vendidos: number;
    abiertas: boolean;
    puede_vender?: boolean;
    motivo_venta?: string | null;
    participantes_bloqueados?: boolean;
    numeros: number;
    participantes: number;
    muestra: number[] | null;
  }>();
  const premioId = p?.id_premio_rifa;
  const [seleccionOficial, fijarSeleccion] = useState<{
    premio: string;
    orden: number;
    numeros: number[];
    participantes: number;
  }>();
  const seleccion =
    seleccionOficial &&
    seleccionOficial.premio === premioId &&
    seleccionOficial.orden >= pasos.length
      ? seleccionOficial
      : undefined;
  const mezclando = extrayendo && !!seleccion;
  const operacion = useRef<AbortController | null>(null);
  useEffect(() => () => operacion.current?.abort(), []);
  const solicitud = useRef<{ clave: string; id: string } | undefined>(
    undefined,
  );
  const refrescar = useRef(recargar);
  useEffect(() => {
    refrescar.current = recargar;
  }, [recargar]);
  useEffect(() => {
    let vivo = true,
      timer: ReturnType<typeof setTimeout>;
    if (!listo || extrayendo || !["activa", "en_sorteo"].includes(r.estado))
      return;
    async function actualizar() {
      try {
        const x = await rpc<NonNullable<typeof resumen>>("resumen_candidatos", {
          p_rifa: r.id_rifa,
          p_premio: premioId ?? null,
        });
        if (vivo && !operacion.current) {
          if (
            x.estado_rifa !== r.estado ||
            x.extracciones !== extracciones.length
          ) {
            if (x.ultimo_premio && x.extracciones > extracciones.length) {
              seleccionar(x.ultimo_premio);
              sessionStorage.setItem(clave, x.ultimo_premio);
            }
            candidatos(undefined);
            refrescar.current();
            return;
          }
          x.premioConsultado = premioId;
          x.versionConsultada = version;
          error("");
          candidatos((anterior) =>
            anterior && JSON.stringify(anterior) === JSON.stringify(x)
              ? anterior
              : x,
          );
        }
      } catch (e) {
        if (vivo) {
          candidatos(undefined);
          error((e as Error).message);
        }
      }
      if (vivo) timer = setTimeout(actualizar, 1800);
    }
    void actualizar();
    return () => {
      vivo = false;
      clearTimeout(timer);
    };
  }, [
    premioId,
    r.id_rifa,
    r.estado,
    version,
    extrayendo,
    listo,
    extracciones.length,
    clave,
  ]);
  const resumenPremio =
    listo &&
    resumen?.versionConsultada === version &&
    resumen?.premioConsultado === premioId
      ? resumen
      : undefined;
  const ultimo = pasos.at(-1),
    orden = pasos.length + 1;
  const historicos = ultimo?.numeros_elegibles;
  const numerosEsfera =
    (ganador || mezclando || !resumenPremio ? seleccion?.numeros : undefined) ??
    (ganador && Array.isArray(historicos) ? historicos : undefined) ??
    resumenPremio?.muestra ??
    undefined;
  const participantes =
    (mezclando ? seleccion?.participantes : undefined) ??
    resumenPremio?.participantes;
  const operacionApertura =
    resumen?.puede_vender === false ? "cobros" : "ventas";
  const [pelotas, contarPelotas] = useState(0);
  const consistente =
    !!resumenPremio &&
    resumenPremio.estado_rifa === r.estado &&
    resumenPremio.numeros > 0 &&
    resumenPremio.numeros === pelotas &&
    resumenPremio.numeros === resumenPremio.muestra?.length &&
    new Set(resumenPremio.muestra).size === resumenPremio.numeros;
  const valor = (e: Fila) => numero(Number(e.numero));
  return (
    <>
      <section ref={escenario} className="transmision">
        <p className="ceja">SORTEO OFICIAL · {r.nombre}</p>
        {document.fullscreenEnabled && (
          <button
            className="pantalla-completa"
            onClick={() => {
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : escenario.current!.requestFullscreen()
              ).catch(() => error("Pantalla completa no disponible."));
            }}
          >
            Pantalla completa
          </button>
        )}
        {err && <p role="alert">{err}</p>}
        {err && !listo && (
          <button onClick={recargar}>Reintentar historial</button>
        )}
        {["activa", "en_sorteo"].includes(r.estado) && (
          <Tombola
            alPintar={contarPelotas}
            muestra={numerosEsfera}
            mezcla={mezclando}
            ganadora={!!ganador}
            confeti={!!ganador && Number(ganador.orden_sorteo) === celebracion}
            salida={
              ganador
                ? Number(ganador.numero)
                : seleccion && salida !== undefined
                  ? salida
                  : !extrayendo && ultimo
                    ? Number(ultimo.numero)
                    : undefined
            }
          />
        )}
        {r.estado === "activa" ? (
          <>
            <h2>Iniciar sorteo</h2>
            <p>
              {r.permitir_ventas_sorteo
                ? "Las ventas seguirán abiertas."
                : "Al iniciar se cierran las ventas."}{" "}
              {r.incluir_numeros_sin_pagar
                ? "Participan los números de ventas y reservas vigentes, incluso con saldo pendiente."
                : "Participan solo los números pagados al 100 %."}
            </p>
            {listo && (
              <Accion
                texto="Iniciar sorteo oficial"
                ejecutar={async () => {
                  if (
                    !confirm(
                      "¿Iniciar el sorteo oficial con la configuración actual?",
                    )
                  )
                    throw Error("El sorteo sigue pendiente.");
                  await rpc("iniciar_sorteo", { p_rifa: r.id_rifa });
                  recargar();
                }}
              />
            )}
          </>
        ) : ["anulada", "terminada"].includes(r.estado) ? (
          <h2>
            {r.estado === "anulada" ? "Rifa anulada" : "Sorteo terminado"}
          </h2>
        ) : p && versionHistorial !== undefined ? (
          <>
            <h2>{p.es_sorpresa && !ganador ? "Premio sorpresa" : p.nombre}</h2>
            {(p.imagen_url || p.es_sorpresa) && (
              <img
                className="foto-sorteo"
                src={
                  (p.es_sorpresa && !ganador) || !p.imagen_url
                    ? "/regalo-sorpresa.svg"
                    : p.imagen_url
                }
                alt={p.es_sorpresa && !ganador ? "Premio sorpresa" : p.nombre}
              />
            )}
            <p>
              Premio {p.orden_sorteo} de {premios.length} · Gana el número de la
              selección {p.numero_extraccion_ganadora} ·{" "}
              {p.numero_extraccion_ganadora === 3
                ? "A la tercera es la vencida"
                : p.numero_extraccion_ganadora === 1
                  ? "Al primer número"
                  : "Por rondas"}
            </p>
            {!ganador && resumenPremio && (
              <p>
                {resumenPremio.vendidos} vendidos vigentes · {pelotas} pelotas
                en el sorteo · {numerosEsfera?.length ?? 0} números habilitados
                {participantes !== undefined && (
                  <> · {participantes} participantes</>
                )}
              </p>
            )}
            {!ganador && (mezclando || resumenPremio) && (
              <p role="status">
                {mezclando || resumenPremio?.participantes_bloqueados
                  ? "Participantes bloqueados"
                  : "Participantes abiertos"}
              </p>
            )}
            {resumen && (
              <p>
                {resumen.motivo_venta ||
                  (resumen.abiertas ? "Ventas abiertas" : "Ventas cerradas")}
              </p>
            )}
            {r.permitir_ventas_sorteo && pendiente && resumen && (
              <Accion
                texto={
                  (resumen.abiertas ? "Cerrar " : "Reabrir ") +
                  operacionApertura
                }
                ejecutar={async () => {
                  const gestion =
                    operacionApertura === "cobros"
                      ? "los cobros"
                      : "las ventas";
                  if (!confirm("¿Cambiar el estado de " + gestion + "?"))
                    return;
                  await rpc("cambiar_apertura_ventas", {
                    p_rifa: r.id_rifa,
                    p_abrir: !resumen.abiertas,
                  });
                  recargar();
                }}
              />
            )}
            {pasos.length > 0 && (
              <div className="rondas">
                {pasos.map((e) => (
                  <div
                    key={String(e.id_extraccion)}
                    className={e.es_ganadora ? "premiado" : ""}
                  >
                    <small>Selección {e.orden_extraccion}</small>
                    <b>{valor(e)}</b>
                    <small>{e.es_ganadora ? "Ganador" : "No ganador"}</small>
                  </div>
                ))}
              </div>
            )}
            {mezclando && <p role="status">Mezclando los números…</p>}
            {ganador ? (
              <div aria-live="polite">
                <p>Número ganador</p>
                <div className="bola">
                  <span className="pelota-seleccionada">
                    {numero(Number(ganador.numero))}
                  </span>{" "}
                  · {ganador.participante}
                </div>
                {pendiente ? (
                  <button
                    className="principal"
                    onClick={() => mostrar(pendiente.id_premio_rifa)}
                  >
                    Siguiente premio
                  </button>
                ) : (
                  <Accion
                    texto="Finalizar sorteo"
                    ejecutar={async () => {
                      await rpc("finalizar_sorteo", { p_rifa: r.id_rifa });
                      recargar();
                    }}
                  />
                )}
              </div>
            ) : (
              <>
                {ultimo && !mezclando && (
                  <div className="bola" aria-live="polite">
                    <span className="pelota-seleccionada">{valor(ultimo)}</span>{" "}
                    · Número no ganador
                  </div>
                )}
                {p.numero_extraccion_ganadora > 1 && (
                  <p>
                    {orden === p.numero_extraccion_ganadora
                      ? "Esta ronda elige al ganador."
                      : "Ronda " +
                        orden +
                        " de " +
                        p.numero_extraccion_ganadora +
                        ". El ganador se elige en la última ronda."}
                  </p>
                )}

                <Accion
                  deshabilitado={!consistente || extrayendo}
                  ayuda="Sacar número"
                  texto={orden === 1 ? "Sortear" : "Sacar siguiente número"}
                  ejecutar={async () => {
                    if (operacion.current || !consistente) return;
                    const controlador = new AbortController();
                    operacion.current = controlador;
                    mostrar(p.id_premio_rifa);
                    fijarSeleccion(undefined);
                    extraida(undefined);
                    extraer(true);
                    try {
                      const claveSolicitud = p.id_premio_rifa + ":" + orden;
                      if (solicitud.current?.clave !== claveSolicitud)
                        solicitud.current = {
                          clave: claveSolicitud,
                          id: crypto.randomUUID(),
                        };
                      const resultado = await rpc<
                        Fila & {
                          numeros_elegibles: number[];
                          participantes_elegibles: number;
                        }
                      >("extraer_numero_sorteo", {
                        p_rifa: r.id_rifa,
                        p_premio: p.id_premio_rifa,
                        p_orden: orden,
                        p_solicitud: solicitud.current.id,
                        p_elegibles: null,
                      });
                      if (controlador.signal.aborted) return;
                      fijarSeleccion({
                        premio: p.id_premio_rifa,
                        orden,
                        numeros: resultado.numeros_elegibles,
                        participantes: resultado.participantes_elegibles,
                      });
                      const reducida = matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches;
                      const [datos] = await Promise.all([
                        filas<Fila>("numero_rifa", [
                          "id_numero_rifa",
                          String(resultado.id_numero_rifa),
                        ]),
                        esperarAnimacion(
                          reducida ? 0 : 2200,
                          controlador.signal,
                        ),
                      ]);
                      const bola = datos.find(
                        (n) => n.id_numero_rifa === resultado.id_numero_rifa,
                      );
                      if (controlador.signal.aborted) return;
                      if (bola) {
                        extraida(Number(bola.numero));
                        if (!reducida)
                          await esperarAnimacion(850, controlador.signal);
                      }
                    } finally {
                      operacion.current = null;
                      if (!controlador.signal.aborted) {
                        controlador.abort();
                        extraer(false);
                        recargar();
                      }
                    }
                  }}
                />
              </>
            )}
          </>
        ) : (
          <p>Cargando premio…</p>
        )}
        {ganadores.length > 0 && (
          <details className="ganadores-pantalla">
            <summary>Ganadores anteriores</summary>
            {ganadores.map((g) => (
              <p key={String(g.orden_sorteo)}>
                {g.premio} · {numero(Number(g.numero))} · {g.participante}
              </p>
            ))}
          </details>
        )}
      </section>
      <h2>Ganadores</h2>
      {ganadores.map((g) => (
        <p key={String(g.orden_sorteo)}>
          {g.premio} · {numero(Number(g.numero))} · {g.participante}
        </p>
      ))}
      <h2>Historial de números seleccionados</h2>
      {extracciones
        .slice()
        .reverse()
        .map((e) => (
          <div key={String(e.id_extraccion)}>
            <p>
              {premios.find(
                (p) =>
                  p.id_premio_rifa === e.id_premio_rifa &&
                  p.es_sorpresa &&
                  p.estado !== "sorteado",
              )
                ? "Premio sorpresa"
                : premios.find((p) => p.id_premio_rifa === e.id_premio_rifa)
                    ?.nombre}{" "}
              ·{" "}
              {[
                "Primer número seleccionado",
                "Segundo número seleccionado",
                "Tercer número seleccionado",
              ][Number(e.orden_extraccion) - 1] ??
                "Número seleccionado " + e.orden_extraccion}{" "}
              · {valor(e)} ·{" "}
              {e.es_ganadora ? "Número ganador" : "Número no ganador"}
            </p>
            {Number(e.orden_extraccion) === 1 &&
              Array.isArray(e.numeros_elegibles) && (
                <details>
                  <summary>Números elegibles al iniciar el premio</summary>
                  <p>
                    {e.numeros_elegibles
                      .map((n) => numero(Number(n)))
                      .join(", ")}
                  </p>
                </details>
              )}
          </div>
        ))}
    </>
  );
}
