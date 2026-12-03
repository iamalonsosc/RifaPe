import { useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  LayoutGrid,
  Library,
  List,
  Plus,
  Search,
  Ticket,
  X,
} from "lucide-react";
import {
  enlaceDisponibilidad,
  fecha,
  localPeru,
  soles,
  type Fila,
  type Rifa,
} from "./datos";
import { gruposRifa } from "./resumen";

const estadosRifa = [
  { estado: "", titulo: "Todas las rifas", Icono: Library },
  ...gruposRifa,
];
const fechaOpciones = [
  ["", "Todas las fechas"],
  ["mes", "Este mes"],
  ["anterior", "Mes anterior"],
  ["anio", "Este año"],
  ["rango", "Rango personalizado"],
];
const ordenOpciones = [
  ["recientes", "Más recientes"],
  ["antiguas", "Más antiguas"],
  ["proximos", "Próximos sorteos"],
  ["nombreAsc", "Nombre de A a Z"],
  ["nombreDesc", "Nombre de Z a A"],
];
const filtrosIniciales = {
  busqueda: "",
  estado: "",
  periodo: "",
  desde: "",
  hasta: "",
  orden: "recientes",
};
const claveVista = "rifapes-vista-rifas";
const tamanoPorVista = { tarjetas: 12, lista: 20 };
type Vista = keyof typeof tamanoPorVista;
const porNombre = new Intl.Collator("es-PE", {
  sensitivity: "base",
  numeric: true,
});

function rangoFechas(
  periodo: string,
  ahora: number,
  desde: string,
  hasta: string,
) {
  const diaLima = localPeru(new Date(ahora).toISOString());
  const mes = diaLima.slice(0, 7);
  const anio = diaLima.slice(0, 4);
  const inicioMes = mes + "-01";
  switch (periodo) {
    case "mes": {
      const finMes = new Date(Date.UTC(Number(anio), Number(mes.slice(5)), 0));
      return [inicioMes, finMes.toISOString().slice(0, 10)];
    }
    case "anterior": {
      const finAnterior = new Date(Date.parse(inicioMes) - 86_400_000)
        .toISOString()
        .slice(0, 10);
      return [finAnterior.slice(0, 7) + "-01", finAnterior];
    }
    case "anio":
      return [anio + "-01-01", anio + "-12-31"];
    case "rango":
      return [desde, hasta];
    default:
      return ["", ""];
  }
}

function compararRifas(a: Rifa, b: Rifa, orden: string, ahora: number) {
  const nombre = porNombre.compare(a.nombre, b.nombre);
  if (orden === "nombreAsc") return nombre;
  if (orden === "nombreDesc") return -nombre;
  if (orden === "proximos") {
    const fechaA = Date.parse(a.fecha_sorteo);
    const fechaB = Date.parse(b.fecha_sorteo);
    const proximidadA = a.estado === "activa" && fechaA >= ahora ? 0 : 1;
    const proximidadB = b.estado === "activa" && fechaB >= ahora ? 0 : 1;
    return (
      proximidadA - proximidadB ||
      (proximidadA ? fechaB - fechaA : fechaA - fechaB) ||
      nombre
    );
  }
  const registro =
    Date.parse(a.fecha_creacion ?? a.fecha_sorteo) -
    Date.parse(b.fecha_creacion ?? b.fecha_sorteo);
  return (orden === "antiguas" ? registro : -registro) || nombre;
}

function IlustracionBoleto() {
  return (
    <span className="biblioteca-ilustracion" aria-hidden="true">
      <Ticket />
      <Ticket />
    </span>
  );
}

export function ImagenRifa({ url, alt = "" }: { url: string | null; alt?: string }) {
  const [fallo, informarFallo] = useState(false);
  return (
    <div className="biblioteca-imagen">
      {url && !fallo ? (
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onError={() => informarFallo(true)}
        />
      ) : (
        <IlustracionBoleto />
      )}
    </div>
  );
}

