import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Minimize } from "lucide-react";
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
  fija,
  children,
  className = "",
}: {
  presentacion: ReturnType<typeof usePresentacion>;
  fija?: boolean;
  children: ReactNode;
  className?: string;
}) {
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
        {presentacion.activa && (
          <button data-control="salir" title="Salir de pantalla completa" onClick={presentacion.alternar}>
            <Minimize size={17} aria-hidden="true" />
            Salir de pantalla completa
          </button>
        )}
      </div>
    </>
  );
}
