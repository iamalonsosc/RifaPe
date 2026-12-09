import { useEffect, useRef } from "react";

export function useSonidoSorteo(
  sonido: boolean,
  resultado: boolean,
  ganadora: boolean,
  alFallar: (mensaje: string) => void,
) {
  const audio = useRef<AudioContext | null>(null);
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
  useEffect(
    () => () => {
      if (audio.current) void audio.current.close();
      audio.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!resultado || !sonido || audio.current?.state !== "running") return;
    const ctx = audio.current,
      tono = ctx.createOscillator(),
      volumen = ctx.createGain();
    tono.frequency.value = ganadora ? 784 : 440;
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
  }, [resultado, sonido, ganadora]);
  return prepararAudio;
}
