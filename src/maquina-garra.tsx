import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { CelebracionSorteo } from "./celebracion-sorteo";
import { altoGarra, anchoGarra, idGarra } from "./garra-geometria";
import { crearLienzoGarra } from "./garra-lienzo";
import type { EscenaJuego } from "./juegos-sorteo";
import "./maquina-garra.css";

export default function MaquinaGarra(escena: EscenaJuego) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const motor = useRef<ReturnType<typeof crearLienzoGarra>>(undefined);
  const [gabineteListo, mostrarGabinete] = useState(false);
  const fallar = useEffectEvent(() => escena.alFallar());
  const actualizar = useEffectEvent(() => motor.current?.actualizar({
    ...escena,
    alPreparar: gabineteListo ? escena.alPreparar : () => {},
  }));
  const { activo, elegibles, capacidad, calidad, fotograma, duracionMs, pausada, transcurrido, sonar, observacion } = escena;
  const fase = fotograma.fase;
  const elegido = fase !== "reposo" ? fotograma.numero : undefined;
  const ganador = (fase === "salida" || fase === "resultado") && fotograma.ganador;

  useLayoutEffect(() => {
    if (!lienzo.current) return;
    try {
      motor.current = crearLienzoGarra(lienzo.current);
      return () => {
        motor.current?.soltar();
        motor.current = undefined;
      };
    } catch {
      fallar();
    }
  }, []);
  useLayoutEffect(() => {
    if (observacion) observacion.montajes++;
  }, [observacion]);
  useLayoutEffect(() => {
    try {
      actualizar();
    } catch {
      fallar();
    }
  }, [activo, elegibles, capacidad, calidad, fase, elegido, ganador, duracionMs, pausada, transcurrido, sonar, observacion, gabineteListo]);

  return (
    <div className="maquina-garra" data-juego-visual={idGarra}>
      <img src="/juegos/claw-cabinet.svg" alt="" aria-hidden="true" draggable={false}
        onLoad={() => mostrarGabinete(true)} onError={escena.alFallar} />
      <canvas ref={lienzo} width={anchoGarra} height={altoGarra} aria-hidden="true" />
      {activo && fase === "resultado" && ganador && escena.confeti && <CelebracionSorteo confeti />}
    </div>
  );
}
