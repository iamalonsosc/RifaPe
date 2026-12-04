import { useState } from "react";
import { CircleCheck, Clock3, Receipt, Users } from "lucide-react";
import type { Comercial } from "./comercial";
import { Campo } from "./controles";
import {
  BarrasReporte,
  DetalleReporte,
  destinoOperacion,
  IndicadorReporte,
  NumerosReporte,
  solesReporte,
  TablaReporte,
} from "./controles-reportes";
import { numero } from "./datos";
import { normalizar, type DestinoRifa } from "./datos-participantes";
import {
  agrupar,
  listarNumeros,
  pagoEstado,
  type ReporteFinanciero,
} from "./finanzas";
import { tablaParticipantesComerciales } from "./tablas-comerciales";
import { fechaHora, moneda, type Tabla } from "./tablas-reportes";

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
      [reporte.nombrePersona(p.id), reporte.telefono(p.id)]
        .filter(Boolean)
        .join("\n"),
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
            <BarrasReporte
              datos={[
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
        </div>
      )}
      <div className="reporte-filtros">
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
          etiqueta={
            porPersona ? "Participantes consolidados" : "Participantes por rifa"
          }
          tabla={tabla}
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
              "Pagado neto",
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
          titulo={reporte.nombrePersona(detalle.id)}
          cerrar={() => abrirDetalle(undefined)}
        >
          <p>
            {reporte.telefono(detalle.id)} · {detalle.estado}
          </p>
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
          {detalle.partidas.map((p) => (
            <section key={p.idRifa}>
              <h3>{reporte.nombreRifa(p.idRifa)}</h3>
              <p>
                Números vigentes ·{" "}
                {listarNumeros(p.numeros) || "Sin números vigentes"}
              </p>
              <p>
                Números históricos ·{" "}
                {listarNumeros(p.historicos) || "Sin registro"}
              </p>
              {p.premios.length > 0 && <p>Premios · {p.premios.join(", ")}</p>}
            </section>
          ))}
          <details className="reporte-acordeon">
            <summary>Detalle de modalidades y precios</summary>
            <TablaReporte
              etiqueta="Detalle comercial del participante"
              filtro={detalle.id}
              tabla={tablaParticipantesComerciales(
                reporte,
                comercial,
                detalle.partidas,
              )}
            />
          </details>
          <h3>Operaciones originales</h3>
          <TablaReporte
            etiqueta="Operaciones del participante"
            filtro={detalle.id}
            tabla={{
              columnas: ["Rifa", "Fecha", "Estado", "Importe"],
              filas: ops.map((o) => [
                reporte.nombreRifa(o.idRifa),
                fechaHora(o.fecha),
                o.estado,
                moneda(o.original),
              ]),
            }}
            acciones={ops.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  abrirDetalle(undefined);
                  abrirRifa(destinoOperacion(o));
                }}
              >
                Abrir operación
              </button>
            ))}
          />
        </DetalleReporte>
      )}
    </section>
  );
}
