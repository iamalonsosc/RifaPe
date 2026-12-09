import { useState } from "react";
import {
  ArrowDownUp,
  CircleCheck,
  Clock3,
  Receipt,
  Ticket,
  Users,
} from "lucide-react";
import type { Comercial } from "./comercial";
import {
  boletoHistorial,
  fechaHistorial,
  fechaEventoOperacion,
  ordenarOperaciones,
} from "./cronologia-reportes";
import { Campo } from "./controles";
import {
  DistribucionReporte,
  PieReporte,
  usePaginacionReporte,
  ListaImportes,
  DetalleReporte,
  destinoOperacion,
  IndicadorReporte,
  NumerosReporte,
  solesReporte,
  TablaReporte,
} from "./controles-reportes";
import { fecha, numero } from "./datos";
import { normalizar, type DestinoRifa } from "./datos-participantes";
import {
  agrupar,
  listarNumeros,
  pagoEstado,
  type ReporteFinanciero,
} from "./finanzas";
import {
  detalleOperacion,
  tablaParticipantesComerciales,
} from "./tablas-comerciales";
import { moneda, type Tabla } from "./tablas-reportes";

type Participacion = ReporteFinanciero["participaciones"][number];
export type FiltrosParticipantesReporte = {
  busqueda: string;
  pago: string;
  orden: string;
  vista: string;
  ranking: "comprometido" | "pagado" | "adquiridos";
};
export const filtrosParticipantesIniciales: FiltrosParticipantesReporte = {
  busqueda: "",
  pago: "",
  orden: "nombre",
  vista: "persona",
  ranking: "comprometido",
};

function consolidar(partidas: Participacion[]) {
  const vigentes = partidas.filter((p) => p.saldo !== null);
  const saldo = vigentes.length
    ? vigentes.reduce((n, p) => n + (p.saldo ?? 0), 0)
    : null;
  return {
    id: partidas[0].id,
    partidas,
    saldo,
    cantidad: partidas.reduce((n, p) => n + p.numeros.length, 0),
    adquiridos: partidas.reduce((n, p) => n + p.adquiridos, 0),
    comprometido: partidas.reduce((n, p) => n + p.comprometido, 0),
    pagado: partidas.reduce((n, p) => n + p.pagado, 0),
    premios: partidas.reduce((n, p) => n + p.premios.length, 0),
    estado: pagoEstado(
      vigentes.reduce((n, p) => n + p.pagadoVigente, 0),
      saldo,
    ),
  };
}

export function participantesFiltrados(
  reporte: ReporteFinanciero,
  filtros: FiltrosParticipantesReporte,
  rifa: string,
) {
  const personas = [
    ...agrupar(reporte.participaciones, (p) => p.id).values(),
  ].map(consolidar);
  const porPersona = !rifa && filtros.vista === "persona";
  const base = porPersona
    ? personas
    : reporte.participaciones.map((p) => consolidar([p]));
  const q = normalizar(filtros.busqueda.trim());
  const buscando = base.filter(
    (p) =>
      !q ||
      normalizar(reporte.nombrePersona(p.id)).includes(q) ||
      reporte.telefono(p.id).includes(q) ||
      p.partidas.some((f) => f.historicos.some((n) => numero(n).includes(q))),
  );
  const filas = buscando.filter(
    (p) =>
      !filtros.pago ||
      (filtros.pago === "saldo"
        ? (p.saldo ?? 0) > 0
        : p.estado === filtros.pago),
  );
  const nombre = (a: (typeof filas)[number], b: (typeof filas)[number]) =>
    reporte
      .nombrePersona(a.id)
      .localeCompare(reporte.nombrePersona(b.id), "es-PE");
  const comparar = {
    cantidad: (a: (typeof filas)[number], b: (typeof filas)[number]) =>
      b.cantidad - a.cantidad,
    pagado: (a: (typeof filas)[number], b: (typeof filas)[number]) =>
      b.pagado - a.pagado,
    saldo: (a: (typeof filas)[number], b: (typeof filas)[number]) =>
      (b.saldo ?? 0) - (a.saldo ?? 0),
  };
  const orden = comparar[filtros.orden as keyof typeof comparar];
  return {
    personas,
    filas: filas.sort((a, b) => (orden?.(a, b) ?? 0) || nombre(a, b)),
    porPersona,
  };
}

