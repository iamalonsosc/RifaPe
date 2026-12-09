import { Ayuda, type TemaAyuda } from "./ayuda";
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
import { listarNumeros, type ReporteFinanciero } from "./finanzas";
import { Paginacion } from "./paginacion";
import {
  textoCelda,
  porcentaje,
  vistaSinIdentificadores,
  type Celda,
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
const tonosEstado: Record<string, string> = {
  Vendida: "fin-positivo",
  Reservada: "fin-pendiente",
  Convertida: "fin-info",
  Cancelada: "reporte-neutro",
  Anulada: "fin-perdida",
  Vencida: "reporte-neutro",
  "Anulación parcial": "fin-perdida",
  Anulado: "fin-perdida",
  Emitido: "fin-positivo",
  "Pendiente de emisión": "fin-pendiente",
  "Parcialmente anulado": "fin-perdida",
  Pagado: "fin-positivo",
  "Pago parcial": "fin-pendiente",
  "Sin pagos": "fin-info",
};
export const PaginasReporte = createContext<{
  alcance: string;
  paginas: Map<string, Pagina>;
  responsable: (id: string) => string;
} | null>(null);

export function usePaginacionReporte(
  etiqueta: string,
  filtro: string,
  cantidad: number,
) {
  const contexto = useContext(PaginasReporte);
  const [local, guardarLocal] = useState<Pagina>();
  const alcance = JSON.stringify([contexto?.alcance, filtro]);
  const guardada = contexto?.paginas.get(etiqueta) ?? local;
  const tamano = guardada?.tamano ?? 10;
  const numero = guardada?.filtro === alcance ? guardada.numero : 1;
  useEffect(() => {
    if (guardada && guardada.filtro !== alcance) {
      contexto?.paginas.set(etiqueta, { filtro: alcance, numero: 1, tamano });
    }
  }, [alcance, contexto, etiqueta, guardada, tamano]);
  const actual = Math.min(numero, Math.max(1, Math.ceil(cantidad / tamano)));
  const desde = (actual - 1) * tamano;
  const guardar = (numero: number, tamano: number) => {
    const siguiente = { filtro: alcance, numero, tamano };
    contexto?.paginas.set(etiqueta, siguiente);
    guardarLocal(siguiente);
  };
  return { actual, desde, tamano, guardar };
}

export function PieReporte({
  cantidad,
  etiqueta,
  paginacion,
}: {
  cantidad: number;
  etiqueta: string;
  paginacion: ReturnType<typeof usePaginacionReporte>;
}) {
  const { actual, tamano, guardar } = paginacion;
  return (
    <div className="reporte-paginacion">
      <Paginacion
        cantidad={cantidad}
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
  );
}

export function TablaReporte({
  tabla,
  etiqueta,
  acciones,
  contenido,
  columnasSecundarias = [],
  filtro = "",
  estable = false,
}: {
  estable?: boolean;
  tabla: Tabla;
  etiqueta: string;
  acciones?: ReactNode[];
  contenido?: (fila: number, columna: string) => ReactNode;
  columnasSecundarias?: string[];
  filtro?: string;
}) {
  const contexto = useContext(PaginasReporte);
  const { columnas, filas } = vistaSinIdentificadores(
    tabla,
    contexto?.responsable,
  );
  const paginacion = usePaginacionReporte(etiqueta, filtro, filas.length);
  const { desde, tamano } = paginacion;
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
        data-estable={estable || undefined}
        data-responsiva={columnasSecundarias.length > 0 || undefined}
        tabIndex={0}
      >
        <table aria-label={etiqueta} role="table">
          <thead role="rowgroup">
            <tr role="row">
              {columnas.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  data-secundaria={columnasSecundarias.includes(c) || undefined}
                  className={numericas[i] ? "reporte-numero" : undefined}
                >
                  {c}
                </th>
              ))}
              {acciones && <th scope="col">Acciones</th>}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {filas.slice(desde, desde + tamano).map((fila, i) => (
              <tr key={desde + i} role="row">
                {fila.map((c, j) => {
                  const texto = textoCelda(c);
                  const tono =
                    [
                      "Operación",
                      "Estado",
                      "Estado de pago",
                      "Boleto",
                    ].includes(columnas[j]) && typeof texto === "string"
                      ? tonosEstado[texto.split(" · ")[0]]
                      : undefined;
                  const ayuda =
                    estable &&
                    ["Operación", "Estado"].includes(columnas[j]) &&
                    (texto === "Cancelada" ||
                      texto === "Anulada" ||
                      texto === "Anulación parcial")
                      ? texto
                      : undefined;
                  const perdida =
                    typeof c === "object" &&
                    c?.tipo === "moneda" &&
                    Number(c.valor) < 0;
                  return (
                    <td
                      key={j}
                      role="cell"
                      data-titulo={columnas[j]}
                      data-secundaria={
                        columnasSecundarias.includes(columnas[j]) || undefined
                      }
                      className={[
                        numericas[j] && "reporte-numero",
                        perdida && "fin-perdida",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {contenido?.(desde + i, columnas[j]) ?? (
                        <span
                          className={[
                            "reporte-valor",
                            tono && "reporte-estado",
                            tono,
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          data-multilinea={
                            (typeof texto === "string" &&
                              texto.includes("\n")) ||
                            undefined
                          }
                          title={String(texto)}
                        >
                          {texto}
                        </span>
                      )}
                      {ayuda && <Ayuda tema={ayuda} />}
                    </td>
                  );
                })}
                {acciones && (
                  <td className="reporte-acciones" role="cell">
                    {acciones[desde + i]}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PieReporte
        cantidad={filas.length}
        etiqueta={etiqueta}
        paginacion={paginacion}
      />
    </>
  );
}

export function DetalleReporte({
  titulo,
  cerrar,
  encabezado,
  cerrarFuera,
  children,
}: {
  cerrarFuera?: boolean;
  titulo: string;
  cerrar: () => void;
  encabezado?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Ventana
      titulo={titulo}
      cerrar={cerrar}
      clase="reporte-detalle"
      cerrarFuera={cerrarFuera}
      encabezado={encabezado}
    >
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

type SegmentoReporte = { nombre: string; valor: number; tono?: string };

export function DistribucionReporte({
  segmentos,
  dona = false,
  porcentajes = false,
  formato = (valor) => valor,
}: {
  formato?: (valor: number) => ReactNode;
  segmentos: SegmentoReporte[];
  dona?: boolean;
  porcentajes?: boolean;
}) {
  const total = segmentos.reduce((suma, grupo) => suma + grupo.valor, 0);
  let recorrido = 0;
  return (
    <div
      className={
        dona ? "reporte-distribucion-dona" : "reporte-distribucion-lineal"
      }
    >
      {dona ? (
        <div className="reporte-dona" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="49" className="reporte-dona-fondo" />
            {segmentos
              .filter((s) => s.valor > 0)
              .map(({ nombre, valor, tono }) => {
                const longitud = (valor / total) * 100;
                const inicio = recorrido;
                recorrido += longitud;
                return (
                  <circle
                    key={nombre}
                    cx="60"
                    cy="60"
                    r="49"
                    pathLength="100"
                    className={tono}
                    strokeDasharray={
                      longitud === 100
                        ? "100 0"
                        : `${Math.max(0, longitud - 0.8)} 100`
                    }
                    strokeDashoffset={-inicio}
                  />
                );
              })}
          </svg>
          <div>
            <strong>{total}</strong>
            <small>Números</small>
          </div>
        </div>
      ) : (
        <div className="reporte-distribucion" aria-hidden="true">
          {segmentos
            .filter((s) => s.valor > 0)
            .map(({ nombre, valor, tono }) => (
              <span key={nombre} className={tono} style={{ flexGrow: valor }} />
            ))}
        </div>
      )}
      <ul className="reporte-leyenda">
        {segmentos.map(({ nombre, valor, tono }) => (
          <li key={nombre}>
            <span className={tono} aria-hidden="true" />
            <span>
              {nombre}
              {porcentajes && total > 0 && (
                <small>
                  {(total > 0 ? valor / total : 0).toLocaleString("es-PE", {
                    style: "percent",
                    maximumFractionDigits: 2,
                  })}
                </small>
              )}
            </span>
            <strong>{formato(valor)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AvanceImportes({
  titulo,
  realizado,
  pendiente,
  etiqueta,
  etiquetaTotal,
  vacio,
}: {
  titulo: string;
  realizado: number;
  pendiente: number;
  etiqueta: string;
  etiquetaTotal: string;
  vacio: string;
}) {
  const total = realizado + pendiente;
  const avance = total > 0 ? textoCelda(porcentaje(realizado / total)) : null;
  return (
    <section className="reporte-panel reporte-avance">
      <div className="reporte-seccion-cabecera">
        <h3>{titulo}</h3>
        {avance && <strong className="fin-positivo">{avance}</strong>}
      </div>
      {total > 0 ? (
        <>
          <div
            className="reporte-distribucion"
            role="progressbar"
            aria-label={titulo}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Number(((100 * realizado) / total).toFixed(2))}
          >
            {realizado > 0 && (
              <span className="fin-positivo" style={{ flexGrow: realizado }} />
            )}
            {pendiente > 0 && (
              <span className="fin-pendiente" style={{ flexGrow: pendiente }} />
            )}
          </div>
          <div className="reporte-extremos">
            <span>
              {etiqueta}
              <strong className="fin-positivo">
                {solesReporte(realizado)}
              </strong>
            </span>
            <span>
              Pendiente
              <strong className="fin-pendiente">
                {solesReporte(pendiente)}
              </strong>
            </span>
          </div>
          <small>
            {etiquetaTotal} · {solesReporte(total)}
          </small>
        </>
      ) : (
        <p>{vacio}</p>
      )}
    </section>
  );
}

export function ColumnasImporte({ datos }: { datos: SegmentoReporte[] }) {
  const maximo = Math.max(...datos.map((d) => Math.abs(d.valor)), 1);
  return (
    <ul className="reporte-columnas-importe">
      {datos.map(({ nombre, valor, tono }) => (
        <li key={nombre}>
          <strong className={tono}>{solesReporte(valor)}</strong>
          <div aria-hidden="true">
            <span
              className={tono}
              data-negativo={valor < 0 || undefined}
              style={{ height: `${(Math.abs(valor) / maximo) * 100}%` }}
            />
          </div>
          <span>{nombre}</span>
        </li>
      ))}
    </ul>
  );
}

export function NumerosReporte({
  numeros,
  abrir,
}: {
  numeros: number[];
  abrir: () => void;
}) {
  if (!numeros.length) return "—";
  return (
    <span className="reporte-numeros">
      {listarNumeros([...numeros].sort((a, b) => a - b).slice(0, 6))}
      {numeros.length > 6 && (
        <button
          type="button"
          onClick={abrir}
          aria-label={`Ver los ${numeros.length} números`}
        >
          +{numeros.length - 6}
        </button>
      )}
    </span>
  );
}

export function destinoOperacion(
  op: ReporteFinanciero["operaciones"][number],
): DestinoRifa {
  return {
    id: op.idRifa,
    pestana: "Números y ventas",
    operacion: `${op.tipo === "Reserva" ? "reserva" : "venta"}:${op.id}`,
  };
}

export function FiltrosConteo({
  etiqueta,
  opciones,
  activo,
  cambiar,
}: {
  etiqueta: string;
  opciones: { valor: string; titulo: string; cantidad: number }[];
  activo: string;
  cambiar: (valor: string) => void;
}) {
  return (
    <div
      className="pestanas reporte-pestanas"
      role="group"
      aria-label={etiqueta}
    >
      {opciones.map(({ valor, titulo, cantidad }) => (
        <button
          type="button"
          key={valor}
          aria-pressed={activo === valor}
          onClick={() => cambiar(valor)}
        >
          {titulo} <span className="reporte-conteo">{cantidad}</span>
        </button>
      ))}
    </div>
  );
}

export function BarrasReporte({
  datos,
  moneda = false,
  formato,
}: {
  datos: {
    clave?: string;
    nombre: string;
    valor: number;
    tono?: string;
    icono?: ReactNode;
  }[];
  moneda?: boolean;
  formato?: (valor: number) => ReactNode;
}) {
  const max = Math.max(0, ...datos.map((d) => Math.abs(d.valor)));
  if (!datos.length)
    return <p className="reporte-vacio">No hay datos en este alcance.</p>;
  return (
    <div className="reporte-barras">
      {datos.map(({ clave, nombre, valor, tono, icono }) => (
        <div className="barra-reporte" key={clave ?? nombre}>
          <span className={icono ? "reporte-metodo-etiqueta" : undefined}>
            {icono}
            {nombre}
          </span>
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
            {formato ? formato(valor) : moneda ? solesReporte(valor) : valor}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function ListaImportes({
  filas,
  ayudas = [],
}: {
  filas: [string, Celda][];
  ayudas?: TemaAyuda[];
}) {
  return (
    <dl className="reporte-importes">
      {filas.map(([nombre, importe]) => {
        const tema = ayudas.find((t) => t === nombre);
        return (
          <div key={nombre}>
            <dt>
              {nombre} {tema && <Ayuda tema={tema} />}
            </dt>
            <dd
              data-numerico={
                typeof importe === "number" ||
                (typeof importe === "object" &&
                  (importe?.tipo === "moneda" ||
                    importe?.tipo === "porcentaje")) ||
                undefined
              }
              className={
                typeof importe === "object" &&
                importe?.tipo === "moneda" &&
                Number(importe.valor) < 0
                  ? "fin-perdida"
                  : undefined
              }
            >
              {textoCelda(importe)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
