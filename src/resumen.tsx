import {
  ArrowRight,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  CircleX,
  Clock3,
  ExternalLink,
  Layers,
  Plus,
  Radio,
  Settings2,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  Ticket,
  TicketCheck,
  TicketPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  enlaceDisponibilidad,
  fecha,
  soles,
  type Fila,
  type Rifa,
} from "./datos";
import type { Modulo } from "./panel";

export const gruposRifa = [
  { estado: "activa", titulo: "Activas", etiqueta: "Activa", Icono: Ticket },
  {
    estado: "en_sorteo",
    titulo: "En sorteo",
    etiqueta: "En sorteo",
    Icono: Radio,
  },
  {
    estado: "terminada",
    titulo: "Terminadas",
    etiqueta: "Terminada",
    Icono: TicketCheck,
  },
  {
    estado: "anulada",
    titulo: "Anuladas",
    etiqueta: "Anulada",
    Icono: CircleX,
  },
] as const;

type AbrirRifa = (id: string, vender?: boolean) => void;

function BotonNuevaRifa({ crear }: { crear: () => void }) {
  return (
    <button className="principal resumen-accion" type="button" onClick={crear}>
      <Plus size={18} aria-hidden="true" /> Nueva rifa
    </button>
  );
}

function EnlacePublico({ rifa }: { rifa: Rifa }) {
  const etiqueta = `Página pública de ${rifa.nombre}`;
  const enlace = enlaceDisponibilidad(rifa);
  const contenido = (
    <>
      <ExternalLink size={16} aria-hidden="true" /> Página pública
    </>
  );
  if (!enlace)
    return (
      <button
        className="resumen-accion resumen-accion-publica"
        type="button"
        disabled
        title="Habilita el enlace de disponibilidad pública en Configuración"
      >
        {contenido}
      </button>
    );
  return (
    <a
      className="resumen-accion resumen-accion-publica"
      href={enlace}
      target="_blank"
      rel="noreferrer"
      aria-label={etiqueta}
    >
      {contenido}
    </a>
  );
}

function ProgresoVentas({
  vendidos,
  total,
}: {
  vendidos: number;
  total: number;
}) {
  return (
    <div className="resumen-progreso">
      <span>Progreso de ventas</span>
      <p>
        <strong>
          {vendidos} de {total}
        </strong>{" "}
        vendidos
      </p>
      <progress aria-label="Números vendidos" value={vendidos} max={total} />
    </div>
  );
}

function FechaRifa({ rifa }: { rifa: Rifa }) {
  return (
    <p className="resumen-dato">
      <CalendarDays size={17} aria-hidden="true" />
      <time dateTime={rifa.fecha_sorteo}>{fecha(rifa.fecha_sorteo)}</time>
    </p>
  );
}

function RifaDestacada({
  rifa,
  vendidos,
  vencida,
  abrirRifa,
  nuevaRifa,
}: {
  rifa: Rifa | undefined;
  vendidos: number;
  vencida: (rifa: Rifa) => boolean;
  abrirRifa: AbrirRifa;
  nuevaRifa: () => void;
}) {
  return (
    <section className="resumen-hero" aria-labelledby="resumen-hero-titulo">
      <div className="resumen-hero-contenido">
        {rifa ? (
          <>
            <div className="resumen-hero-estado">
              <span>Rifa destacada</span>
              <span className="resumen-estado" data-estado="activa">
                Activa
              </span>
              {vencida(rifa) && (
                <span className="resumen-vencida">Fecha vencida</span>
              )}
            </div>
            <h2 id="resumen-hero-titulo">{rifa.nombre}</h2>
            <div className="resumen-hero-datos">
              <FechaRifa rifa={rifa} />
              {rifa.precio_numero != null &&
                Number.isFinite(Number(rifa.precio_numero)) && (
                  <p className="resumen-dato">
                    <Tag size={17} aria-hidden="true" />
                    <span>
                      <strong>{soles(rifa.precio_numero)}</strong> por número
                    </span>
                  </p>
                )}
            </div>
            <ProgresoVentas vendidos={vendidos} total={rifa.cantidad_numeros} />
            <div className="resumen-acciones">
              <button
                className="principal resumen-accion"
                type="button"
                onClick={() => abrirRifa(rifa.id_rifa)}
              >
                Continuar gestión <ArrowRight size={17} aria-hidden="true" />
              </button>
              <EnlacePublico rifa={rifa} />
            </div>
          </>
        ) : (
          <>
            <h2 id="resumen-hero-titulo">No hay rifas activas</h2>
            <p>
              Crea una rifa para configurar sus premios y empezar a vender
              números.
            </p>
            <div className="resumen-acciones">
              <BotonNuevaRifa crear={nuevaRifa} />
            </div>
          </>
        )}
      </div>
      <div className="resumen-hero-arte" aria-hidden="true">
        <div className="resumen-hero-boleto">
          <Ticket size={86} strokeWidth={1.3} />
        </div>
        {rifa?.imagen_premio_url && (
          <img
            src={rifa.imagen_premio_url}
            alt=""
            loading="lazy"
            decoding="async"
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
          />
        )}
      </div>
    </section>
  );
}

