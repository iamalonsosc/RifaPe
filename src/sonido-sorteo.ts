import { useCallback, useEffect, useRef } from "react";

function tono(
  ctx: AudioContext,
  frecuencia: number,
  amplitud: number,
  segundos: number,
) {
  const oscilador = ctx.createOscillator();
  const volumen = ctx.createGain();
  oscilador.frequency.value = frecuencia;
  volumen.gain.setValueAtTime(amplitud, ctx.currentTime);
  volumen.gain.exponentialRampToValueAtTime(
    0.001,
    ctx.currentTime + segundos * 0.9,
  );
  oscilador.connect(volumen).connect(ctx.destination);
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
  sonido: boolean,
  resultado: boolean,
  ganadora: boolean,
  alFallar: (mensaje: string) => void,
  pausada = false,
) {
  const audio = useRef<AudioContext | null>(null);
  const ultimoPaso = useRef(-Infinity);
  function prepararAudio() {
    try {
      audio.current ??= new AudioContext();
      void audio.current
        .resume()
        .catch(() => alFallar("No se pudo activar el sonido."));
    } catch {
      alFallar("Sonido no disponible.");
    }
  }
  const sonar = useCallback(
    (evento: "inicio" | "paso") => {
      const ctx = audio.current;
      if (pausada || !sonido || ctx?.state !== "running") return;
      if (evento === "paso" && ctx.currentTime - ultimoPaso.current < 0.055)
        return;
      ultimoPaso.current = ctx.currentTime;
      try {
        if (evento === "inicio") tono(ctx, 390, 0.035, 0.075);
        else tono(ctx, 560, 0.018, 0.033);
      } catch {
        // El audio es decorativo y nunca interrumpe la extracción.
      }
    },
    [sonido, pausada],
  );

  useEffect(
    () => () => {
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    },
    [],
  );
  useEffect(() => {
    const ctx = audio.current;
    if (!ctx) return;
    if (pausada && ctx.state === "running") void ctx.suspend().catch(() => {});
    else if (!pausada && sonido && ctx.state === "suspended")
      void ctx.resume().catch(() => {});
  }, [pausada, sonido]);
  useEffect(() => {
    const ctx = audio.current;
    if (!resultado || !sonido || ctx?.state !== "running") return;
    try {
      return tono(ctx, ganadora ? 784 : 440, 0.055, 0.2);
    } catch {
      // El resultado permanece disponible aunque falle el audio.
    }
  }, [resultado, sonido, ganadora]);
  return { prepararAudio, sonar };
}
