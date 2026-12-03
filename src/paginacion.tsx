import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

function paginasCercanas(actual: number, total: number) {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const inicio = Math.max(2, Math.min(actual - 1, total - 3));
  return [
    1,
    ...(inicio > 2 ? ["inicio"] : []),
    inicio,
    inicio + 1,
    inicio + 2,
    ...(inicio + 2 < total - 1 ? ["fin"] : []),
    total,
  ];
}

export function Paginacion({
  cantidad,
  pagina,
  tamano,
  cambiar,
  singular,
  plural,
  etiqueta,
}: {
  cantidad: number;
  pagina: number;
  tamano: number;
  cambiar: (pagina: number) => void;
  singular: string;
  plural: string;
  etiqueta: string;
}) {
  const total = Math.ceil(cantidad / tamano);
  const actual = Math.min(pagina, Math.max(1, total));
  const anterior = actual === 1;
  const ultima = actual === total;
  return (
    <footer className="pie-historial">
      <div className="estado-historial" role="status">
        <span>
          {cantidad
            ? `Mostrando ${(actual - 1) * tamano + 1}–${Math.min(actual * tamano, cantidad)} de ${cantidad} ${cantidad === 1 ? singular : plural}.`
            : `0 ${plural}.`}
        </span>
        {total > 0 && (
          <span>
            Página {actual} de {total}.
          </span>
        )}
      </div>
      {total > 1 && (
        <nav className="paginas-historial" aria-label={etiqueta}>
          <button
            type="button"
            aria-label="Primera página"
            disabled={anterior}
            onClick={() => cambiar(1)}
          >
            <ChevronFirst size={18} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Página anterior"
            disabled={anterior}
            onClick={() => cambiar(actual - 1)}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          {paginasCercanas(actual, total).map((destino) =>
            typeof destino === "number" ? (
              <button
                type="button"
                key={destino}
                aria-label={`Página ${destino}`}
                aria-current={actual === destino ? "page" : undefined}
                onClick={() => cambiar(destino)}
              >
                {destino}
              </button>
            ) : (
              <span key={destino} aria-hidden>
                …
              </span>
            ),
          )}
          <button
            type="button"
            aria-label="Página siguiente"
            disabled={ultima}
            onClick={() => cambiar(actual + 1)}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Última página"
            disabled={ultima}
            onClick={() => cambiar(total)}
          >
            <ChevronLast size={18} aria-hidden />
          </button>
        </nav>
      )}
    </footer>
  );
}
