import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, ChartNoAxesCombined, CircleDollarSign, Clock3, Coins, Download, Receipt, TriangleAlert } from "lucide-react";
import { Ayuda, type TemaAyuda } from "./ayuda";
import { Campo, Formulario } from "./controles";
import { BarrasReporte, DetalleReporte, destinoOperacion, fechasReporte, FiltrosConteo, IndicadorReporte, PaginasReporte, rangosReporte, solesReporte, TablaReporte, type Pagina } from "./controles-reportes";
import { DetalleDevolucion, Ventana } from "./controles-financieros";
import {
  campo,
  fecha,
  filas,
  localPeru,
  numero,
  rpc,
  soles,
  type Premio,
  type Rifa,
} from "./datos";
import { normalizar, type DestinoRifa } from "./datos-participantes";
import { filtrosParticipantesIniciales, ReporteParticipantes } from "./reportes-participantes";
import { EditorPremio } from "./editor-premio";
import {
  calcularComercial,
  descripcionOferta,
  escenarios,
  modalidadesComerciales,
  simular,
  type Asignacion,
  type Comercial,
} from "./comercial";
import {
  avisosComerciales,
  detalleOperacion,
  indicadoresComerciales,
  seccionesPeriodo,
  tablaComercialRifas,
  tablaEscenarios,
  tablaModalidades,
  tablaNumerosComerciales,
  tablaOfertas,
  tablaVentasVisible,
} from "./tablas-comerciales";
import {
  calcularReporte,
  listarNumeros,
  pagoEstado,
  estadosRifa,
  type EstadoRifa,
  type FuentesReportes,
  type ReporteFinanciero,
} from "./finanzas";
import {
  bajas,
  estadoDevolucion,
  ganadores,
  fechaHora,
  hojasReporte,
  indicadores,
  modalidadDevolucion,
  movimientosPeriodo,
  pagos,
  resumenPorRifa,
  tablaCostos,
  tablaGastos,
  moneda,
  porcentaje,
  textoCelda,
  type HojaReporte,

} from "./tablas-reportes";

const pestanas = [
  "Resumen",
  "Participantes",
  "Ventas y reservas",
  "Pagos y abonos",
  "Ganadores",
  "Rentabilidad",
] as const;
const categorias = [
  "Transporte",
  "Publicidad",
  "Impresiones",
  "Embalaje",
  "Comisiones",
  "Otros",
];
type GastoReporte = ReporteFinanciero["gastos"][number];

