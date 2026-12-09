import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Clock3,
  Wallet,
} from "lucide-react";
import { compararCronologia } from "./cronologia-reportes";
import { Campo } from "./controles";
import {
  BarrasReporte,
  ColumnasImporte,
  DetalleReporte,
  destinoOperacion,
  FiltrosConteo,
  IndicadorReporte,
  solesReporte,
  TablaReporte,
} from "./controles-reportes";
import { fecha, localPeru, numero } from "./datos";
import { normalizar, type DestinoRifa } from "./datos-participantes";
import {
  agrupar,
  listarNumeros,
  type FuentesReportes,
  type Movimiento,
  type ReporteFinanciero,
} from "./finanzas";
import { estadoDevolucion, fechaHora, moneda } from "./tablas-reportes";

const metodos: Record<string, string> = {
  yape: "Yape",
  plin: "Plin",
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  otro: "Otros",
  "sin-registro": "No registrado",
};
const metodo = (m: Movimiento) => m.metodo || "sin-registro";
const nombreMetodo = (clave: string) => metodos[clave] ?? clave;
export const filtrosPagosIniciales = {
  busqueda: "",
  tipo: "",
  metodo: "",
  orden: "reciente",
  frecuencia: "día",
};
export type FiltrosPagosReporte = typeof filtrosPagosIniciales;

export function filtrarMovimientos(
  reporte: ReporteFinanciero,
  filtros: FiltrosPagosReporte,
) {
  const termino = normalizar(filtros.busqueda.trim());
  const base = reporte.movimientos.filter(
    (m) =>
      (!filtros.metodo || metodo(m) === filtros.metodo) &&
      (!termino ||
        normalizar(reporte.nombrePersona(m.idPersona)).includes(termino) ||
        reporte.telefono(m.idPersona).includes(termino) ||
        normalizar(m.referencia ?? "").includes(termino) ||
        reporte.operacionesPorId
          .get(m.operacion)
          ?.numeros.some((n) => numero(n).includes(termino))),
  );
  const ordenes: Record<string, (a: Movimiento, b: Movimiento) => number> = {
    mayor: (a, b) => Math.abs(b.importe) - Math.abs(a.importe),
    menor: (a, b) => Math.abs(a.importe) - Math.abs(b.importe),
  };
  const filtrados = base.filter(
    (m) => !filtros.tipo || m.tipo === filtros.tipo,
  );
  const comparar = ordenes[filtros.orden];
  return {
    base,
    filtrados: filtrados.sort(
      (a, b) =>
        (comparar?.(a, b) ?? 0) ||
        compararCronologia(
          a.fecha,
          b.fecha,
          a.id,
          b.id,
          filtros.orden === "antiguo",
        ),
    ),
  };
}

function grupoFecha(fecha: string, frecuencia: string) {
  if (!Number.isFinite(Date.parse(fecha))) return "Fecha sin registro";
  const dia = localPeru(fecha).slice(0, 10);
  if (frecuencia === "mes") return dia.slice(0, 7);
  if (frecuencia === "día") return dia;
  const inicio = new Date(`${dia}T00:00:00Z`);
  inicio.setUTCDate(inicio.getUTCDate() - ((inicio.getUTCDay() + 6) % 7));
  return inicio.toISOString().slice(0, 10);
}

