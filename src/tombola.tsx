import { useLayoutEffect, useRef } from "react";
import { CelebracionSorteo } from "./celebracion-sorteo";
import { numero } from "./datos";
import { MotorTombola } from "./motor-tombola";
import type { Calidad, ObservacionJuego } from "./juegos-sorteo";

export function Tombola({
  muestra,
  mezcla,
  salida,
  ganadora,
  confeti = false,
  alPintar,
  alError,
  pausada = false,
  calidad = "automatica",
  observacion,
}: {
  muestra?: readonly number[];
  mezcla: boolean;
  salida?: number;
  ganadora?: boolean;
  confeti?: boolean;
  alPintar?: (cantidad: number) => void;
  alError?: () => void;
  pausada?: boolean;
  calidad?: Calidad;
  observacion?: ObservacionJuego;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motor = useRef<MotorTombola | null>(null);
  useLayoutEffect(() => {
    const instancia = new MotorTombola(canvas.current!, alPintar, alError);
    motor.current = instancia;
    return () => {
      instancia.liberar();
      motor.current = null;
    };
  }, [alPintar, alError]);
  useLayoutEffect(() => {
    motor.current?.actualizar(muestra, mezcla, salida, calidad, pausada);
  }, [muestra, mezcla, salida, calidad, pausada, alPintar, alError]);
  useLayoutEffect(() => {
    if (!observacion) return;
    observacion.montajes++;
    const reloj = window.setInterval(() => {
      if (motor.current) observacion.informar(motor.current.diagnostico());
    }, 1000);
    return () => window.clearInterval(reloj);
  }, [observacion]);
  return (
    <div className={mezcla ? "maquina mezclando" : "maquina"}>
      <div className="cuerpo-esfera">
        <div className="cristal">
          <canvas ref={canvas} aria-label="Esfera de números del sorteo" />
        </div>
        {salida !== undefined && (
          <span key={salida} className="salida-oficial">
            {numero(salida)}
            {ganadora && <CelebracionSorteo confeti={confeti} />}
          </span>
        )}
      </div>
      <div className="pedestal" />
    </div>
  );
}
