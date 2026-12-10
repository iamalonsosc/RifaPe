import {
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import type { EscenaJuego, Juego, JuegoDisponible } from "./juegos-sorteo";
import "./juegos-sorteo.css";

const transicionMs = 300;

interface Montaje {
  juego: JuegoDisponible;
  Escena: ComponentType<EscenaJuego>;
}

interface Cambio {
  desde: number;
  validar?: () => Promise<void>;
  validando?: boolean;
  abortar: AbortController;
  terminar: (resultado: "listo" | "fallo" | "cancelado") => void;
}

interface Pendiente extends Montaje {
  cambio: Cambio;
  listo: boolean;
  tiempoPreparacion?: number;
}

export function useControladorJuegos(
  inicial: Montaje,
  permiteCambiar: boolean,
) {
  const [activo, activar] = useState(inicial);
  const [pendiente, preparar] = useState<Pendiente>();
  const [ocupado, ocupar] = useState(false);
  const [tiempoPreparacion, registrarPreparacion] = useState<number>();
  const [error, informar] = useState("");
  const operacion = useRef<Cambio | null>(null);

  useLayoutEffect(() => () => operacion.current?.abortar.abort(), []);

  useLayoutEffect(() => {
    if (!permiteCambiar) operacion.current?.terminar("cancelado");
  }, [permiteCambiar]);

  useEffect(() => {
    if (!pendiente?.listo) return;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : transicionMs;
    const timer = window.setTimeout(() => {
      if (operacion.current !== pendiente.cambio) return;
      registrarPreparacion(pendiente.tiempoPreparacion);
      pendiente.cambio.terminar("listo");
    }, ms);
    return () => window.clearTimeout(timer);
  }, [pendiente]);

  function cambiar(
    juego: Juego,
    validar?: () => Promise<void>,
  ): Promise<boolean> {
    if (!permiteCambiar || ocupado || operacion.current || !juego.disponible)
      return Promise.resolve(false);
    informar("");
    if (juego.id === activo.juego.id) return Promise.resolve(true);

    ocupar(true);
    return new Promise((resolver) => {
      const abortar = new AbortController();
      let cargado: Montaje | undefined;
      function cancelarCarga() {
        window.clearTimeout(limite);
        if (operacion.current === cambio) operacion.current = null;
        resolver(false);
      }
      function terminar(resultado: "listo" | "fallo" | "cancelado") {
        const exito = resultado === "listo";
        if (operacion.current !== cambio) return;
        window.clearTimeout(limite);
        operacion.current = null;
        if (exito && cargado) activar(cargado);
        if (resultado === "fallo")
          informar(
            "No se pudo preparar el juego. Se conserva el escenario anterior.",
          );
        preparar(undefined);
        ocupar(false);
        resolver(exito);
        abortar.signal.removeEventListener("abort", cancelarCarga);
        if (!exito) abortar.abort();
      }
      const cambio = { abortar, terminar, validar, desde: performance.now() };
      const limite = window.setTimeout(() => terminar("fallo"), 10000);
      operacion.current = cambio;
      abortar.signal.addEventListener("abort", cancelarCarga, { once: true });

      void Promise.resolve()
        .then(() => {
          abortar.signal.throwIfAborted();
          return juego.cargar(abortar.signal);
        })
        .then((Escena) => {
          if (operacion.current !== cambio) return;
          cargado = { juego, Escena };
          preparar({ ...cargado, cambio, listo: false });
        })
        .catch(() => terminar("fallo"));
    });
  }

  async function listo(cambio: Cambio) {
    if (operacion.current !== cambio || cambio.validando) return;
    cambio.validando = true;
    try {
      await cambio.validar?.();
    } catch {
      cambio.terminar("fallo");
      return;
    }
    if (operacion.current !== cambio) return;
    const tiempoPreparacion = performance.now() - cambio.desde;
    preparar((p) =>
      p?.cambio === cambio && !p.listo
        ? { ...p, listo: true, tiempoPreparacion }
        : p,
    );
  }

  return {
    activo,
    pendiente,
    ocupado,
    tiempoPreparacion,
    error,
    cambiar,
    listo,
    cancelar: () => operacion.current?.terminar("cancelado"),
    enCurso: () => operacion.current !== null,
  };
}

class LimiteGrafico extends Component<
  { children: ReactNode; fallo: () => void; respaldo: ReactNode },
  { fallo: boolean }
> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch() {
    this.props.fallo();
  }

  render() {
    return this.state.fallo ? this.props.respaldo : this.props.children;
  }
}

