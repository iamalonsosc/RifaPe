import { numero } from "./datos";

export function ResultadoJuego({
  resultado,
  terminado,
  siguiente,
  estado,
}: {
  resultado?: { n: number; ganadora: boolean };
  terminado: boolean;
  siguiente?: number;
  estado: string;
}) {
  return (
    <div role="status" className="resultado-lab">
      {resultado ? (
        <>
          <strong>
            {resultado.ganadora ? "Número ganador" : "Número no ganador"} ·{" "}
            {numero(resultado.n)}
          </strong>
          {resultado.ganadora && (
            <span>Participante {numero(resultado.n)}</span>
          )}
          {terminado && <span>Ensayo terminado</span>}
          {siguiente && <span>Siguiente premio · {siguiente}</span>}
        </>
      ) : (
        estado
      )}
    </div>
  );
}