export function ReporteParticipantes({
  reporte,
  comercial,
  rifa,
  filtros,
  cambiar,
  abrirRifa,
  abrirPerfil,
}: {
  reporte: ReporteFinanciero;
  comercial: Comercial;
  rifa: string;
  filtros: FiltrosParticipantesReporte;
  cambiar: (filtros: FiltrosParticipantesReporte) => void;
  abrirRifa: (destino: DestinoRifa) => void;
  abrirPerfil: (id: string) => void;
}) {
  const [detalle, abrirDetalle] = useState<ReturnType<typeof consolidar>>();
  const { ranking } = filtros;
  const [ascendente, cambiarOrdenHistorial] = useState(false);
  const { personas, filas, porPersona } = participantesFiltrados(
    reporte,
    filtros,
    rifa,
  );
  const estados = [
    {
      estado: "Pagado",
      titulo: "Pago completo",
      tono: "fin-positivo",
      Icono: CircleCheck,
    },
    {
      estado: "Pago parcial",
      titulo: "Pago parcial",
      tono: "fin-pendiente",
      Icono: Clock3,
    },
    {
      estado: "Sin pagos",
      titulo: "Sin pagos",
      tono: "fin-info",
      Icono: Receipt,
    },
  ].map((e) => ({
    ...e,
    valor: personas.filter((p) => p.estado === e.estado).length,
  }));
  const basePromedio = personas.length;
  const promedio = (campo: "comprometido" | "pagado" | "saldo" | "cantidad") =>
    personas.reduce((n, p) => n + (p[campo] ?? 0), 0) / basePromedio;
  const resumenNumeros = (p: (typeof filas)[number]) => {
    if (porPersona && p.partidas.length > 1)
      return `${p.partidas.length} rifas · ver detalle`;
    const nums = p.partidas[0].numeros;
    return (
      listarNumeros(nums.slice(0, 6)) +
      (nums.length > 6 ? ` +${nums.length - 6}` : "")
    );
  };
  const tabla: Tabla = {
    columnas: [
      "Participante",
      "Teléfono",
      ...(!rifa ? [porPersona ? "Rifas" : "Rifa"] : []),
      "Cantidad",
      "Números vigentes",
      "Comprometido",
      "Pagado neto",
      "Saldo",
      "Estado de pago",
      "Premios",
    ],
    filas: filas.map((p) => [
      reporte.nombrePersona(p.id),
      reporte.telefono(p.id),
      ...(!rifa
        ? [
            porPersona
              ? p.partidas.length
              : reporte.nombreRifa(p.partidas[0].idRifa),
          ]
        : []),
      p.cantidad,
      resumenNumeros(p),
      moneda(p.comprometido),
      moneda(p.pagado),
      moneda(p.saldo),
      p.estado,
      p.premios,
    ]),
  };
  const top = [...personas].sort((a, b) => b[ranking] - a[ranking]);
  const ops =
    detalle?.partidas.flatMap(
      (p) =>
        comercial.participantes.get(p.idRifa + "/" + p.id)?.map((d) => d.op) ??
        [],
    ) ?? [];
  const ordenadas = ordenarOperaciones(ops, ascendente);
  const paginaHistorial = usePaginacionReporte(
    "Operaciones del participante",
    JSON.stringify([detalle?.id, ascendente]),
    ops.length,
  );
  const cuentas = ops.reduce(
    (n, op) => n + (reporte.cuentas.get(op.id)?.pendiente ?? 0),
    0,
  );
  return (
    <section className="reporte-panel">
      <h2>Participantes</h2>
      <div className="reporte-indicadores reporte-indicadores-cuatro">
        <IndicadorReporte
          titulo="Personas únicas"
          valor={personas.length}
          icono={<Users aria-hidden />}
          nota={`${reporte.participaciones.length} participaciones acumuladas`}
        />
        {estados.map(({ estado, titulo, valor, tono, Icono }) => (
          <IndicadorReporte
            key={estado}
            titulo={titulo}
            valor={valor}
            tono={tono}
            icono={<Icono aria-hidden />}
            activo={filtros.pago === estado}
            seleccionar={() =>
              cambiar({
                ...filtros,
                pago: filtros.pago === estado ? "" : estado,
                vista: "persona",
              })
            }
          />
        ))}
      </div>
      {basePromedio > 0 && (
        <div className="reporte-graficos">
          <div>
            <h3>Distribución por pago</h3>
            <DistribucionReporte
              segmentos={[
                ...estados.map(({ titulo, valor, tono }) => ({
                  nombre: titulo,
                  valor,
                  tono,
                })),
                {
                  nombre: "Sin obligación vigente",
                  valor: personas.filter((p) => p.saldo === null).length,
                },
              ]}
            />
          </div>
          <details className="reporte-acordeon">
            <summary>Promedios de los participantes</summary>
            <dl className="reporte-estadisticas">
              <div>
                <dt>Comprometido promedio</dt>
                <dd>{solesReporte(promedio("comprometido"))}</dd>
              </div>
              <div>
                <dt>Pago neto promedio</dt>
                <dd>{solesReporte(promedio("pagado"))}</dd>
              </div>
              <div>
                <dt>Saldo pendiente promedio</dt>
                <dd>{solesReporte(promedio("saldo"))}</dd>
              </div>
              <div>
                <dt>Números vigentes promedio</dt>
                <dd>
                  {promedio("cantidad").toLocaleString("es-PE", {
                    maximumFractionDigits: 2,
                  })}
                </dd>
              </div>
            </dl>
          </details>
        </div>
      )}
      <div className="reporte-seccion-cabecera">
        <h3>Listado de participantes</h3>
        <span>{filas.length} registros</span>
      </div>
      <div className="reporte-filtros reporte-filtros-listado">
        <Campo titulo="Nombre, teléfono o número">
          <input
            type="search"
            value={filtros.busqueda}
            onChange={(e) => cambiar({ ...filtros, busqueda: e.target.value })}
          />
        </Campo>
        <Campo titulo="Estado de pago">
          <select
            value={filtros.pago}
            onChange={(e) => cambiar({ ...filtros, pago: e.target.value })}
          >
            <option value="">Todos</option>
            <option value="Pagado">Pago completo</option>
            <option>Pago parcial</option>
            <option>Sin pagos</option>
            <option value="saldo">Con saldo pendiente</option>
            <option>Sin saldo vigente</option>
          </select>
        </Campo>
        <Campo titulo="Ordenar participantes">
          <select
            value={filtros.orden}
            onChange={(e) => cambiar({ ...filtros, orden: e.target.value })}
          >
            <option value="nombre">Nombre</option>
            <option value="cantidad">Mayor cantidad de números</option>
            <option value="pagado">Mayor importe pagado</option>
            <option value="saldo">Mayor saldo</option>
          </select>
        </Campo>
        {!rifa && (
          <Campo titulo="Vista de participantes">
            <select
              value={filtros.vista}
              onChange={(e) => cambiar({ ...filtros, vista: e.target.value })}
            >
              <option value="persona">Por participante</option>
              <option value="rifa">Por rifa</option>
            </select>
          </Campo>
        )}
      </div>
      {!personas.length ? (
        <p>Todavía no hay participantes registrados en este alcance.</p>
      ) : (
        <TablaReporte
          estable
          etiqueta={
            porPersona ? "Participantes consolidados" : "Participantes por rifa"
          }
          tabla={tabla}
          columnasSecundarias={["Cantidad", "Premios"]}
          filtro={JSON.stringify([
            filtros.busqueda,
            filtros.pago,
            filtros.orden,
            filtros.vista,
          ])}
          contenido={(i, columna) =>
            columna === "Números vigentes" && filas[i].partidas.length === 1 ? (
              <NumerosReporte
                numeros={filas[i].partidas[0].numeros}
                abrir={() => abrirDetalle(filas[i])}
              />
            ) : undefined
          }
          acciones={filas.map((p) => (
            <button
              key={p.partidas[0].idRifa + p.id}
              type="button"
              onClick={() => abrirDetalle(p)}
            >
              Ver detalle
            </button>
          ))}
        />
      )}
      <details className="reporte-acordeon">
        <summary>Ranking comercial</summary>
        <Campo titulo="Orden del ranking">
          <select
            value={ranking}
            onChange={(e) =>
              cambiar({ ...filtros, ranking: e.target.value as typeof ranking })
            }
          >
            <option value="comprometido">Importe comprometido</option>
            <option value="pagado">Importe pagado</option>
            <option value="adquiridos">Números adquiridos</option>
          </select>
        </Campo>
        <TablaReporte
          etiqueta="Ranking de participantes"
          filtro={ranking}
          tabla={{
            columnas: [
              "Participante",
              "Comprometido",
              "Pagado neto histórico",
              "Números adquiridos",
            ],
            filas: top.map((p) => [
              reporte.nombrePersona(p.id),
              moneda(p.comprometido),
              moneda(p.pagado),
              p.adquiridos,
            ]),
          }}
        />
      </details>
      {detalle && (
        <DetalleReporte
          cerrarFuera
          titulo={reporte.nombrePersona(detalle.id)}
          cerrar={() => abrirDetalle(undefined)}
          encabezado={
            <header className="reporte-persona-cabecera">
              <span className="reporte-avatar" aria-hidden>
                {reporte
                  .nombrePersona(detalle.id)
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((palabra) => palabra[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <div>
                <h2>{reporte.nombrePersona(detalle.id)}</h2>
                <p>
                  {reporte.telefono(detalle.id)} · {detalle.estado}
                </p>
              </div>
              <button type="button" onClick={() => abrirDetalle(undefined)}>
                Cerrar
              </button>
            </header>
          }
        >
          <dl className="reporte-estadisticas">
            <div>
              <dt>Comprometido</dt>
              <dd>{solesReporte(detalle.comprometido)}</dd>
            </div>
            <div>
              <dt>Pagado neto</dt>
              <dd>{solesReporte(detalle.pagado)}</dd>
            </div>
            <div>
              <dt>Saldo vigente</dt>
              <dd>
                {detalle.saldo === null
                  ? "Sin saldo vigente"
                  : solesReporte(detalle.saldo)}
              </dd>
            </div>
            {cuentas > 0 && (
              <div>
                <dt>Pendiente de devolución</dt>
                <dd>{solesReporte(cuentas)}</dd>
              </div>
            )}
          </dl>
          <p>
            <button
              type="button"
              onClick={() => {
                abrirDetalle(undefined);
                abrirPerfil(detalle.id);
              }}
            >
              Abrir perfil del participante
            </button>
          </p>
          {detalle.partidas.map((p) => {
            const tablaComercial = tablaParticipantesComerciales(
              reporte,
              comercial,
              [p],
            );
            const campos = tablaComercial.columnas.flatMap((titulo, i) =>
              /^(Números (a precio|de ofertas|con modalidad)|Paquetes|Referencia|Descuento|Importe final|Precio promedio)/.test(
                titulo,
              )
                ? [
                    [titulo, tablaComercial.filas[0][i]] as [
                      string,
                      Tabla["filas"][number][number],
                    ],
                  ]
                : [],
            );
            return (
              <section key={p.idRifa} className="reporte-ficha-rifa">
                <h3>{reporte.nombreRifa(p.idRifa)}</h3>
                <p>
                  {p.numeros.length} números vigentes
                  {p.premios.length > 0 && (
                    <> · Premios: {p.premios.join(", ")}</>
                  )}
                </p>
                <EtiquetasNumeros
                  titulo="Números vigentes"
                  numeros={p.numeros}
                />
                <EtiquetasNumeros
                  titulo="Números históricos"
                  numeros={p.historicos}
                />
                <details>
                  <summary>Modalidades y precios históricos</summary>
                  <ListaImportes filas={campos} />
                </details>
              </section>
            );
          })}
          <div className="reporte-seccion-cabecera">
            <h3>Operaciones originales</h3>
            <button
              type="button"
              onClick={() => cambiarOrdenHistorial(!ascendente)}
            >
              <ArrowDownUp size={15} aria-hidden />{" "}
              {ascendente ? "Más antiguas primero" : "Más recientes primero"}
            </button>
          </div>
          {ordenadas.length > 0 ? (
            <>
              <ol
                aria-label="Operaciones del participante"
                className="reporte-cronologia"
              >
                {ordenadas
                  .slice(
                    paginaHistorial.desde,
                    paginaHistorial.desde + paginaHistorial.tamano,
                  )
                  .map((op) => {
                    const evento = fechaEventoOperacion(op);
                    const cotizacion = comercial.operaciones.get(op.id);
                    return (
                      <li key={op.id}>
                        <details>
                          <summary>
                            <Ticket size={17} aria-hidden />
                            <span>
                              <strong>
                                {op.tipo} · {op.estado}
                              </strong>
                              <small>
                                {evento
                                  ? fechaHistorial(evento)
                                  : "Fecha sin registro"}{" "}
                                · {reporte.nombreRifa(op.idRifa)}
                              </small>
                            </span>
                            <strong>
                              {op.original === null
                                ? "—"
                                : solesReporte(op.original)}
                            </strong>
                          </summary>
                          <ListaImportes
                            filas={[
                              ["Fecha original", fecha(op.fecha)],
                              ["Boleto", boletoHistorial(op)],
                              ["Pagado neto", moneda(op.pagado)],
                              ["Saldo", moneda(op.saldo)],
                              ...detalleOperacion(cotizacion),
                            ]}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              abrirDetalle(undefined);
                              abrirRifa(destinoOperacion(op));
                            }}
                          >
                            Abrir operación
                          </button>
                        </details>
                      </li>
                    );
                  })}
              </ol>
              <PieReporte
                cantidad={ops.length}
                etiqueta="Operaciones del participante"
                paginacion={paginaHistorial}
              />
            </>
          ) : (
            <p>Sin operaciones registradas.</p>
          )}
        </DetalleReporte>
      )}
    </section>
  );
}

function EtiquetasNumeros({
  titulo,
  numeros,
}: {
  titulo: string;
  numeros: number[];
}) {
  const [todos, mostrar] = useState(false);
  return (
    <section className="reporte-etiquetas-numeros">
      <h4>{titulo}</h4>
      {numeros.length > 0 ? (
        <ul>
          {[...numeros]
            .sort((a, b) => a - b)
            .slice(0, todos ? numeros.length : 18)
            .map((n) => (
              <li key={n}>{numero(n)}</li>
            ))}
        </ul>
      ) : (
        <p>Sin números</p>
      )}
      {numeros.length > 18 && (
        <button
          type="button"
          aria-expanded={todos}
          onClick={() => mostrar(!todos)}
        >
          {todos ? "Ver menos" : `Ver los ${numeros.length} números`}
        </button>
      )}
    </section>
  );
}