const reposo = { fase: "reposo" } as const;

export function VisorJuegos({
  control,
  escena,
  elegiblesPendientes = escena.elegibles,
  alFallar,
}: {
  control: ReturnType<typeof useControladorJuegos>;
  elegiblesPendientes?: readonly number[];
  alFallar?: () => void;
  escena: Omit<EscenaJuego, "activo" | "alPreparar" | "alFallar">;
}) {
  return (
    <div className="visor-juegos" aria-busy={control.ocupado}>
      <CapaJuego
        key={control.activo.juego.id}
        montaje={control.activo}
        escena={escena}
        alFallar={alFallar}
      />
      {control.pendiente && (
        <CapaJuego
          key={control.pendiente.juego.id}
          montaje={control.pendiente}
          escena={{
            ...escena,
            elegibles: elegiblesPendientes,
            fotograma: reposo,
            observacion: undefined,
          }}
          pendiente={control.pendiente}
          alPreparar={control.listo}
        />
      )}
    </div>
  );
}

function CapaJuego({
  montaje,
  escena,
  pendiente,
  alPreparar,
  alFallar,
}: {
  montaje: Montaje;
  escena: Omit<EscenaJuego, "activo" | "alPreparar" | "alFallar">;
  pendiente?: Pendiente;
  alPreparar?: (cambio: Cambio) => void;
  alFallar?: () => void;
}) {
  const [fallo, registrar] = useState(false);
  const { cambio } = pendiente ?? {};
  const eventos = useRef<{
    cambio?: Cambio;
    alPreparar?: typeof alPreparar;
    alFallar?: typeof alFallar;
  } | null>(null);
  useLayoutEffect(() => {
    eventos.current = { cambio, alPreparar, alFallar };
    return () => {
      eventos.current = null;
    };
  }, [cambio, alPreparar, alFallar]);
  // Los efectos de los hijos pueden avisar antes de que se confirme el papel de la capa.
  const [avisar] = useState(() => ({
    listo: () => {
      queueMicrotask(() => {
        const e = eventos.current;
        if (e?.cambio) e.alPreparar?.(e.cambio);
      });
    },
    error: () => {
      queueMicrotask(() => {
        const e = eventos.current;
        if (!e) return;
        if (e.cambio) e.cambio.terminar("fallo");
        else {
          registrar(true);
          e.alFallar?.();
        }
      });
    },
  }));
  const respaldo = (
    <div className="juego-estatico">
      <img src={montaje.juego.imagen} alt="" width="240" height="144" />
      <p role="alert">La animación no está disponible.</p>
      <p>El resultado se conserva en el ensayo.</p>
    </div>
  );
  return (
    <div
      className={
        pendiente
          ? "capa-juego entrante" + (pendiente.listo ? " visible" : "")
          : "capa-juego"
      }
      aria-hidden={pendiente ? true : undefined}
      inert={!!pendiente}
    >
      <LimiteGrafico fallo={avisar.error} respaldo={respaldo}>
        {fallo ? (
          respaldo
        ) : (
          <montaje.Escena
            {...escena}
            activo={!pendiente}
            alPreparar={avisar.listo}
            alFallar={avisar.error}
          />
        )}
      </LimiteGrafico>
    </div>
  );
}
