import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { numero } from "./datos";
import { MotorTombola, type Calidad, type Metricas } from "./motor-tombola";

const coloresConfeti = [
  "#ffcd59",
  "#fa7da2",
  "#61e7be",
  "#bfa3ff",
  "#79d3ff",
  "#ff9865",
];
const piezasConfeti = Array.from({ length: 26 }, (_, i) => {
  const direccion = i % 2 === 0 ? -1 : 1;
  const alcance = 8 + ((i * 7) % 37);
  return {
    "--alcance": direccion * alcance + "cqw",
    "--altura": -(22 + ((i * 13) % 44)) + "cqw",
    "--caida": 4 + ((i * 5) % 15) + "cqw",
    "--giro": direccion * (250 + ((i * 43) % 440)) + "deg",
    "--duracion": 880 + ((i * 39) % 380) + "ms",
    "--demora": ((i * 17) % 92) + "ms",
    backgroundColor:
      coloresConfeti[(i + Math.floor(i / 6)) % coloresConfeti.length],
  } as CSSProperties;
});

export interface ObservacionTombola {
  montajes: number;
  informar: (m: Metricas) => void;
}
export function Tombola({
  muestra,
  mezcla,
  salida,
  ganadora,
  confeti = false,
  alPintar,
  calidad = "automatica",
  observacion,
}: {
  muestra?: readonly number[];
  mezcla: boolean;
  salida?: number;
  ganadora?: boolean;
  confeti?: boolean;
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
            {ganadora && (
              <span className="celebracion-pelota" aria-hidden="true">
                {confeti &&
                  piezasConfeti.map((estilo, i) => (
                    <i key={i} style={estilo} />
                  ))}
              </span>
            )}
          </span>
        )}
      </div>
      <div className="pedestal" />
    </div>
  );
}