export function ReportePagos({
  reporte,
  datos,
  rifa,
  filtros,
  cambiar,
  gestionar,
  abrirRifa,
  responsable,
}: {
  reporte: ReporteFinanciero;
  datos: FuentesReportes;
  rifa: string;
  filtros: FiltrosPagosReporte;
  cambiar: (filtros: FiltrosPagosReporte) => void;
  gestionar: (id: string) => void;
  abrirRifa: (destino: DestinoRifa) => void;
  responsable: (id?: string | null) => string;
}) {
  const [detalle, ver] = useState<Movimiento>();
  const { base, filtrados } = filtrarMovimientos(reporte, filtros);
  const { cobrado, devuelto } = reporte.periodo;
  const pendientes = [...reporte.cuentas.values()].filter(
    (c) => c.pendiente > 0,
  );
  const porMetodo = [
    ...agrupar(
      reporte.movimientos.filter((m) => m.importe > 0),
      metodo,
    ),
  ]
    .map(([clave, movimientos]) => ({
      clave,
      nombre: nombreMetodo(clave),
      valor: movimientos.reduce((n, m) => n + m.importe, 0),
      tono:
        clave === "yape"
          ? "fin-proyeccion"
          : clave === "plin"
            ? "fin-info"
            : "fin-positivo",
      icono:
        clave === "yape" || clave === "plin" ? (
          <img src={`/${clave}.png`} alt="" />
        ) : (
          <Banknote size={17} aria-hidden />
        ),
    }))
    .sort((a, b) => b.valor - a.valor);
  const metodosDisponibles = [
    ...new Set(reporte.movimientos.map(metodo)),
  ].sort();
  const evolucion = [
    ...agrupar(reporte.movimientos, (m) =>
      grupoFecha(m.fecha, filtros.frecuencia),
    ),
  ]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([etiqueta, ms]) => ({
      etiqueta,
      entradas: ms.reduce((acu, m) => acu + Math.max(0, m.importe), 0),
      salidas: ms.reduce((acu, m) => acu + Math.max(0, -m.importe), 0),
    }));
  const maxEvolucion = Math.max(
    1,
    ...evolucion.map((f) => Math.max(f.entradas, f.salidas)),
  );
  const opDetalle = detalle && reporte.operacionesPorId.get(detalle.operacion);
  const desembolso =
    detalle && datos.desembolsos.find((d) => d.id_movimiento === detalle.id);
  const anterior =
    detalle && datos.devoluciones.find((d) => d.id_devolucion === detalle.id);
  return (
    <section className="reporte-panel">
      <h2>Pagos y abonos</h2>
      <div className="reporte-indicadores reporte-indicadores-cuatro">
        <IndicadorReporte
          titulo="Pagos y abonos recibidos"
          valor={solesReporte(cobrado)}
          nota="Movimientos del período"
          icono={<ArrowDownLeft aria-hidden />}
          tono="fin-positivo"
        />
        <IndicadorReporte
          titulo="Devoluciones realizadas"
          valor={solesReporte(devuelto)}
          nota="Salidas del período"
          icono={<ArrowUpRight aria-hidden />}
          tono="fin-perdida"
        />
        <IndicadorReporte
          titulo="Ingresos netos"
          valor={solesReporte(cobrado - devuelto)}
          nota="Entradas menos salidas del período"
          icono={<Wallet aria-hidden />}
          tono={cobrado < devuelto ? "fin-perdida" : "fin-positivo"}
        />
        <IndicadorReporte
          titulo="Pendiente de devolver"
          valor={solesReporte(reporte.total.pendienteDevolucion)}
          nota="Compromisos acumulados al corte"
          icono={<Clock3 aria-hidden />}
          tono="fin-pendiente"
        />
      </div>
      {reporte.movimientos.length > 0 ? (
        <div className="reporte-graficos">
          <section className="reporte-superficie">
            <h3>Flujo de dinero</h3>
            <ColumnasImporte
              datos={[
                { nombre: "Entradas", valor: cobrado, tono: "fin-positivo" },
                { nombre: "Salidas", valor: -devuelto, tono: "fin-perdida" },
                {
                  nombre: "Ingreso neto",
                  valor: cobrado - devuelto,
                  tono: cobrado < devuelto ? "fin-perdida" : "fin-info",
                },
              ]}
            />
          </section>
          <section className="reporte-superficie">
            <h3>Ingresos por método</h3>
            <BarrasReporte moneda datos={porMetodo} />
          </section>
        </div>
      ) : (
        <p>No existen movimientos en el período seleccionado.</p>
      )}
      <details className="reporte-acordeon">
        <summary>Evolución financiera</summary>
        <Campo titulo="Agrupar evolución por">
          <select
            value={filtros.frecuencia}
            onChange={(e) =>
              cambiar({ ...filtros, frecuencia: e.target.value })
            }
          >
            <option value="día">Día</option>
            <option value="semana">Semana (desde el lunes)</option>
            <option value="mes">Mes</option>
          </select>
        </Campo>
        {!evolucion.length ? (
          <p>No existen movimientos en el período seleccionado.</p>
        ) : (
          <div className="reporte-evolucion">
            {evolucion.map(({ etiqueta, entradas, salidas }) => (
              <section key={etiqueta}>
                <h4>{etiqueta}</h4>
                <div className="barra-reporte">
                  <span>Ingresos</span>
                  <progress
                    aria-label={`Ingresos ${etiqueta}`}
                    max={maxEvolucion}
                    value={entradas}
                  />
                  <strong>{solesReporte(entradas)}</strong>
                </div>
                <div className="barra-reporte">
                  <span>Devoluciones</span>
                  <progress
                    className="fin-perdida"
                    aria-label={`Devoluciones ${etiqueta}`}
                    max={maxEvolucion}
                    value={salidas}
                  />
                  <strong>{solesReporte(salidas)}</strong>
                </div>
              </section>
            ))}
          </div>
        )}
      </details>
      <div className="reporte-seccion-cabecera">
        <h3>Historial financiero</h3>
        <span>{filtrados.length} movimientos</span>
      </div>
      <FiltrosConteo
        etiqueta="Tipo de movimiento"
        activo={filtros.tipo}
        cambiar={(tipo) => cambiar({ ...filtros, tipo })}
        opciones={[
          { valor: "", titulo: "Todos", cantidad: base.length },
          ...[
            ["Pago", "Pagos"],
            ["Abono", "Abonos"],
            ["Devolución realizada", "Devoluciones"],
          ].map(([valor, titulo]) => ({
            valor,
            titulo,
            cantidad: base.filter((m) => m.tipo === valor).length,
          })),
        ]}
      />
      <div className="reporte-filtros">
        <Campo titulo="Buscar movimiento">
          <input
            type="search"
            placeholder="Nombre, teléfono, número o referencia"
            value={filtros.busqueda}
            onChange={(e) => cambiar({ ...filtros, busqueda: e.target.value })}
          />
        </Campo>
        <Campo titulo="Método de pago">
          <select
            value={filtros.metodo}
            onChange={(e) => cambiar({ ...filtros, metodo: e.target.value })}
          >
            <option value="">Todos los métodos</option>
            {[
              ...new Set([
                ...metodosDisponibles,
                ...(filtros.metodo ? [filtros.metodo] : []),
              ]),
            ].map((clave) => (
              <option key={clave} value={clave}>
                {nombreMetodo(clave)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo titulo="Ordenar movimientos">
          <select
            value={filtros.orden}
            onChange={(e) => cambiar({ ...filtros, orden: e.target.value })}
          >
            <option value="reciente">Fecha más reciente</option>
            <option value="antiguo">Fecha más antigua</option>
            <option value="mayor">Mayor importe</option>
            <option value="menor">Menor importe</option>
          </select>
        </Campo>
      </div>
      <TablaReporte
        etiqueta="Movimientos de dinero"
        filtro={JSON.stringify([
          filtros.busqueda,
          filtros.metodo,
          filtros.tipo,
          filtros.orden,
        ])}
        tabla={{
          columnas: [
            "Fecha y hora",
            "Participante",
            ...(rifa ? [] : ["Rifa"]),
            "Movimiento",
            "Importe",
            "Método",
            "Referencia",
          ],
          filas: filtrados.map((m) => [
            fechaHora(m.fecha),
            reporte.nombrePersona(m.idPersona),
            ...(rifa ? [] : [reporte.nombreRifa(m.idRifa)]),
            m.tipo,
            moneda(m.importe),
            nombreMetodo(metodo(m)),
            m.referencia,
          ]),
        }}
        contenido={(i, columna) =>
          columna === "Importe" ? (
            <span
              className={
                filtrados[i].importe < 0 ? "fin-perdida" : "fin-positivo"
              }
            >
              {filtrados[i].importe > 0 ? "+" : ""}
              {solesReporte(filtrados[i].importe)}
            </span>
          ) : undefined
        }
        acciones={filtrados.map((m) => (
          <button type="button" key={m.id} onClick={() => ver(m)}>
            Ver detalle
          </button>
        ))}
      />
      <details className="reporte-acordeon">
        <summary>
          Devoluciones pendientes al corte · {pendientes.length} ·{" "}
          {solesReporte(reporte.total.pendienteDevolucion)}
        </summary>
        {pendientes.length ? (
          <TablaReporte
            etiqueta="Devoluciones pendientes"
            tabla={{
              columnas: [
                "Participante",
                "Rifa",
                "Acordado",
                "Devuelto",
                "Pendiente",
                "Estado",
                "Progreso",
              ],
              filas: pendientes.map((c) => {
                const op = reporte.operacionesPorId.get(c.id)!;
                const avance = c.comprometido
                  ? Math.min(1, c.devuelto / c.comprometido)
                  : 0;
                return [
                  reporte.nombrePersona(op.idPersona),
                  reporte.nombreRifa(op.idRifa),
                  moneda(c.comprometido),
                  moneda(c.devuelto),
                  moneda(c.pendiente),
                  estadoDevolucion(c),
                  { tipo: "porcentaje", valor: avance },
                ];
              }),
            }}
            acciones={pendientes.map((c) => (
              <div className="acciones" key={c.id}>
                <button type="button" onClick={() => gestionar(c.id)}>
                  Gestionar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    abrirRifa(
                      destinoOperacion(reporte.operacionesPorId.get(c.id)!),
                    )
                  }
                >
                  Abrir operación
                </button>
              </div>
            ))}
          />
        ) : (
          <p>No tienes devoluciones pendientes en este alcance.</p>
        )}
      </details>
      {detalle && (
        <DetalleReporte titulo={detalle.tipo} cerrar={() => ver(undefined)}>
          <dl className="reporte-importes">
            {[
              ["Importe", solesReporte(detalle.importe)],
              ["Participante", reporte.nombrePersona(detalle.idPersona)],
              ["Rifa", reporte.nombreRifa(detalle.idRifa)],
              ["Fecha efectiva", fecha(detalle.fecha)],
              ["Método", nombreMetodo(metodo(detalle))],
              ["Referencia", detalle.referencia],
              ["Responsable", responsable(detalle.responsable)],
              ["Observaciones", desembolso?.observaciones ?? anterior?.motivo],
              [
                "Números de la operación",
                opDetalle && listarNumeros(opDetalle.numeros),
              ],
              ...(detalle.saldoConfiable &&
              detalle.saldoAnterior != null &&
              detalle.saldo != null
                ? [
                    [
                      "Saldo histórico antes del pago",
                      solesReporte(detalle.saldoAnterior),
                    ],
                    [
                      "Saldo histórico después del pago",
                      solesReporte(detalle.saldo),
                    ],
                  ]
                : []),
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || "Sin registro"}</dd>
              </div>
            ))}
          </dl>
          {opDetalle && (
            <p>
              <button
                type="button"
                onClick={() => {
                  ver(undefined);
                  abrirRifa(destinoOperacion(opDetalle));
                }}
              >
                Abrir operación original
              </button>
            </p>
          )}
        </DetalleReporte>
      )}
    </section>
  );
}
