import { useEffect } from "react";
import { Tombola } from "./tombola";
import type { EscenaJuego, Juego, JuegoDisponible } from "./juegos-sorteo";

function Esfera({
  activo,
  pausada,
  elegibles,
  calidad,
  fotograma,
  confeti,
  observacion,
  alPreparar,
  alFallar,
}: EscenaJuego) {
  useEffect(alPreparar, [alPreparar]);
  return (
    <Tombola
      muestra={elegibles}
      mezcla={
        activo && (fotograma.fase === "mezcla" || fotograma.fase === "salida")
      }
      salida={
        fotograma.fase === "salida" || fotograma.fase === "resultado"
          ? fotograma.numero
          : undefined
      }
      ganadora={fotograma.fase === "resultado" && fotograma.ganador}
      confeti={confeti}
      pausada={pausada}
      calidad={calidad}
      observacion={observacion}
      alError={alFallar}
    />
  );
}

export const esfera = {
  id: "balls",
  nombre: "Esfera de pelotas",
  descripcion: "La tómbola de RifaPes mezcla y revela los números del sorteo.",
  imagen: "/juegos/balls.png",
  disponible: true,
  capacidades: ["metricas", "celebracion"],
  cargar: async () => Esfera,
} satisfies JuegoDisponible;

export const juegoInicial = { juego: esfera, Escena: Esfera };

export const juegos: readonly Juego[] = [
  esfera,
  {
    id: "wheel",
    nombre: "Ruleta de la suerte",
    descripcion: "Una rueda numerada para presentar cada extracción.",
    imagen: "/juegos/wheel.png",
    disponible: true,
    capacidades: ["metricas", "celebracion"],
    cargar: async (signal) => {
      const modulo = await import("./ruleta");
      signal.throwIfAborted();
      return modulo.default;
    },
  },
];