function ProgresoRifa({ total, datos }: { total: number; datos?: Fila }) {
  const vendidos = Number(datos?.vendidos ?? 0);
  const porcentaje = (cantidad: number) =>
    total > 0 ? (cantidad / total) * 100 : 0;
  const reservados = Number(datos?.reservados ?? 0);
  const disponibles = Number(datos?.disponibles ?? 0);
  const hayDesglose = datos?.reservados != null && datos?.disponibles != null;
  return (
    <div className="biblioteca-progreso">
      <div className="biblioteca-progreso-texto">
        <span>
          <strong>{vendidos}</strong> de {total} números vendidos
        </span>
        <strong>{Math.round(porcentaje(vendidos))}% vendido</strong>
      </div>
      <div
        className="biblioteca-barra"
        role="progressbar"
        aria-label="Números vendidos"
        aria-valuenow={vendidos}
        aria-valuemax={total}
      >
        <span
          data-tipo="vendidos"
          style={{ width: porcentaje(vendidos) + "%" }}
        />
        {hayDesglose && (
          <>
            <span
              data-tipo="reservados"
              style={{ width: porcentaje(reservados) + "%" }}
            />
            <span
              data-tipo="disponibles"
              style={{ width: porcentaje(disponibles) + "%" }}
            />
          </>
        )}
      </div>
      {hayDesglose && (
        <div className="biblioteca-leyenda">
          <span data-tipo="vendidos">{vendidos} vendidos</span>
          <span data-tipo="reservados">{reservados} reservados</span>
          <span data-tipo="disponibles">{disponibles} disponibles</span>
        </div>
      )}
    </div>
  );
}

type AbrirRifa = (id: string, pestana?: "Sorteo") => void;

function FichaBiblioteca({
  rifa,
  datos,
  ahora,
  abrir,
}: {
  rifa: Rifa;
  datos?: Fila;
  ahora: number;
  abrir: AbrirRifa;
}) {
  const { id_rifa: id, estado, nombre, fecha_sorteo: sorteo } = rifa;
  const enlace = enlaceDisponibilidad(rifa);
  const vencida = estado === "activa" && Date.parse(sorteo) < ahora;
  const etiqueta =
    gruposRifa.find((grupo) => grupo.estado === estado)?.etiqueta ?? estado;
  const accion =
    estado === "activa"
      ? "Gestionar rifa"
      : estado === "en_sorteo"
        ? "Continuar sorteo"
        : "Ver detalles";
  return (
    <article
      className="biblioteca-ficha"
      aria-labelledby={"rifa-biblioteca-" + id}
    >
      <ImagenRifa key={rifa.imagen_premio_url} url={rifa.imagen_premio_url} />
      <div className="biblioteca-ficha-titulo">
        <h3 id={"rifa-biblioteca-" + id}>{nombre}</h3>
        <div className="biblioteca-etiquetas">
          <span className="biblioteca-etiqueta" data-estado={estado}>
            {etiqueta}
          </span>
          {vencida && (
            <span className="biblioteca-etiqueta" data-estado="vencida">
              <CircleAlert size={13} aria-hidden="true" /> Fecha vencida
            </span>
          )}
        </div>
      </div>
      <div className="biblioteca-ficha-datos">
        <span>
          <CalendarDays size={16} aria-hidden="true" />{" "}
          <time dateTime={sorteo}>{fecha(sorteo)}</time>
        </span>
        <span>
          <Ticket size={16} aria-hidden="true" /> {soles(rifa.precio_numero)}{" "}
          por número
        </span>
      </div>
      <ProgresoRifa total={rifa.cantidad_numeros} datos={datos} />
      <div className="biblioteca-acciones">
        <button
          type="button"
          className="biblioteca-accion-principal"
          onClick={() =>
            abrir(id, estado === "en_sorteo" ? "Sorteo" : undefined)
          }
        >
          {accion} <ArrowRight size={16} aria-hidden="true" />
        </button>
        {estado === "activa" && enlace && (
          <a
            className="biblioteca-accion-secundaria"
            href={enlace}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={15} aria-hidden="true" /> Página pública
          </a>
        )}
        {estado === "en_sorteo" && (
          <button
            type="button"
            className="biblioteca-accion-secundaria"
            onClick={() => abrir(id)}
          >
            Consultar detalles
          </button>
        )}
        {estado === "terminada" && (
          <button
            type="button"
            className="biblioteca-accion-secundaria"
            onClick={() => abrir(id, "Sorteo")}
          >
            Consultar resultados
          </button>
        )}
      </div>
    </article>
  );
}

