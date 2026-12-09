import { Banknote, Clock3, Receipt, Undo2, Trophy, Wallet } from "lucide-react";
import type { FuenteRifa } from "./comercial";
import {
  AvanceImportes,
  DistribucionReporte,
  IndicadorReporte,
  ListaImportes,
  solesReporte,
} from "./controles-reportes";
import { FotoPremio } from "./editor-premio";
import {
  centimos,
  estadosRifa,
  tieneCostos,
  type ReporteFinanciero,
} from "./finanzas";
import type { FichaPremioReporte } from "./reportes-ganadores";
import { estadoCosto, moneda } from "./tablas-reportes";

type Gasto = ReporteFinanciero["gastos"][number];
type AccionGasto = "registro" | "edicion" | "anulacion";
const vistas = ["Mis ganancias", "Gastos e inversión"] as const;
export type VistaRentabilidad = (typeof vistas)[number];

function Ganancias({
  reporte,
  rifa,
  fuente,
  abrirCostos,
}: {
  reporte: ReporteFinanciero;
  rifa: ReporteFinanciero["resumen"][number];
  fuente?: FuenteRifa;
  abrirCostos: () => void;
}) {
  const b = rifa.balance;
  const costosIncompletos = b.sinCosto > 0 || !tieneCostos(reporte);
  const costosPosteriores =
    reporte.premios.some(
      (p) => (p.importe ?? 0) > 0 && p.fecha && p.fecha > reporte.diaCorte,
    ) ||
    reporte.gastos.some(
      (g) => g.estado === "activo" && g.fecha > reporte.diaCorte,
    );
  const finalizada = rifa.estado === "terminada";
  const pendientes = [
    ...(costosPosteriores
      ? ["Hay costos fechados después de la consulta."]
      : []),
    ...(costosIncompletos
      ? ["Completa los costos de tus premios y gastos."]
      : []),
    ...(b.saldo > 0 ? [`Quedan ${solesReporte(b.saldo)} por cobrar.`] : []),
    ...(rifa.reservados > 0
      ? [`Todavía hay ${rifa.reservados} números reservados.`]
      : []),
    ...(b.pendienteDevolucion > 0
      ? [`Quedan ${solesReporte(b.pendienteDevolucion)} por devolver.`]
      : []),
  ];
  const definitiva = finalizada && pendientes.length === 0;
  const tono =
    b.ajustada > 0
      ? "fin-positivo"
      : b.ajustada < 0
        ? "fin-perdida"
        : "reporte-neutro";
  const recuperado = Math.min(
    b.inversion,
    Math.max(0, b.inversion + b.ajustada),
  );
  const faltante = b.inversion - recuperado;
  const enVivo = rifa.estado === "en_sorteo";
  const tarifa = enVivo ? fuente?.precio_en_vivo : fuente?.precio_normal;
  const precio = tarifa == null ? 0 : centimos(tarifa);
  const ventasAbiertas =
    !reporte.historico &&
    fuente?.admite_ventas &&
    (rifa.estado === "activa" || enVivo);
  const necesarios =
    ventasAbiertas && precio > 0 ? Math.ceil(faltante / precio) : 0;
  return (
    <>
      <div className="rentabilidad-encabezado">
        <div>
          <h2>{finalizada ? "Resultado de tu rifa" : "Mis ganancias"}</h2>
          <p>
            Conoce cuánto dinero has recaudado, cuánto has gastado y cuánto
            estás ganando con tu rifa.
          </p>
        </div>
        <span className="reporte-estado">{estadosRifa[rifa.estado]}</span>
      </div>
      <details className="reporte-acordeon">
        <summary>¿Cómo funciona?</summary>
        <p>
          La recaudación ya descuenta las devoluciones realizadas. La ganancia
          estimada también descuenta la inversión registrada y lo que falta
          devolver. Los cobros pendientes se suman cuando recibes el dinero.
        </p>
        {finalizada && (
          <p>
            Al terminar el sorteo, el resultado sigue actualizándose con los
            cobros, gastos y devoluciones que registres.
          </p>
        )}
      </details>
      <section className="reporte-panel rentabilidad-resultado">
        {finalizada ? <Trophy aria-hidden /> : <Wallet aria-hidden />}
        <IndicadorReporte
          titulo={
            definitiva
              ? "Tu ganancia final"
              : finalizada
                ? "Resultado provisional"
                : "Tu ganancia actual estimada"
          }
          valor={solesReporte(b.ajustada)}
          tono={tono}
          nota={
            b.ajustada < 0
              ? "Pérdida · la inversión y las devoluciones superan lo recibido."
              : b.ajustada === 0
                ? "Sin ganancia ni pérdida con los importes registrados."
                : "Dinero que queda después de la inversión y las devoluciones."
          }
        />
        {finalizada && !definitiva && (
          <p>
            El sorteo terminó y quedan cuentas por regularizar.{" "}
            {pendientes.join(" ")}
          </p>
        )}
        {!finalizada && costosIncompletos && (
          <p>Resultado provisional · faltan costos por registrar.</p>
        )}
        {costosIncompletos && (
          <button type="button" onClick={abrirCostos}>
            Revisar costos
          </button>
        )}
      </section>
      <div className="reporte-indicadores reporte-indicadores-cuatro">
        <IndicadorReporte
          titulo="Dinero recaudado"
          valor={solesReporte(b.neto)}
          icono={<Banknote aria-hidden />}
          tono="fin-positivo"
          nota="Neto de devoluciones realizadas"
        />
        <IndicadorReporte
          titulo="Pendiente de cobrar"
          valor={solesReporte(b.saldo)}
          icono={<Clock3 aria-hidden />}
          tono="fin-pendiente"
          nota="Saldo de ventas y reservas vigentes"
        />
        <IndicadorReporte
          titulo="Total invertido"
          valor={solesReporte(b.inversion)}
          icono={<Receipt aria-hidden />}
          nota="Premios y gastos registrados"
        />
        <IndicadorReporte
          titulo="Pendiente de devolver"
          valor={solesReporte(b.pendienteDevolucion)}
          icono={<Undo2 aria-hidden />}
          tono="fin-perdida"
        />
      </div>
      {costosIncompletos || b.inversion === 0 ? (
        <section className="reporte-panel">
          <h3>Recuperación de tu inversión</h3>
          <p>
            {costosIncompletos
              ? "Registra el costo de tus premios y gastos para saber cuánto necesitas recuperar."
              : "Tu inversión registrada es S/ 0.00."}
          </p>
        </section>
      ) : (
        <div>
          <AvanceImportes
            titulo="Recuperación de tu inversión"
            realizado={recuperado}
            pendiente={faltante}
            etiqueta="Recuperado"
            etiquetaTotal="Inversión total"
            vacio=""
          />
          <p className="rentabilidad-referencia">
            {faltante === 0
              ? "¡Ya recuperaste todo lo que invertiste!"
              : `Te faltan ${solesReporte(faltante)} para recuperar tu inversión.`}
            {faltante > 0 &&
              !reporte.historico &&
              rifa.estado === "activa" &&
              fuente?.disponibles === 0 &&
              " Ya vendiste o reservaste todos los números."}
            {necesarios > 0 &&
              (necesarios > (fuente?.disponibles ?? 0)
                ? ` Quedan ${fuente?.disponibles} números disponibles y necesitarías ${necesarios} a ${solesReporte(precio)} (${enVivo ? "precio en vivo" : "precio normal vigente"}).`
                : ` Podrías recuperarla cobrando ${necesarios} ${necesarios === 1 ? "número" : "números"} más a ${solesReporte(precio)} (${enVivo ? "precio en vivo" : "precio normal vigente"}).`)}
          </p>
        </div>
      )}
      <details className="reporte-acordeon">
        <summary>¿Cómo se calcula mi ganancia?</summary>
        <ListaImportes
          filas={[
            ["Dinero recibido", moneda(b.bruto)],
            ["Devoluciones realizadas", moneda(-b.devuelto)],
            ["Recaudación neta", moneda(b.neto)],
            ["Costo de premios", moneda(-b.premios)],
            ["Gastos adicionales", moneda(-b.gastos)],
            ["Resultado con movimientos realizados", moneda(b.ganancia)],
            ["Devoluciones pendientes", moneda(-b.pendienteDevolucion)],
            [
              definitiva ? "Ganancia final" : "Ganancia estimada",
              moneda(b.ajustada),
            ],
            ...(finalizada
              ? [
                  [
                    "Números vendidos",
                    `${rifa.vendidos} de ${rifa.cantidad_numeros}`,
                  ] as [string, string],
                ]
              : []),
          ]}
        />
        {!costosIncompletos && b.bruto > 0 && b.ajustada >= 0 && (
          <DistribucionReporte
            segmentos={[
              { nombre: "Inversión", valor: b.inversion, tono: "fin-info" },
              {
                nombre: "Devoluciones realizadas y pendientes",
                valor: b.devuelto + b.pendienteDevolucion,
                tono: "fin-perdida",
              },
              {
                nombre: "Ganancia restante",
                valor: b.ajustada,
                tono: "fin-positivo",
              },
            ]}
            porcentajes
            formato={solesReporte}
          />
        )}
      </details>
    </>
  );
}

