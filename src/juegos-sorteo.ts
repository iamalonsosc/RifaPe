import type { ComponentType } from "react";

export type Calidad = "automatica" | "baja" | "media" | "alta";
export type IdJuego = "balls" | "wheel" | "mystery-boxes" | "claw-machine";
export type EventoSonidoJuego = "inicio" | "paso" | "cajas-mezcla" | "cajas-paso" | "cajas-seleccion" | "cajas-apertura"
  | "garra-motor" | "garra-cable" | "garra-cierre" | "garra-rampa" | "garra-salida";

export interface Metricas {
  fps: number | null;
  promedio: number | null;
  ms: number | null;
  p95: number | null;
  activas: number;
  calidad: Exclude<Calidad, "automatica">;
  ciclos: number;
  errores: number;
  memoria: number | null;
}

export interface ObservacionJuego {
  montajes: number;
  informar: (metricas: Metricas) => void;
}

export type FotogramaJuego =
  | { fase: "reposo" }
  | { fase: "mezcla"; numero?: number }
  | { fase: "salida" | "resultado"; numero: number; ganador: boolean };

export interface EscenaJuego {
  /** La escena entrante puede preparar y pintar un fotograma estático antes de activarse. */
  activo: boolean;
  pausada?: boolean;
  elegibles: readonly number[];
  capacidad?: number;
  calidad: Calidad;
  duracionMs: number;
  fotograma: FotogramaJuego;
  confeti: boolean;
  transcurrido?: () => number;
  memoria?: Map<string, number>;
  sonar?: (evento: EventoSonidoJuego) => void;
  mostrarNumero?: (numero: number | undefined) => void;
  alPreparar: () => void;
  alFallar: () => void;
  observacion?: ObservacionJuego;
}

interface FichaJuego {
  id: string;
  nombre: string;
  descripcion: string;
  imagen: string;
}

export interface JuegoDisponible extends FichaJuego {
  disponible: true;
  capacidades: readonly ("metricas" | "celebracion")[];
  cargar: (signal: AbortSignal) => Promise<ComponentType<EscenaJuego>>;
}

export type Juego = JuegoDisponible | (FichaJuego & { disponible: false });
