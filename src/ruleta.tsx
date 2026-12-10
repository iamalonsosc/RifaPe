import { useLayoutEffect, useRef } from "react";
import { CelebracionSorteo } from "./celebracion-sorteo";
import type { EscenaJuego } from "./juegos-sorteo";
import { MotorRuleta } from "./motor-ruleta";
import "./ruleta.css";

export default function Ruleta(escena: EscenaJuego) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const indicador = useRef<HTMLOutputElement>(null);
  const motor = useRef<MotorRuleta | null>(null);
  const { alPreparar, alFallar, memoria, observacion } = escena;

  useLayoutEffect(() => {
    const contexto = canvas.current!.getContext("2d");
    if (!contexto) {
      alFallar();
      return;
    }
    const instancia = new MotorRuleta(
      contexto,
      indicador.current!,
      memoria,
      alPreparar,
      alFallar,
    );
    motor.current = instancia;
    return () => {
      instancia.liberar();
      motor.current = null;
    };
  }, [alPreparar, alFallar, memoria]);

  useLayoutEffect(() => {
    motor.current?.actualizar(escena);
  }, [escena]);

  useLayoutEffect(() => {
    if (!observacion) return;
    observacion.montajes++;
    const timer = window.setInterval(() => {
      if (motor.current) observacion.informar(motor.current.metricas());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [observacion]);

  const { fotograma } = escena;
  const resultado = fotograma.fase === "resultado";
  const ganador = resultado && fotograma.ganador;
  const etiqueta = resultado
    ? ganador
      ? "Número ganador"
      : "Extraído sin premio"
    : "Número actual";
  return (
    <div className="ruleta" data-juego-visual="wheel">
      <div className="ruleta-disco">
        <div className="ruleta-lienzo">
          <canvas
            ref={canvas}
            aria-label={escena.elegibles.length + " segmentos elegibles"}
          />
        </div>
        <div className="ruleta-centro" aria-hidden="true">
          <strong>RifaPes</strong>
          <span>¡Mucha suerte!</span>
        </div>
        <span className="ruleta-flecha" aria-hidden="true" />
      </div>
      <div
        className="ruleta-indicador"
        data-ganador={ganador || undefined}
        data-indicador-compartido={!!escena.mostrarNumero || undefined}
      >
        {!escena.mostrarNumero && (
          <span>{escena.elegibles.length ? etiqueta : "Sin números elegibles"}</span>
        )}
        <output
          ref={indicador}
          aria-live="off"
          aria-label="Número bajo la flecha"
          hidden={!!escena.mostrarNumero}
        />
        {ganador && <CelebracionSorteo confeti={escena.confeti} />}
      </div>
    </div>
  );
}
