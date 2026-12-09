import { BajasReporte } from "./reportes-bajas";
import { ResumenReportes } from "./resumen-reportes";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChartNoAxesCombined, SlidersHorizontal, Download } from "lucide-react";
import {
  compararCronologia,
  boletoHistorial,
  fechaEventoOperacion,
  ordenarRifasReporte,
  ordenarOperaciones,
} from "./cronologia-reportes";
import { Ayuda } from "./ayuda";
import { Campo, Formulario } from "./controles";
import {
  BarrasReporte,
  DetalleReporte,
  destinoOperacion,
  fechasReporte,
  FiltrosConteo,
  IndicadorReporte,
  ListaImportes,
  NumerosReporte,
  PaginasReporte,
  rangosReporte,
  solesReporte,
  TablaReporte,
  type Pagina,
} from "./controles-reportes";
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
import {
  filtrosParticipantesIniciales,
  participantesFiltrados,
  ReporteParticipantes,
} from "./reportes-participantes";
import {
  filtrarMovimientos,
  filtrosPagosIniciales,
  ReportePagos,
} from "./reportes-pagos";
import {
  filasGanadores,
  filtrosGanadoresIniciales,
  ReporteGanadores,
  type FichaPremioReporte,
} from "./reportes-ganadores";
import type { OpcionesExcel } from "./excel-reportes";
import { EditorPremio } from "./editor-premio";
import { Rentabilidad, type VistaRentabilidad } from "./reportes-rentabilidad";
import {
  calcularComercial,
  modalidadesComerciales,
  type Comercial,
} from "./comercial";
import {
  detalleOperacion,
  tablaNumerosComerciales,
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
  fechaHora,
  hojasReporte,
  moneda,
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
type PestanaReporte = (typeof pestanas)[number];
const hojasPorPestana: Record<PestanaReporte, readonly HojaReporte[]> = {
  Resumen: ["Resumen financiero"],
  Participantes: ["Participantes"],
  "Ventas y reservas": ["Ventas y reservas", "Cancelaciones y anulaciones"],
  "Pagos y abonos": ["Historial de pagos"],
  Ganadores: ["Ganadores"],
  Rentabilidad: ["Resumen financiero"],
};
const categorias = [
  "Transporte",
  "Publicidad",
  "Impresiones",
  "Embalaje",
  "Comisiones",
  "Otros",
];
type GastoReporte = ReporteFinanciero["gastos"][number];

function Exportar({
  reporte,
  comercial,
  conFechas,
  filtros,
  rifa,
  pestana,
  alcancePestana,
  responsable,
  cerrar,
}: {
  reporte: ReporteFinanciero;
  comercial: Comercial;
  conFechas: boolean;
  filtros: string;
  rifa: string;
  pestana: PestanaReporte;
  alcancePestana: () => {
    reporte: ReporteFinanciero;
    etiquetas?: string[];
    opciones?: OpcionesExcel;
  };
  responsable: (id: string) => string;
  cerrar: () => void;
}) {
  const [hojas, poner] = useState<readonly HojaReporte[]>(hojasReporte);
  const [completo, elegirCompleto] = useState(true);
  const [tecnicas, incluirTecnicas] = useState(false);
  const incluidas = completo
    ? hojasReporte.filter((h) => hojas.includes(h))
    : hojasPorPestana[pestana];
  return (
    <Ventana titulo="Exportar Excel" cerrar={cerrar}>
      <p>{filtros}</p>
      <Formulario
        accion="Descargar XLSX"
        deshabilitado={!incluidas.length}
        alCompletar={cerrar}
        guardar={async () => {
          const { descargarExcel } = await import("./excel-reportes");
          const alcance = completo ? { reporte } : alcancePestana();
          descargarExcel(
            alcance.reporte,
            incluidas,
            [
              completo ? "Reporte completo" : `Pestaña ${pestana}`,
              filtros,
              ...(alcance.etiquetas ?? []),
            ].join(" · "),
            rifa,
            comercial,
            conFechas,
            { ...alcance.opciones, tecnicas, responsable },
          );
        }}
      >
        <fieldset>
          <legend>Alcance de exportación</legend>
          <label className="check-financiero">
            <input
              type="radio"
              name="alcance"
              checked={completo}
              onChange={() => elegirCompleto(true)}
            />{" "}
            Reporte completo
          </label>
          <label className="check-financiero">
            <input
              type="radio"
              name="alcance"
              checked={!completo}
              onChange={() => elegirCompleto(false)}
            />{" "}
            Pestaña actual
          </label>
        </fieldset>
        {completo ? (
          <fieldset>
            <legend>Hojas incluidas</legend>
            <div className="acciones">
              <button type="button" onClick={() => poner(hojasReporte)}>
                Seleccionar todas
              </button>
              <button type="button" onClick={() => poner([])}>
                Deseleccionar todas
              </button>
            </div>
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
          </fieldset>
        ) : (
          <p>
            {pestana} · {incluidas.join(", ")}
          </p>
        )}
        <label className="check-financiero">
          <input
            type="checkbox"
            checked={tecnicas}
            onChange={(e) => incluirTecnicas(e.target.checked)}
          />{" "}
          Incluir columnas técnicas para auditoría
        </label>
        {!incluidas.length && (
          <p role="status">Selecciona al menos una hoja.</p>
        )}
      </Formulario>
    </Ventana>
  );
}

function EditorGasto({
  accion,
  gasto,
  rifa,
  guardar,
}: {
  accion: "registro" | "edicion" | "anulacion";
  gasto?: GastoReporte;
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
          p_rifa: gasto?.id_rifa ?? rifa,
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
          <Campo titulo="Categoría">
            <select
              name="categoria"
              required
              defaultValue={gasto?.categoria ?? ""}
            >
              <option value="">Selecciona una categoría</option>
              {gasto?.categoria && !categorias.includes(gasto.categoria) && (
                <option>{gasto.categoria}</option>
              )}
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
      soloCosto
      recargar={recargar}
    />
  );
}

export default function Reportes({
  rifas,
  cuenta,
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
  cuenta: string;
}) {
  const ordenadas = useMemo(() => ordenarRifasReporte(rifas), [rifas]);
  const [seleccion, elegirRifa] = useState<string | undefined>(
    () => ordenadas[0]?.id_rifa,
  );
  const rifa =
    seleccion === ""
      ? ""
      : (ordenadas.find((r) => r.id_rifa === seleccion)?.id_rifa ??
        ordenadas[0]?.id_rifa ??
        "");
  const hayRifas = rifas.length > 0;
  const [estado, elegirEstado] = useState<EstadoRifa | "">("");
  const [desde, ponerDesde] = useState("");
  const [hasta, ponerHasta] = useState("");
  const [pestana, elegirPestana] = useState<PestanaReporte>("Resumen");
  const [rango, elegirRango] = useState<string>("Todo el historial");
  const [paginas] = useState(() => new Map<string, Pagina>());
  const [consulta, ponerConsulta] = useState<{
    clave: string;
    datos?: FuentesReportes;
    error?: string;
  }>();
  const [filtrosParticipantes, cambiarFiltrosParticipantes] = useState(
    filtrosParticipantesIniciales,
  );
  const [busquedaOperacion, buscarOperacion] = useState("");
  const [estadoOperacion, filtrarOperacion] = useState("");
  const [modalidad, filtrarModalidad] = useState("");
  const [porNumero, cambiarVista] = useState(false);
  const [filtrosPagos, cambiarFiltrosPagos] = useState(filtrosPagosIniciales);
  const [filtrosGanadores, cambiarFiltrosGanadores] = useState(
    filtrosGanadoresIniciales,
  );
  const [consultaFichas, guardarFichas] = useState<{
    clave: string;
    filas?: FichaPremioReporte[];
  }>();
  const [vistaRentabilidad, elegirVistaRentabilidad] =
    useState<VistaRentabilidad>("Mis ganancias");
  const [premiosAbiertos, abrirPremios] = useState(false);
  const [dialogo, mostrar] = useState<
    | { tipo: "exportar" }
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
  const claveFichas = `${rifa}/${version}`;
  const consultarFichas = pestana === "Ganadores" || pestana === "Rentabilidad";
  useEffect(() => {
    if (!hayRifas || !consultarFichas) return;
    let vigente = true;
    filas<FichaPremioReporte>(
      "vw_premios_rifa",
      rifa ? ["id_rifa", rifa] : undefined,
      "id_premio_rifa",
      "id_premio_rifa,imagen_url,es_sorpresa,numero_extraccion_ganadora",
    )
      .then((filas) => {
        if (vigente) guardarFichas({ clave: claveFichas, filas });
      })
      .catch(() => {
        if (vigente) guardarFichas({ clave: claveFichas });
      });
    return () => {
      vigente = false;
    };
  }, [consultarFichas, claveFichas, rifa, hayRifas]);
  const fichas = useMemo(
    () =>
      new Map(
        consultaFichas?.clave === claveFichas
          ? consultaFichas.filas?.map((p) => [p.id_premio_rifa, p])
          : [],
      ),
    [consultaFichas, claveFichas],
  );
  useEffect(() => {
    let vigente = true;
    if (!hayRifas) return;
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
  }, [rifa, estado, clave, hayRifas]);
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
  const consultaOperacion = normalizar(busquedaOperacion.trim());
  const operacionesCoincidentes =
    reporte?.operaciones.filter((o) => {
      const d = comercial?.operaciones.get(o.id);
      return (
        (!consultaOperacion ||
          normalizar(reporte.nombrePersona(o.idPersona)).includes(
            consultaOperacion,
          ) ||
          reporte.telefono(o.idPersona).includes(consultaOperacion) ||
          o.numeros.some((n) => numero(n).includes(consultaOperacion))) &&
        (!modalidad ||
          d?.modalidad === modalidad ||
          d?.tramos.some((t) => t.modalidad === modalidad))
      );
    }) ?? [];
  const operacionesFiltradas = ordenarOperaciones(
    operacionesCoincidentes.filter(
      (o) => !estadoOperacion || o.estado === estadoOperacion,
    ),
  );
  const idsVisibles = new Set(operacionesFiltradas.map((o) => o.id));
  const idsCoincidentes = new Set(operacionesCoincidentes.map((o) => o.id));
  const reporteBajas =
    reporte && (consultaOperacion || modalidad || estadoOperacion)
      ? {
          ...reporte,
          bajas: reporte.bajas.filter((o) => idsVisibles.has(o.id)),
          anulacionesParciales: reporte.anulacionesParciales.filter(
            (a) =>
              (!estadoOperacion || estadoOperacion === "Anulada") &&
              idsCoincidentes.has(a.id_venta),
          ),
        }
      : reporte;
  const [filtrosAbiertos, abrirFiltros] = useState(false);
  const seleccionado = rifas.find((r) => r.id_rifa === rifa);
  const filtros = [
    seleccionado?.nombre ?? "Todas las rifas",
    estado ? estadosRifa[estado] : "Todos los estados",
    desde ? "Desde " + desde : "Sin fecha inicial",
    hasta ? "Hasta " + hasta : "Hasta hoy",
  ].join(" · ");
  const responsable = (id?: string | null) =>
    id === cuenta && datos?.administradora
      ? datos.administradora
      : "Nombre no registrado";
  const cerrar = () => mostrar(undefined);
  const completar = () => {
    cerrar();
    recargar();
  };
  const reiniciarPaginas = () =>
    paginas.forEach((p, etiqueta) =>
      paginas.set(etiqueta, { ...p, numero: 1 }),
    );

  if (!hayRifas)
    return (
      <section className="reportes">
        <h1>Reportes</h1>
        <p>
          Cuando crees tu primera rifa, aquí podrás consultar sus ventas, cobros
          y números disponibles.
        </p>
      </section>
    );
  return (
    <PaginasReporte.Provider
      value={{
        alcance: JSON.stringify([rifa, estado, desde, hasta]),
        paginas,
        responsable,
      }}
    >
      <div className="reportes">
        <div className="titulo">
          <div>
            <h1>
              <ChartNoAxesCombined aria-hidden /> Reportes
            </h1>
            <p>Consulta los resultados de tu rifa.</p>
          </div>
          <button
            type="button"
            className="principal"
            disabled={!reporte}
            aria-label="Exportar Excel"
            title="Exportar Excel"
            onClick={() => mostrar({ tipo: "exportar" })}
          >
            <Download size={17} aria-hidden />{" "}
            <span className="reporte-exportar-verbo">Exportar </span>Excel
          </button>
        </div>
        <div className="reporte-filtros reporte-filtros-principales">
          <Campo titulo="Rifa seleccionada">
            <select
              aria-label="Rifa"
              value={rifa}
              onChange={(e) => {
                reiniciarPaginas();
                elegirRifa(e.target.value);
              }}
            >
              {ordenadas.map((r) => (
                <option value={r.id_rifa} key={r.id_rifa}>
                  {r.nombre} · {estadosRifa[r.estado as EstadoRifa] ?? r.estado}
                </option>
              ))}
              <option value="">Todas las rifas</option>
            </select>
          </Campo>
          <button
            type="button"
            aria-expanded={filtrosAbiertos}
            aria-controls="reporte-filtros-avanzados"
            onClick={() => abrirFiltros(!filtrosAbiertos)}
          >
            <SlidersHorizontal size={16} aria-hidden /> Más filtros
          </button>
        </div>
        {(estado || desde || hasta) && (
          <small className="reporte-alcance-fechas">
            {[
              estado && estadosRifa[estado],
              desde && "Desde " + desde,
              hasta && "Hasta " + hasta,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        )}
        <div
          id="reporte-filtros-avanzados"
          className="reporte-filtros"
          hidden={!filtrosAbiertos}
        >
          <Campo titulo="Período">
            <select
              aria-label="Período"
              value={rango}
              onChange={(e) => {
                const siguiente = e.target.value;
                elegirRango(siguiente);
                if (siguiente === "Rango personalizado") {
                  abrirFiltros(true);
                  return;
                }
                reiniciarPaginas();
                const fechas = fechasReporte(siguiente);
                ponerDesde(fechas.desde);
                ponerHasta(fechas.hasta);
              }}
            >
              {rangosReporte.map((opcion) => (
                <option key={opcion}>{opcion}</option>
              ))}
            </select>
          </Campo>
          <Campo titulo="Estado">
            <select
              aria-label="Estado"
              value={estado}
              onChange={(e) => {
                reiniciarPaginas();
                elegirEstado(e.target.value as EstadoRifa | "");
              }}
            >
              <option value="">Todos los estados</option>
              {Object.entries(estadosRifa).map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          </Campo>
          <Campo titulo="Desde">
            <input
              type="date"
              value={desde}
              onChange={(e) => {
                reiniciarPaginas();
                elegirRango("Rango personalizado");
                ponerDesde(e.target.value);
              }}
            />
          </Campo>
          <Campo titulo="Hasta">
            <input
              type="date"
              value={hasta}
              onChange={(e) => {
                reiniciarPaginas();
                elegirRango("Rango personalizado");
                ponerHasta(e.target.value);
              }}
            />
          </Campo>
          <button
            type="button"
            onClick={() => {
              reiniciarPaginas();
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
        {consulta?.clave !== clave && (
          <p role="status">Consultando reportes…</p>
        )}
        {reporte && datos && comercial && reporteBajas && (
          <>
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
              <ResumenReportes reporte={reporte} comercial={comercial} />
            )}
            {pestana === "Participantes" && (
              <ReporteParticipantes
                reporte={reporte}
                comercial={comercial}
                rifa={rifa}
                filtros={filtrosParticipantes}
                cambiar={cambiarFiltrosParticipantes}
                abrirRifa={abrirRifa}
                abrirPerfil={abrirPerfil}
              />
            )}
            {pestana === "Ventas y reservas" && (
              <section className="reporte-panel">
                <h2>Ventas y reservas</h2>
                {(() => {
                  const vigentes = [...reporte.operacionesPorId.values()];
                  const ventas = vigentes.filter((o) => o.estado === "Vendida");
                  const reservas = vigentes.filter(
                    (o) => o.estado === "Reservada",
                  );
                  const cantidad = (ops: typeof ventas) =>
                    ops.reduce((n, o) => n + o.vigentes.length, 0);
                  const importe = (ops: typeof ventas) =>
                    ops.some((o) => o.original === null)
                      ? "Importe incompleto"
                      : solesReporte(
                          ops.reduce((n, o) => n + o.comprometido, 0),
                        );
                  return (
                    <>
                      <div className="reporte-indicadores reporte-indicadores-cuatro">
                        <IndicadorReporte
                          titulo="Ventas realizadas"
                          valor={
                            ventas.length +
                            (ventas.length === 1
                              ? " operación de venta"
                              : " operaciones de venta")
                          }
                          nota={cantidad(ventas) + " números vendidos"}
                          tono="fin-positivo"
                        />
                        <IndicadorReporte
                          titulo="Reservas activas"
                          valor={
                            reservas.length +
                            (reservas.length === 1
                              ? " operación de reserva"
                              : " operaciones de reserva")
                          }
                          nota={cantidad(reservas) + " números reservados"}
                          tono="fin-pendiente"
                        />
                        <IndicadorReporte
                          titulo="Importe comercial vendido"
                          valor={importe(ventas)}
                          nota="Importe acordado vigente"
                          tono="fin-positivo"
                        />
                        <IndicadorReporte
                          titulo="Importe comprometido en reservas"
                          valor={importe(reservas)}
                          nota="Importe acordado vigente"
                        />
                      </div>
                      <div className="reporte-graficos">
                        <div className="reporte-superficie">
                          <h3>Ventas y reservas vigentes</h3>
                          <BarrasReporte
                            datos={[
                              {
                                nombre: "Ventas",
                                valor: ventas.length,
                                tono: "fin-positivo",
                              },
                              {
                                nombre: "Reservas",
                                valor: reservas.length,
                                tono: "fin-pendiente",
                              },
                            ]}
                          />
                        </div>
                        <div className="reporte-superficie">
                          <h3>Ventas por modalidad del período</h3>
                          <BarrasReporte
                            moneda
                            datos={comercial.periodo.modalidades.flatMap((m) =>
                              m.importe === null
                                ? []
                                : [
                                    {
                                      nombre:
                                        modalidadesComerciales[m.modalidad],
                                      valor: m.importe,
                                      tono:
                                        m.modalidad === "oferta"
                                          ? "fin-proyeccion"
                                          : m.modalidad === "vivo"
                                            ? "fin-positivo"
                                            : "fin-info",
                                    },
                                  ],
                            )}
                          />
                          {comercial.periodo.mixtas > 0 && (
                            <p>
                              {comercial.periodo.mixtas} operaciones mixtas,
                              distribuidas en sus modalidades.
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  );
                })()}
                <h3>Historial de operaciones</h3>
                <FiltrosConteo
                  etiqueta="Estado de la operación"
                  activo={estadoOperacion}
                  cambiar={filtrarOperacion}
                  opciones={[
                    {
                      valor: "",
                      titulo: "Todas",
                      cantidad: operacionesCoincidentes.length,
                    },
                    ...[
                      ["Vendida", "Ventas"],
                      ["Reservada", "Reservas"],
                      ["Cancelada", "Canceladas"],
                      ["Anulada", "Anuladas"],
                      ["Convertida", "Convertidas"],
                      ["Vencida", "Vencidas"],
                    ].map(([valor, titulo]) => ({
                      valor,
                      titulo,
                      cantidad: operacionesCoincidentes.filter(
                        (o) => o.estado === valor,
                      ).length,
                    })),
                  ]}
                />
                <div className="reporte-filtros">
                  <Campo titulo="Buscar operación por participante, teléfono o número">
                    <input
                      type="search"
                      value={busquedaOperacion}
                      onChange={(e) => buscarOperacion(e.target.value)}
                    />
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
                  estable={!porNumero}
                  columnasSecundarias={porNumero ? ["Rifa"] : []}
                  filtro={JSON.stringify([
                    estadoOperacion,
                    modalidad,
                    busquedaOperacion,
                  ])}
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
                  contenido={(i, columna) =>
                    !porNumero && columna === "Números" ? (
                      <NumerosReporte
                        numeros={operacionesFiltradas[i].numeros}
                        abrir={() =>
                          mostrar({
                            tipo: "comercial",
                            id: operacionesFiltradas[i].id,
                          })
                        }
                      />
                    ) : undefined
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
                <BajasReporte
                  reporte={reporteBajas}
                  nombreRifa={seleccionado?.nombre}
                  responsable={responsable}
                />
              </section>
            )}
            {pestana === "Pagos y abonos" && (
              <ReportePagos
                reporte={reporte}
                datos={datos}
                rifa={rifa}
                filtros={filtrosPagos}
                cambiar={cambiarFiltrosPagos}
                gestionar={(id) => mostrar({ tipo: "devolucion", id })}
                abrirRifa={abrirRifa}
                responsable={responsable}
              />
            )}
            {pestana === "Ganadores" && (
              <ReporteGanadores
                reporte={reporte}
                datos={datos}
                fichas={fichas}
                errorFichas={
                  consultaFichas?.clave === claveFichas && !consultaFichas.filas
                }
                rifa={rifa}
                filtros={filtrosGanadores}
                cambiar={cambiarFiltrosGanadores}
                abrirRifa={abrirRifa}
                abrirPerfil={abrirPerfil}
                recargar={recargar}
              />
            )}
            {pestana === "Rentabilidad" && (
              <Rentabilidad
                vista={vistaRentabilidad}
                elegir={elegirVistaRentabilidad}
                abrirPremios={premiosAbiertos}
                abrir={abrirPremios}
                reporte={reporte}
                rifa={rifa}
                fuente={comercial.rifas.find((r) => r.id_rifa === rifa)?.fuente}
                fichas={fichas}
                puedeEditarPremio={(id) =>
                  datos.premios.some((p) => p.id_premio_rifa === id)
                }
                editarPremio={(id) => mostrar({ tipo: "premio", id })}
                editarGasto={(accion, gasto) =>
                  mostrar({ tipo: "gasto", accion, gasto })
                }
                historialGasto={(gasto) =>
                  mostrar({ tipo: "historial", gasto })
                }
              />
            )}
            {dialogo?.tipo === "exportar" && (
              <Exportar
                reporte={reporte}
                comercial={comercial}
                conFechas={conFechas}
                filtros={filtros}
                rifa={seleccionado?.nombre ?? "General"}
                pestana={pestana}
                responsable={responsable}
                alcancePestana={() => {
                  if (pestana === "Participantes") {
                    const { filas, porPersona } = participantesFiltrados(
                      reporte,
                      filtrosParticipantes,
                      rifa,
                    );
                    const { busqueda, pago } = filtrosParticipantes;
                    return {
                      reporte: {
                        ...reporte,
                        participaciones: filas.flatMap((f) => f.partidas),
                      },
                      etiquetas: [
                        porPersona ? "Por participante" : "Por rifa",
                        busqueda ? `Búsqueda ${busqueda}` : "Sin búsqueda",
                        pago === "saldo"
                          ? "Con saldo pendiente"
                          : pago || "Todos los estados de pago",
                      ],
                      opciones: porPersona
                        ? {
                            secciones: {
                              Participantes: [
                                {
                                  titulo: "Consolidado por participante",
                                  tabla: {
                                    columnas: [
                                      "Participante",
                                      "Rifas",
                                      "Números vigentes",
                                      "Comprometido",
                                      "Pagado neto",
                                      "Saldo",
                                      "Estado",
                                      "Premios",
                                      "ID de participante",
                                    ],
                                    filas: filas.map((f) => [
                                      reporte.nombrePersona(f.id),
                                      f.partidas.length,
                                      f.cantidad,
                                      moneda(f.comprometido),
                                      moneda(f.pagado),
                                      moneda(f.saldo),
                                      f.estado,
                                      f.premios,
                                      f.id,
                                    ]),
                                  },
                                },
                              ],
                            },
                          }
                        : undefined,
                    };
                  }
                  if (pestana === "Ventas y reservas") {
                    return {
                      reporte: {
                        ...reporte,
                        operaciones: operacionesFiltradas,
                        bajas: reporteBajas.bajas,
                        anulacionesParciales: reporteBajas.anulacionesParciales,
                      },
                      etiquetas: [
                        porNumero ? "Vista por número" : "Vista por operación",
                        estadoOperacion || "Todos los estados",
                        modalidadesComerciales[
                          modalidad as keyof typeof modalidadesComerciales
                        ] ?? "Todas las modalidades",
                        busquedaOperacion
                          ? `Búsqueda ${busquedaOperacion}`
                          : "Sin búsqueda",
                      ],
                      opciones: { modalidad },
                    };
                  }
                  if (pestana === "Pagos y abonos") {
                    return {
                      reporte: {
                        ...reporte,
                        movimientos: filtrarMovimientos(reporte, filtrosPagos)
                          .filtrados,
                      },
                      etiquetas: [
                        filtrosPagos.tipo || "Todos los movimientos",
                        filtrosPagos.metodo
                          ? `Método ${filtrosPagos.metodo}`
                          : "Todos los métodos",
                        filtrosPagos.busqueda
                          ? `Búsqueda ${filtrosPagos.busqueda}`
                          : "Sin búsqueda",
                      ],
                    };
                  }
                  if (pestana === "Ganadores") {
                    const { filas, opciones } = filasGanadores(
                      reporte,
                      fichas,
                      filtrosGanadores,
                    );
                    const premios = filas.map((f) => f.p);
                    const seleccion = new Set(
                      premios.map((p) => p.id_premio_rifa),
                    );
                    return {
                      reporte: {
                        ...reporte,
                        premios,
                        resultados: reporte.resultados.filter((e) =>
                          seleccion.has(e.id_premio_rifa),
                        ),
                      },
                      etiquetas: [
                        opciones.find(
                          (o) => o.valor === filtrosGanadores.estado,
                        )?.titulo ?? "Todos los premios",
                        filtrosGanadores.busqueda
                          ? `Búsqueda ${filtrosGanadores.busqueda}`
                          : "Sin búsqueda",
                      ],
                    };
                  }
                  return { reporte };
                }}
                cerrar={cerrar}
              />
            )}
            {dialogo?.tipo === "comercial" &&
              (() => {
                const d = comercial.operaciones.get(dialogo.id);
                if (!d) return null;
                const op = d.op;
                const boleto =
                  !reporte.historico &&
                  datos.boletos.find(
                    (b) =>
                      (op.tipo === "Reserva"
                        ? b.id_reserva === op.id
                        : b.id_venta === op.id) &&
                      b.estado === "emitido" &&
                      op.vigentes.includes(b.numero),
                  );
                return (
                  <DetalleReporte
                    titulo="Cotización de la operación"
                    cerrar={cerrar}
                  >
                    <p>
                      {reporte.nombrePersona(d.op.idPersona)} ·{" "}
                      {reporte.nombreRifa(d.op.idRifa)}
                    </p>
                    <ListaImportes
                      filas={[
                        [
                          "Fecha del evento",
                          fechaHora(fechaEventoOperacion(op)) ?? "Sin registro",
                        ],
                        ["Fecha original", fechaHora(op.fecha)],
                        ["Tipo de operación", op.tipo],
                        ["Estado de la operación", op.estado],
                        ["Estado de pago", pagoEstado(op.pagado, op.saldo)],
                        ["Números asociados", listarNumeros(op.numeros)],
                        ["Importe original", moneda(op.original)],
                        ["Pagado neto", moneda(op.pagado)],
                        ["Saldo vigente", moneda(op.saldo)],
                        ["Boleto", boletoHistorial(op)],
                        ...detalleOperacion(d),
                      ]}
                    />
                    <div className="acciones">
                      <button
                        type="button"
                        onClick={() => {
                          cerrar();
                          abrirRifa(destinoOperacion(op));
                        }}
                      >
                        Abrir operación original
                      </button>
                      {boleto && (
                        <button
                          type="button"
                          onClick={() => {
                            cerrar();
                            abrirRifa({
                              id: op.idRifa,
                              pestana: "Boletos",
                              compartir: {
                                persona: op.idPersona,
                                numero: boleto.numero,
                              },
                            });
                          }}
                        >
                          Consultar boleto
                        </button>
                      )}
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

                  guardar={completar}
                />
              </Ventana>
            )}
            {dialogo?.tipo === "historial" && (
              <Ventana titulo="Historial del gasto" cerrar={cerrar}>
                <ol className="reporte-historial">
                  {[...dialogo.gasto.historial]
                    .sort((a, b) =>
                      compararCronologia(
                        a.fecha_registro,
                        b.fecha_registro,
                        String(a.id_revision),
                        String(b.id_revision),
                      ),
                    )
                    .map((h) => (
                      <li key={h.id_revision}>
                        <strong>
                          {h.accion === "registro"
                            ? "Registro"
                            : h.accion === "edicion"
                              ? "Edición"
                              : "Anulación"}
                        </strong>
                        <p>
                          {fecha(h.fecha_registro)} · {responsable(h.id_perfil)}
                        </p>
                        {h.motivo && <p>Motivo {h.motivo}</p>}
                        {h.anterior && (
                          <p>
                            Antes · {h.anterior.concepto} ·{" "}
                            {h.anterior.categoria} · {soles(h.anterior.importe)}{" "}
                            · {h.anterior.fecha} · {h.anterior.estado} ·{" "}
                            {h.anterior.observaciones}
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
                        costo={
                          costo ?? { costo: null, fecha_adquisicion: null }
                        }
                        recargar={completar}
                      />
                    </Ventana>
                  )
                );
              })()}
            {dialogo?.tipo === "devolucion" && (
              <DetalleReporte
                titulo="Devoluciones de la operación"
                cerrar={cerrar}
              >
                <GestionDevolucionReporte
                  datos={datos}
                  id={dialogo.id}
                  completar={completar}
                  responsable={responsable}
                />
              </DetalleReporte>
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
  responsable,
}: {
  datos: FuentesReportes;
  id: string;
  completar: () => void;
  responsable: (id?: string | null) => string;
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
      ) && (
        <DetalleDevolucion
          recientePrimero
          cuenta={cuenta}
          recargar={completar}
          responsable={responsable}
        />
      )}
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
