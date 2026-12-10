import { useCallback, useRef, type ReactNode, type RefCallback } from "react";
import { numero } from "./datos";
import "./tablero-sorteo.css";

type EstadoNumero = "espera" | "extraccion" | "extraido" | "ganador";

export function useIndicadorSorteo() {
  const elemento = useRef<HTMLElement | null>(null);
  const texto = useRef("—");
  const conectar = useCallback<RefCallback<HTMLElement>>((nodo) => {
    elemento.current = nodo;
    if (nodo) nodo.textContent = texto.current;
    else texto.current = "—";
  }, []);
  const mostrarNumero = useCallback((valor: number | undefined) => {
    texto.current = valor === undefined ? "—" : numero(valor);
    if (elemento.current) elemento.current.textContent = texto.current;
  }, []);
  return { conectar, mostrarNumero };
}

export function TableroSorteo({
  evento,
  contexto,
  premio,
  ventas,
  detalleVentas,
  resumen,
  ronda,
  resultado,
  juego,
  children,
}: {
  evento: string;
  contexto: string;
  premio?: { nombre: string; orden: number; total: number; imagen?: string };
  ventas?: boolean;
  detalleVentas?: string | null;
  resumen: {
    vendidos?: number;
    enJuego?: number;
    personas?: number;
    cerrado?: boolean;
  };
  ronda?: { actual: number; total: number };
  resultado: {
    estado: EstadoNumero;
    valor?: number;
    participante?: string;
    pausada?: boolean;
    indicador?: RefCallback<HTMLElement>;
  };
  juego: string;
  children: ReactNode;
}) {
  const { estado, valor, participante, pausada, indicador } = resultado;
  const etiqueta =
    estado === "ganador"
      ? "¡Ganador!"
      : estado === "extraido"
        ? "Número extraído"
        : "Número actual";
  const descripcion =
    estado === "ganador"
      ? "Premio obtenido"
      : estado === "extraido"
        ? "Extraído sin premio"
        : estado === "espera"
          ? "Esperando extracción"
          : pausada
            ? "Extracción pausada"
            : "Extracción en curso";
  const nombreRonda =
    ronda &&
    (ronda.actual === ronda.total ? "Ronda ganadora" : "Ronda " + ronda.actual);
  return (
    <div className="tablero-sorteo" role="group" aria-label={evento}>
      <div className="identidad-sorteo">
        <strong>RifaPes</strong>
        <span>{evento}</span>
      </div>
      {premio && (
        <div className="avance-premios">
          <span>
            Premio {premio.orden} de {premio.total}
          </span>
          <progress
            value={premio.orden}
            max={premio.total}
            aria-label="Progreso de premios"
          />
        </div>
      )}
      <header className="premio-escenario">
        {premio?.imagen && <img src={premio.imagen} alt={premio.nombre} />}
        <div>
          <p>{contexto}</p>
          <h2>{premio?.nombre ?? evento}</h2>
        </div>
      </header>
      <div className="juego-oficial">
        {children}
        <p>{juego}</p>
      </div>
      <div className="marcadores-sorteo">
        <section
          className="resultado-oficial"
          data-estado={estado}
          aria-label={etiqueta}
        >
          <h3>{etiqueta}</h3>
          <strong className="numero-escenario">
            {indicador ? (
              <span ref={indicador}>—</span>
            ) : valor === undefined ? (
              "—"
            ) : (
              numero(valor)
            )}
          </strong>
          <p role="status">
            <span>{descripcion}</span>
            {participante && <b>{participante}</b>}
            {(estado === "ganador" || estado === "extraido") &&
              valor !== undefined && (
                <span className="sr-only"> Número {numero(valor)}</span>
              )}
          </p>
        </section>
        {ronda && (
          <section className="avance-rondas" aria-label="Ronda actual">
            <h3>Ronda actual</h3>
            <strong>
              {ronda.actual} de {ronda.total}
            </strong>
            <span>{nombreRonda}</span>
            {ronda.total <= 10 ? (
              <div
                className="segmentos-ronda"
                role="progressbar"
                aria-label="Progreso de rondas"
                aria-valuemin={0}
                aria-valuemax={ronda.total}
                aria-valuenow={ronda.actual}
              >
                {Array.from({ length: ronda.total }, (_, i) => (
                  <span
                    key={i}
                    data-alcanzado={i < ronda.actual || undefined}
                  />
                ))}
              </div>
            ) : (
              <progress
                value={ronda.actual}
                max={ronda.total}
                aria-label="Progreso de rondas"
              />
            )}
          </section>
        )}
      </div>
      <section className="resumen-escenario" aria-label="Resumen del sorteo">
        <h3>Resumen</h3>
        <dl>
          <div>
            <dt>Números vendidos</dt>
            <dd>{resumen.vendidos ?? "—"}</dd>
          </div>
          <div>
            <dt>Números en juego</dt>
            <dd>{resumen.enJuego ?? "—"}</dd>
          </div>
          <div>
            <dt>Participantes</dt>
            <dd>{resumen.personas ?? "—"}</dd>
          </div>
        </dl>
        {resumen.cerrado !== undefined && (
          <p>
            {resumen.cerrado
              ? "Lista de participantes cerrada"
              : "Lista de participantes abierta"}
          </p>
        )}
      </section>
      {ventas !== undefined && (
        <span
          className="ventas-escenario"
          data-abiertas={ventas}
          title={detalleVentas ?? undefined}
        >
          {ventas ? "Ventas abiertas" : "Ventas cerradas"}
        </span>
      )}
    </div>
  );
}
