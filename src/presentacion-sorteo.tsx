import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { Maximize, Minimize, Volume2, VolumeX } from "lucide-react";
import "./presentacion-sorteo.css";

export function usePresentacion(escenario: RefObject<HTMLElement | null>) {
  const [activa, activar] = useState(false);
  const [ampliada, ampliar] = useState(false);
  const [visible, mostrar] = useState(true);
  const reloj = useRef<number>(undefined);

  useEffect(() => {
    function sincronizar() {
      activar(document.fullscreenElement === escenario.current);
    }
    document.addEventListener("fullscreenchange", sincronizar);
    return () => {
      window.clearTimeout(reloj.current);
      document.removeEventListener("fullscreenchange", sincronizar);
    };
  }, [escenario]);
  useEffect(() => {
    if (!ampliada) return;
    function salir(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !escenario.current?.querySelector("dialog[open]")
      )
        ampliar(false);
    }
    window.addEventListener("keydown", salir);
    return () => window.removeEventListener("keydown", salir);
  }, [ampliada, escenario]);

  function despertar() {
    mostrar(true);
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => mostrar(false), 3000);
  }
  async function alternar() {
    despertar();
    if (ampliada) return ampliar(false);
    if (document.fullscreenElement === escenario.current) {
      await document.exitFullscreen();
      return;
    }
    try {
      await escenario.current!.requestFullscreen();
    } catch {
      ampliar(true);
    }
  }
  return {
    activa: activa || ampliada,
    ampliada,
    visible,
    alternar,
    despertar,
    interaccion:
      activa || ampliada
        ? {
            onPointerMove: despertar,
            onPointerDown: despertar,
            onKeyDown: despertar,
          }
        : {},
  };
}

export function BarraSorteo({
  presentacion,
  nivelSonido,
  fija,
  children,
  className = "",
}: {
  presentacion: ReturnType<typeof usePresentacion>;
  nivelSonido: { volumen: number; cambiarVolumen: (nivel: number) => void };
  fija?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const { volumen, cambiarVolumen } = nivelSonido;
  const IconoPantalla = presentacion.activa ? Minimize : Maximize;
  const etiquetaPantalla = presentacion.activa ? "Salir de pantalla completa" : "Pantalla completa";
  const IconoSonido = volumen > 0 ? Volume2 : VolumeX;
  return (
    <>
      {presentacion.activa && (
        <button
          type="button"
          className="mostrar-controles-sorteo"
          onClick={presentacion.despertar}
        >
          Mostrar controles
        </button>
      )}
      <div
        className={"barra-sorteo " + className}
        data-visible={fija || presentacion.visible || undefined}
        onPointerLeave={presentacion.despertar}
        onFocus={presentacion.despertar}
      >
        {children}
        <div className="controles-presentacion-sorteo">
          <label className="volumen-sorteo">
            <IconoSonido size={17} aria-hidden="true" />
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumen}
              style={{ "--nivel-volumen": `${volumen}%` } as CSSProperties}
              aria-label="Volumen del sorteo"
              aria-valuetext={volumen === 0 ? "Silencio" : `${volumen}%`}
              onChange={(e) => cambiarVolumen(e.currentTarget.valueAsNumber)}
            />
            <span className="porcentaje-volumen-sorteo" aria-hidden="true">{volumen}%</span>
          </label>
          <button
            type="button"
            data-control={presentacion.activa ? "salir" : "ampliar"}
            title={etiquetaPantalla}
            aria-label={etiquetaPantalla}
            onClick={presentacion.alternar}
          >
            <IconoPantalla size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}
