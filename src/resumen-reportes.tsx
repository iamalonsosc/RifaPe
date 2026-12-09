import { Banknote, CircleDollarSign, Clock3, Ticket } from "lucide-react";
import {
  AvanceImportes,
  DistribucionReporte,
  IndicadorReporte,
  solesReporte,
} from "./controles-reportes";
import type { Comercial } from "./comercial";
import { tieneCostos, type ReporteFinanciero } from "./finanzas";

const nombres = {
  normal: "Individual",
  oferta: "Ofertas",
  vivo: "En vivo",
  desconocida: "Sin modalidad registrada",
} as const;
const tonos = {
  normal: "fin-info",
  oferta: "fin-proyeccion",
  vivo: "fin-positivo",
  desconocida: "reporte-neutro",
};
const importe = (n: number | null) => (n === null ? "—" : solesReporte(n));

export function ResumenReportes({
  reporte,
  comercial,
}: {
  reporte: ReporteFinanciero;
  comercial: Comercial;
}) {
  const balance = reporte.total;
  const corte = comercial.alCorte;
  const filas = (Object.keys(nombres) as (keyof typeof nombres)[]).flatMap(
    (modo) => {
      const fila = corte.modalidades.find((m) => m.modalidad === modo);
      return modo === "desconocida" && !fila ? [] : [{ modo, fila }];
    },
  );
  const inventario = [
    {
      nombre: "Vendidos",
      valor: reporte.resumen.reduce((n, r) => n + r.vendidos, 0),
      tono: "fin-positivo",
    },
    {
      nombre: "Reservados",
      valor: reporte.resumen.reduce((n, r) => n + r.reservados, 0),
      tono: "fin-pendiente",
    },
    {
      nombre: "Disponibles",
      valor: reporte.resumen.reduce((n, r) => n + r.disponibles, 0),
      tono: "fin-info",
    },
  ];
  const saldoReservas = balance.saldo - (corte.saldoVentas ?? 0);
  const deudaIncompleta = [...reporte.operacionesPorId.values()].some(
    (o) => o.estado === "Reservada" && o.original === null,
  );
  return (
    <div className="reporte-resumen-simple">
      <h2>
        {reporte.resumen.length > 1
          ? "Situación de tus rifas"
          : "Situación de tu rifa"}
      </h2>
      <div className="reporte-indicadores reporte-indicadores-cuatro">
        <IndicadorReporte
          titulo="Total vendido"
          valor={importe(corte.ventas.importe)}
          nota={
            inventario[0].valor === 1
              ? "1 número vendido"
              : inventario[0].valor + " números vendidos"
          }
          icono={<Ticket aria-hidden />}
          tono="fin-info"
        />
        <IndicadorReporte
          titulo="Dinero recaudado"
          valor={solesReporte(balance.neto)}
          nota="Neto de devoluciones realizadas"
          icono={<Banknote aria-hidden />}
          tono={balance.neto < 0 ? "fin-perdida" : "fin-positivo"}
        />
        <IndicadorReporte
          titulo="Pendiente por cobrar"
          valor={solesReporte(balance.saldo)}
          nota={
            deudaIncompleta
              ? "Saldo conocido · hay reservas sin precio registrado"
              : "Saldo de ventas y reservas activas"
          }
          icono={<Clock3 aria-hidden />}
          tono="fin-pendiente"
        />
        <IndicadorReporte
          titulo="Ganancia actual"
          valor={solesReporte(balance.ganancia)}
          nota={
            balance.sinCosto || !tieneCostos(reporte)
              ? "Provisional · costos incompletos"
              : "Ingresos netos menos costos y gastos"
          }
          icono={<CircleDollarSign aria-hidden />}
          tono={balance.ganancia < 0 ? "fin-perdida" : "fin-positivo"}
        />
      </div>
      <section className="reporte-panel">
        <h3>Ventas por modalidad</h3>
        <div
          className="reporte-modalidades"
          role="region"
          aria-label="Desglose por modalidad"
          tabIndex={0}
        >
          <table aria-label="Ventas por modalidad">
            <thead>
              <tr>
                {[
                  "Modalidad",
                  "Números",
                  "Paquetes",
                  "Vendido",
                  "Cobrado",
                  "Pendiente",
                ].map((t) => (
                  <th key={t} scope="col">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map(({ modo, fila }) => (
                <tr key={modo}>
                  <th scope="row">
                    <i className={tonos[modo]} aria-hidden />
                    {nombres[modo]}
                  </th>
                  <td className="reporte-cantidad">
                    {fila?.cantidad ?? 0}
                    <span>{fila?.cantidad === 1 ? " número" : " números"}</span>
                  </td>
                  <td
                    className="reporte-paquetes"
                    data-aplica={modo === "oferta"}
                  >
                    {modo === "oferta" ? (fila?.paquetes ?? 0) : "—"}
                    <span> paq.</span>
                  </td>
                  <td data-medida="Vendido">
                    {importe(fila ? fila.importe : 0)}
                  </td>
                  <td data-medida="Cobrado">
                    {importe(fila ? fila.cobrado : 0)}
                  </td>
                  <td data-medida="Pendiente">
                    {importe(fila ? fila.saldo : 0)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="reporte-cantidad">
                  {corte.ventas.cantidad}
                  <span> números</span>
                </td>
                <td className="reporte-paquetes">
                  {corte.ventas.paquetes}
                  <span> paq.</span>
                </td>
                <td data-medida="Vendido">{importe(corte.ventas.importe)}</td>
                <td data-medida="Cobrado">{importe(corte.cobrosVentas)}</td>
                <td data-medida="Pendiente">{importe(corte.saldoVentas)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {corte.mixtas > 0 && (
          <small className="reporte-nota-modalidades">
            El cobro y el saldo de ventas mixtas figuran en el total. Los
            guiones indican que su reparto por modalidad es desconocido.
          </small>
        )}
        <dl className="reporte-saldos">
          <div>
            <dt>Pendiente de cobro de ventas</dt>
            <dd>{importe(corte.saldoVentas)}</dd>
          </div>
          <div>
            <dt>Pendiente de cobro de reservas</dt>
            <dd className="fin-pendiente">{solesReporte(saldoReservas)}</dd>
          </div>
        </dl>
      </section>
      <AvanceImportes
        titulo="Avance de cobranza"
        realizado={balance.comprometido - balance.saldo}
        pendiente={balance.saldo}
        etiqueta="Cobrado"
        etiquetaTotal="Total comprometido"
        vacio="Sin importes vigentes de cobro conocidos."
      />
      <section className="reporte-panel">
        <div className="reporte-seccion-cabecera">
          <h3>Estado de los números</h3>
          <small>{inventario.reduce((n, s) => n + s.valor, 0)} números</small>
        </div>
        <DistribucionReporte segmentos={inventario} />
      </section>
    </div>
  );
}
