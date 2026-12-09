import { useState } from "react";
import {
  AvanceImportes,
  DetalleReporte,
  IndicadorReporte,
  ListaImportes,
  solesReporte,
  TablaReporte,
} from "./controles-reportes";
import { bajas, vistaSinIdentificadores, type Celda } from "./tablas-reportes";
import type { ReporteFinanciero } from "./finanzas";

export function BajasReporte({
  reporte,
  nombreRifa,
  responsable,
}: {
  reporte: ReporteFinanciero;
  nombreRifa?: string;
  responsable: (id: string) => string;
}) {
  const [detalle, abrir] = useState<[string, Celda][]>();
  const ids = new Set([
    ...reporte.bajas.map((o) => o.id),
    ...reporte.anulacionesParciales.map((a) => a.id_venta),
  ]);
  const devueltoPeriodo = reporte.movimientos.reduce(
    (n, m) => (ids.has(m.operacion) && m.importe < 0 ? n - m.importe : n),
    0,
  );
  let devuelto = 0,
    pendiente = 0;
  for (const id of ids) {
    const cuenta = reporte.cuentas.get(id);
    devuelto += cuenta?.devuelto ?? 0;
    pendiente += cuenta?.pendiente ?? 0;
  }
  const completa = vistaSinIdentificadores(bajas(reporte), responsable);
  const principales = [
    "Rifa",
    "Participante",
    "Estado",
    "Fecha de baja",
    "Devuelto",
    "Por devolver",
    "Motivo",
  ];
  const indices = completa.columnas.flatMap((c, i) =>
    principales.includes(c) && !(nombreRifa && c === "Rifa") ? [i] : [],
  );
  const tabla = {
    columnas: indices.map((i) => completa.columnas[i]),
    filas: completa.filas.map((f) => indices.map((i) => f[i])),
  };
  return (
    <details className="reporte-acordeon">
      <summary>
        Cancelaciones y anulaciones del período · {tabla.filas.length}{" "}
        {tabla.filas.length === 1 ? "registro" : "registros"}
      </summary>
      {nombreRifa && <h3>{nombreRifa}</h3>}
      <div className="reporte-indicadores">
        <IndicadorReporte
          titulo="Dinero devuelto"
          valor={solesReporte(devueltoPeriodo)}
          nota="Desembolsos del período para estas operaciones"
          tono="fin-perdida"
        />
        <IndicadorReporte
          titulo="Dinero pendiente de devolver"
          valor={solesReporte(pendiente)}
          nota="Saldo acordado hasta la fecha final"
          tono="fin-pendiente"
        />
      </div>
      <AvanceImportes
        titulo="Avance de devoluciones"
        realizado={devuelto}
        pendiente={pendiente}
        etiqueta="Devuelto acumulado"
        etiquetaTotal="Total acordado"
        vacio="Sin devoluciones acordadas para estas operaciones."
      />
      <TablaReporte
        estable
        etiqueta="Cancelaciones y anulaciones"
        tabla={tabla}
        acciones={completa.filas.map((f, i) => (
          <button
            key={i}
            type="button"
            onClick={() => abrir(completa.columnas.map((c, j) => [c, f[j]]))}
          >
            Ver detalle
          </button>
        ))}
      />
      {detalle && (
        <DetalleReporte
          titulo="Detalle de la baja"
          cerrar={() => abrir(undefined)}
        >
          <ListaImportes filas={detalle} />
        </DetalleReporte>
      )}
    </details>
  );
}
