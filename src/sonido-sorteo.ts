import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { EventoSonidoJuego } from "./juegos-sorteo";

const tonos = {
  inicio: [390, 0.035, 0.075],
  paso: [560, 0.018, 0.033],
  "cajas-mezcla": [260, 0.025, 0.095],
  "cajas-paso": [490, 0.022, 0.065],
  "cajas-seleccion": [620, 0.027, 0.12],
  "cajas-apertura": [940, 0.026, 0.16],
  "garra-motor": [153, 0.018, 0.34, 116],
  "garra-cable": [220, 0.019, 0.28, 135],
  "garra-cierre": [740, 0.022, 0.085, 290],
  "garra-rampa": [185, 0.023, 0.2, 100],
  "garra-salida": [310, 0.024, 0.12, 135],
} satisfies Record<EventoSonidoJuego, readonly [number, number, number, number?]>;

const rebotesPelotas = [
  { frecuencia: 275, intervalo: 105 },
  { frecuencia: 320, intervalo: 170 },
  { frecuencia: 230, intervalo: 90 },
  { frecuencia: 295, intervalo: 140 },
  { frecuencia: 255, intervalo: 210 },
];

const gananciaMaxima = 4;

function tono(
  ctx: AudioContext,
  salida: GainNode,
  frecuencia: number,
  amplitud: number,
  segundos: number,
  caida?: number,
) {
  const oscilador = ctx.createOscillator();
  const volumen = ctx.createGain();
  oscilador.frequency.value = frecuencia;
  if (caida) {
    oscilador.type = "triangle";
    oscilador.frequency.exponentialRampToValueAtTime(
      caida,
      ctx.currentTime + segundos * 0.75,
    );
  }
  volumen.gain.setValueAtTime(amplitud, ctx.currentTime);
  volumen.gain.exponentialRampToValueAtTime(
    0.001,
    ctx.currentTime + segundos * 0.9,
  );
  oscilador.connect(volumen).connect(salida);
  oscilador.start();
  oscilador.stop(ctx.currentTime + segundos);
  function desconectar() {
    oscilador.disconnect();
    volumen.disconnect();
  }
  oscilador.onended = desconectar;
  return desconectar;
}

export function useSonidoSorteo(
  resultado: boolean,
  ganadora: boolean,
  alFallar: (mensaje: string) => void,
  pausada = false,
  mezclaPelotas = false,
) {
  const [volumen, fijarVolumen] = useState(70);
  const sonido = volumen > 0;
  const audio = useRef<{ ctx: AudioContext; maestro: GainNode } | null>(null);
  const ultimoPaso = useRef(-Infinity);
  function prepararAudio(nivel = volumen) {
    try {
      if (!audio.current) {
        const ctx = new AudioContext();
        const maestro = ctx.createGain();
        maestro.gain.value = nivel * gananciaMaxima / 100;
        maestro.connect(ctx.destination);
        audio.current = { ctx, maestro };
      }
      void audio.current.ctx
        .resume()
        .catch(() => alFallar("No se pudo activar el sonido."));
    } catch {
      alFallar("Sonido no disponible.");
    }
  }
  function cambiarVolumen(nivel: number) {
    fijarVolumen(nivel);
    const grafo = audio.current;
    if (grafo) {
      const ahora = grafo.ctx.currentTime;
      const ganancia = grafo.maestro.gain;
      ganancia.cancelScheduledValues(ahora);
      if (nivel === 0) ganancia.setValueAtTime(0, ahora);
      else ganancia.setTargetAtTime(nivel * gananciaMaxima / 100, ahora, 0.015);
    }
    if (nivel > 0 && !pausada && grafo?.ctx.state !== "running")
      prepararAudio(nivel);
  }
  const sonar = useCallback(
    (evento: EventoSonidoJuego) => {
      const grafo = audio.current;
      if (pausada || !sonido || grafo?.ctx.state !== "running") return;
      const { ctx, maestro } = grafo;
      if (evento !== "inicio" && ctx.currentTime - ultimoPaso.current < 0.055)
        return;
      ultimoPaso.current = ctx.currentTime;
      try {
        const [frecuencia, amplitud, segundos, caida] = tonos[evento];
        tono(ctx, maestro, frecuencia, amplitud, segundos, caida);
      } catch {
        // El audio es decorativo y nunca interrumpe la extracción.
      }
    },
    [sonido, pausada],
  );

  useEffect(
    () => () => {
      if (audio.current) void audio.current.ctx.close().catch(() => {});
      audio.current = null;
    },
    [],
  );
  useEffect(() => {
    const ctx = audio.current?.ctx;
    if (!ctx) return;
    if (pausada && ctx.state === "running") void ctx.suspend().catch(() => {});
    else if (!pausada && sonido && ctx.state === "suspended")
      void ctx.resume().catch(() => {});
  }, [pausada, sonido]);
  useEffect(() => {
    if (!mezclaPelotas || pausada || !sonido ||
        matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;

    let paso = 0;
    let timer: number | undefined;
    let apagar: (() => void) | undefined;
    function rebotar() {
      if (document.hidden) return;
      const grafo = audio.current;
      const { frecuencia, intervalo } = rebotesPelotas[paso];
      paso = (paso + 1) % rebotesPelotas.length;
      if (grafo?.ctx.state === "running") {
        try {
          apagar = tono(grafo.ctx, grafo.maestro, frecuencia, 0.032, 0.065, frecuencia * 0.58);
        } catch {
          // La mezcla puede continuar aunque falle el audio.
        }
      }
      timer = window.setTimeout(rebotar, intervalo);
    }
    function detener() {
      window.clearTimeout(timer);
      apagar?.();
      apagar = undefined;
    }
    function visibilidad() {
      detener();
      rebotar();
    }
    document.addEventListener("visibilitychange", visibilidad);
    rebotar();
    return () => {
      document.removeEventListener("visibilitychange", visibilidad);
      detener();
    };
  }, [mezclaPelotas, pausada, sonido]);
  const sonarResultado = useEffectEvent((ganadora: boolean) => {
    const grafo = audio.current;
    if (!sonido || grafo?.ctx.state !== "running") return;
    try {
      return tono(grafo.ctx, grafo.maestro, ganadora ? 784 : 440, 0.055, 0.2);
    } catch {
      // El resultado permanece disponible aunque falle el audio.
    }
  });
  useEffect(() => {
    if (resultado) return sonarResultado(ganadora);
  }, [resultado, ganadora]);
  return { prepararAudio, sonar, nivelSonido: { volumen, cambiarVolumen } };
}
