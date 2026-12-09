import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  useControladorJuegos,
  VisorJuegos,
} from "../../src/controlador-juegos";
import type { EscenaJuego, JuegoDisponible } from "../../src/juegos-sorteo";

export function montarControlador() {
  const raiz = document.createElement("div");
  document.body.replaceChildren(raiz);
  const eventos: string[] = [];
  const ficha = {
    nombre: "Prueba",
    descripcion: "",
    imagen: "",
    disponible: true,
    capacidades: [],
  } as const;

  function escena(id: string) {
    return function Escena({ alPreparar, alFallar, fotograma }: EscenaJuego) {
      useEffect(() => {
        eventos.push("montar " + id);
        return () => {
          eventos.push("liberar " + id);
        };
      }, []);
      useEffect(() => {
        if (id === "grafico") alFallar();
        else alPreparar();
      }, [alPreparar, alFallar]);
      return <p data-testid={"escena-" + id}>{fotograma.fase}</p>;
    };
  }
  const inicial = escena("inicial");
  const juego = { ...ficha, id: "inicial", cargar: async () => inicial };
  const nueva = escena("nueva");
  const grafico = escena("grafico");
  const candidata: JuegoDisponible = {
    ...ficha,
    id: "nueva",
    cargar: async (signal) => {
      eventos.push("cargar nueva");
      signal.addEventListener("abort", () => eventos.push("abortar nueva"), {
        once: true,
      });
      return nueva;
    },
  };

  function Prueba() {
    const [mezcla, mezclar] = useState(false);
    const control = useControladorJuegos({ juego, Escena: inicial }, !mezcla);
    return (
      <>
        <button
          onClick={() => {
            void control.cambiar(candidata);
            void control.cambiar(candidata);
          }}
        >
          Doble cambio
        </button>
        <button
          onClick={() =>
            void control.cambiar({
              ...ficha,
              id: "grafico",
              cargar: async () => grafico,
            })
          }
        >
          Fallo gráfico
        </button>
        <button
          onClick={() =>
            void control.cambiar({
              ...ficha,
              id: "rechazo",
              cargar: async () => {
                throw new Error("carga");
              },
            })
          }
        >
          Fallo de carga
        </button>
        <button
          onClick={() =>
            void control.cambiar({
              ...ficha,
              id: "lenta",
              cargar: (signal) =>
                new Promise((_, rechazar) => {
                  eventos.push("cargar lenta");
                  signal.addEventListener(
                    "abort",
                    () => {
                      eventos.push("abortar lenta");
                      rechazar(signal.reason);
                    },
                    { once: true },
                  );
                }),
            })
          }
        >
          Carga lenta
        </button>
        <button onClick={control.cancelar}>Cancelar carga</button>
        <button
          onClick={() => {
            if (!control.enCurso()) mezclar(!mezcla);
          }}
        >
          Alternar mezcla
        </button>
        <p data-testid="activo">{control.activo.juego.id}</p>
        {control.error && <p role="alert">{control.error}</p>}
        <VisorJuegos
          control={control}
          escena={{
            elegibles: [7, 8],
            calidad: "automatica",
            confeti: true,
            duracionMs: 6500,
            fotograma: { fase: mezcla ? "mezcla" : "reposo" },
          }}
        />
      </>
    );
  }

  const root = createRoot(raiz);
  root.render(<Prueba />);
  return { eventos, desmontar: () => root.unmount() };
}
