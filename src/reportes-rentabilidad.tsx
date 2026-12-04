import { useState } from "react";
import {
  Banknote,
  ChartNoAxesCombined,
  CircleDollarSign,
  Coins,
} from "lucide-react";
import { proyectarIngresos, type Comercial } from "./comercial";
import { Campo } from "./controles";
import {
  BarrasReporte,
  IndicadorReporte,
  ListaImportes,
  solesReporte,
  TablaReporte,
} from "./controles-reportes";
import { centimos, type ReporteFinanciero } from "./finanzas";
import {
  indicadores,
  moneda,
  porcentaje,
  resumenPorRifa,
  textoCelda,
} from "./tablas-reportes";

type RifaComercial = Comercial["rifas"][number];
export function tieneCostos(report: ReporteFinanciero) {
  return (
    report.total.gastos > 0 ||
    report.premios.some((p) => p.importe === 0 || p.inversion > 0)
  );
}
const escenariosCobranza = {
  Conservador: [25, 50],
  Intermedio: [50, 75],
  Optimista: [100, 100],
  Personalizado: [50, 75],
} as const;

export function ProyeccionVentas({
  rifa,
  historico,
}: {
  rifa: RifaComercial;
  historico: boolean;
}) {
  const { fuente, estado, disponibles, balance } = rifa;
  const [escenario, elegir] =
    useState<keyof typeof escenariosCobranza>("Intermedio");
  const [numerosCustom, editarNumeros] = useState(
    String(Math.floor(disponibles / 2)),
  );
  const [cobranzaCustom, editarCobranza] = useState("75");
  const [precioCustom, editarPrecio] = useState("");
  const [gasto, editarGasto] = useState("0");
  if (
    !fuente?.admite_ventas ||
    !disponibles ||
    !["activa", "en_sorteo"].includes(estado)
  )
    return null;
  const tarifa =
    estado === "en_sorteo" ? fuente.precio_en_vivo : fuente.precio_normal;
  if (tarifa === null) return null;
  const personalizada = escenario === "Personalizado";
  const [porcentajeInventario, porcentajeBase] = escenariosCobranza[escenario];
  const numeros = personalizada
    ? Number(numerosCustom)
    : Math.floor((disponibles * porcentajeInventario) / 100);
  const cobranza = personalizada ? Number(cobranzaCustom) : porcentajeBase;
  const precio =
    personalizada && precioCustom !== "" ? Number(precioCustom) : tarifa;
  const importeFuturo = numeros * centimos(precio);
  const valido =
    Number.isSafeInteger(numeros) &&
    numeros >= 0 &&
    numeros <= disponibles &&
    Number.isFinite(precio) &&
    precio >= 0 &&
    Number.isFinite(Number(gasto)) &&
    Number(gasto) >= 0;
  const resultado = valido
    ? proyectarIngresos(
        balance,
        importeFuturo,
        cobranza,
        centimos(Number(gasto)),
      )
    : null;
  function restablecer() {
    elegir("Intermedio");
    editarNumeros(String(Math.floor(disponibles / 2)));
    editarCobranza("75");
    editarPrecio("");
    editarGasto("0");
  }
  return (
    <section className="reporte-panel">
      <h2>Proyección comercial</h2>
      <p>
        Supuestos de venta y cobranza sobre {disponibles} números disponibles y
        la deuda vigente.
      </p>
      {historico && (
        <p>
          El escenario utiliza el inventario, las tarifas y la cobranza de la
          consulta actual.
        </p>
      )}
      <div className="reporte-filtros">
        <Campo titulo="Supuesto de ventas">
          <select
            value={escenario}
            onChange={(e) => elegir(e.target.value as typeof escenario)}
          >
            {Object.keys(escenariosCobranza).map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </Campo>
        <Campo titulo="Gastos futuros estimados (S/)">
          <input
            type="number"
            min="0"
            step="0.01"
            value={gasto}
            onChange={(e) => editarGasto(e.target.value)}
          />
        </Campo>
        {personalizada && (
          <>
            <Campo titulo="Números por vender">
              <input
                type="number"
                min="0"
                max={disponibles}
                step="1"
                value={numerosCustom}
                onChange={(e) => editarNumeros(e.target.value)}
              />
            </Campo>
            <Campo titulo="Cobranza esperada (%)">
              <input
                type="number"
                min="0"
                max="100"
                value={cobranzaCustom}
                onChange={(e) => editarCobranza(e.target.value)}
              />
            </Campo>
            <Campo titulo="Precio promedio simulado (S/)">
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={tarifa.toFixed(2)}
                value={precioCustom}
                onChange={(e) => editarPrecio(e.target.value)}
              />
            </Campo>
          </>
        )}
        <button type="button" onClick={restablecer}>
          Restablecer proyección
        </button>
      </div>
      {resultado ? (
        <ListaImportes
          filas={[
            ["Ingresos netos actuales", moneda(balance.neto)],
            ["Saldo pendiente válido", moneda(balance.saldo)],
            ["Porcentaje esperado de cobranza", porcentaje(cobranza / 100)],
            ["Cobranza futura estimada", moneda(resultado.cobranza)],
            ["Números por vender", numeros],
            ["Precio promedio supuesto", moneda(centimos(precio))],
            ["Ingresos por futuras ventas", moneda(importeFuturo)],
            ["Gastos futuros estimados", moneda(centimos(Number(gasto)))],
            ["Devoluciones pendientes", moneda(balance.pendienteDevolucion)],
            ["Resultado proyectado", moneda(resultado.ganancia)],
            ["Margen proyectado", porcentaje(resultado.margen)],
          ]}
        />
      ) : (
        <p role="alert">
          Usa entre 0 y {disponibles} números enteros, una cobranza entre 0 y
          100 % e importes válidos.
        </p>
      )}
    </section>
  );
}

export function BalanceRentabilidad({
  reporte,
  comercial,
  rifa,
}: {
  reporte: ReporteFinanciero;
  comercial: Comercial;
  rifa: string;
}) {
  const b = reporte.total;
  const [conCobranza, incluirCobranza] = useState(false);
  const [comparacion, comparar] = useState<
    "neto" | "inversion" | "ganancia" | "margen"
  >("neto");
  const hayCostos = tieneCostos(reporte);
  const ajustado = b.neto - b.pendienteDevolucion;
  const faltante = Math.max(0, b.inversion - ajustado);
  const estado =
    b.inversion === 0
      ? "Sin inversión registrada"
      : faltante
        ? "Inversión pendiente de recuperar"
        : "Inversión recuperada";
  return (
    <>
      <section className="reporte-panel">
        <h2>Rentabilidad al corte</h2>
        <div className="reporte-indicadores reporte-indicadores-cuatro">
          <IndicadorReporte
            titulo="Ingresos netos cobrados"
            valor={solesReporte(b.neto)}
            icono={<Banknote aria-hidden />}
            tono={b.neto < 0 ? "fin-perdida" : "fin-positivo"}
          />
          <IndicadorReporte
            titulo="Inversión registrada"
            valor={solesReporte(b.inversion)}
            icono={<Coins aria-hidden />}
            tono="fin-info"
          />
          <IndicadorReporte
            titulo="Ganancia actual"
            valor={solesReporte(b.ganancia)}
            icono={<CircleDollarSign aria-hidden />}
            tono={b.ganancia < 0 ? "fin-perdida" : "fin-positivo"}
            nota={
              !hayCostos || b.sinCosto > 0
                ? "Importe provisional"
                : b.ganancia > 0
                  ? "Ganancia"
                  : b.ganancia < 0
                    ? "Pérdida"
                    : "Equilibrio"
            }
          />
          <IndicadorReporte
            titulo="Ganancia al completar la cobranza"
            valor={solesReporte(b.proyectada)}
            icono={<ChartNoAxesCombined aria-hidden />}
            tono={b.proyectada < 0 ? "fin-perdida" : "fin-proyeccion"}
          />
        </div>
        {!hayCostos && (
          <p role="status">
            No existen costos registrados para calcular una rentabilidad
            representativa.
          </p>
        )}
        {reporte.resumen.length > 0 && (
          <div className="reporte-graficos">
            <section>
              <h3>Ingresos e inversión</h3>
              <BarrasReporte
                moneda
                datos={[
                  { nombre: "Ingresos netos", valor: b.neto },
                  { nombre: "Inversión", valor: b.inversion, tono: "fin-info" },
                ]}
              />
            </section>
            <section>
              <h3>Distribución de la inversión</h3>
              <BarrasReporte
                moneda
                datos={[
                  {
                    nombre: "Premios",
                    valor: b.premios,
                    tono: "fin-proyeccion",
                  },
                  {
                    nombre: "Gastos adicionales",
                    valor: b.gastos,
                    tono: "fin-info",
                  },
                ]}
              />
            </section>
          </div>
        )}
        <p>Margen actual · {textoCelda(porcentaje(b.margen))}</p>
        <details className="reporte-acordeon">
          <summary>Balance financiero al corte</summary>
          <ListaImportes filas={indicadores(b)} />
        </details>
      </section>
      {!rifa && (
        <section className="reporte-panel">
          <h2>Comparación de rentabilidad por rifa</h2>
          <details className="reporte-acordeon">
            <summary>Comparación gráfica</summary>
            <Campo titulo="Indicador por rifa">
              <select
                value={comparacion}
                onChange={(e) => comparar(e.target.value as typeof comparacion)}
              >
                <option value="neto">Ingresos netos</option>
                <option value="inversion">Inversión</option>
                <option value="ganancia">Ganancia o pérdida</option>
                <option value="margen">Margen</option>
              </select>
            </Campo>
            <div className="reporte-evolucion">
              <BarrasReporte
                moneda={comparacion !== "margen"}
                formato={
                  comparacion === "margen"
                    ? (n) => textoCelda(porcentaje(n))
                    : undefined
                }
                datos={reporte.resumen.flatMap((r) => {
                  const valor = r.balance[comparacion];
                  return valor === null
                    ? []
                    : [{ clave: r.id_rifa, nombre: r.nombre, valor }];
                })}
              />
            </div>
          </details>
          <TablaReporte
            etiqueta="Rentabilidad por rifa"
            tabla={(() => {
              const tabla = resumenPorRifa(reporte);
              return {
                columnas: [...tabla.columnas, "Margen"],
                filas: tabla.filas.map((f, i) => [
                  ...f,
                  porcentaje(reporte.resumen[i].balance.margen),
                ]),
              };
            })()}
          />
        </section>
      )}
      <details className="reporte-panel">
        <summary>Punto de equilibrio · {estado}</summary>
        <Campo titulo="Incluir cobranza pendiente para estimar el equilibrio">
          <input
            type="checkbox"
            checked={conCobranza}
            onChange={(e) => incluirCobranza(e.target.checked)}
          />
        </Campo>
        {faltante > 0 && b.saldo >= faltante && (
          <p>La cobranza pendiente podría cubrir la inversión.</p>
        )}
        <TablaReporte
          etiqueta="Punto de equilibrio por rifa"
          tabla={{
            columnas: [
              "Rifa",
              "Inversión",
              "Ingresos netos",
              "Importe recuperado",
              "Faltante",
              "% recuperado",
              "Saldo válido",
              "Precio unitario de referencia",
              "Números necesarios",
              "Disponibles",
              "Equilibrio",
            ],
            filas: reporte.resumen.map((r) => {
              const c = r.balance;
              const modelo = comercial.rifas.find(
                (f) => f.id_rifa === r.id_rifa,
              );
              const habilitada =
                modelo?.fuente?.admite_ventas &&
                ["activa", "en_sorteo"].includes(modelo.estado);
              const tarifa = habilitada
                ? modelo.estado === "en_sorteo"
                  ? modelo.fuente?.precio_en_vivo
                  : modelo.fuente?.precio_normal
                : null;
              const precio = tarifa == null ? null : centimos(tarifa);
              const recuperado = Math.max(
                0,
                c.neto - c.pendienteDevolucion + (conCobranza ? c.saldo : 0),
              );
              const diferencia = Math.max(
                0,
                c.inversion -
                  (c.neto -
                    c.pendienteDevolucion +
                    (conCobranza ? c.saldo : 0)),
              );
              const necesarios =
                c.inversion === 0
                  ? null
                  : diferencia === 0
                    ? 0
                    : precio && precio > 0
                      ? Math.ceil(diferencia / precio)
                      : null;
              const disponibles = habilitada ? modelo.disponibles : null;
              const situacion =
                c.inversion === 0
                  ? "Sin inversión registrada"
                  : diferencia === 0
                    ? "Recuperada"
                    : !habilitada
                      ? "Ventas cerradas"
                      : !precio
                        ? "Sin precio positivo"
                        : (necesarios ?? 0) > (disponibles ?? 0)
                          ? "Inventario insuficiente"
                          : "Alcanzable";
              return [
                r.nombre,
                moneda(c.inversion),
                moneda(c.neto),
                moneda(Math.min(c.inversion, recuperado)),
                moneda(diferencia),
                porcentaje(
                  c.inversion > 0
                    ? Math.min(1, recuperado / c.inversion)
                    : null,
                ),
                moneda(c.saldo),
                moneda(precio),
                necesarios,
                disponibles,
                situacion,
              ];
            }),
          }}
        />
      </details>
    </>
  );
}
