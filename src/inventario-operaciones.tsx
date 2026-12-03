import { memo, useMemo, useState, type ReactNode } from "react";
import {
  Check,
  CircleCheck,
  Clock,
  Layers,
  LockKeyhole,
  Ticket,
} from "lucide-react";
import { Campo } from "./controles";
import { numero, type Numero } from "./datos";

const estados = [
  { id: "todos", texto: "Todos", indicador: "Total", Icono: Layers },
  {
    id: "disponible",
    texto: "Disponibles",
    indicador: "Disponibles",
    Icono: Ticket,
  },
  {
    id: "vendido",
    texto: "Vendidos",
    indicador: "Vendidos",
    Icono: LockKeyhole,
  },
  {
    id: "reservado",
    texto: "Reservados",
    indicador: "Reservados",
    Icono: Clock,
  },
];
const indicadores = [
  ...estados,
  { id: "seleccionado", indicador: "Seleccionados", Icono: CircleCheck },
];
const tamanoPagina = 100;
const claveVista = "densidadNumerosOperaciones";

const CeldaNumero = memo(function CeldaNumero({
  ficha,
  seleccionada,
  asignar,
  alternar,
}: {
  ficha: Numero;
  seleccionada: boolean;
  asignar: boolean;
  alternar: (id: string) => void;
}) {
  const { estado } = ficha;
  return (
    <button
      type="button"
      data-estado={estado}
      aria-label={`Número ${ficha.numero}, ${estado}`}
      aria-pressed={seleccionada}
      title={seleccionada ? "Seleccionado" : estado}
      disabled={!asignar || estado !== "disponible"}
      onClick={() => alternar(ficha.id_numero_rifa)}
    >
      {numero(ficha.numero)}
      {seleccionada ? (
        <Check size={12} aria-hidden />
      ) : estado === "reservado" ? (
        <Clock size={12} aria-hidden />
      ) : estado === "vendido" ? (
        <LockKeyhole size={12} aria-hidden />
      ) : null}
    </button>
  );
});