type Props = {
  reporte: ReporteFinanciero;
  vista: VistaRentabilidad;
  elegir: (vista: VistaRentabilidad) => void;
  abrirPremios: boolean;
  abrir: (abierto: boolean) => void;
  rifa: string;
  fuente?: FuenteRifa;
  fichas: Map<string, FichaPremioReporte>;
  puedeEditarPremio: (id: string) => boolean;
  editarPremio: (id: string) => void;
  editarGasto: (accion: AccionGasto, gasto?: Gasto) => void;
  historialGasto: (gasto: Gasto) => void;
};

export function Rentabilidad({
  reporte,
  rifa,
  fuente,
  fichas,
  vista,
  elegir,
  abrirPremios,
  abrir,
  puedeEditarPremio,
  editarPremio,
  editarGasto,
  historialGasto,
}: Props) {
  const seleccion = reporte.resumen.find((r) => r.id_rifa === rifa);
  function revisarCostos() {
    abrir(true);
    elegir("Gastos e inversión");
  }

  return (
    <div className="rentabilidad">
      <nav
        className="pestanas reporte-pestanas rentabilidad-pestanas"
        aria-label="Vistas de rentabilidad"
      >
        {vistas.map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={vista === v}
            onClick={() => elegir(v)}
          >
            {v}
          </button>
        ))}
      </nav>
      {!seleccion ? (
        <p className="reporte-panel">
          {rifa
            ? "La rifa seleccionada no tiene datos para estos filtros."
            : "Selecciona una rifa para consultar sus ganancias y gastos."}
        </p>
      ) : vista === "Mis ganancias" ? (
        <Ganancias
          reporte={reporte}
          rifa={seleccion}
          fuente={fuente}
          abrirCostos={revisarCostos}
        />
      ) : (
        <>
          <div className="rentabilidad-encabezado">
            <div>
              <h2>Gastos e inversión</h2>
              <p>
                Registra cuánto te costaron tus premios y los demás gastos de tu
                rifa para conocer tu ganancia real.
              </p>
            </div>
            <span className="reporte-estado">
              {estadosRifa[seleccion.estado]}
            </span>
          </div>
          <section className="reporte-panel">
            <IndicadorReporte
              titulo="Inversión total registrada"
              valor={solesReporte(seleccion.balance.inversion)}
            />
            <DistribucionReporte
              formato={solesReporte}
              porcentajes
              segmentos={[
                {
                  nombre: "Premios",
                  valor: seleccion.balance.premios,
                  tono: "fin-positivo",
                },
                {
                  nombre: "Gastos adicionales",
                  valor: seleccion.balance.gastos,
                  tono: "fin-pendiente",
                },
              ]}
            />
          </section>
          {seleccion.balance.sinCosto > 0 && (
            <p className="rentabilidad-aviso" role="status">
              Premios sin costo registrado · {seleccion.balance.sinCosto}.
              Registra el importe o confirma S/ 0 si fue gratuito o donado.{" "}
              <button type="button" onClick={() => abrir(true)}>
                Ver premios
              </button>
            </p>
          )}
          <details
            className="reporte-acordeon"
            open={abrirPremios}
            onToggle={(e) => abrir(e.currentTarget.open)}
          >
            <summary>
              Premios de la rifa · {solesReporte(seleccion.balance.premios)}
            </summary>
            {reporte.premios.length === 0 ? (
              <p>Esta rifa todavía no tiene premios registrados.</p>
            ) : (
              <ul className="rentabilidad-registros">
                {reporte.premios.map((p) => {
                  const ficha = fichas.get(p.id_premio_rifa);
                  return (
                    <li key={p.id_premio_rifa}>
                      <div className="rentabilidad-concepto">
                        {ficha?.imagen_url && (
                          <div className="reporte-premio-mini">
                            <FotoPremio
                              url={ficha.imagen_url}
                              sorpresa={ficha.es_sorpresa}
                            />
                          </div>
                        )}
                        <div>
                          <strong>{p.nombre}</strong>
                          <small>
                            {p.importe === 0
                              ? "Gratuito o donado"
                              : estadoCosto(p)}
                            {p.fecha && p.fecha > reporte.diaCorte
                              ? " · Fuera de la fecha consultada"
                              : ""}
                          </small>
                        </div>
                      </div>
                      <div className="rentabilidad-registro-acciones">
                        {p.importe !== null && (
                          <strong>{solesReporte(p.importe)}</strong>
                        )}
                        {puedeEditarPremio(p.id_premio_rifa) && (
                          <button
                            type="button"
                            onClick={() => editarPremio(p.id_premio_rifa)}
                          >
                            {p.importe === null
                              ? "Registrar costo"
                              : "Editar costo"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </details>
          <details className="reporte-acordeon">
            <summary>
              Gastos adicionales · {solesReporte(seleccion.balance.gastos)}
            </summary>
            {reporte.gastos.length === 0 ? (
              <p>Todavía no hay gastos registrados en este alcance.</p>
            ) : (
              <ul className="rentabilidad-registros">
                {reporte.gastos.map((g) => {
                  const actual = g.historial.at(-1);
                  const vigente = actual?.nuevo.estado === "activo" && {
                    ...g,
                    ...actual.nuevo,
                    revision: actual.id_revision,
                  };
                  return (
                    <li key={g.id_gasto}>
                      <div>
                        <strong>{g.concepto}</strong>
                        <small>
                          {g.categoria} ·{" "}
                          {g.fecha.split("-").reverse().join("/")}
                          {g.estado === "anulado" && " · Anulado"}
                          {g.fecha > reporte.diaCorte &&
                            " · Fuera de la fecha consultada"}
                        </small>
                      </div>
                      <div className="rentabilidad-registro-acciones">
                        <strong>{solesReporte(g.importeCentimos)}</strong>
                        <button type="button" onClick={() => historialGasto(g)}>
                          Historial
                        </button>
                        {vigente && (
                          <>
                            <button
                              type="button"
                              onClick={() => editarGasto("edicion", vigente)}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="peligro"
                              onClick={() => editarGasto("anulacion", vigente)}
                            >
                              Anular
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </details>
          <button
            type="button"
            className="principal rentabilidad-registrar"
            onClick={() => editarGasto("registro")}
          >
            Registrar gasto
          </button>
        </>
      )}
    </div>
  );
}