function Indicadores({
  seleccionada,
  activas,
  cifras,
}: {
  seleccionada?: Rifa;
  activas: number;
  cifras: Fila[];
}) {
  const total = (campo: string) =>
    cifras.reduce((n, r) => n + Number(r[campo]), 0);
  const indicadores = [
    {
      titulo: seleccionada ? "Estado" : "Rifas activas",
      valor: seleccionada ? seleccionada.estado.replace("_", " ") : activas,
      texto: seleccionada ? "Situación de la rifa" : "Con estado activo",
      Icono: Layers,
    },
    {
      titulo: "Recaudación neta",
      valor: soles(total("recaudacion")),
      texto: "Cobros vigentes",
      Icono: Wallet,
    },
    {
      titulo: "Disponibles",
      valor: total("disponibles"),
      texto: "Números libres",
      Icono: TicketPlus,
    },
    {
      titulo: "Reservados",
      valor: total("reservados"),
      texto: "Números apartados",
      Icono: Clock3,
    },
    {
      titulo: "Vendidos",
      valor: total("vendidos"),
      texto: "Números en ventas",
      Icono: TicketCheck,
    },
  ];
  return (
    <section
      className="resumen-indicadores"
      aria-labelledby="resumen-indicadores-titulo"
    >
      <h2 id="resumen-indicadores-titulo">
        {seleccionada
          ? "Resumen de " + seleccionada.nombre
          : "Totales de todas las rifas"}
      </h2>
      <div className="resumen-kpis">
        {indicadores.map(({ titulo, valor, texto, Icono }) => (
          <article className="resumen-kpi" key={titulo}>
            <h3>
              <span>
                <Icono size={17} aria-hidden="true" />
              </span>
              {titulo}
            </h3>
            <strong>{valor}</strong>
            <p>{texto}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function TarjetaRifa({
  rifa,
  etiqueta,
  vencida,
  resumen,
  estado,
  abrirRifa,
}: {
  rifa: Rifa;
  etiqueta: string;
  vencida: boolean;
  resumen?: Fila;
  estado?: Fila;
  abrirRifa: AbrirRifa;
}) {
  return (
    <article className="resumen-rifa" aria-label={rifa.nombre}>
      <div className="resumen-rifa-cabecera">
        <span className="resumen-estado" data-estado={rifa.estado}>
          {etiqueta}
        </span>
        {vencida && <span className="resumen-vencida">Fecha vencida</span>}
      </div>
      <h3>{rifa.nombre}</h3>
      <FechaRifa rifa={rifa} />
      {rifa.estado === "anulada" && (
        <p className="resumen-devolucion">
          {estado?.motivo ? (
            <>
              {estado.motivo}
              <br />
            </>
          ) : null}
          Por devolver {soles(Number(estado?.por_devolver ?? 0))}
          {" · "}Devuelto {soles(Number(estado?.devuelto ?? 0))}
        </p>
      )}
      <ProgresoVentas
        vendidos={Number(resumen?.vendidos || 0)}
        total={rifa.cantidad_numeros}
      />
      <div className="resumen-acciones">
        <button
          className="resumen-accion"
          type="button"
          aria-label={`Gestionar ${rifa.nombre}`}
          onClick={() => abrirRifa(rifa.id_rifa)}
        >
          <Settings2 size={16} aria-hidden="true" /> Gestionar
        </button>
        {rifa.estado === "activa" && Number(resumen?.disponibles) > 0 && (
          <button
            className="resumen-accion resumen-accion-venta"
            type="button"
            aria-label={`Vender en ${rifa.nombre}`}
            onClick={() => abrirRifa(rifa.id_rifa, true)}
          >
            <ShoppingCart size={16} aria-hidden="true" /> Vender
          </button>
        )}
        <EnlacePublico rifa={rifa} />
      </div>
    </article>
  );
}

const accesos = [
  { modulo: "Rifas", Icono: Layers },
  { modulo: "Participantes", Icono: Users },
  { modulo: "Reportes", Icono: ChartColumn },
] as const;

export function ResumenGeneral({
  rifas,
  resumen,
  fechasEstado,
  seleccionada,
  filtrar,
  vencida,
  nuevaRifa,
  abrirRifa,
  navegar,
}: {
  rifas: Rifa[];
  resumen: Fila[];
  fechasEstado: Map<Fila[string], Fila>;
  seleccionada?: Rifa;
  filtrar: (id: string) => void;
  vencida: (rifa: Rifa) => boolean;
  nuevaRifa: () => void;
  abrirRifa: AbrirRifa;
  navegar: (s: Modulo) => void;
}) {
  const activas = rifas.filter((r) => r.estado === "activa");
  const destacada = activas[0];
  const porRifa = new Map(resumen.map((fila) => [fila.id_rifa, fila]));
  const cifras = seleccionada
    ? resumen.filter((fila) => fila.id_rifa === seleccionada.id_rifa)
    : resumen;
  return (
    <div className="resumen-general">
      <div className="resumen-cabecera">
        <h1>Resumen general</h1>
        <div className="resumen-filtros">
          <div className="resumen-filtro">
            <label htmlFor="resumen-filtro-rifa">
              <SlidersHorizontal size={16} aria-hidden="true" /> Estadísticas de
            </label>
            <select
              id="resumen-filtro-rifa"
              value={seleccionada?.id_rifa ?? ""}
              onChange={(e) => filtrar(e.target.value)}
            >
              <option value="">Todas las rifas (incluye terminadas)</option>
              {rifas.map((r) => (
                <option key={r.id_rifa} value={r.id_rifa}>
                  {r.nombre} · {r.estado.replace("_", " ")}
                  {vencida(r) ? " · Fecha vencida" : ""} ·{" "}
                  {fecha(r.fecha_sorteo)}
                </option>
              ))}
            </select>
          </div>
          {destacada && <BotonNuevaRifa crear={nuevaRifa} />}
        </div>
      </div>

      <RifaDestacada
        rifa={destacada}
        vendidos={
          destacada ? Number(porRifa.get(destacada.id_rifa)?.vendidos || 0) : 0
        }
        vencida={vencida}
        abrirRifa={abrirRifa}
        nuevaRifa={nuevaRifa}
      />
      <Indicadores
        seleccionada={seleccionada}
        activas={activas.length}
        cifras={cifras}
      />

      <nav className="resumen-accesos" aria-label="Accesos rápidos">
        {accesos.map(({ modulo, Icono }) => (
          <button
            key={modulo}
            className="resumen-accion"
            type="button"
            onClick={() => navegar(modulo)}
          >
            <Icono size={18} aria-hidden="true" /> Ir a {modulo}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ))}
      </nav>

      <section
        className="resumen-registro"
        aria-labelledby="resumen-registro-titulo"
      >
        <h2 id="resumen-registro-titulo">Rifas registradas</h2>
        {gruposRifa.map(({ estado, titulo, etiqueta, Icono }) => {
          const lista =
            estado === "activa"
              ? activas
              : rifas.filter((r) => r.estado === estado);
          return (
            <details
              key={estado}
              className="resumen-grupo"
              data-estado={estado}
              open={estado === "activa" || estado === "en_sorteo"}
            >
              <summary>
                <span className="resumen-grupo-icono">
                  <Icono size={18} aria-hidden="true" />
                </span>
                <strong>{titulo}</strong>
                <span className="resumen-grupo-total">{lista.length}</span>
                <ChevronDown
                  className="resumen-grupo-flecha"
                  size={18}
                  aria-hidden="true"
                />
              </summary>
              {lista.length ? (
                <div className="resumen-rifas">
                  {lista.map((r) => (
                    <TarjetaRifa
                      key={r.id_rifa}
                      rifa={r}
                      etiqueta={etiqueta}
                      vencida={vencida(r)}
                      resumen={porRifa.get(r.id_rifa)}
                      estado={fechasEstado.get(r.id_rifa)}
                      abrirRifa={abrirRifa}
                    />
                  ))}
                </div>
              ) : (
                <p className="resumen-grupo-vacio">
                  Sin rifas en esta sección.
                </p>
              )}
            </details>
          );
        })}
      </section>
    </div>
  );
}