export function InventarioOperaciones({
  numeros,
  seleccion,
  admiteVentas,
  ocupado,
  alternar,
  resumen,
}: {
  numeros: Numero[];
  seleccion: ReadonlySet<string>;
  admiteVentas: boolean;
  ocupado: boolean;
  alternar: (id: string) => void;
  resumen?: ReactNode;
}) {
  const [filtro, filtrar] = useState("todos");
  const [busqueda, buscar] = useState("");
  const [pagina, paginar] = useState(0);
  const [densidad, cambiarDensidad] = useState(() =>
    localStorage.getItem(claveVista) === "ampliada" ? "ampliada" : "compacta",
  );
  const cantidades = useMemo(() => {
    const cuenta = new Map<string, number>([["todos", numeros.length]]);
    for (const ficha of numeros)
      cuenta.set(ficha.estado, (cuenta.get(ficha.estado) ?? 0) + 1);
    return cuenta;
  }, [numeros]);
  const visibles = useMemo(() => {
    const texto = busqueda.trim();
    const valor = /^\d+$/.test(texto) ? String(Number(texto)) : texto;
    return numeros.filter(
      (ficha) =>
        (filtro === "todos" || ficha.estado === filtro) &&
        (!texto || String(ficha.numero) === valor),
    );
  }, [numeros, filtro, busqueda]);
  const paginas = Math.ceil(visibles.length / tamanoPagina);
  const actual = Math.min(pagina, Math.max(0, paginas - 1));
  if (actual !== pagina) paginar(actual);
  const fichas = visibles.slice(
    actual * tamanoPagina,
    (actual + 1) * tamanoPagina,
  );
  const idsVisibles = useMemo(
    () => new Set(visibles.map((n) => n.id_numero_rifa)),
    [visibles],
  );
  const filtrados = [...seleccion].filter((id) => !idsVisibles.has(id)).length;
  const fueraPagina =
    seleccion.size -
    filtrados -
    fichas.filter((n) => seleccion.has(n.id_numero_rifa)).length;

  return (
    <section className="panel-inventario">
      <h2>Números de la rifa</h2>
      <dl className="indicadores-inventario">
        {indicadores.map(({ id, indicador, Icono }) => (
          <div key={id} data-estado={id}>
            <dt>{indicador}</dt>
            <dd>
              <Icono size={16} aria-hidden />
              <span>
                {id === "seleccionado"
                  ? seleccion.size
                  : (cantidades.get(id) ?? 0)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {!cantidades.get("disponible") && (
        <p className="aviso-operaciones">
          Esta rifa no tiene números disponibles.
        </p>
      )}
      <div className="filtros-inventario">
        <Campo titulo="Buscar número">
          <input
            type="search"
            inputMode="numeric"
            placeholder="Ej. 007"
            value={busqueda}
            onChange={(e) => {
              buscar(e.target.value);
              paginar(0);
            }}
          />
        </Campo>
        <Campo titulo="Tamaño de la cuadrícula">
          <select
            value={densidad}
            onChange={(e) => {
              cambiarDensidad(
                e.target.value === "ampliada" ? "ampliada" : "compacta",
              );
              localStorage.setItem(claveVista, e.target.value);
            }}
          >
            <option value="compacta">Compacta</option>
            <option value="ampliada">Ampliada</option>
          </select>
        </Campo>
      </div>
      <div
        className="filtros-estado-inventario"
        role="group"
        aria-label="Filtrar números"
      >
        {estados.map(({ id, texto }) => (
          <button
            type="button"
            key={id}
            aria-pressed={filtro === id}
            onClick={() => {
              filtrar(id);
              paginar(0);
            }}
          >
            {texto}
          </button>
        ))}
        {(busqueda || filtro !== "todos") && (
          <button
            type="button"
            onClick={() => {
              buscar("");
              filtrar("todos");
              paginar(0);
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>
      <div role="status" className="estado-inventario">
        <p>
          {visibles.length}{" "}
          {visibles.length === 1 ? "número encontrado" : "números encontrados"}
        </p>
        {filtrados > 0 && (
          <p>
            Fuera del filtro: {filtrados} de {seleccion.size} seleccionados.
          </p>
        )}
        {fueraPagina > 0 && (
          <p>Seleccionados en otras páginas: {fueraPagina}.</p>
        )}
      </div>
      <ul className="leyenda-inventario" aria-label="Leyenda de números">
        <li data-estado="disponible">Disponible</li>
        <li data-estado="vendido">
          <LockKeyhole size={13} aria-hidden /> Vendido
        </li>
        <li data-estado="reservado">
          <Clock size={13} aria-hidden /> Reservado
        </li>
        <li data-estado="seleccionado">
          <Check size={13} aria-hidden /> Seleccionado
        </li>
      </ul>
      {resumen}
      {fichas.length ? (
        <div
          className="numeros cuadricula-operaciones"
          data-densidad={densidad}
        >
          {fichas.map((ficha) => (
            <CeldaNumero
              key={ficha.id_numero_rifa}
              ficha={ficha}
              alternar={alternar}
              seleccionada={seleccion.has(ficha.id_numero_rifa)}
              asignar={admiteVentas && !ocupado}
            />
          ))}
        </div>
      ) : (
        <p className="aviso-operaciones">
          No hay números que coincidan con los filtros.
        </p>
      )}
      {paginas > 1 && (
        <nav className="acciones" aria-label="Páginas de números">
          <button
            type="button"
            disabled={actual === 0}
            onClick={() => paginar(actual - 1)}
          >
            Anterior
          </button>
          <span aria-live="polite">
            Página {actual + 1} de {paginas}
          </span>
          <button
            type="button"
            disabled={actual === paginas - 1}
            onClick={() => paginar(actual + 1)}
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
  );
}
