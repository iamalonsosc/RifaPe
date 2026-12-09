import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Campo } from "./controles";
import { numero } from "./datos";
import { Tombola } from "./tombola";
import type { Calidad, Metricas } from "./motor-tombola";
import "./laboratorio-sorteo.css";

const coloresConfeti = [
  "#ffcd59",
  "#fa7da2",
  "#61e7be",
  "#bfa3ff",
  "#79d3ff",
  "#ff9865",
];
const piezasConfeti = Array.from({ length: 26 }, (_, i) => {
  const direccion = i % 2 === 0 ? -1 : 1;
  const alcance = 8 + ((i * 7) % 37);
  return {
    "--alcance": direccion * alcance + "cqw",
    "--altura": -(22 + ((i * 13) % 44)) + "cqw",
    "--caida": 4 + ((i * 5) % 15) + "cqw",
    "--giro": direccion * (250 + ((i * 43) % 440)) + "deg",
    "--duracion": 880 + ((i * 39) % 380) + "ms",
    "--demora": ((i * 17) % 92) + "ms",
    backgroundColor:
      coloresConfeti[(i + Math.floor(i / 6)) % coloresConfeti.length],
  } as CSSProperties;
});

interface Seleccion {
  premio: number;
  ronda: number;
  n: number;
  ganadora: boolean;
}
interface Ensayo {
  fase: "configuracion" | "lista" | "mezcla" | "salida" | "resultado";
  historial: Seleccion[];
  actual?: Seleccion;
  muestra?: number[];
}
const inicial: Ensayo = { fase: "configuracion", historial: [] };
type Accion =
  | { tipo: "iniciar" | "reiniciar" | "salida" | "resultado" }
  | {
      tipo: "extraer";
      numeros: number[];
      premios: number;
      regla: number;
      azar: number;
    };

function avanzar(s: Ensayo, a: Accion): Ensayo {
  switch (a.tipo) {
    case "reiniciar":
      return inicial;
    case "iniciar":
      return s.fase === "configuracion" ? { ...inicial, fase: "lista" } : s;
    case "salida":
      return s.fase === "mezcla" ? { ...s, fase: "salida" } : s;
    case "resultado":
      return s.fase === "salida" && s.actual
        ? { ...s, fase: "resultado", historial: [...s.historial, s.actual] }
        : s;
    case "extraer": {
      if (s.fase !== "lista" && s.fase !== "resultado") return s;
      const ultima = s.historial.at(-1);
      const premio = ultima ? ultima.premio + Number(ultima.ganadora) : 1;
      if (premio > a.premios) return s;
      const ronda = ultima && ultima.premio === premio ? ultima.ronda + 1 : 1;
      const usados = new Set(
        s.historial
          .filter((e) => e.ganadora || e.premio === premio)
          .map((e) => e.n),
      );
      const muestra = a.numeros.filter((n) => !usados.has(n));
      const n = muestra[Math.floor(a.azar * muestra.length)];
      return {
        ...s,
        fase: "mezcla",
        muestra,
        actual: { premio, ronda, n, ganadora: ronda === a.regla },
      };
    }
  }
}

// El reloj del ensayo cuenta solo tiempo visible y conserva el tiempo restante al volver.
function despuesDe(ms: number, completar: () => void) {
  let restante = ms,
    desde = 0,
    timer: number | undefined;
  function visibilidad() {
    if (timer !== undefined) {
      window.clearTimeout(timer);
      restante = Math.max(0, restante - (performance.now() - desde));
      timer = undefined;
    }
    if (!document.hidden) {
      desde = performance.now();
      timer = window.setTimeout(() => {
        cancelar();
        completar();
      }, restante);
    }
  }
  function cancelar() {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", visibilidad);
  }
  document.addEventListener("visibilitychange", visibilidad);
  visibilidad();
  return cancelar;
}

