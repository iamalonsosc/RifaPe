import { useLayoutEffect, useRef, type ReactNode } from "react";
import { numero } from "./datos";
import { MotorTombola, type Calidad, type Metricas } from "./motor-tombola";

export interface ObservacionTombola {
  montajes: number;
  informar: (m: Metricas) => void;
}
export function Tombola({
  muestra,
  mezcla,
  salida,
  adornoSalida,
  alPintar,
  calidad = "automatica",
  observacion,
}: {
  muestra?: readonly number[];
  mezcla: boolean;
  salida?: number;
  adornoSalida?: ReactNode;
  alPintar?: (cantidad: number) => void;
  calidad?: Calidad;
  observacion?: ObservacionTombola;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motor = useRef<MotorTombola | null>(null);
  useLayoutEffect(() => {
    const instancia = new MotorTombola(canvas.current!, alPintar);
    motor.current = instancia;
    if (observacion) observacion.montajes++;
    const reloj =
      observacion &&
      window.setInterval(
        () => observacion.informar(instancia.diagnostico()),
        1000,
      );
    return () => {
      window.clearInterval(reloj);
      instancia.liberar();
      motor.current = null;
    };
  }, [alPintar, observacion]);
  useLayoutEffect(() => {
    motor.current?.actualizar(muestra, mezcla, salida, calidad);
  }, [muestra, mezcla, salida, calidad, alPintar, observacion]);
  return (
    <div className={mezcla ? "maquina mezclando" : "maquina"}>
      <div className="cuerpo-esfera">
        <div className="cristal">
          <canvas ref={canvas} aria-label="Esfera de números del sorteo" />
        </div>
        {salida !== undefined && (
          <span key={salida} className="salida-oficial">
            {numero(salida)}
            {adornoSalida}
          </span>
        )}
      </div>
      <div className="pedestal" />
    </div>
  );
}
