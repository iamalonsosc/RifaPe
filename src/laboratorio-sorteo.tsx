import {
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { Shuffle, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { Campo } from "./controles";
import { numero } from "./datos";
import { juegoInicial, juegos } from "./catalogo-juegos";
import { VisorJuegos, useControladorJuegos } from "./controlador-juegos";
import {
  avanzar,
  elegibles,
  ensayoInicial,
  siguientePremio,
} from "./ensayo-sorteo";
import { relojVisible, despuesDe } from "./reloj-sorteo";
import { BarraSorteo, usePresentacion } from "./presentacion-sorteo";
import { SelectorJuegos } from "./selector-juegos";
import { TableroSorteo, useIndicadorSorteo } from "./tablero-sorteo";
import type { Calidad, FotogramaJuego, Juego, Metricas } from "./juegos-sorteo";
import { fraccionGiro } from "./ruleta-geometria";
import { useSonidoSorteo } from "./sonido-sorteo";
import "./laboratorio-sorteo.css";

function Diagnostico({
  m,
  remontajes,
  errores,
  juego,
  elegibles,
  preparacion,
}: {
  m?: Metricas;
  remontajes: number;
  errores: number;
  juego: string;
  elegibles: number;
  preparacion?: number;
}) {
  const valor = (n?: number | null, unidad = "") =>
    n == null ? "No disponible" : n.toFixed(1) + unidad;
  const filas = [
    ["FPS actuales", valor(m?.fps)],
    ["FPS promedio", valor(m?.promedio)],
    ["Tiempo por fotograma", valor(m?.ms, " ms")],
    ["Intervalo p95", valor(m?.p95, " ms")],
    ["Juego activo", juego],
    ["Números elegibles", elegibles],
    ["Números en escena", m?.activas],
    ["Preparación del juego", valor(preparacion, " ms")],
    ["Calidad efectiva", m?.calidad],
    ["Ciclos de animación activos", m?.ciclos],
    ["Remontajes gráficos", remontajes],
    ["Errores detectados", (m?.errores ?? 0) + errores],
    ["Memoria JS de la página", valor(m?.memoria, " MiB")],
  ];
  return (
    <section className="diagnostico-lab" aria-label="Diagnóstico del motor">
      <h2>Rendimiento</h2>
      <dl>
        {filas.map(([nombre, v]) => (
          <div key={nombre}>
            <dt>{nombre}</dt>
            <dd>{v ?? "No disponible"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function Laboratorio() {
  const [cantidad, numeros] = useState(100),
    [premios, configurarPremios] = useState(25);
  const [regla, configurarRegla] = useState(1),
    [duracion, segundos] = useState("6.5");
  const [calidad, calidadGrafica] = useState<Calidad>("automatica");
  const [sonido, activarSonido] = useState(true),
    [confeti, activarConfeti] = useState(true);
  const [s, enviar] = useReducer(avanzar, ensayoInicial);
  const [auto, automaticas] = useState(false),
    [reinicios, reiniciarMotor] = useState(0);
  const autoActivo = useRef(false);
  const [alternar, alternancia] = useState(false);
  const [memoria] = useState(() => new Map<string, number>());
  const [metricas, informar] = useState<Metricas>();
  const [observacion] = useState(() => ({ montajes: 0, informar }));
  const [fallos, registrar] = useState({ total: 0, ultimo: "" });
  const escenario = useRef<HTMLDivElement>(null);
  const { conectar: indicador, mostrarNumero } = useIndicadorSorteo();
  const ajustesVisuales = useRef<HTMLDialogElement>(null);
  const bolas = useMemo(
    () => Array.from({ length: cantidad }, (_, i) => i + 1),
    [cantidad],
  );
  const { fase, actual } = s;
  const configurando = fase === "configuracion";
  const terminada = fase === "finalizado";
  const confirmado = fase === "ganador" || terminada;
  const resultado = confirmado || fase === "descartada";
  const permiteCambiar = configurando || fase === "lista" || fase === "ganador";
  const control = useControladorJuegos(juegoInicial, permiteCambiar);
  const [selector, mostrarSelector] = useState(false);
  const selectorAbierto = useRef(false);
  const [pausada, pausar] = useState(false);
  const presentacion = usePresentacion(escenario);
  const participantes = useMemo(() => elegibles(s, bolas), [s, bolas]);
  const juego = control.activo.juego;
  const fotograma: FotogramaJuego =
    (fase === "salida" || resultado) && actual?.juego === juego.id
      ? {
          fase: resultado ? "resultado" : "salida",
          numero: actual.n,
          ganador: !!confirmado,
        }
      : fase === "mezcla" && actual
        ? { fase: "mezcla", numero: actual.n }
        : { fase: "reposo" };
  const { prepararAudio, sonar } = useSonidoSorteo(
    sonido,
    resultado,
    !!actual?.ganadora,
    fallo,
    pausada,
  );
  const duracionMs = Number(duracion) * 1000;
  const mezclando = fase === "mezcla" || fase === "salida";
  const reloj = useMemo(
    () =>
      actual
        ? { ...relojVisible(), ruleta: actual.juego === "wheel" }
        : undefined,
    [actual],
  );
  const elegiblesEscena =
    actual?.juego === juego.id ? (s.muestra ?? participantes) : participantes;
  const enJuego = mezclando || confirmado ? elegiblesEscena.length : participantes.length;
  const valido =
    Number(duracion) >= 0.5 &&
    Number(duracion) <= 60 &&
    Number.isInteger(premios) &&
    premios >= 1 &&
    premios <= cantidad - regla + 1;
  function cambiarPausa() {
    reloj?.pausar(!pausada);
    pausar(!pausada);
  }
  function configurarAuto(activo: boolean) {
    autoActivo.current = activo;
    automaticas(activo);
  }
  function bloqueado() {
    return selectorAbierto.current || control.enCurso() || control.ocupado;
  }
  function extraer() {
    if (
      bloqueado() ||
      autoActivo.current ||
      participantes.length === 0 ||
      (fase !== "lista" && fase !== "descartada")
    )
      return;
    enviar({
      tipo: "extraer",
      numeros: bolas,
      premios,
      regla,
      azar: Math.random(),
      juego: juego.id,
      automatico: false,
    });
  }
  function continuar() {
    if (bloqueado() || fase !== "ganador") return;
    configurarAuto(false);
    enviar({ tipo: "continuar" });
  }
  function abrirSelector() {
    if (!permiteCambiar || bloqueado()) return;
    selectorAbierto.current = true;
    mostrarSelector(true);
  }
  function cerrarSelector() {
    selectorAbierto.current = false;
    mostrarSelector(false);
  }
  async function confirmarJuego(elegido: Juego) {
    if (bloqueado() || !permiteCambiar || !elegido.disponible) return;
    configurarAuto(false);
    await cambiarYContinuar(elegido);
  }
  async function cambiarYContinuar(elegido: Juego) {
    if (!(await control.cambiar(elegido))) return false;
    if (elegido.id !== juego.id) informar(undefined);
    enviar({ tipo: "continuar" });
    return true;
  }
  function fallo(mensaje: string) {
    registrar((f) => ({ total: f.total + 1, ultimo: mensaje }));
  }
  useEffect(() => {
    if (!reloj || !mezclando) return;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : duracionMs;
    const corte = reloj.ruleta ? ms * fraccionGiro : ms - Math.min(600, ms / 2);
    return reloj.iniciar([
      { ms: corte, ejecutar: () => enviar({ tipo: "salida" }) },
      {
        ms,
        ejecutar: () =>
          enviar({
            tipo: "resultado",
            fecha: new Date().toISOString(),
            premios,
          }),
      },
    ]);
  }, [reloj, mezclando, duracionMs, premios]);

  const ejecutarAutomatica = useEffectEvent(async () => {
    if (!autoActivo.current || bloqueado() || participantes.length === 0)
      return;
    if (alternar && fase === "ganador") {
      const siguiente = juegos.find(
        (ficha) => ficha.disponible && ficha.id !== juego.id,
      );
      if (siguiente) {
        if (!(await cambiarYContinuar(siguiente))) configurarAuto(false);
        return;
      }
    }
    enviar({
      tipo: "extraer",
      numeros: bolas,
      premios,
      regla,
      azar: Math.random(),
      juego: juego.id,
      automatico: true,
    });
  });

  useEffect(() => {
    if (
      !auto ||
      selector ||
      control.ocupado ||
      !["lista", "descartada", "ganador"].includes(fase)
    )
      return;
    return despuesDe(
      fase === "lista" ? 0 : 850,
      () => void ejecutarAutomatica(),
    );
  }, [auto, selector, control.ocupado, fase, alternar]);

  const camposVisuales = (
    <>
      <Campo titulo="Calidad gráfica">
        <select
          value={calidad}
          onChange={(e) => calidadGrafica(e.target.value as Calidad)}
        >
          <option value="automatica">Automática</option>
          <option value="baja">Baja</option>
          <option value="media">Media</option>
          <option value="alta">Alta</option>
        </select>
      </Campo>
      <label>
        <input
          type="checkbox"
          checked={confeti}
          onChange={(e) => activarConfeti(e.target.checked)}
        />{" "}
        Confeti
      </label>
    </>
  );
  return (
    <div className="laboratorio">
      <h1>Laboratorio de sorteos</h1>
      <p>Ensayo local con números y premios ficticios.</p>
      <div className="columnas-lab">
        <section className="ajustes-lab">
          <h2>Configuración</h2>
          <label>
            <input
              type="checkbox"
              checked={alternar}
              disabled={auto}
              onChange={(e) => alternancia(e.target.checked)}
            />{" "}
            Alternar juegos entre premios en modo automático
          </label>
          <fieldset disabled={!configurando}>
            <Campo titulo="Números">
              <select
                value={cantidad}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  numeros(n);
                  configurarPremios(Math.min(premios, n - regla + 1));
                }}
              >
                {[10, 25, 50, 75, 100, 125, 150].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Campo>
            <Campo titulo="Premios">
              <input
                type="number"
                min="1"
                max={cantidad - regla + 1}
                value={premios || ""}
                onChange={(e) => configurarPremios(Number(e.target.value))}
              />
            </Campo>
            <Campo titulo="Duración de extracción (s)">
              <input
                type="number"
                min=".5"
                max="60"
                step=".1"
                value={duracion}
                onChange={(e) => segundos(e.target.value)}
              />
            </Campo>
            <Campo titulo="Regla de extracción">
              <select
                value={regla}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  configurarRegla(r);
                  configurarPremios(Math.min(premios, cantidad - r + 1));
                }}
              >
                <option value="1">Primera pelota válida</option>
                <option value="3">A las tres es la vencida</option>
              </select>
            </Campo>
          </fieldset>
          {!valido && (
            <p role="alert">
              Usa entre 1 y {cantidad - regla + 1} premios y una duración entre
              0,5 y 60 segundos.
            </p>
          )}
          {!presentacion.activa && camposVisuales}
          <label>
            <input
              type="checkbox"
              checked={sonido}
              onChange={(e) => {
                activarSonido(e.target.checked);
                if (e.target.checked) prepararAudio();
              }}
            />{" "}
            Sonido
          </label>
        </section>
        <div
          className="escenario-lab"
          ref={escenario}
          data-presentacion={presentacion.activa || undefined}
          data-ampliada={presentacion.ampliada || undefined}
          {...presentacion.interaccion}
        >
          <TableroSorteo
            evento="Rifa de ensayo"
            contexto={terminada ? "Ensayo terminado" : configurando ? "Laboratorio de sorteos" : "Estamos sorteando"}
            premio={{
              orden: actual?.premio ?? siguientePremio(s),
              total: Math.max(1, premios || 1),
              nombre: "Premio ficticio " + (actual?.premio ?? siguientePremio(s)),
            }}
            ventas={false}
            resumen={{ vendidos: cantidad, enJuego, personas: enJuego }}
            ronda={{ actual: actual ? actual.ronda + Number(fase === "descartada") : 1, total: regla }}
            resultado={{
              estado: confirmado ? "ganador" : resultado ? "extraido" : mezclando ? "extraccion" : "espera",
              valor: fase === "mezcla" ? undefined : actual?.n,
              participante: confirmado && actual ? "Participante " + numero(actual.n) : undefined,
              pausada,
              indicador: fase === "mezcla" ? indicador : undefined,
            }}
            juego={juego.nombre}
          >
            <VisorJuegos
              key={reinicios}
              control={control}
              elegiblesPendientes={participantes}
              alFallar={() => {
                informar(undefined);
                registrar((f) => ({ ...f, total: f.total + 1 }));
              }}
              escena={{
                elegibles: elegiblesEscena,
                transcurrido: reloj?.leer,
                pausada,
                sonar,
                mostrarNumero,
                memoria,
                fotograma,
                duracionMs,
                calidad,
                confeti,
                observacion,
              }}
            />
          </TableroSorteo>
          {participantes.length === 0 && !resultado && <p role="status">No quedan números elegibles</p>}
          {control.ocupado && <p role="status">Preparando juego…</p>}
          <BarraSorteo
            presentacion={presentacion}
            fija={
              selector ||
              resultado ||
              control.ocupado ||
              !!control.error ||
              !!fallos.ultimo
            }
          >
            {control.ocupado && (
              <button onClick={control.cancelar}>Cancelar cambio</button>
            )}
            {mezclando && presentacion.activa ? (
              <button className="principal" data-control={pausada ? undefined : "pausa"} onClick={cambiarPausa}>
                {pausada ? "Reanudar" : "Pausar"}
              </button>
            ) : configurando ? (
              <button
                className="principal"
                disabled={!valido || control.ocupado}
                onClick={() => {
                  if (bloqueado() || !valido) return;
                  if (sonido) prepararAudio();
                  enviar({ tipo: "iniciar" });
                }}
              >
                Iniciar
              </button>
            ) : fase === "ganador" ? (
              <button
                className="principal"
                disabled={control.ocupado}
                onClick={continuar}
              >
                Continuar con el mismo juego
              </button>
            ) : (
              <button
                className="principal"
                disabled={
                  mezclando ||
                  terminada ||
                  auto ||
                  control.ocupado ||
                  participantes.length === 0
                }
                onClick={(e) => {
                  if (e.detail < 2) extraer();
                }}
              >
                {juego.id === "wheel" ? "Girar ruleta" : "Extraer pelota"}
              </button>
            )}
            {mezclando && !presentacion.activa && (
              <button data-control={pausada ? undefined : "pausa"} onClick={cambiarPausa}>
                {pausada ? "Reanudar" : "Pausar"}
              </button>
            )}
            {(!presentacion.activa || permiteCambiar) && (
              <button
                data-control="juego"
                title="Cambiar juego"
                disabled={!permiteCambiar || control.ocupado}
                onClick={abrirSelector}
              >
                <Shuffle size={17} aria-hidden="true" />
                Cambiar juego
              </button>
            )}
            {!presentacion.activa && (
              <button
                disabled={configurando || terminada || control.ocupado}
                aria-pressed={auto && !terminada}
                onClick={() => {
                  if (!bloqueado() && !configurando && !terminada)
                    configurarAuto(!autoActivo.current);
                }}
              >
                {auto && !terminada
                  ? "Pausar automáticas"
                  : "Extracciones automáticas"}
              </button>
            )}
            {!presentacion.activa && (
              <button
                disabled={configurando || control.ocupado}
                onClick={() => {
                  if (bloqueado() || configurando) return;
                  configurarAuto(false);
                  enviar({ tipo: "reiniciar" });
                  memoria.clear();
                  pausar(false);
                  reiniciarMotor((n) => n + 1);
                  informar(undefined);
                }}
              >
                Reiniciar
              </button>
            )}
            {presentacion.activa && (
              <button
                data-control={sonido ? "sonido" : "silencio"}
                aria-pressed={sonido}
                title={sonido ? "Desactivar sonido" : "Activar sonido"}
                onClick={() => {
                  activarSonido(!sonido);
                  if (!sonido) prepararAudio();
                }}
              >
                {sonido ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
                Sonido: {sonido ? "Sí" : "No"}
              </button>
            )}
            {presentacion.activa && !mezclando && (
              <button data-control="ajustes" title="Ajustes visuales" onClick={() => ajustesVisuales.current?.showModal()}>
                <SlidersHorizontal size={17} aria-hidden="true" />
                Ajustes visuales
              </button>
            )}
            {!presentacion.activa && (
              <button type="button" data-control="ampliar" onClick={presentacion.alternar}>
                Pantalla completa
              </button>
            )}
          </BarraSorteo>
          {presentacion.activa && (
            <dialog ref={ajustesVisuales} className="selector-juegos" aria-label="Ajustes visuales">
              <h2>Ajustes visuales</h2>
              <div className="campos-ajustes-sorteo">{camposVisuales}</div>
              <form method="dialog" className="acciones-modal-sorteo">
                <button className="principal">Listo</button>
              </form>
            </dialog>
          )}
          {control.error && <p role="alert">{control.error}</p>}
          {fallos.ultimo && <p role="alert">{fallos.ultimo}</p>}
          {selector && (
            <SelectorJuegos
              catalogo={juegos}
              activo={juego.id}
              alCerrar={cerrarSelector}
              alConfirmar={confirmarJuego}
            />
          )}
          <Diagnostico
            m={metricas}
            juego={juego.nombre}
            elegibles={elegiblesEscena.length}
            preparacion={control.tiempoPreparacion}
            remontajes={Math.max(0, observacion.montajes - 1)}
            errores={fallos.total}
          />
        </div>
      </div>
      {!!s.historial.length && (
        <details className="historial-lab" open>
          <summary>Extracciones del ensayo</summary>
          <ol reversed>
            {s.historial
              .slice()
              .reverse()
              .map((e) => (
                <li key={e.premio + "-" + e.ronda} data-juego={e.juego}>
                  Premio {e.premio} · Ronda {e.ronda} · {numero(e.n)} ·{" "}
                  {juegos.find((ficha) => ficha.id === e.juego)?.nombre ??
                    e.juego}{" "}
                  · {e.ganadora ? "Ganador" : "No ganador"}
                </li>
              ))}
          </ol>
        </details>
      )}
    </div>
  );
}