function Diagnostico({
  m,
  remontajes,
  errores,
}: {
  m?: Metricas;
  remontajes: number;
  errores: number;
}) {
  const valor = (n?: number | null, unidad = "") =>
    n == null ? "No disponible" : n.toFixed(1) + unidad;
  const filas = [
    ["FPS actuales", valor(m?.fps)],
    ["FPS promedio", valor(m?.promedio)],
    ["Tiempo por fotograma", valor(m?.ms, " ms")],
    ["Intervalo p95", valor(m?.p95, " ms")],
    ["Pelotas activas", m?.activas],
    ["Calidad efectiva", m?.calidad],
    ["Ciclos de animación activos", m?.ciclos],
    ["Remontajes de la esfera", remontajes],
    ["Errores detectados", m && m.errores + errores],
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
  const [s, enviar] = useReducer(avanzar, inicial);
  const [auto, automaticas] = useState(false),
    [reinicios, reiniciarMotor] = useState(0);
  const [metricas, informar] = useState<Metricas>();
  const [observacion] = useState(() => ({ montajes: 0, informar }));
  const [fallos, registrar] = useState({ total: 0, ultimo: "" });
  const audio = useRef<AudioContext | null>(null);
  const escenario = useRef<HTMLDivElement>(null);
  const bolas = useMemo(
    () => Array.from({ length: cantidad }, (_, i) => i + 1),
    [cantidad],
  );
  const { fase, actual } = s;
  const configurando = fase === "configuracion";
  const terminada =
    fase === "resultado" && actual?.ganadora && actual.premio === premios;
  const mezclando = fase === "mezcla" || fase === "salida";
  const valido =
    Number(duracion) >= 0.5 &&
    Number(duracion) <= 60 &&
    Number.isInteger(premios) &&
    premios >= 1 &&
    premios <= cantidad - regla + 1;
  const extraer = () =>
    enviar({
      tipo: "extraer",
      numeros: bolas,
      premios,
      regla,
      azar: Math.random(),
    });
  function fallo(mensaje: string) {
    registrar((f) => ({ total: f.total + 1, ultimo: mensaje }));
  }
  function prepararAudio() {
    try {
      audio.current ??= new AudioContext();
      void audio.current
        .resume()
        .catch(() => fallo("No se pudo activar el sonido."));
    } catch {
      fallo("Sonido no disponible.");
    }
  }
  useEffect(
    () => () => {
      if (audio.current) void audio.current.close();
    },
    [],
  );
  useEffect(() => {
    if (fase !== "resultado" || !sonido || audio.current?.state !== "running")
      return;
    const ctx = audio.current,
      tono = ctx.createOscillator(),
      volumen = ctx.createGain();
    tono.frequency.value = actual?.ganadora ? 784 : 440;
    volumen.gain.setValueAtTime(0.055, ctx.currentTime);
    volumen.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    tono.connect(volumen).connect(ctx.destination);
    tono.start();
    tono.stop(ctx.currentTime + 0.2);
    tono.onended = () => {
      tono.disconnect();
      volumen.disconnect();
    };
    return () => {
      tono.disconnect();
      volumen.disconnect();
    };
  }, [fase, sonido, actual]);
  useEffect(() => {
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : Number(duracion) * 1000;
    const salida = Math.min(600, ms / 2);
    if (fase === "mezcla")
      return despuesDe(ms - salida, () => enviar({ tipo: "salida" }));
    if (fase === "salida")
      return despuesDe(salida, () => enviar({ tipo: "resultado" }));
  }, [fase, duracion]);
  useEffect(() => {
    if (!auto || terminada || (fase !== "resultado" && fase !== "lista"))
      return;
    return despuesDe(fase === "lista" ? 0 : 850, () =>
      enviar({
        tipo: "extraer",
        numeros: bolas,
        premios,
        regla,
        azar: Math.random(),
      }),
    );
  }, [auto, terminada, fase, bolas, premios, regla]);

  return (
    <div className="laboratorio">
      <h1>Laboratorio de sorteos</h1>
      <p>Ensayo local con números y premios ficticios.</p>
      <div className="columnas-lab">
        <section className="ajustes-lab">
          <h2>Configuración</h2>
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
              checked={sonido}
              onChange={(e) => {
                activarSonido(e.target.checked);
                if (e.target.checked) prepararAudio();
              }}
            />{" "}
            Sonido
          </label>
          <label>
            <input
              type="checkbox"
              checked={confeti}
              onChange={(e) => activarConfeti(e.target.checked)}
            />{" "}
            Confeti
          </label>
        </section>
        <div className="escenario-lab" ref={escenario}>
          <section className="transmision">
            <div className="cabecera-lab">
              <h2>
                Premio {actual?.premio ?? 1} de {premios || "…"}
              </h2>
              <button
                className="pantalla-completa"
                onClick={() => {
                  if (!document.fullscreenEnabled)
                    return fallo("Pantalla completa no disponible.");
                  void (
                    document.fullscreenElement
                      ? document.exitFullscreen()
                      : escenario.current!.requestFullscreen()
                  ).catch(() => fallo("Pantalla completa no disponible."));
                }}
              >
                Pantalla completa
              </button>
            </div>
            <Tombola
              key={reinicios}
              muestra={s.muestra ?? bolas}
              mezcla={mezclando}
              salida={
                fase === "salida" || fase === "resultado"
                  ? actual?.n
                  : undefined
              }
              calidad={calidad}
              observacion={observacion}
              adornoSalida={
                fase === "resultado" &&
                actual?.ganadora && (
                  <span className="celebracion-pelota-lab" aria-hidden="true">
                    {confeti &&
                      piezasConfeti.map((estilo, i) => (
                        <i key={i} style={estilo} />
                      ))}
                  </span>
                )
              }
            />
            <div role="status" className="resultado-lab">
              {fase === "resultado" && actual ? (
                <>
                  <strong>
                    {actual.ganadora ? "Número ganador" : "Número no ganador"} ·{" "}
                    {numero(actual.n)}
                  </strong>
                  {terminada && <span>Ensayo terminado</span>}
                </>
              ) : mezclando ? (
                "Extracción " + actual?.ronda + " de " + regla
              ) : configurando ? (
                "Listo para iniciar"
              ) : (
                "Listo para extraer"
              )}
            </div>
            <div className="acciones-lab">
              {configurando ? (
                <button
                  className="principal"
                  disabled={!valido}
                  onClick={() => {
                    if (sonido) prepararAudio();
                    enviar({ tipo: "iniciar" });
                  }}
                >
                  Iniciar
                </button>
              ) : (
                <button
                  className="principal"
                  disabled={mezclando || terminada || auto}
                  onClick={extraer}
                >
                  Extraer pelota
                </button>
              )}
              <button
                disabled={configurando || terminada}
                aria-pressed={auto && !terminada}
                onClick={() => automaticas(!auto)}
              >
                {auto && !terminada
                  ? "Pausar automáticas"
                  : "Extracciones automáticas"}
              </button>
              <button
                disabled={configurando}
                onClick={() => {
                  automaticas(false);
                  enviar({ tipo: "reiniciar" });
                  reiniciarMotor((n) => n + 1);
                  informar(undefined);
                }}
              >
                Reiniciar
              </button>
            </div>
            {fallos.ultimo && <p role="alert">{fallos.ultimo}</p>}
          </section>
          <Diagnostico
            m={metricas}
            remontajes={Math.max(0, observacion.montajes - 1)}
            errores={fallos.total}
          />
        </div>
      </div>
      {!!s.historial.length && (
        <section className="historial-lab">
          <h2>Extracciones del ensayo</h2>
          <ol reversed>
            {s.historial
              .slice()
              .reverse()
              .map((e) => (
                <li key={e.premio + "-" + e.ronda}>
                  Premio {e.premio} · Ronda {e.ronda} · {numero(e.n)} ·{" "}
                  {e.ganadora ? "Ganador" : "No ganador"}
                </li>
              ))}
          </ol>
        </section>
      )}
    </div>
  );
}