function ListaImportes({
  filas,
  ayudas = [],
}: {
  filas: ReturnType<typeof indicadores>;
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

function BarraImporte({
  nombre,
  valor,
  max,
}: {
  nombre: string;
  valor: number;
  max: number;
}) {
  return (
    <div className="barra-reporte">
      <span>{nombre}</span>
      <progress
        className={valor < 0 ? "fin-perdida" : undefined}
        value={Math.abs(valor)}
        max={max}
        aria-label={nombre}
      />
      <strong>{soles(valor / 100)}</strong>
    </div>
  );
}

function RendimientoComercial({
  comercial,
  conFechas,
}: {
  comercial: Comercial;
  conFechas: boolean;
}) {
  const cerrada = comercial.rifas.length === 1 && comercial.rifas[0].cerrada;
  const max = Math.max(
    1,
    ...comercial.actual.modalidades.map((m) => m.importe ?? 0),
  );
  return (
    <section className="reporte-panel reporte-comercial">
      <h2>Rendimiento comercial</h2>
      <p>
        Consulta cómo se vendieron los números de tu rifa y el impacto de los
        precios y promociones aplicados.
      </p>
      {cerrada && <h3>Resultado comercial de la rifa</h3>}
      <p>
        Estado acumulado actual.{" "}
        {conFechas && "Las altas del período se muestran debajo."}
      </p>
      <details>
        <summary>Cómo se obtiene la referencia</summary>
        <p>
          Al cierre se usa el precio registrado en la auditoría, si está
          disponible.
        </p>
        <p>
          El valor teórico de los números libres mide su valor de referencia. La
          diferencia con el importe vendido también puede incluir reservas,
          variaciones históricas de precio o datos incompletos.
        </p>
      </details>
      <ListaImportes filas={indicadoresComerciales(comercial).filter((_, i) => [5, 7, 11, 12, 16, 18].includes(i))} />
      <details>
        <summary>Referencias y cálculos comerciales</summary>
      <ListaImportes
        filas={indicadoresComerciales(comercial)}
        ayudas={[
          "Recaudación teórica a precio normal",
          "Precio promedio de venta",
        ]}
      />
      </details>
      {avisosComerciales(comercial).map((aviso) => (
        <p key={aviso}>{aviso}</p>
      ))}
      <h3>Importe acordado por modalidad</h3>
      {comercial.actual.modalidades.map(
        (m) =>
          m.importe !== null && (
            <BarraImporte
              key={m.modalidad}
              nombre={modalidadesComerciales[m.modalidad]}
              valor={m.importe}
              max={max}
            />
          ),
      )}
      <details>
        <summary>Desglose por modalidad</summary>
      <TablaReporte
        etiqueta="Desglose por modalidad"
        tabla={tablaModalidades(comercial.actual)}
      />
      </details>
      <details>
        <summary>Ofertas vendidas</summary>
        <TablaReporte
          etiqueta="Ofertas vendidas"
          tabla={tablaOfertas(comercial.actual, comercial.nombreRifa)}
        />
      </details>
      <details>
        <summary>Resultado comercial por rifa</summary>
        <TablaReporte
          etiqueta="Resultado comercial por rifa"
          tabla={tablaComercialRifas(comercial)}
        />
      </details>
      {conFechas && (
        <details>
          <summary>Rendimiento comercial del período</summary>
          <p>
            Las altas se agrupan por fecha de registro y estado al corte. Los
            cobros y devoluciones siguen las fechas de sus movimientos. El
            inventario acumulado y las proyecciones corresponden a la consulta
            actual.
          </p>
          {seccionesPeriodo(comercial).map(({ titulo, tabla }) => (
            <div key={titulo}>
              <h3>{titulo}</h3>
              <TablaReporte etiqueta={titulo} tabla={tabla} />
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

function ProyeccionComercial({
  rifa,
  historico,
}: {
  rifa: Comercial["rifas"][number];
  historico: boolean;
}) {
  const { fuente, balance, disponibles, estado } = rifa;
  const lista = escenarios(rifa);
  const [escenario, elegir] = useState("");
  const [mixta, editar] = useState<Asignacion>({
    normal: 0,
    vivo: 0,
    paquetes: [],
  });
  if (!fuente?.admite_ventas || disponibles <= 0 || !lista.length) return null;
  const seleccionado = lista.find((e) => e.nombre === escenario) ?? lista[0];
  const personalizada = escenario === "mixta";
  const asignacion = personalizada
    ? {
        ...mixta,
        paquetes: fuente.ofertas.map((_, i) => mixta.paquetes[i] ?? 0),
      }
    : seleccionado.asignacion;
  const resultado = simular(rifa, asignacion);
  return (
    <section className="reporte-panel reporte-comercial">
      <h2>Proyección comercial</h2>
      <p>
        Simula cuánto podrías recaudar y ganar si vendes los números que todavía
        están disponibles.
      </p>
      <p>
        {disponibles} números disponibles · Precio normal de referencia{" "}
        {soles(fuente.precio_normal)}
      </p>
      <p>
        Estimaciones con inventario y saldo actuales. La simulación se conserva
        en esta vista.
      </p>
      {historico && (
        <p role="status">
          El filtro consulta un período anterior. La simulación usa
          disponibilidad, tarifas y cobranza de la consulta actual.
        </p>
      )}
      {balance.sinCosto > 0 && (
        <p role="status">
          Ganancia y punto de equilibrio provisionales. Hay premios sin costo
          registrado.
        </p>
      )}
      {estado === "activa" && fuente.precio_en_vivo !== null && (
        <p>
          La tarifa en vivo es una estimación condicionada al inicio y a la
          admisión de ventas del sorteo. Una combinación con esta tarifa
          representa ventas en momentos distintos.
        </p>
      )}
      <div className="reporte-filtros">
        <Campo titulo="Escenario comercial">
          <select
            value={personalizada ? "mixta" : seleccionado.nombre}
            onChange={(e) => elegir(e.target.value)}
          >
            {lista.map((e) => (
              <option key={e.nombre}>{e.nombre}</option>
            ))}
            <option value="mixta">
              {estado === "activa"
                ? "Venta mixta personalizada"
                : "Cantidad personalizada en vivo"}
            </option>
          </select>
        </Campo>
        <button
          type="button"
          onClick={() => {
            elegir("");
            editar({ normal: 0, vivo: 0, paquetes: [] });
          }}
        >
          Restablecer simulación
        </button>
      </div>
      {personalizada && (
        <div className="reporte-filtros">
          {estado === "activa" && (
            <Campo titulo="Números a precio normal">
              <input
                type="number"
                min={0}
                max={disponibles}
                step={1}
                value={mixta.normal}
                onChange={(e) =>
                  editar({ ...mixta, normal: Number(e.target.value) })
                }
              />
            </Campo>
          )}
          {fuente.ofertas
            .filter((o) => o.cantidad <= disponibles)
            .map((o) => {
              const i = fuente.ofertas.indexOf(o);
              return (
                <Campo
                  key={o.cantidad}
                  titulo={`Paquetes de ${descripcionOferta(o, soles)}`}
                >
                  <input
                    type="number"
                    min={0}
                    max={Math.floor(disponibles / o.cantidad)}
                    step={1}
                    value={asignacion.paquetes[i]}
                    onChange={(e) =>
                      editar({
                        ...mixta,
                        paquetes: asignacion.paquetes.map((n, j) =>
                          i === j ? Number(e.target.value) : n,
                        ),
                      })
                    }
                  />
                </Campo>
              );
            })}
          {fuente.precio_en_vivo !== null && (
            <Campo titulo="Números a precio en vivo">
              <input
                type="number"
                min={0}
                max={disponibles}
                step={1}
                value={mixta.vivo}
                onChange={(e) =>
                  editar({ ...mixta, vivo: Number(e.target.value) })
                }
              />
            </Campo>
          )}
        </div>
      )}
      {!resultado ? (
        <p role="alert">
          Usa cantidades enteras y reparte como máximo {disponibles} números
          entre las modalidades disponibles.
        </p>
      ) : (
        <>
          {asignacion.paquetes.some(Boolean) && (
            <p>
              {fuente.ofertas
                .flatMap((o, i) =>
                  asignacion.paquetes[i]
                    ? [
                        `${asignacion.paquetes[i]} × (${descripcionOferta(o, soles)})`,
                      ]
                    : [],
                )
                .join(" · ")}
              {asignacion.normal > 0 &&
                ` · ${asignacion.normal} número(s) individual(es)`}
            </p>
          )}
          <ListaImportes
            ayudas={["Ganancia potencial comercial"]}
            filas={[
              ["Números asignados", resultado.numeros],
              ["Pendientes de asignar", resultado.restantes],
              ["Ventas normales simuladas", moneda(resultado.normales)],
              ["Ofertas simuladas", moneda(resultado.ofertas)],
              ["Ventas en vivo simuladas", moneda(resultado.enVivo)],
              ["Descuentos simulados", moneda(resultado.descuento)],
              ["Incremento simulado", moneda(resultado.incremento)],
              ["Ventas futuras simuladas", moneda(resultado.futuras)],
              ["Ingresos netos actuales", moneda(balance.neto)],
              ["Saldo pendiente cobrable", moneda(balance.saldo)],
              ["Inversión registrada", moneda(balance.inversion)],
              ["Devoluciones pendientes", moneda(balance.pendienteDevolucion)],
              ["Ingresos potenciales", moneda(resultado.ingresos)],
              ["Ganancia potencial comercial", moneda(resultado.ganancia)],
              ["Margen potencial", porcentaje(resultado.margen)],
            ]}
          />
        </>
      )}
      <h3>Punto de equilibrio comercial</h3>
      <ListaImportes
        filas={[
          ["Inversión registrada", moneda(balance.inversion)],
          ["Ingresos netos ajustados", moneda(seleccionado.ajustado)],
          [
            "Importe pendiente para recuperar la inversión",
            moneda(seleccionado.faltante),
          ],
        ]}
      />
      {seleccionado.faltante === 0 && (
        <p>Inversión recuperada según los costos registrados.</p>
      )}
      <TablaReporte
        etiqueta="Comparación de escenarios y punto de equilibrio"
        tabla={tablaEscenarios([rifa])}
      />
    </section>
  );
}

function Graficos({ reporte }: { reporte: ReporteFinanciero }) {
  const b = reporte.total;
  const total = reporte.resumen.reduce((n, r) => n + r.cantidad_numeros, 0);
  const vendidos = reporte.resumen.reduce((n, r) => n + r.vendidos, 0);
  const reservados = reporte.resumen.reduce((n, r) => n + r.reservados, 0);
  const disponibles = reporte.resumen.reduce((n, r) => n + r.disponibles, 0);
  const inventario = [
    { nombre: "Vendidos", valor: vendidos, tono: "fin-positivo" },
    { nombre: "Reservados", valor: reservados, tono: "fin-pendiente" },
    { nombre: "Disponibles", valor: disponibles, tono: "fin-info" },
    ...(total > vendidos + reservados + disponibles
      ? [{ nombre: "Otros estados", valor: total - vendidos - reservados - disponibles }]
      : []),
  ];
  const cobrado = Math.max(0, b.comprometido - b.saldo);
  return (
    <div className="reporte-graficos">
      <section className="reporte-panel">
        <h3>Distribución de números</h3>
        {total > 0 ? <>
          <p>{total} números al corte</p>
          <div className="reporte-distribucion" aria-hidden="true">
            {inventario.map(({ nombre, valor, tono }) => valor > 0 &&
              <span key={nombre} className={tono} style={{ flexGrow: valor }} />)}
          </div>
          <ListaImportes filas={inventario.map(({ nombre, valor }) => [
            nombre, valor + " · " + textoCelda(porcentaje(valor / total)),
          ])} />
        </> : <p>No hay inventario registrado al corte.</p>}
      </section>
      <section className="reporte-panel">
        <h3>Avance de cobranza</h3>
        {b.comprometido > 0 ? <>
          <div className="barra-reporte">
            <span>Cobrado</span>
            <progress aria-label="Avance de cobranza" value={cobrado} max={b.comprometido} />
            <strong>{textoCelda(porcentaje(cobrado / b.comprometido))}</strong>
          </div>
          <ListaImportes filas={[
            ["Comprometido", moneda(b.comprometido)],
            ["Cobrado en obligaciones vigentes", moneda(cobrado)],
            ["Pendiente", moneda(b.saldo)],
          ]} />
        </> : <p>No hay importes comprometidos al corte.</p>}
      </section>
      <section className="reporte-panel">
        <h3>Rentabilidad actual</h3>
        <BarrasReporte moneda datos={[
          { nombre: "Ingresos netos", valor: b.neto },
          { nombre: "Inversión", valor: b.inversion, tono: "fin-info" },
        ]} />
        <ListaImportes filas={[
          ["Ganancia actual", moneda(b.ganancia)],
          ["Margen", porcentaje(b.margen)],
        ]} />
        {b.sinCosto > 0 && <p>Resultado provisional por costos pendientes de registrar.</p>}
      </section>
    </div>
  );
}

function Exportar({
  reporte,
  comercial,
  conFechas,
  filtros,
  rifa,
  cerrar,
}: {
  reporte: ReporteFinanciero;
  comercial: Comercial;
  conFechas: boolean;
  filtros: string;
  rifa: string;
  cerrar: () => void;
}) {
  const [hojas, poner] = useState<readonly HojaReporte[]>(hojasReporte);
  return (
    <Ventana titulo="Exportar Excel" cerrar={cerrar}>
      <p>{filtros}</p>
      <div className="acciones">
        <button type="button" onClick={() => poner(hojasReporte)}>
          Seleccionar todas
        </button>
        <button type="button" onClick={() => poner([])}>
          Deseleccionar todas
        </button>
      </div>
      <Formulario
        accion="Descargar XLSX"
        deshabilitado={!hojas.length}
        alCompletar={cerrar}
        guardar={async () => {
          const { descargarExcel } = await import("./excel-reportes");
          descargarExcel(
            reporte,
            hojasReporte.filter((h) => hojas.includes(h)),
            filtros,
            rifa,
            comercial,
            conFechas,
          );
        }}
      >
        {hojasReporte.map((h) => (
          <label key={h} className="check-financiero">
            <input
              type="checkbox"
              checked={hojas.includes(h)}
              onChange={(e) =>
                poner(
                  e.target.checked
                    ? [...hojas, h]
                    : hojas.filter((x) => x !== h),
                )
              }
            />
            {h}
          </label>
        ))}
        {!hojas.length && <p role="status">Selecciona al menos una hoja.</p>}
      </Formulario>
    </Ventana>
  );
}

function EditorGasto({
  accion,
  gasto,
  rifas,
  rifa,
  guardar,
}: {
  accion: "registro" | "edicion" | "anulacion";
  gasto?: GastoReporte;
  rifas: Rifa[];
  rifa: string;
  guardar: () => void;
}) {
  const solicitud = useRef<string | null>(null);
  return (
    <Formulario
      accion={accion === "anulacion" ? "Confirmar anulación" : "Guardar gasto"}
      peligro={accion === "anulacion"}
      alCompletar={guardar}
      guardar={async (f) => {
        solicitud.current ??= crypto.randomUUID();
        await rpc("gestionar_gasto_rifa", {
          p_rifa: gasto?.id_rifa ?? campo(f, "rifa"),
          p_gasto: gasto?.id_gasto ?? null,
          p_accion: accion,
          p_categoria: campo(f, "categoria") || null,
          p_concepto: campo(f, "concepto") || null,
          p_importe: campo(f, "importe") ? Number(campo(f, "importe")) : null,
          p_fecha: campo(f, "fecha") || null,
          p_observaciones: campo(f, "observaciones") || null,
          p_motivo: campo(f, "motivo") || null,
          p_revision: gasto?.revision ?? null,
          p_solicitud: solicitud.current,
        });
      }}
    >
      {accion === "anulacion" ? (
        <p>
          Confirma la anulación de {gasto?.concepto} por{" "}
          {soles(gasto?.importe ?? 0)}.
        </p>
      ) : (
        <>
          <Campo titulo="Rifa">
            <select
              name="rifa"
              required
              disabled={!!gasto}
              defaultValue={gasto?.id_rifa ?? rifa}
            >
              <option value="">Selecciona una rifa</option>
              {rifas.map((r) => (
                <option key={r.id_rifa} value={r.id_rifa}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo titulo="Categoría">
            <select
              name="categoria"
              required
              defaultValue={gasto?.categoria ?? ""}
            >
              <option value="">Selecciona una categoría</option>
              {categorias.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Campo>
          <Campo titulo="Concepto">
            <input required name="concepto" defaultValue={gasto?.concepto} />
          </Campo>
          <Campo titulo="Importe (S/)">
            <input
              required
              name="importe"
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              defaultValue={gasto?.importe}
            />
          </Campo>
          <Campo titulo="Fecha del gasto">
            <input
              required
              name="fecha"
              type="date"
              defaultValue={
                gasto?.fecha ?? localPeru(new Date().toISOString()).slice(0, 10)
              }
            />
          </Campo>
          <Campo titulo="Observaciones">
            <textarea
              name="observaciones"
              defaultValue={gasto?.observaciones ?? ""}
            />
          </Campo>
        </>
      )}
      {accion !== "registro" && (
        <Campo
          titulo={
            accion === "edicion" ? "Motivo de edición" : "Motivo de anulación"
          }
        >
          <input required name="motivo" />
        </Campo>
      )}
    </Formulario>
  );
}

function PremioDesdeReporte({
  rifa,
  id,
  costo,
  recargar,
}: {
  rifa: Rifa;
  id: string;
  costo: { costo: number | null; fecha_adquisicion: string | null };
  recargar: () => void;
}) {
  const [premios, poner] = useState<Premio[]>();
  const [error, avisar] = useState("");
  useEffect(() => {
    let vivo = true;
    filas<Premio>("vw_premios_rifa", ["id_rifa", rifa.id_rifa], "orden_sorteo")
      .then((p) => {
        if (vivo) poner(p);
      })
      .catch((e: Error) => {
        if (vivo) avisar(e.message);
      });
    return () => {
      vivo = false;
    };
  }, [rifa.id_rifa]);
  const premio = premios?.find((p) => p.id_premio_rifa === id);
  if (error) return <p role="alert">{error}</p>;
  if (!premios) return <p role="status">Consultando premio…</p>;
  if (!premio)
    return <p role="alert">El premio ya no está disponible para edición.</p>;
  return (
    <EditorPremio
      r={rifa}
      premios={premios}
      p={premio}
      costo={costo}
      siguiente={1}
      recargar={recargar}
    />
  );
}

export default function Reportes({
  rifas,
  version,
  recargar,
  abrirRifa,
  abrirPerfil,
}: {
  rifas: Rifa[];
  version: number;
  recargar: () => void;
  abrirRifa: (destino: DestinoRifa) => void;
  abrirPerfil: (id: string) => void;
}) {
  const [rifa, elegirRifa] = useState("");
  const [estado, elegirEstado] = useState<EstadoRifa | "">("");
  const [desde, ponerDesde] = useState("");
  const [hasta, ponerHasta] = useState("");
  const [pestana, elegirPestana] =
    useState<(typeof pestanas)[number]>("Resumen");
  const [rango, elegirRango] = useState<string>("Todo el historial");
  const [paginas] = useState(() => new Map<string, Pagina>());
  const [consulta, ponerConsulta] = useState<{
    clave: string;
    datos?: FuentesReportes;
    error?: string;
  }>();
  const [filtrosParticipantes, cambiarFiltrosParticipantes] = useState(filtrosParticipantesIniciales);
  const [busquedaOperacion, buscarOperacion] = useState("");
  const [estadoOperacion, filtrarOperacion] = useState("");
  const [modalidad, filtrarModalidad] = useState("");
  const [porNumero, cambiarVista] = useState(false);
  const [tipoPago, filtrarMovimiento] = useState("");
  const [dialogo, mostrar] = useState<
    | { tipo: "exportar" }
    | { tipo: "rifa"; id: string }
    | {
        tipo: "gasto";
        accion: "registro" | "edicion" | "anulacion";
        gasto?: GastoReporte;
      }
    | { tipo: "historial"; gasto: GastoReporte }
    | { tipo: "premio"; id: string }
    | { tipo: "devolucion"; id: string }
    | { tipo: "comercial"; id: string }
  >();
  const clave = [rifa, estado, version].join("/");
  const fechasInvalidas = !!(desde && hasta && desde > hasta);
  useEffect(() => {
    let vigente = true;
    rpc<FuentesReportes>("fuentes_reportes", {
      p_rifa: rifa || null,
      p_estado: estado || null,
    })
      .then((datos) => {
        if (vigente) ponerConsulta({ clave, datos });
      })
      .catch((e: Error) => {
        if (vigente) ponerConsulta({ clave, error: e.message });
      });
    return () => {
      vigente = false;
    };
  }, [rifa, estado, clave]);
  const datos = consulta?.clave === clave ? consulta.datos : undefined;
  const reporte = useMemo(
    () =>
      datos && !fechasInvalidas
        ? calcularReporte(datos, { desde, hasta })
        : undefined,
    [datos, desde, hasta, fechasInvalidas],
  );
  const conFechas = Boolean(desde || hasta);
  const comercial = useMemo(() => {
    if (!datos || !reporte) return;
    const actual = conFechas
      ? calcularReporte(datos, { desde: "", hasta: "" })
      : reporte;
    return calcularComercial(reporte, actual, datos.comercial);
  }, [datos, reporte, conFechas]);
  const rifaProyeccion = comercial?.rifas.find((r) => r.id_rifa === rifa);
  const consultaOperacion = normalizar(busquedaOperacion.trim());
  const operacionesCoincidentes =
    reporte?.operaciones.filter((o) => {
      const d = comercial?.operaciones.get(o.id);
      return (
        (!consultaOperacion ||
          normalizar(reporte.nombrePersona(o.idPersona)).includes(consultaOperacion) ||
          reporte.telefono(o.idPersona).includes(consultaOperacion) ||
          o.numeros.some((n) => numero(n).includes(consultaOperacion))) &&
        (!modalidad ||
          d?.modalidad === modalidad ||
          d?.tramos.some((t) => t.modalidad === modalidad))
      );
    }) ?? [];
  const operacionesFiltradas = operacionesCoincidentes.filter((o) => !estadoOperacion || o.estado === estadoOperacion);
  const seleccionado = rifas.find((r) => r.id_rifa === rifa);
  const filtros = [
    seleccionado?.nombre ?? "Todas las rifas",
    estado ? estadosRifa[estado] : "Todos los estados",
    desde ? "Desde " + desde : "Sin fecha inicial",
    hasta ? "Hasta " + hasta : "Hasta hoy",
  ].join(" · ");
  const cerrar = () => mostrar(undefined);
  const completar = () => {
    cerrar();
    recargar();
  };

  return (
    <PaginasReporte.Provider value={{ alcance: JSON.stringify([rifa, estado, desde, hasta]), paginas }}>
    <div className="reportes">
      <div className="titulo">
        <div>
          <h1>Reportes</h1>
          <p>
            Consulta el rendimiento financiero y los resultados de tus rifas.
          </p>
        </div>
        <button
          type="button"
          className="principal"
          disabled={!reporte}
          onClick={() => mostrar({ tipo: "exportar" })}
        >
          <Download size={17} /> Exportar Excel
        </button>
      </div>
      <div className="reporte-filtros">
        <Campo titulo="Rifa">
          <select
            aria-label="Rifa"
            value={rifa}
            onChange={(e) => elegirRifa(e.target.value)}
          >
            <option value="">Todas las rifas</option>
            {rifas.map((r) => (
              <option value={r.id_rifa} key={r.id_rifa}>
                {r.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo titulo="Estado">
          <select
            aria-label="Estado"
            value={estado}
            onChange={(e) => elegirEstado(e.target.value as EstadoRifa | "")}
          >
            <option value="">Todos los estados</option>
            {Object.entries(estadosRifa).map(([valor, texto]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </select>
        </Campo>
        <Campo titulo="Período">
          <select aria-label="Período" value={rango} onChange={(e) => {
            const siguiente = e.target.value;
            elegirRango(siguiente);
            if (siguiente === "Rango personalizado") return;
            const fechas = fechasReporte(siguiente);
            ponerDesde(fechas.desde);
            ponerHasta(fechas.hasta);
          }}>
            {rangosReporte.map((opcion) => <option key={opcion}>{opcion}</option>)}
          </select>
        </Campo>
        <Campo titulo="Desde">
          <input
            type="date"
            value={desde}
            onChange={(e) => { elegirRango("Rango personalizado"); ponerDesde(e.target.value); }}
          />
        </Campo>
        <Campo titulo="Hasta">
          <input
            type="date"
            value={hasta}
            onChange={(e) => { elegirRango("Rango personalizado"); ponerHasta(e.target.value); }}
          />
        </Campo>
        <button
          type="button"
          onClick={() => {
            elegirRifa("");
            elegirEstado("");
            elegirRango("Todo el historial");
            ponerDesde("");
            ponerHasta("");
          }}
        >
          Limpiar filtros
        </button>
      </div>
      {fechasInvalidas && (
        <p role="alert">
          La fecha inicial debe ser anterior o igual a la fecha final.
        </p>
      )}
      {consulta?.clave === clave && consulta.error && (
        <p role="alert">
          {consulta.error}{" "}
          <button type="button" onClick={recargar}>
            Reintentar
          </button>
        </p>
      )}
      {consulta?.clave !== clave && <p role="status">Consultando reportes…</p>}
      {reporte && datos && comercial && (
        <>
          {reporte.advertencias.length > 0 && (
            <div className="reporte-avisos">
              {reporte.advertencias.map((aviso) => (
                <p key={aviso}>
                  <TriangleAlert size={16} aria-hidden="true" />
                  {aviso}
                </p>
              ))}
            </div>
          )}
          <nav
            className="pestanas reporte-pestanas"
            aria-label="Secciones de reportes"
          >
            {pestanas.map((p) => (
              <button
                type="button"
                key={p}
                aria-pressed={pestana === p}
                onClick={() => elegirPestana(p)}
              >
                {p}
              </button>
            ))}
          </nav>

          {pestana === "Resumen" && (
            <>
              <div className="reporte-indicadores" aria-label="Balance acumulado al corte">
                <IndicadorReporte titulo="Total comprometido" valor={solesReporte(reporte.total.comprometido)} nota="Operaciones vigentes al corte" icono={<Receipt aria-hidden />} tono="fin-info" />
                <IndicadorReporte titulo="Ingresos netos cobrados" valor={solesReporte(reporte.total.neto)} nota="Pagos menos devoluciones realizadas" icono={<Banknote aria-hidden />} tono={reporte.total.neto < 0 ? "fin-perdida" : "fin-positivo"} />
                <IndicadorReporte titulo="Saldo pendiente de cobranza" valor={solesReporte(reporte.total.saldo)} nota="Deuda vigente al corte" icono={<Clock3 aria-hidden />} tono="fin-pendiente" />
                <IndicadorReporte titulo="Inversión registrada" valor={solesReporte(reporte.total.inversion)} nota="Costos de premios y gastos" icono={<Coins aria-hidden />} tono="fin-info" />
                <IndicadorReporte titulo="Ganancia actual" valor={solesReporte(reporte.total.ganancia)} nota={reporte.total.sinCosto ? "Provisional · costos incompletos" : "Ingresos netos menos inversión"} icono={<CircleDollarSign aria-hidden />} tono={reporte.total.ganancia < 0 ? "fin-perdida" : "fin-positivo"} />
                <IndicadorReporte titulo="Ganancia proyectada por cobranza" valor={solesReporte(reporte.total.proyectada)} nota="Tras cobrar deudas y cumplir devoluciones" icono={<ChartNoAxesCombined aria-hidden />} tono={reporte.total.proyectada < 0 ? "fin-perdida" : "fin-proyeccion"} />
              </div>
              {reporte.resumen.length > 0 && <Graficos reporte={reporte} />}
              <section className="reporte-panel">
                <h2>Movimientos del período</h2>
                <p>
                  Las tarjetas muestran el balance acumulado hasta la fecha
                  final. Esta sección muestra los movimientos del rango elegido.
                </p>
                <ListaImportes filas={movimientosPeriodo(reporte.periodo)} />
                <h3>Resumen acumulado por rifa</h3>
                <TablaReporte
                  tabla={resumenPorRifa(reporte)}
                  etiqueta="Resumen acumulado por rifa"
                  acciones={reporte.resumen.map((r) => <button key={r.id_rifa} type="button" onClick={() => mostrar({ tipo: "rifa", id: r.id_rifa })}>Ver detalle</button>)}
                />
              </section>
              <details className="reporte-panel">
                <summary>Estadísticas complementarias</summary>
                <dl className="reporte-estadisticas">
                  {[
                    ["Rifas", reporte.resumen.length],
                    ["Personas únicas", reporte.personas],
                    ["Participaciones acumuladas", reporte.participaciones.length],
                    [
                      "Números",
                      reporte.resumen.reduce(
                        (n, r) => n + r.cantidad_numeros,
                        0,
                      ),
                    ],
                    [
                      "Vendidos",
                      reporte.resumen.reduce((n, r) => n + r.vendidos, 0),
                    ],
                    [
                      "Reservados",
                      reporte.resumen.reduce((n, r) => n + r.reservados, 0),
                    ],
                    [
                      "Disponibles",
                      reporte.resumen.reduce((n, r) => n + r.disponibles, 0),
                    ],
                    [
                      "Cancelaciones del período",
                      reporte.resumen.reduce((n, r) => n + r.canceladas, 0),
                    ],
                    [
                      "Anulaciones del período",
                      reporte.resumen.reduce((n, r) => n + r.anuladas, 0),
                    ],
                    [
                      "Premios",
                      reporte.resumen.reduce((n, r) => n + r.totalPremios, 0),
                    ],
                    [
                      "Sorteados",
                      reporte.resumen.reduce((n, r) => n + r.sorteados, 0),
                    ],
                    [
                      "Pendientes",
                      reporte.resumen.reduce(
                        (n, r) => n + r.totalPremios - r.sorteados,
                        0,
                      ),
                    ],
                  ].map(([nombre, cifra]) => (
                    <div key={nombre}>
                      <dt>{nombre}</dt>
                      <dd>{cifra}</dd>
                    </div>
                  ))}
                </dl>
              </details>

              <RendimientoComercial
                comercial={comercial}
                conFechas={conFechas}
              />
            </>
          )}
          {pestana === "Participantes" && (
            <ReporteParticipantes reporte={reporte} comercial={comercial} rifa={rifa}
              filtros={filtrosParticipantes} cambiar={cambiarFiltrosParticipantes}
              abrirRifa={abrirRifa} abrirPerfil={abrirPerfil} />
          )}
          {pestana === "Ventas y reservas" && (
            <section className="reporte-panel">
              <h2>Ventas y reservas</h2>
              {(() => {
                const vigentes = [...reporte.operacionesPorId.values()];
                const ventas = vigentes.filter((o) => o.estado === "Vendida");
                const reservas = vigentes.filter((o) => o.estado === "Reservada");
                const cantidad = (ops: typeof ventas) => ops.reduce((n, o) => n + o.vigentes.length, 0);
                const importe = (ops: typeof ventas) => ops.some((o) => o.original === null) ? "Importe incompleto" : solesReporte(ops.reduce((n, o) => n + o.comprometido, 0));
                return <>
                  <div className="reporte-indicadores reporte-indicadores-cuatro">
                    <IndicadorReporte titulo="Ventas vigentes" valor={ventas.length} nota={cantidad(ventas) + " números al corte"} tono="fin-positivo" />
                    <IndicadorReporte titulo="Reservas vigentes" valor={reservas.length} nota={cantidad(reservas) + " números al corte"} tono="fin-pendiente" />
                    <IndicadorReporte titulo="Importe comercial vendido" valor={importe(ventas)} nota="Importe acordado al corte" />
                    <IndicadorReporte titulo="Importe comprometido en reservas" valor={importe(reservas)} nota="Importe acordado al corte" />
                  </div>
                  <div className="reporte-graficos">
                    <div><h3>Ventas y reservas vigentes</h3><BarrasReporte datos={[
                      { nombre: "Ventas", valor: ventas.length, tono: "fin-positivo" },
                      { nombre: "Reservas", valor: reservas.length, tono: "fin-pendiente" },
                    ]} /></div>
                    <div><h3>Importe vendido por modalidad del período</h3><BarrasReporte moneda datos={comercial.periodo.modalidades.flatMap((m) => m.importe === null ? [] : [{ nombre: modalidadesComerciales[m.modalidad], valor: m.importe }])} />
                      {comercial.periodo.mixtas > 0 && <p>{comercial.periodo.mixtas} operaciones mixtas, distribuidas en sus modalidades.</p>}
                    </div>
                  </div>
                </>;
              })()}
              <FiltrosConteo etiqueta="Estado de la operación" activo={estadoOperacion} cambiar={filtrarOperacion} opciones={[
                { valor: "", titulo: "Todas", cantidad: operacionesCoincidentes.length },
                ...[["Vendida", "Ventas"], ["Reservada", "Reservas"], ["Cancelada", "Canceladas"], ["Anulada", "Anuladas"], ["Convertida", "Convertidas"], ["Vencida", "Vencidas"]].map(([valor, titulo]) => ({
                  valor, titulo, cantidad: operacionesCoincidentes.filter((o) => o.estado === valor).length,
                })),
              ]} />
              <div className="reporte-filtros">
                <Campo titulo="Buscar operación por participante, teléfono o número">
                  <input type="search" value={busquedaOperacion} onChange={(e) => buscarOperacion(e.target.value)} />
                </Campo>
                <Campo titulo="Modalidad comercial">
                  <select
                    value={modalidad}
                    onChange={(e) => filtrarModalidad(e.target.value)}
                  >
                    <option value="">Todas</option>
                    {Object.entries(modalidadesComerciales).map(
                      ([clave, nombre]) => (
                        <option key={clave} value={clave}>
                          {nombre}
                        </option>
                      ),
                    )}
                  </select>
                </Campo>
              </div>
              <nav
                className="pestanas reporte-pestanas"
                aria-label="Vista de ventas y reservas"
              >
                <button
                  type="button"
                  aria-pressed={!porNumero}
                  onClick={() => cambiarVista(false)}
                >
                  Vista por operación
                </button>
                <button
                  type="button"
                  aria-pressed={porNumero}
                  onClick={() => cambiarVista(true)}
                >
                  Detalle por número
                </button>
              </nav>
              {porNumero && (
                <p>
                  Distribución de importes por número{" "}
                  <Ayuda tema="Detalle por número" />
                </p>
              )}
              <TablaReporte
                filtro={JSON.stringify([estadoOperacion, modalidad, busquedaOperacion])}
                tabla={
                  porNumero
                    ? tablaNumerosComerciales(
                        reporte,
                        comercial,
                        operacionesFiltradas,
                        modalidad,
                        true,
                      )
                    : tablaVentasVisible(
                        reporte,
                        comercial,
                        operacionesFiltradas,
                        !rifa,
                      )
                }
                etiqueta={
                  porNumero
                    ? "Detalle individual por número"
                    : "Historial de ventas y reservas"
                }
                acciones={
                  porNumero
                    ? undefined
                    : operacionesFiltradas.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() =>
                            mostrar({ tipo: "comercial", id: o.id })
                          }
                        >
                          Ver cotización
                        </button>
                      ))
                }
              />
              {(() => {
                const anulaciones = reporte.bajas.filter((o) => o.estado === "Anulada").length + reporte.anulacionesParciales.length;
                const cancelaciones = reporte.bajas.filter((o) => o.estado === "Cancelada").length;
                const ids = new Set([...reporte.bajas.map((o) => o.id), ...reporte.anulacionesParciales.map((a) => a.id_venta)]);
                const devuelto = reporte.movimientos.reduce((n, m) => n + (ids.has(m.operacion) && m.importe < 0 ? -m.importe : 0), 0);
                const pendiente = [...ids].reduce((n, id) => n + (reporte.cuentas.get(id)?.pendiente ?? 0), 0);
                return <details className="reporte-acordeon">
                  <summary>Cancelaciones y anulaciones del período · {cancelaciones} canceladas · {anulaciones} anulaciones</summary>
                  <ListaImportes filas={[["Devuelto en el período para estas operaciones", moneda(devuelto)], ["Pendiente de devolver al corte para estas operaciones", moneda(pendiente)]]} />
                  <TablaReporte tabla={bajas(reporte)} etiqueta="Cancelaciones y anulaciones" />
                </details>;
              })()}
            </section>
          )}
          {pestana === "Pagos y abonos" && (
            <section className="reporte-panel">
              <h2>Pagos y abonos</h2>
              <Campo titulo="Tipo de movimiento">
                <select
                  value={tipoPago}
                  onChange={(e) => filtrarMovimiento(e.target.value)}
                >
                  <option value="">Todos</option>
                  {["Pago", "Abono", "Devolución realizada"].map((e) => (
                    <option key={e}>{e}</option>
                  ))}
                </select>
              </Campo>
              <TablaReporte
                filtro={tipoPago}
                tabla={pagos(
                  reporte,
                  reporte.movimientos.filter(
                    (m) => !tipoPago || m.tipo === tipoPago,
                  ),
                )}
                etiqueta="Movimientos de dinero"
              />
              <h3>Devoluciones pendientes al corte</h3>
              <p>
                {soles(reporte.total.pendienteDevolucion / 100)} comprometidos
                por devolver.
              </p>
              {(() => {
                const pendientes = [...reporte.cuentas.values()].filter(
                  (c) => c.pendiente,
                );
                return (
                  <TablaReporte
                    etiqueta="Devoluciones pendientes"
                    tabla={{
                      columnas: [
                        "Rifa",
                        "Participante",
                        "Modalidad",
                        "Estado",
                        "Pendiente",
                      ],
                      filas: pendientes.map((c) => {
                        const op = reporte.operacionesPorId.get(c.id)!;
                        return [
                          reporte.nombreRifa(op.idRifa),
                          reporte.nombrePersona(op.idPersona),
                          modalidadDevolucion(c),
                          estadoDevolucion(c),
                          { tipo: "moneda", valor: c.pendiente / 100 },
                        ];
                      }),
                    }}
                    acciones={pendientes.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          mostrar({ tipo: "devolucion", id: c.id })
                        }
                      >
                        Gestionar
                      </button>
                    ))}
                  />
                );
              })()}
            </section>
          )}
          {pestana === "Ganadores" && (
            <section className="reporte-panel">
              <h2>Ganadores y extracciones</h2>
              <TablaReporte
                tabla={ganadores(reporte)}
                etiqueta="Resultados de los sorteos"
              />
            </section>
          )}
          {pestana === "Rentabilidad" && (
            <>
              <section className="reporte-panel">
                <h2>Balance financiero al corte</h2>
                <ListaImportes filas={indicadores(reporte.total)} />
              </section>
              {rifaProyeccion && (
                <ProyeccionComercial
                  key={rifa + "/" + version}
                  rifa={rifaProyeccion}
                  historico={reporte.historico}
                />
              )}
              {!rifa &&
                comercial.rifas.some(
                  (r) => r.fuente?.admite_ventas && r.disponibles > 0,
                ) && (
                  <section className="reporte-panel">
                    <h2>Proyección comercial</h2>
                    <p>
                      Selecciona una rifa para simular futuras ventas con su
                      inventario y tarifas.
                    </p>
                  </section>
                )}
              <section className="reporte-panel">
                <h2>Costos de premios</h2>
                <TablaReporte
                  tabla={tablaCostos(reporte)}
                  etiqueta="Costos de premios"
                  acciones={reporte.premios.map((p) =>
                    datos.premios.some(
                      (v) => v.id_premio_rifa === p.id_premio_rifa,
                    ) ? (
                      <button
                        key={p.id_premio_rifa}
                        type="button"
                        onClick={() =>
                          mostrar({ tipo: "premio", id: p.id_premio_rifa })
                        }
                      >
                        Editar premio
                      </button>
                    ) : null,
                  )}
                />
              </section>
              <section className="reporte-panel">
                <div className="titulo">
                  <h2>Gastos adicionales al corte</h2>
                  <button
                    type="button"
                    className="principal"
                    disabled={!rifas.length}
                    onClick={() =>
                      mostrar({ tipo: "gasto", accion: "registro" })
                    }
                  >
                    Registrar gasto
                  </button>
                </div>
                <TablaReporte
                  tabla={tablaGastos(reporte)}
                  etiqueta="Gastos adicionales"
                  acciones={reporte.gastos.map((g) => {
                    const actual = g.historial.at(-1);
                    return (
                      <div key={g.id_gasto} className="acciones">
                        <button
                          type="button"
                          onClick={() =>
                            mostrar({ tipo: "historial", gasto: g })
                          }
                        >
                          Historial
                        </button>
                        {actual?.nuevo.estado === "activo" && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                mostrar({
                                  tipo: "gasto",
                                  accion: "edicion",
                                  gasto: {
                                    ...g,
                                    ...actual.nuevo,
                                    revision: actual.id_revision,
                                  },
                                })
                              }
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="peligro"
                              onClick={() =>
                                mostrar({
                                  tipo: "gasto",
                                  accion: "anulacion",
                                  gasto: {
                                    ...g,
                                    ...actual.nuevo,
                                    revision: actual.id_revision,
                                  },
                                })
                              }
                            >
                              Anular
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                />
              </section>
            </>
          )}
          {dialogo?.tipo === "rifa" && (() => {
            const detalle = reporte.resumen.find((r) => r.id_rifa === dialogo.id);
            return detalle && <DetalleReporte titulo={detalle.nombre} cerrar={cerrar}>
              <p>{estadosRifa[detalle.estado]} · {fecha(detalle.fecha_sorteo)}</p>
              <ListaImportes filas={indicadores(detalle.balance)} />
              <button type="button" onClick={() => { cerrar(); abrirRifa({ id: detalle.id_rifa }); }}>Abrir rifa</button>
            </DetalleReporte>;
          })()}
          {dialogo?.tipo === "exportar" && (
            <Exportar
              reporte={reporte}
              comercial={comercial}
              conFechas={conFechas}
              filtros={filtros}
              rifa={seleccionado?.nombre ?? "General"}
              cerrar={cerrar}
            />
          )}
          {dialogo?.tipo === "comercial" &&
            (() => {
              const d = comercial.operaciones.get(dialogo.id);
              if (!d) return null;
              const op = d.op;
              const boleto = !reporte.historico && datos.boletos.find((b) =>
                (op.tipo === "Reserva" ? b.id_reserva === op.id : b.id_venta === op.id) &&
                b.estado === "emitido" && op.vigentes.includes(b.numero),
              );
              return (
                <DetalleReporte titulo="Cotización de la operación" cerrar={cerrar}>
                  <p>
                    {reporte.nombrePersona(d.op.idPersona)} ·{" "}
                    {reporte.nombreRifa(d.op.idRifa)}
                  </p>
                  <ListaImportes filas={[
                    ["Fecha", fechaHora(op.fecha)],
                    ["Estado de la operación", op.estado],
                    ["Estado de pago", pagoEstado(op.pagado, op.saldo)],
                    ["Números asociados", listarNumeros(op.numeros)],
                    ["Importe original", moneda(op.original)],
                    ["Pagado neto", moneda(op.pagado)],
                    ["Saldo vigente", moneda(op.saldo)],
                    ["Boleto", op.boleto],
                    ...detalleOperacion(d),
                  ]} />
                  <div className="acciones">
                    <button type="button" onClick={() => { cerrar(); abrirRifa(destinoOperacion(op)); }}>Abrir operación original</button>
                    {boleto && <button type="button" onClick={() => { cerrar(); abrirRifa({ id: op.idRifa, pestana: "Boletos", compartir: { persona: op.idPersona, numero: boleto.numero } }); }}>Consultar boleto</button>}
                  </div>
                  {d.numeros.length < d.op.numeros.length && (
                    <details>
                      <summary>
                        Cotización original antes de los ajustes
                      </summary>
                      <ListaImportes
                        filas={detalleOperacion(comercial.original(d.op))}
                      />
                    </details>
                  )}
                </DetalleReporte>
              );
            })()}
          {dialogo?.tipo === "gasto" && (
            <Ventana
              titulo={
                dialogo.accion === "registro"
                  ? "Registrar gasto"
                  : dialogo.accion === "edicion"
                    ? "Editar gasto"
                    : "Anular gasto"
              }
              cerrar={cerrar}
            >
              <EditorGasto
                accion={dialogo.accion}
                gasto={dialogo.gasto}
                rifa={rifa}
                rifas={rifas}
                guardar={completar}
              />
            </Ventana>
          )}
          {dialogo?.tipo === "historial" && (
            <Ventana titulo="Historial del gasto" cerrar={cerrar}>
              <ol className="reporte-historial">
                {dialogo.gasto.historial.map((h) => (
                  <li key={h.id_revision}>
                    <strong>
                      {h.accion === "registro"
                        ? "Registro"
                        : h.accion === "edicion"
                          ? "Edición"
                          : "Anulación"}
                    </strong>
                    <p>
                      {fecha(h.fecha_registro)} · {datos.administradora}
                    </p>
                    {h.motivo && <p>Motivo {h.motivo}</p>}
                    {h.anterior && (
                      <p>
                        Antes · {h.anterior.concepto} · {h.anterior.categoria} ·{" "}
                        {soles(h.anterior.importe)} · {h.anterior.fecha} ·{" "}
                        {h.anterior.estado} · {h.anterior.observaciones}
                      </p>
                    )}
                    <p>
                      {h.anterior ? "Después · " : ""}
                      {h.nuevo.concepto} · {h.nuevo.categoria} ·{" "}
                      {soles(h.nuevo.importe)} · {h.nuevo.fecha} ·{" "}
                      {h.nuevo.estado} · {h.nuevo.observaciones}
                    </p>
                  </li>
                ))}
              </ol>
            </Ventana>
          )}
          {dialogo?.tipo === "premio" &&
            (() => {
              const premio = datos.premios.find(
                (p) => p.id_premio_rifa === dialogo.id,
              );
              const r = rifas.find((r) => r.id_rifa === premio?.id_rifa);
              const costo = [...datos.costos]
                .reverse()
                .find((c) => c.id_premio_rifa === dialogo.id);
              return (
                premio &&
                r && (
                  <Ventana titulo={`Editar ${premio.nombre}`} cerrar={cerrar}>
                    <PremioDesdeReporte
                      rifa={r}
                      id={dialogo.id}
                      costo={costo ?? { costo: null, fecha_adquisicion: null }}
                      recargar={completar}
                    />
                  </Ventana>
                )
              );
            })()}
          {dialogo?.tipo === "devolucion" && (
            <Ventana titulo="Devoluciones de la operación" cerrar={cerrar}>
              <GestionDevolucionReporte
                datos={datos}
                id={dialogo.id}
                completar={completar}
              />
            </Ventana>
          )}
        </>
      )}
    </div>
    </PaginasReporte.Provider>
  );
}

function GestionDevolucionReporte({
  datos,
  id,
  completar,
}: {
  datos: FuentesReportes;
  id: string;
  completar: () => void;
}) {
  const cuenta = useMemo(
    () => calcularReporte(datos, { desde: "", hasta: "" }).cuentas.get(id),
    [datos, id],
  );
  if (!cuenta)
    return <p role="status">No se encontró la cuenta de devolución.</p>;
  return (
    <>
      {datos.ventas.some(
        (v) => v.id_venta === id && v.estado === "cancelada",
      ) && <DetalleDevolucion cuenta={cuenta} recargar={completar} />}
      {datos.devoluciones
        .filter((d) => d.id_venta === id && d.estado === "pendiente")
        .map((d) => (
          <Formulario
            key={d.id_devolucion}
            accion="Confirmar devolución anterior"
            guardar={() =>
              rpc("confirmar_devolucion", { p_devolucion: d.id_devolucion })
            }
            alCompletar={completar}
          >
            <label className="check-financiero">
              <input type="checkbox" required />
              Ya devolví {soles(d.importe)}. {d.motivo}
            </label>
          </Formulario>
        ))}
    </>
  );
}
