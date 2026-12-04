import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Campo } from "./controles";
import { Ventana } from "./controles-financieros";
import { localPeru, soles } from "./datos";
import type { DestinoRifa } from "./datos-participantes";
import type { ReporteFinanciero } from "./finanzas";
import { Paginacion } from "./paginacion";
import {
  textoCelda,
  vistaSinIdentificadores,
  type Tabla,
} from "./tablas-reportes";

export const rangosReporte = [
  "Hoy",
  "Últimos 7 días",
  "Este mes",
  "Mes anterior",
  "Todo el historial",
  "Rango personalizado",
] as const;

export function fechasReporte(rango: string, ahora = new Date()) {
  const hoy = localPeru(ahora.toISOString()).slice(0, 10);
  const [anio, mes, dia] = hoy.split("-").map(Number);
  const fecha = (mes: number, dia: number) =>
    new Date(Date.UTC(anio, mes - 1, dia)).toISOString().slice(0, 10);
  switch (rango) {
    case "Hoy":
      return { desde: hoy, hasta: hoy };
    case "Últimos 7 días":
      return { desde: fecha(mes, dia - 6), hasta: hoy };
    case "Este mes":
      return { desde: fecha(mes, 1), hasta: hoy };
    case "Mes anterior":
      return { desde: fecha(mes - 1, 1), hasta: fecha(mes, 0) };
    default:
      return { desde: "", hasta: "" };
  }
}

export type Pagina = { filtro: string; numero: number; tamano: number };
export const PaginasReporte = createContext<{
  alcance: string;
  paginas: Map<string, Pagina>;
} | null>(null);

export function TablaReporte({
  tabla,
  etiqueta,
  acciones,
  filtro = "",
}: {
  tabla: Tabla;
  etiqueta: string;
  acciones?: ReactNode[];
  filtro?: string;
}) {
  const contexto = useContext(PaginasReporte);
  const [local, guardarLocal] = useState<Pagina>();
  const alcance = JSON.stringify([contexto?.alcance, filtro]);
  const guardada = contexto?.paginas.get(etiqueta) ?? local;
  const tamano = guardada?.tamano ?? 10;
  const { columnas, filas } = vistaSinIdentificadores(tabla);
  const numero = guardada?.filtro === alcance ? guardada.numero : 1;
  useEffect(() => {
    if (guardada && guardada.filtro !== alcance) {
      contexto?.paginas.set(etiqueta, { filtro: alcance, numero: 1, tamano });
    }
  }, [alcance, contexto, etiqueta, guardada, tamano]);
  const actual = Math.min(
    numero,
    Math.max(1, Math.ceil(filas.length / tamano)),
  );
  const desde = (actual - 1) * tamano;
  const guardar = (numero: number, tamano: number) => {
    const siguiente = { filtro: alcance, numero, tamano };
    contexto?.paginas.set(etiqueta, siguiente);
    guardarLocal(siguiente);
  };
  const numericas = columnas.map((_, i) =>
    filas.some((fila) => {
      const c = fila[i];
      return (
        typeof c === "number" ||
        (typeof c === "object" &&
          c &&
          ["moneda", "porcentaje"].includes(c.tipo))
      );
    }),
  );
  if (!filas.length)
    return (
      <p className="reporte-vacio">
        No hay resultados para los filtros aplicados.
      </p>
    );
  return (
    <>
      <div
        className="reporte-tabla"
        role="region"
        aria-label={etiqueta}
        tabIndex={0}
      >
        <table aria-label={etiqueta}>
          <thead>
            <tr>
              {columnas.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={numericas[i] ? "reporte-numero" : undefined}
                >
                  {c}
                </th>
              ))}
              {acciones && <th scope="col">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {filas.slice(desde, desde + tamano).map((fila, i) => (
              <tr key={desde + i}>
                {fila.map((c, j) => {
                  const texto = textoCelda(c);
                  const perdida =
                    typeof c === "object" &&
                    c?.tipo === "moneda" &&
                    Number(c.valor) < 0;
                  return (
                    <td
                      key={j}
                      className={[
                        numericas[j] && "reporte-numero",
                        perdida && "fin-perdida",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span
                        className="reporte-valor"
                        data-multilinea={
                          (typeof texto === "string" && texto.includes("\n")) ||
                          undefined
                        }
                        title={String(texto)}
                      >
                        {texto}
                      </span>
                    </td>
                  );
                })}
                {acciones && (
                  <td className="reporte-acciones">{acciones[desde + i]}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="reporte-paginacion">
        <Paginacion
          cantidad={filas.length}
          pagina={actual}
          tamano={tamano}
          cambiar={(n) => guardar(n, tamano)}
          singular="registro"
          plural="registros"
          etiqueta={`Páginas de ${etiqueta}`}
        />
        <Campo titulo="Registros por página">
          <select
            value={tamano}
            onChange={(e) => guardar(1, Number(e.target.value))}
          >
            {[10, 20, 50].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Campo>
      </div>
    </>
  );
}

export function DetalleReporte({
  titulo,
  cerrar,
  children,
}: {
  titulo: string;
  cerrar: () => void;
  children: ReactNode;
}) {
  return (
    <Ventana titulo={titulo} cerrar={cerrar} clase="reporte-detalle">
      {children}
    </Ventana>
  );
}

export function IndicadorReporte({
  titulo,
  valor,
  nota,
  icono,
  tono,
  ayuda,
  seleccionar,
  activo,
}: {
  titulo: string;
  valor: ReactNode;
  nota?: string;
  icono?: ReactNode;
  tono?: string;
  ayuda?: ReactNode;
  seleccionar?: () => void;
  activo?: boolean;
}) {
  const contenido = (
    <>
      <span className="reporte-indicador-titulo">
        {icono}
        {titulo}
        {ayuda}
      </span>
      <strong className={tono}>{valor}</strong>
      {nota && <small>{nota}</small>}
    </>
  );
  return seleccionar ? (
    <button
      className="reporte-indicador"
      type="button"
      aria-pressed={activo}
      onClick={seleccionar}
    >
      {contenido}
    </button>
  ) : (
    <article className="reporte-indicador">{contenido}</article>
  );
}

export const solesReporte = (centimos: number) => soles(centimos / 100);

export function destinoOperacion(
  op: ReporteFinanciero["operaciones"][number],
): DestinoRifa {
  return {
    id: op.idRifa,
    pestana: "Números y ventas",
    operacion: `${op.tipo === "Reserva" ? "reserva" : "venta"}:${op.id}`,
  };
}

export function BarrasReporte({
  datos,
  moneda = false,
}: {
  datos: { nombre: string; valor: number; tono?: string }[];
  moneda?: boolean;
}) {
  const max = Math.max(0, ...datos.map((d) => Math.abs(d.valor)));
  if (!datos.length)
    return <p className="reporte-vacio">No hay datos en este alcance.</p>;
  return (
    <div className="reporte-barras">
      {datos.map(({ nombre, valor, tono }) => (
        <div className="barra-reporte" key={nombre}>
          <span>{nombre}</span>
          {max > 0 ? (
            <progress
              aria-label={nombre}
              max={max}
              value={Math.abs(valor)}
              className={tono ?? (valor < 0 ? "fin-perdida" : undefined)}
            />
          ) : (
            <span />
          )}
          <strong className={tono ?? (valor < 0 ? "fin-perdida" : undefined)}>
            {moneda ? solesReporte(valor) : valor}
          </strong>
        </div>
      ))}
    </div>
  );
}