export function BibliotecaRifas({
  rifas,
  resumen,
  ahora,
  cargando,
  error,
  recargar,
  nuevaRifa,
  abrirRifa,
}: {
  rifas: Rifa[];
  resumen: Fila[];
  ahora: number;
  cargando: boolean;
  error: string;
  recargar: () => void;
  nuevaRifa: () => void;
  abrirRifa: AbrirRifa;
}) {
  const [filtros, actualizarFiltros] = useState(filtrosIniciales);
  const [vista, setVista] = useState<Vista>(() =>
    localStorage.getItem(claveVista) === "lista" ? "lista" : "tarjetas",
  );
  const [pagina, setPagina] = useState(1);
  const inicioResultados = useRef<HTMLHeadingElement>(null);
  const campoBusqueda = useRef<HTMLInputElement>(null);
  const cantidades = new Map<string, number>([["", rifas.length]]);
  for (const rifa of rifas) {
    cantidades.set(rifa.estado, (cantidades.get(rifa.estado) ?? 0) + 1);
  }
  const indicadores = new Map(resumen.map((fila) => [fila.id_rifa, fila]));
  const consulta = filtros.busqueda.trim().toLocaleLowerCase("es-PE");
  const [desde, hasta] = rangoFechas(
    filtros.periodo,
    ahora,
    filtros.desde,
    filtros.hasta,
  );
  const rangoInvalido = !!(desde && hasta && desde > hasta);
  const resultados = rifas
    .filter((r) => {
      if (filtros.estado && filtros.estado !== r.estado) return false;
      if (!r.nombre.toLocaleLowerCase("es-PE").includes(consulta)) return false;
      if (!desde && !hasta) return true;
      const dia = localPeru(r.fecha_sorteo).slice(0, 10);
      return (!desde || dia >= desde) && (!hasta || dia <= hasta);
    })
    .sort((a, b) => compararRifas(a, b, filtros.orden, ahora));
  const tamano = tamanoPorVista[vista];
  const paginas = Math.max(1, Math.ceil(resultados.length / tamano));
  const actual = Math.min(pagina, paginas);
  const visibles = resultados.slice((actual - 1) * tamano, actual * tamano);

  function cambiarFiltro(campo: keyof typeof filtrosIniciales, valor: string) {
    actualizarFiltros((actuales) => ({ ...actuales, [campo]: valor }));
    setPagina(1);
  }
  function limpiarFiltros() {
    actualizarFiltros(filtrosIniciales);
    setPagina(1);
  }
  function cambiarVista(valor: Vista) {
    setPagina(Math.floor(((actual - 1) * tamano) / tamanoPorVista[valor]) + 1);
    setVista(valor);
    localStorage.setItem(claveVista, valor);
  }
  function cambiarPagina(valor: number) {
    setPagina(valor);
    inicioResultados.current?.focus();
  }

  return (
    <div className="biblioteca">
      <div className="biblioteca-encabezado">
        <div>
          <h1>Mis rifas</h1>
          <p>Organiza y administra todos tus sorteos</p>
        </div>
        <button type="button" className="principal" onClick={nuevaRifa}>
          <Plus size={18} aria-hidden="true" /> Nueva rifa
        </button>
      </div>
      {cargando ? (
        <p role="status" className="biblioteca-aviso">
          Cargando rifas…
        </p>
      ) : error ? (
        <div className="biblioteca-aviso">
          <CircleAlert aria-hidden="true" />
          <div role="alert">
            <h2>No se pudieron consultar las rifas</h2>
            <p>{error}</p>
          </div>
          <button type="button" onClick={recargar}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div
            className="biblioteca-indicadores"
            role="group"
            aria-label="Indicadores de estados"
          >
            {estadosRifa.map(({ estado, titulo, Icono }) => (
              <button
                key={estado}
                type="button"
                data-estado={estado}
                aria-pressed={filtros.estado === estado}
                onClick={() => cambiarFiltro("estado", estado)}
              >
                <span className="biblioteca-indicador-icono">
                  <Icono size={19} aria-hidden="true" />
                </span>
                <span>
                  {titulo}
                  <strong>{cantidades.get(estado) ?? 0}</strong>
                </span>
              </button>
            ))}
          </div>
          {!rifas.length ? (
            <div className="biblioteca-aviso">
              <IlustracionBoleto />
              <h2>Aún no tienes rifas</h2>
              <p>
                Crea tu primera rifa para configurar los premios y asignar
                números.
              </p>
              <button type="button" className="principal" onClick={nuevaRifa}>
                <Plus size={18} aria-hidden="true" /> Crear mi primera rifa
              </button>
            </div>
          ) : (
            <>
              <div
                className="biblioteca-filtros"
                role="group"
                aria-label="Filtros de rifas"
              >
                <div className="biblioteca-filtro">
                  <label htmlFor="biblioteca-busqueda">Buscar por nombre</label>
                  <div className="biblioteca-busqueda">
                    <Search size={18} aria-hidden="true" />
                    <input
                      ref={campoBusqueda}
                      id="biblioteca-busqueda"
                      value={filtros.busqueda}
                      placeholder="Nombre de la rifa"
                      onChange={(e) =>
                        cambiarFiltro("busqueda", e.target.value)
                      }
                    />
                    {filtros.busqueda && (
                      <button
                        type="button"
                        aria-label="Limpiar búsqueda"
                        onClick={() => {
                          cambiarFiltro("busqueda", "");
                          campoBusqueda.current?.focus();
                        }}
                      >
                        <X size={17} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="biblioteca-filtro">
                  <label htmlFor="biblioteca-estado">Estado</label>
                  <select
                    id="biblioteca-estado"
                    value={filtros.estado}
                    onChange={(e) => cambiarFiltro("estado", e.target.value)}
                  >
                    {estadosRifa.map(({ estado, titulo }) => (
                      <option key={estado} value={estado}>
                        {estado ? titulo : "Todas"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="biblioteca-filtro">
                  <label htmlFor="biblioteca-periodo">Fecha del sorteo</label>
                  <select
                    id="biblioteca-periodo"
                    value={filtros.periodo}
                    onChange={(e) => cambiarFiltro("periodo", e.target.value)}
                  >
                    {fechaOpciones.map(([valor, etiqueta]) => (
                      <option key={valor} value={valor}>
                        {etiqueta}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="biblioteca-filtro">
                  <label htmlFor="biblioteca-orden">Ordenar por</label>
                  <select
                    id="biblioteca-orden"
                    value={filtros.orden}
                    onChange={(e) => cambiarFiltro("orden", e.target.value)}
                  >
                    {ordenOpciones.map(([valor, etiqueta]) => (
                      <option key={valor} value={valor}>
                        {etiqueta}
                      </option>
                    ))}
                  </select>
                </div>
                {filtros.periodo === "rango" && (
                  <div className="biblioteca-rango">
                    <label className="biblioteca-filtro">
                      Desde
                      <input
                        type="date"
                        value={filtros.desde}
                        onChange={(e) => cambiarFiltro("desde", e.target.value)}
                        aria-invalid={rangoInvalido}
                      />
                    </label>
                    <label className="biblioteca-filtro">
                      Hasta
                      <input
                        type="date"
                        value={filtros.hasta}
                        onChange={(e) => cambiarFiltro("hasta", e.target.value)}
                        aria-invalid={rangoInvalido}
                      />
                    </label>
                  </div>
                )}
              </div>
              <div className="biblioteca-resultados">
                <h2 ref={inicioResultados} tabIndex={-1}>
                  Resultados <span aria-live="polite">{resultados.length}</span>
                </h2>
                <div
                  className="biblioteca-vistas"
                  role="group"
                  aria-label="Vista de rifas"
                >
                  <button
                    type="button"
                    aria-pressed={vista === "tarjetas"}
                    onClick={() => cambiarVista("tarjetas")}
                  >
                    <LayoutGrid size={17} aria-hidden="true" /> Tarjetas
                  </button>
                  <button
                    type="button"
                    aria-pressed={vista === "lista"}
                    onClick={() => cambiarVista("lista")}
                  >
                    <List size={18} aria-hidden="true" /> Lista
                  </button>
                </div>
              </div>
              {visibles.length ? (
                <>
                  <div className="biblioteca-registro" data-vista={vista}>
                    {visibles.map((r) => (
                      <FichaBiblioteca
                        key={r.id_rifa}
                        rifa={r}
                        datos={indicadores.get(r.id_rifa)}
                        ahora={ahora}
                        abrir={abrirRifa}
                      />
                    ))}
                  </div>
                  <nav
                    className="biblioteca-paginacion"
                    aria-label="Paginación de rifas"
                  >
                    <span aria-live="polite">
                      Página {actual} de {paginas}
                    </span>
                    <div>
                      <button
                        type="button"
                        disabled={actual === 1}
                        onClick={() => cambiarPagina(actual - 1)}
                      >
                        <ChevronLeft size={16} aria-hidden="true" /> Anterior
                      </button>
                      <button
                        type="button"
                        disabled={actual === paginas}
                        onClick={() => cambiarPagina(actual + 1)}
                      >
                        Siguiente <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </nav>
                </>
              ) : (
                <div className="biblioteca-aviso">
                  <Search aria-hidden="true" />
                  <h2>
                    {filtros.estado && !cantidades.get(filtros.estado)
                      ? "No hay rifas en este estado"
                      : "Ningún resultado encontrado"}
                  </h2>
                  {rangoInvalido && (
                    <p role="alert">
                      La fecha final debe ser igual o posterior a la inicial.
                    </p>
                  )}
                  <button type="button" onClick={limpiarFiltros}>
                    Limpiar filtros
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
