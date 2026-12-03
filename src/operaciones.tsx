import {
  ResumenCompra,
  CancelarNumeros,
  type Oferta,
  type Cotizacion,
} from "./ofertas";
import { ResumenPagos, FormularioAbono } from "./pagos";
import { Ayuda } from "./ayuda";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  X,
} from "lucide-react";
import { Campo, Formulario, Accion } from "./controles";
import {
  ConsultarDevolucion,
  DecisionDevolucion,
  Ventana,
} from "./controles-financieros";
import { centimos, type CuentaDevolucion } from "./finanzas";
import {
  campo,
  filas,
  rpc,
  nombre,
  numero,
  soles,
  resumenBoletos,
  fecha,
  type Rifa,
  type Numero,
  type Persona,
  type Fila,
} from "./datos";
import { normalizar, SeleccionPersona } from "./seleccion-persona";
import { InventarioOperaciones } from "./inventario-operaciones";
import type { FuentesComerciales } from "./comercial";
import "./operaciones.css";

const categoriasHistorial = [
  "Todas",
  "Ventas",
  "Reservas",
  "Cancelados",
  "Anulados",
] as const;
const tamanosHistorial = ["10", "20", "50"];
const claveTamanoHistorial = "operacionesPorPagina";

function EtiquetasSeleccion({
  fichas,
  alternar,
  ocupado,
}: {
  fichas: Numero[];
  alternar: (id: string) => void;
  ocupado: boolean;
}) {
  const limite = 12;
  const etiquetas = (lista: Numero[]) =>
    lista.map((ficha) => (
      <li key={ficha.id_numero_rifa}>
        <button
          type="button"
          disabled={ocupado}
          aria-label={`Retirar número ${numero(ficha.numero)}`}
          data-disponible={ficha.estado === "disponible"}
          onClick={() => alternar(ficha.id_numero_rifa)}
        >
          {numero(ficha.numero)} <X size={13} aria-hidden />
        </button>
      </li>
    ));
  return (
    <>
      <ul className="etiquetas-operacion" aria-label="Números seleccionados">
        {etiquetas(fichas.slice(0, limite))}
      </ul>
      {fichas.length > limite && (
        <details className="seleccion-restante">
          <summary>Ver {fichas.length - limite} números más</summary>
          <ul
            className="etiquetas-operacion"
            aria-label="Resto de números seleccionados"
          >
            {etiquetas(fichas.slice(limite))}
          </ul>
        </details>
      )}
    </>
  );
}

function VistaNumeros({ numeros }: { numeros: string[] }) {
  if (!numeros.length) return null;
  return (
    <small className="numeros-previos">
      ·{" "}
      {numeros
        .slice(0, 5)
        .map((n) => numero(Number(n)))
        .join(", ")}
      {numeros.length > 5 && ` +${numeros.length - 5}`}
    </small>
  );
}

function OfertasHistoricas({
  id,
  cantidad,
  importeConfirmado,
  consultar,
}: {
  id: string;
  cantidad: number;
  importeConfirmado: number | null;
  consultar: () => Promise<FuentesComerciales>;
}) {
  const [estado, mostrar] = useState<
    "pendiente" | "cargando" | "error" | "listo"
  >("pendiente");
  const [datos, ponerDatos] = useState<Cotizacion | null>(null);
  if (estado === "listo")
    return datos ? (
      <div className="ofertas-historicas">
        <p>
          Importe de la cotización histórica{" "}
          <strong>{soles(datos.total)}</strong>
        </p>
        {datos.ofertas.length ? (
          <ul>
            {datos.ofertas.map((o) => (
              <li key={o.cantidad}>
                {o.veces} × paquete de {o.cantidad} a {soles(o.precio)}
              </li>
            ))}
          </ul>
        ) : (
          <p>La cotización se hizo a precio individual.</p>
        )}
      </div>
    ) : (
      <p>El desglose de esta cotización histórica no está disponible.</p>
    );
  return (
    <div className="ofertas-historicas">
      {estado === "error" && (
        <p role="alert">No se pudo consultar la cotización histórica.</p>
      )}
      <button
        type="button"
        disabled={estado === "cargando"}
        onClick={async () => {
          mostrar("cargando");
          try {
            const fuentes = await consultar();
            const cotizacion =
              fuentes.operaciones[id]?.versiones[cantidad]?.cotizacion;
            ponerDatos(
              cotizacion &&
                (importeConfirmado === null ||
                  centimos(cotizacion.total) === centimos(importeConfirmado))
                ? cotizacion
                : null,
            );
            mostrar("listo");
          } catch {
            mostrar("error");
          }
        }}
      >
        {estado === "cargando"
          ? "Consultando ofertas…"
          : "Consultar ofertas aplicadas"}
      </button>
    </div>
  );
}

function agregarNumero(
  indice: Map<unknown, string[]>,
  id: unknown,
  valor: unknown,
) {
  if (valor == null) return;
  const numeros = indice.get(id) ?? [];
  numeros.push(String(Number(valor)));
  indice.set(id, numeros);
}

function fechaHistorial(valor: unknown) {
  const texto = String(valor);
  const milisegundos = Date.parse(texto);
  if (Number.isNaN(milisegundos)) return -Infinity;
  const fraccion = texto.match(/:\d{2}\.(\d+)/)?.[1] ?? "";
  // PostgreSQL conserva microsegundos que Date.parse trunca.
  return milisegundos * 1000 + Number(fraccion.padEnd(6, "0").slice(3, 6));
}

function paginasCercanas(actual: number, total: number) {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const inicio = Math.max(2, Math.min(actual - 1, total - 3));
  const fin = inicio + 2;
  return [
    1,
    ...(inicio > 2 ? ["inicio"] : []),
    inicio,
    inicio + 1,
    fin,
    ...(fin < total - 1 ? ["fin"] : []),
    total,
  ];
}
type ParticipacionVenta = {
  numero: number;
  participacion:
    "actual" | "siguiente" | "sin_pago" | "excluido" | "sin_premio";
};
const destinoParticipacion: Record<
  ParticipacionVenta["participacion"],
  string
> = {
  actual: "participará desde el premio actual.",
  siguiente: "participará desde el siguiente premio.",
  sin_pago: "requiere el pago completo para participar.",
  excluido: "queda excluido por las reglas de ganadores de la rifa.",
  sin_premio: "ya no tiene premios disponibles para participar.",
};
export function Operaciones({
  r,
  version,
  recargar,
}: {
  r: Rifa;
  version: number;
  recargar: () => void;
}) {
  const [ns, poner] = useState<Numero[]>([]),
    [ps, personas] = useState<Persona[]>([]),
    [vs, ventas] = useState<Fila[]>([]),
    [rs, reservas] = useState<Fila[]>([]),
    [ds, detalles] = useState<Fila[]>([]),
    [pend, saldos] = useState<Fila[]>([]),
    [dev, devoluciones] = useState<Fila[]>([]),
    [pagos, cobros] = useState<Fila[]>([]);
  const [ajustes, ponerAjustes] = useState<Fila[]>([]);
  const [detalleDevolucion, abrirDevolucion] = useState("");
  const [decision, decidir] = useState<{
    cuenta: CuentaDevolucion;
    titulo: string;
    detalle: string;
    motivo?: string;
    detalles?: string[];
  }>();
  const [boletos, emisiones] = useState<Fila[]>([]),
    [lineas, cargarLineas] = useState<Fila[]>([]);
  const [comprador, seleccionar] = useState<Persona | null>(null);
  const [cargado, marcarCargado] = useState(false);
  const [errorCarga, indicarErrorCarga] = useState("");
  const [ocupado, procesar] = useState(false);
  const [resultado, mostrarResultado] = useState("");
  const idAsignacion = useId();
  const fuentesHistoricas = useRef<{
    clave: string;
    consulta: Promise<FuentesComerciales>;
  } | null>(null);
  function consultarFuentes() {
    const clave = `${r.id_rifa}:${version}`;
    if (fuentesHistoricas.current?.clave === clave)
      return fuentesHistoricas.current.consulta;
    const consulta = rpc<FuentesComerciales>("fuentes_comerciales_reportes", {
      p_rifa: r.id_rifa,
      p_estado: null,
    }).catch((error: unknown) => {
      if (fuentesHistoricas.current?.consulta === consulta)
        fuentesHistoricas.current = null;
      throw error;
    });
    fuentesHistoricas.current = { clave, consulta };
    return consulta;
  }
  const [sel, elegir] = useState<string[]>([]),
    [modo, modoVenta] = useState("venta"),
    [err, error] = useState("");
  const idsSeleccionados = useMemo(() => new Set(sel), [sel]);
  const numerosSeleccionados = useMemo(
    () => ns.filter((n) => idsSeleccionados.has(n.id_numero_rifa)),
    [ns, idsSeleccionados],
  );
  const seleccionDisponible =
    numerosSeleccionados.length === sel.length &&
    numerosSeleccionados.every((n) => n.estado === "disponible");
  const alternarNumero = useCallback((id: string) => {
    mostrarResultado("");
    elegir((ids) =>
      ids.includes(id) ? ids.filter((actual) => actual !== id) : [...ids, id],
    );
  }, []);
  useEffect(() => {
    if (r.estado !== "activa") modoVenta("venta");
  }, [r.estado]);
  useEffect(() => {
    let vivo = true;
    const f: [string, string] = ["id_rifa", r.id_rifa];
    Promise.all([
      filas<Numero>("numero_rifa", f, "numero"),
      filas<Persona>("persona", undefined, "id_persona"),
      filas<Fila>("venta", f, "id_venta"),
      filas<Fila>("vw_historial_reservas", f, "id_reserva"),
      filas<Fila>("detalle_reserva", undefined, "id_detalle_reserva"),
      filas<Fila>("vw_pagos_pendientes", f, "id_venta"),
      filas<Fila>("devolucion", undefined, "id_devolucion"),
      filas<Fila>("vw_pagos_historicos", undefined, "id_pago"),
      filas<Fila>("vw_boletos_rifa", f, "id_boleto"),
      filas<Fila>("vw_detalle_ventas", f, "id_detalle_venta"),
      filas<Fila>("vw_anulaciones_parciales", f, "id_ajuste"),
    ])
      .then(
        ([n, p, v, b, d, s, h, c, tickets, detallesVenta, ajustesVenta]) => {
          if (vivo) {
            poner(n);
            personas(p);
            ventas(v);
            reservas(b);
            detalles(d);
            saldos(s);
            devoluciones(h);
            cobros(c);
            emisiones(tickets);
            cargarLineas(detallesVenta);
            ponerAjustes(ajustesVenta);
            marcarCargado(true);
            indicarErrorCarga("");
          }
        },
      )
      .catch((e) => {
        if (vivo) indicarErrorCarga(e.message);
      });
    return () => {
      vivo = false;
    };
  }, [r.id_rifa, version]);
  const [ofertas, ponerOfertas] = useState<Oferta[]>([]),
    [precio, precioVenta] = useState<{
      clave: string;
      valor?: Cotizacion;
      error?: string;
    }>();
  const clavePrecio = [r.id_rifa, version, sel.length].join(":");
  useEffect(() => {
    let vivo = true;
    filas<Oferta>("oferta_rifa", ["id_rifa", r.id_rifa], "cantidad")
      .then((os) => {
        if (vivo) {
          ponerOfertas(os.filter((o) => o.activa));
          error("");
        }
      })
      .catch((e) => {
        if (vivo) error(e.message);
      });
    return () => {
      vivo = false;
    };
  }, [r.id_rifa, version]);
  useEffect(() => {
    let vivo = true;
    if (sel.length)
      rpc<Cotizacion>("cotizar_compra", {
        p_rifa: r.id_rifa,
        p_cantidad: sel.length,
      })
        .then((v) => {
          if (vivo) precioVenta({ clave: clavePrecio, valor: v });
        })
        .catch((e) => {
          if (vivo) precioVenta({ clave: clavePrecio, error: e.message });
        });
    return () => {
      vivo = false;
    };
  }, [clavePrecio, sel.length, r.id_rifa]);
  const cotizacion = precio?.clave === clavePrecio ? precio.valor : undefined;
  const errorCotizacion =
    precio?.clave === clavePrecio ? precio.error : undefined;
  const [vence, ponerVence] = useState(false);
  const [pestana, verPestana] =
    useState<(typeof categoriasHistorial)[number]>("Todas");
  const [busquedaHistorial, buscarHistorial] = useState("");
  const [paginaHistorial, paginarHistorial] = useState(1);
  const [tamanoHistorial, cambiarTamanoHistorial] = useState(() => {
    const guardado = localStorage.getItem(claveTamanoHistorial) ?? "";
    return tamanosHistorial.includes(guardado) ? guardado : tamanosHistorial[0];
  });
  const [ventaGuardada, confirmarVenta] = useState<ParticipacionVenta[] | null>(null);
  useEffect(() => {
    if (!ventaGuardada || ventaGuardada.length > 0) return;
    const aviso = window.setTimeout(() => confirmarVenta(null), 8000);
    return () => window.clearTimeout(aviso);
  }, [ventaGuardada]);
  const [estadoVentas, actualizarVentas] = useState<{
    abiertas: boolean;
    puede_vender: boolean;
    motivo_venta: string | null;
  }>();
  useEffect(() => {
    if (r.estado !== "en_sorteo") return;
    let vigente = true;
    let timer: ReturnType<typeof setTimeout>;
    async function consultar() {
      try {
        const datos = await rpc<NonNullable<typeof estadoVentas>>(
          "resumen_candidatos",
          { p_rifa: r.id_rifa, p_premio: null },
        );
        if (vigente) actualizarVentas(datos);
      } catch {
        if (vigente) actualizarVentas(undefined);
      }
      if (vigente) timer = setTimeout(consultar, 1800);
    }
    void consultar();
    return () => {
      vigente = false;
      clearTimeout(timer);
    };
  }, [r.id_rifa, r.estado, version]);
  const gestionarReservasConservadas =
    r.estado === "terminada" && r.mantener_reservas_despues_sorteo;
  const personasPorId = useMemo(
    () => new Map(ps.map((p) => [p.id_persona, p])),
    [ps],
  );
  const abiertos =
      r.estado === "activa" ||
      (r.estado === "en_sorteo" &&
      (estadoVentas?.abiertas ?? r.ventas_abiertas ?? false)),
    nombreDe = (id: unknown) => {
      const p = personasPorId.get(String(id));
      return p ? nombre(p) : "Participante";
    };
  const admiteVentas =
    abiertos &&
    (r.estado !== "en_sorteo" || estadoVentas?.puede_vender !== false);
  async function ejecutar(fn: string, args: Record<string, unknown>) {
    try {
      await rpc(fn, args);
    } finally {
      recargar();
    }
  }
  async function registrarVenta(args: Record<string, unknown>) {
    confirmarVenta(null);
    if (r.estado !== "en_sorteo") {
      await ejecutar("registrar_venta_cotizada", args);
      confirmarVenta([]);
      return;
    }
    try {
      const participacion = await rpc<ParticipacionVenta[]>(
        "registrar_venta_en_vivo_cotizada",
        args,
      );
      confirmarVenta(participacion);
    } finally {
      recargar();
    }
  }
  const operaciones = useMemo(() => {
    const ventasConPagos = new Set(pagos.map((p) => p.id_venta));
    const numerosVenta = new Map<unknown, string[]>();
    for (const detalle of lineas)
      agregarNumero(numerosVenta, detalle.id_venta, detalle.numero);
    const valorPorId = new Map(ns.map((n) => [n.id_numero_rifa, n.numero]));
    const numerosReserva = new Map<unknown, string[]>();
    for (const detalle of ds)
      agregarNumero(
        numerosReserva,
        detalle.id_reserva,
        valorPorId.get(String(detalle.id_numero_rifa)),
      );

    return [
      ...vs.map((v) => ({
        fila: v,
        clave: "venta:" + v.id_venta,
        numeros: numerosVenta.get(v.id_venta) ?? [],
        tipo:
          v.estado === "cancelada"
            ? v.estado_antes_anulacion === "pagada" ||
              (!v.estado_antes_anulacion && ventasConPagos.has(v.id_venta))
              ? "Anulados"
              : "Cancelados"
            : gestionarReservasConservadas &&
                v.estado === "pendiente" &&
                v.id_reserva_origen
              ? "Reservas"
              : "Ventas",
        fecha: fechaHistorial(v.fecha_cancelacion || v.fecha_venta),
      })),
      ...ajustes.map((fila) => ({
        fila,
        clave: "ajuste:" + fila.id_ajuste,
        numeros: Array.isArray(fila.numeros_retirados)
          ? fila.numeros_retirados.map((n) => String(Number(n)))
          : [],
        tipo: "Anulados",
        fecha: fechaHistorial(fila.fecha),
      })),
      ...rs.map((b) => ({
        fila: b,
        clave: "reserva:" + b.id_reserva,
        numeros: numerosReserva.get(b.id_reserva) ?? [],
        tipo: ["liberada", "vencida"].includes(String(b.estado))
          ? "Cancelados"
          : "Reservas",
        fecha: fechaHistorial(b.fecha_cambio || b.fecha_creacion),
      })),
    ].sort((a, b) => b.fecha - a.fecha || a.clave.localeCompare(b.clave));
  }, [vs, rs, ajustes, pagos, gestionarReservasConservadas, ns, lineas, ds]);
  const totales = useMemo(() => {
    const cantidades = new Map<string, number>([["Todas", operaciones.length]]);
    for (const { tipo } of operaciones)
      cantidades.set(tipo, (cantidades.get(tipo) ?? 0) + 1);
    return cantidades;
  }, [operaciones]);
  const filtradas = useMemo(() => {
    const termino = normalizar(busquedaHistorial);
    const numeroBuscado = /^\d+$/.test(termino) ? String(Number(termino)) : "";
    const telefonoBuscado = /^[+\d().\s-]+$/.test(termino)
      ? termino.replace(/\D/g, "")
      : "";
    return operaciones.filter(({ fila, tipo, numeros }) => {
      if (pestana !== "Todas" && tipo !== pestana) return false;
      if (!termino) return true;
      const p = personasPorId.get(String(fila.id_persona));
      return (
        (!!p && normalizar(nombre(p)).includes(termino)) ||
        (!!numeroBuscado && numeros.includes(numeroBuscado)) ||
        (!!telefonoBuscado &&
          !!p?.telefono?.replace(/\D/g, "").includes(telefonoBuscado))
      );
    });
  }, [operaciones, pestana, busquedaHistorial, personasPorId]);
  const porPagina = Number(tamanoHistorial);
  const totalPaginas = Math.ceil(filtradas.length / porPagina);
  const actual = Math.min(paginaHistorial, Math.max(1, totalPaginas));
  if (actual !== paginaHistorial) paginarHistorial(actual);
  const desde = (actual - 1) * porPagina;
  const hasta = Math.min(desde + porPagina, filtradas.length);
  if (!cargado) {
    return errorCarga ? (
      <div className="aviso-operaciones">
        <p role="alert">No se pudieron cargar las operaciones. {errorCarga}</p>
        <button
          type="button"
          onClick={() => {
            indicarErrorCarga("");
            recargar();
          }}
        >
          Reintentar consulta
        </button>
      </div>
    ) : (
      <p role="status">Cargando números y operaciones…</p>
    );
  }
  return (
    <div className="modulo-operaciones">
      {errorCarga && (
        <div className="aviso-operaciones">
          <p role="alert">
            No se pudieron actualizar las operaciones. {errorCarga}
          </p>
          <button type="button" onClick={recargar}>
            Reintentar consulta
          </button>
        </div>
      )}
      {err && <p role="alert">No se pudieron cargar las ofertas. {err}</p>}
      {r.estado === "en_sorteo" && (
        <p>
          {estadoVentas?.motivo_venta ||
            (abiertos
              ? "Ventas abiertas durante el sorteo"
              : "Ventas cerradas durante el sorteo")}
        </p>
      )}
      {gestionarReservasConservadas && (
        <p>
          El sorteo terminó. Puedes cobrar o cancelar las reservas pendientes.
        </p>
      )}
      {resultado && (
        <div className="aviso-operaciones resultado-operacion" role="status">
          <p>{resultado}</p>
        </div>
      )}
      <div className="notificacion-venta" data-visible={ventaGuardada !== null}>
        <div role="status">
          {ventaGuardada && (
            <>
              <strong><CircleCheck size={18} aria-hidden /> Venta registrada.</strong>
              {ventaGuardada.length > 0 && (
                <ul tabIndex={0} aria-label="Participación en el sorteo">
                  {ventaGuardada.map(({ numero: valor, participacion }) => (
                    <li key={valor}>El número {numero(valor)} {destinoParticipacion[participacion]}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        {ventaGuardada && (
          <button type="button" aria-label="Cerrar notificación de venta" onClick={() => confirmarVenta(null)}>
            <X size={17} aria-hidden />
          </button>
        )}
      </div>
      <div className="punto-venta" data-asignacion={admiteVentas}>
        <InventarioOperaciones
          numeros={ns}
          seleccion={idsSeleccionados}
          admiteVentas={admiteVentas}
          ocupado={ocupado}
          alternar={alternarNumero}
          resumen={
            admiteVentas &&
            sel.length > 0 && (
              <div className="resumen-movil-operacion">
                <span>
                  {sel.length}{" "}
                  {sel.length === 1 ? "seleccionado" : "seleccionados"}
                  {cotizacion && (
                    <>
                      {" "}
                      · <strong>{soles(cotizacion.total)}</strong>
                    </>
                  )}
                </span>
                <a href={`#${idAsignacion}`}>Ir a la asignación</a>
              </div>
            )
          }
        />
        {admiteVentas && (
          <section className="panel-asignacion" aria-labelledby={idAsignacion}>
            <h3 id={idAsignacion} tabIndex={-1}>Asignar números</h3>
            {sel.length ? (
              <div className="seleccion-operaciones">
                <div className="cabecera-seleccion">
                  <strong>
                    {sel.length}{" "}
                    {sel.length === 1
                      ? "número seleccionado"
                      : "números seleccionados"}
                  </strong>
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => elegir([])}
                  >
                    Limpiar selección
                  </button>
                </div>
                <EtiquetasSeleccion
                  fichas={numerosSeleccionados}
                  alternar={alternarNumero}
                  ocupado={ocupado}
                />
                {!seleccionDisponible && (
                  <p role="alert">
                    Parte de la selección ya no está disponible. Retira esos
                    números para continuar.
                  </p>
                )}
              </div>
            ) : (
              <p className="aviso-operaciones">
                Selecciona números disponibles para cotizar una venta o reserva.
              </p>
            )}
            <ResumenCompra
              base={
                r.estado === "en_sorteo"
                  ? (r.precio_en_vivo ?? r.precio_numero)
                  : r.precio_numero
              }
              cantidad={sel.length}
              ofertas={r.estado === "en_sorteo" ? [] : ofertas}
              cotizacion={cotizacion}
              errorCotizacion={errorCotizacion}
            />
            {errorCotizacion && (
              <button type="button" disabled={ocupado} onClick={recargar}>
                Reintentar cotización
              </button>
            )}
            {sel.length > 0 && (
              <fieldset className="participante-operacion" disabled={ocupado}>
                <legend>Participante</legend>
                <SeleccionPersona
                  personas={ps}
                  seleccion={comprador}
                  elegir={(p) => {
                    seleccionar(p);
                    if (p && !ps.some((x) => x.id_persona === p.id_persona))
                      personas([...ps, p]);
                  }}
                />
              </fieldset>
            )}
            {sel.length > 0 && comprador && (
              <Formulario
                clase="formulario-asignacion"
                secundario={modo === "reserva"}
                alProcesar={procesar}
                deshabilitado={
                  !seleccionDisponible || (modo === "venta" && !cotizacion)
                }
                accion={modo === "venta" ? "Registrar venta" : "Reservar"}
                guardar={async (f) => {
                  if (!sel.length)
                    throw Error("Selecciona al menos un número.");
                  if (!seleccionDisponible)
                    throw Error(
                      "Revisa la disponibilidad de los números seleccionados.",
                    );
                  const args = {
                    p_rifa: r.id_rifa,
                    p_persona: comprador.id_persona,
                    p_numeros: sel,
                  };
                  if (
                    modo === "reserva" &&
                    vence &&
                    Date.parse(
                      String(f.get("dia")) +
                        "T" +
                        String(f.get("hora")) +
                        ":00-05:00",
                    ) <= Date.now()
                  )
                    throw Error("Indica una fecha y hora futuras de Perú.");
                  if (modo === "venta") {
                    await registrarVenta({
                      ...args,
                      p_total: cotizacion?.total,
                    });
                  } else {
                    await ejecutar("reservar_numeros", {
                      ...args,
                      p_vencimiento: vence
                        ? new Date(
                            String(f.get("dia")) +
                              "T" +
                              String(f.get("hora")) +
                              ":00-05:00",
                          ).toISOString()
                        : null,
                    });
                  }
                  elegir([]);
                  seleccionar(null);
                  if (modo === "reserva")
                    mostrarResultado("Reserva registrada. Puedes gestionarla en el historial.");
                }}
              >
                <Campo titulo="Operación">
                  <select
                    value={modo}
                    onChange={(e) => modoVenta(e.target.value)}
                  >
                    <option value="venta">Venta</option>
                    {r.estado === "activa" && (
                      <option value="reserva">Reserva</option>
                    )}
                  </select>
                </Campo>
                {modo === "venta" && (
                  <p className="nota-operacion">
                    Registra el pago completo o un abono desde el detalle de la
                    venta.
                  </p>
                )}
                {modo === "reserva" && (
                  <>
                    <label className="interruptor">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={vence}
                        onChange={(e) => ponerVence(e.target.checked)}
                      />{" "}
                      ¿La reserva tiene vencimiento?
                    </label>
                    <Campo titulo="Fecha de vencimiento (Perú)">
                      <input
                        type="date"
                        name="dia"
                        required={vence}
                        disabled={!vence}
                      />
                    </Campo>
                    <Campo titulo="Hora de vencimiento (Perú)">
                      <input
                        type="time"
                        name="hora"
                        required={vence}
                        disabled={!vence}
                      />
                    </Campo>
                    {!vence && (
                      <p>
                        Esta reserva no tiene fecha de vencimiento. Los números
                        permanecerán reservados hasta que confirmes o canceles
                        la operación.
                      </p>
                    )}
                  </>
                )}
              </Formulario>
            )}
          </section>
        )}
      </div>
      <section
        className="historial-operaciones"
        aria-label="Historial de operaciones"
      >
        <h2>Historial de operaciones</h2>
        <nav className="filtros-operaciones" aria-label="Operaciones">
          {categoriasHistorial.map((t) => (
            <button
              key={t}
              aria-pressed={pestana === t}
              onClick={() => {
                if (pestana === t) return;
                verPestana(t);
                paginarHistorial(1);
              }}
            >
              {t} · {totales.get(t) ?? 0}
            </button>
          ))}
        </nav>
        <div className="controles-historial">
          <Campo titulo="Buscar operaciones">
            <input
              type="search"
              placeholder="Nombre, número o teléfono"
              value={busquedaHistorial}
              onChange={(e) => {
                buscarHistorial(e.target.value);
                paginarHistorial(1);
              }}
            />
          </Campo>
          <Campo titulo="Operaciones por página">
            <select
              value={tamanoHistorial}
              onChange={(e) => {
                cambiarTamanoHistorial(e.target.value);
                localStorage.setItem(claveTamanoHistorial, e.target.value);
                paginarHistorial(1);
              }}
            >
              {tamanosHistorial.map((tamano) => (
                <option key={tamano}>{tamano}</option>
              ))}
            </select>
          </Campo>
        </div>
        {!filtradas.length && (
          <p>
            {busquedaHistorial.trim()
              ? "Sin operaciones que coincidan con la búsqueda."
              : "Sin operaciones en esta sección."}
          </p>
        )}
        {filtradas
          .slice(desde, hasta)
          .map(({ fila: v, tipo, clave, numeros: vistaNumeros }) => {
            const nombreParticipante = nombreDe(v.id_persona);
            const telefonoParticipante = personasPorId.get(
              String(v.id_persona),
            )?.telefono;
            if (v.id_ajuste)
              return (
                <details className="operacion-historica" key={clave}>
                  <summary>
                    <strong>{nombreParticipante}</strong> · Anulación parcial ·{" "}
                    {soles(Number(v.total_nuevo))}
                    <small> · {fecha(String(v.fecha))}</small>
                    <VistaNumeros numeros={vistaNumeros} />
                  </summary>
                  <div className="detalle-operacion">
                    {telefonoParticipante && (
                      <p>Teléfono {telefonoParticipante}</p>
                    )}
                    <p>
                      {v.motivo} · Importe anterior{" "}
                      {soles(Number(v.total_anterior))} · Importe ajustado{" "}
                      {soles(Number(v.total_nuevo))}
                    </p>
                    <p>
                      Venta {v.id_venta} · {fecha(String(v.fecha_venta))} ·
                      Responsable {v.id_perfil}
                    </p>
                    {Array.isArray(v.numeros_retirados) && (
                      <p>
                        Números anulados:{" "}
                        {v.numeros_retirados.map(numero).join(", ")}
                      </p>
                    )}
                  </div>
                </details>
              );
            if (v.id_reserva) {
              const b = v;
              const idsNumeros = ds
                .filter((d) => d.id_reserva === b.id_reserva)
                .map((d) => String(d.id_numero_rifa));
              const numeros = ns
                .filter((n) => idsNumeros.includes(n.id_numero_rifa))
                .map((n) => numero(n.numero))
                .join(", ");
              const conservada =
                gestionarReservasConservadas && b.estado === "activa";
              const saldoReserva = Number(b.saldo);
              const estadoReserva =
                b.estado === "activa"
                  ? "Reservado"
                  : b.estado === "liberada"
                    ? "Cancelado"
                    : b.estado === "vencida"
                      ? "Cancelado por vencimiento"
                      : "Convertida en venta";
              const boletosReserva = boletos.filter(
                (t) => t.id_reserva === b.id_reserva,
              );
              const identidadReserva = [numeros, nombreDe(b.id_persona)]
                .filter(Boolean)
                .join(" · ");
              return (
                <details className="operacion-historica" key={clave}>
                  <summary>
                    <strong>{nombreParticipante}</strong> · {estadoReserva}
                    {b.saldo != null && <> · Saldo {soles(saldoReserva)}</>}
                    <small>
                      {" "}
                      · {fecha(String(b.fecha_cambio || b.fecha_creacion))}
                    </small>
                    <VistaNumeros numeros={vistaNumeros} />
                  </summary>
                  <div className="detalle-operacion">
                    {telefonoParticipante && (
                      <p>Teléfono {telefonoParticipante}</p>
                    )}
                    <p>Números: {numeros || "Sin números registrados"}</p>
                    <p>
                      {conservada
                        ? "Sin vencimiento automático"
                        : b.fecha_vencimiento
                          ? "Vence " + fecha(String(b.fecha_vencimiento))
                          : "Sin vencimiento"}
                    </p>
                    <p>
                      Registro {fecha(String(b.fecha_creacion))}
                      {b.fecha_cambio && (
                        <> · Actualización {fecha(String(b.fecha_cambio))}</>
                      )}
                    </p>
                    {b.precio_unitario != null && (
                      <p>
                        Precio individual histórico{" "}
                        {soles(Number(b.precio_unitario))}
                      </p>
                    )}
                    {!b.tarifa_heredada &&
                      (b.saldo == null ||
                        (Array.isArray(b.ofertas_pactadas) &&
                          b.ofertas_pactadas.length > 0)) &&
                      b.ofertas_pactadas != null && (
                        <OfertasHistoricas
                          key={version}
                          id={String(b.id_reserva)}
                          cantidad={idsNumeros.length}
                          importeConfirmado={
                            b.saldo == null ? null : saldoReserva
                          }
                          consultar={consultarFuentes}
                        />
                      )}
                    <p>
                      Boleto ·{" "}
                      {boletosReserva.some((t) => t.estado === "emitido")
                        ? "Emitido"
                        : boletosReserva.some((t) => t.estado === "anulado")
                          ? "Anulado"
                          : "Pendiente de emisión"}{" "}
                      <Ayuda tema="Emitir" />
                    </p>
                    {b.estado === "activa" && (
                      <>
                        {b.saldo != null && (
                          <ResumenPagos
                            reserva
                            total={saldoReserva}
                            cobrado={0}
                            cancelada={false}
                            identidad={identidadReserva}
                            cantidad={idsNumeros.length}
                            movimientos={[]}
                            mostrarProgreso
                          />
                        )}
                        {b.tarifa_heredada && (
                          <p>
                            Reserva anterior a la actualización. Verifica el
                            importe con el participante. Se conservó el precio
                            base y la promoción disponible al actualizar.
                          </p>
                        )}
                        <div className="acciones">
                          {(r.estado !== "terminada" || conservada) &&
                            !boletosReserva.length && (
                              <Accion
                                texto="Emitir boleto"
                                ejecutar={() =>
                                  ejecutar("emitir_boletos_reserva", {
                                    p_reserva: b.id_reserva,
                                  })
                                }
                              />
                            )}
                          {r.estado !== "terminada" && (
                            <Accion
                              deshabilitado={!abiertos}
                              texto="Convertir en venta"
                              ejecutar={async () => {
                                const c = await rpc<Cotizacion>(
                                  "cotizar_reserva",
                                  {
                                    p_reserva: b.id_reserva,
                                  },
                                );
                                if (
                                  !confirm(
                                    (b.tarifa_heredada
                                      ? "Reserva histórica. Confirma que el importe coincide con lo acordado. "
                                      : "") +
                                      "¿Convertir la reserva por " +
                                      soles(c.total) +
                                      "?",
                                  )
                                )
                                  throw Error("Reserva conservada.");
                                await registrarVenta({
                                  p_total: c.total,
                                  p_rifa: r.id_rifa,
                                  p_persona: b.id_persona,
                                  p_numeros: idsNumeros,
                                  p_reserva: b.id_reserva,
                                });
                              }}
                            />
                          )}
                          {(r.estado !== "terminada" || conservada) && (
                            <Accion
                              texto={
                                conservada ? "Cancelar reserva" : "Liberar"
                              }
                              peligro
                              ejecutar={async () => {
                                if (
                                  !confirm(
                                    "¿Liberar los números y anular sus boletos?",
                                  )
                                )
                                  throw Error("Reserva conservada.");
                                await ejecutar("liberar_reserva", {
                                  p_reserva: b.id_reserva,
                                });
                              }}
                            />
                          )}
                        </div>
                        {conservada && saldoReserva > 0 && (
                          <FormularioAbono
                            identidad={identidadReserva}
                            total={saldoReserva}
                            saldo={saldoReserva}
                            guardar={async (importe, medio, ref, solicitud) => {
                              if (
                                b.tarifa_heredada &&
                                !confirm(
                                  "¿Confirmas que el total de " +
                                    soles(saldoReserva) +
                                    " coincide con el acuerdo original?",
                                )
                              )
                                throw Error("Reserva conservada.");
                              await ejecutar("registrar_abono_reserva", {
                                p_reserva: b.id_reserva,
                                p_total: saldoReserva,
                                p_importe: importe,
                                p_medio: medio,
                                p_referencia: ref || null,
                                p_solicitud: solicitud,
                              });
                            }}
                          />
                        )}
                      </>
                    )}
                  </div>
                </details>
              );
            }
            const movimientos = pagos
              .filter((p) => p.id_venta === v.id_venta)
              .sort(
                (a, b) =>
                  String(a.fecha_pago).localeCompare(String(b.fecha_pago)) ||
                  String(a.id_pago).localeCompare(String(b.id_pago)),
              );

            const lineasVenta = lineas.filter((l) => l.id_venta === v.id_venta);
            const numerosVenta = lineasVenta.map(
              (l) =>
                "N.º " +
                numero(Number(l.numero)) +
                (l.estado_detalle === "cancelado" ? " (anulado)" : ""),
            );
            const emitidos = boletos.filter((t) => t.id_venta === v.id_venta);
            const estadoBoleto = resumenBoletos(lineasVenta, emitidos);
            const importeOriginal = Number(
              lineasVenta[0]?.total_original ?? v.total,
            );
            const identidad = [
              numerosVenta.join(", "),
              nombreDe(v.id_persona),
              estadoBoleto.includes("anulado") ? estadoBoleto : "",
            ]
              .filter(Boolean)
              .join(" · ");
            const devVenta = dev.filter((d) =>
              movimientos.some((p) => p.id_pago === d.id_pago),
            );
            const bruto =
              movimientos.reduce(
                (s, p) => s + Math.round(Number(p.importe) * 100),
                0,
              ) / 100;
            const cobrado =
              v.estado === "cancelada"
                ? bruto
                : bruto - devVenta.reduce((a, d) => a + Number(d.importe), 0);
            const pendiente = pend.find((p) => p.id_venta === v.id_venta);
            const saldo = pendiente ? Number(pendiente.saldo) : null;
            const reservaConservada =
              gestionarReservasConservadas && !!v.id_reserva_origen;
            const cobrarReserva = reservaConservada && v.estado === "pendiente";
            const anteriorPendiente = devVenta
              .filter((d) => d.estado === "pendiente")
              .reduce((total, d) => total + centimos(Number(d.importe)), 0);
            const anteriorDevuelto = devVenta
              .filter((d) => d.estado === "realizada")
              .reduce((total, d) => total + centimos(Number(d.importe)), 0);
            const disponible =
              centimos(bruto) - anteriorDevuelto - anteriorPendiente;
            const abrirDecision = (motivo?: string, detalles?: string[]) =>
              decidir({
                titulo: cobrarReserva ? "Cancelar reserva" : "Anular venta",
                detalle: [
                  nombreDe(v.id_persona),
                  numerosVenta.join(", "),
                  "Importe original " + soles(importeOriginal),
                  "Recibido " + soles(bruto),
                  "Devuelto " + soles(anteriorDevuelto / 100),
                  "Devolución pendiente " + soles(anteriorPendiente / 100),
                  "Saldo de cobranza " + soles(saldo ?? 0),
                ].join(" · "),
                cuenta: {
                  id: String(v.id_venta),
                  bruto: centimos(bruto),
                  devuelto: anteriorDevuelto,
                  pendiente: anteriorPendiente,
                  disponible,
                  comprometido: anteriorDevuelto + anteriorPendiente,
                  anteriorPendiente,
                  anteriorDevuelto,
                  historial: [],
                  desembolsos: [],
                },
                motivo,
                detalles,
              });
            return (
              <details
                className="operacion-historica"
                key={clave}
                onToggle={(e) => {
                  if (!e.currentTarget.open)
                    e.currentTarget
                      .querySelector<HTMLButtonElement>('button[type="reset"]')
                      ?.click();
                }}
              >
                <summary data-operacion={tipo}>
                  <strong>{nombreParticipante}</strong> ·{" "}
                  {v.estado === "pendiente" && saldo !== null
                    ? (cobrarReserva
                        ? "Reservado"
                        : cobrado > 0
                          ? "Pago parcial"
                          : "Sin pagos") +
                      " · Saldo " +
                      soles(saldo)
                    : (v.estado === "cancelada"
                        ? tipo === "Anulados"
                          ? "Anulado"
                          : "Cancelado"
                        : v.estado === "pagada"
                          ? "Vendido"
                          : v.estado) +
                      " · " +
                      soles(Number(v.total))}
                  <small>
                    {" "}
                    · {numerosVenta.length} números ·{" "}
                    {fecha(String(v.fecha_cancelacion || v.fecha_venta))}
                  </small>
                  <VistaNumeros numeros={vistaNumeros} />
                </summary>
                <div className="detalle-operacion">
                  {telefonoParticipante && (
                    <p>Teléfono {telefonoParticipante}</p>
                  )}
                  <p>
                    {fecha(String(v.fecha_venta))}
                    {v.durante_sorteo && " · Venta en vivo"}
                  </p>
                  <p>
                    Importe original {soles(importeOriginal)}
                    {v.precio_base != null && (
                      <>
                        {" "}
                        · Precio individual histórico{" "}
                        {soles(Number(v.precio_base))}
                      </>
                    )}
                  </p>
                  {Array.isArray(v.ofertas_originales) &&
                    v.ofertas_originales.length > 0 &&
                    numerosVenta.length > 0 && (
                      <OfertasHistoricas
                        key={version}
                        id={String(v.id_venta)}
                        cantidad={numerosVenta.length}
                        importeConfirmado={importeOriginal}
                        consultar={consultarFuentes}
                      />
                    )}
                  {v.fecha_cancelacion && (
                    <p>
                      {tipo} · {fecha(String(v.fecha_cancelacion))} ·{" "}
                      {v.motivo_anulacion} · Responsable{" "}
                      {v.responsable_anulacion} · Operación {v.id_venta} ·
                      Boletos {emitidos.map((b) => b.id_boleto).join(", ")}
                    </p>
                  )}
                  <ResumenPagos
                    reserva={reservaConservada}
                    total={Number(v.total)}
                    cobrado={cobrado}
                    anulada={tipo === "Anulados"}
                    cancelada={v.estado === "cancelada"}
                    identidad={identidad}
                    cantidad={numerosVenta.length}
                    movimientos={movimientos}
                    mostrarProgreso
                  />
                  <p>
                    {v.estado === "cancelada"
                      ? "Asignación cancelada"
                      : cobrarReserva
                        ? "Número reservado"
                        : "Número asignado"}{" "}
                    · {estadoBoleto} <Ayuda tema="Emitir" />
                  </p>

                  {!emitidos.length && v.estado !== "cancelada" && (
                    <Accion
                      texto="Emitir boleto"
                      ejecutar={() =>
                        ejecutar("emitir_boletos", { p_venta: v.id_venta })
                      }
                    />
                  )}

                  {(abiertos || cobrarReserva) &&
                    v.estado === "pendiente" &&
                    saldo !== null &&
                    saldo > 0 && (
                      <FormularioAbono
                        identidad={identidad}
                        total={Number(v.total)}
                        key={saldo}
                        saldo={saldo}
                        guardar={(importe, medio, ref, solicitud) =>
                          ejecutar("confirmar_pago", {
                            p_venta: v.id_venta,
                            p_importe: importe,
                            p_medio: medio,
                            p_referencia: ref || null,
                            ...(cobrarReserva && { p_solicitud: solicitud }),
                          })
                        }
                      />
                    )}
                  {r.estado === "activa" && v.estado !== "cancelada" && (
                    <CancelarNumeros
                      venta={String(v.id_venta)}
                      lineas={lineasVenta.filter(
                        (l) => l.estado_detalle !== "cancelado",
                      )}
                      recargar={recargar}
                      confirmarBaja={disponible > 0 ? abrirDecision : undefined}
                    />
                  )}
                  {((r.estado === "activa" && v.estado !== "cancelada") ||
                    cobrarReserva) &&
                    (disponible > 0 ? (
                      <button
                        className="peligro"
                        type="button"
                        onClick={() => abrirDecision()}
                      >
                        {cobrarReserva ? "Cancelar reserva" : "Anular venta"}
                      </button>
                    ) : (
                      <Formulario
                        accion={
                          cobrarReserva ? "Cancelar reserva" : "Cancelar venta"
                        }
                        peligro
                        ayuda="Cancelar"
                        guardar={async (f) => {
                          if (
                            !confirm("¿Anular boletos y liberar estos números?")
                          )
                            throw Error(
                              cobrarReserva
                                ? "Reserva conservada."
                                : "Venta conservada.",
                            );
                          await ejecutar("cancelar_venta", {
                            p_venta: v.id_venta,
                            p_motivo: campo(f, "motivo"),
                          });
                        }}
                      >
                        <Campo titulo="Motivo de cancelación">
                          <input name="motivo" required />
                        </Campo>
                      </Formulario>
                    ))}
                  {v.estado === "cancelada" && bruto > 0 && (
                    <button
                      type="button"
                      onClick={() => abrirDevolucion(String(v.id_venta))}
                    >
                      Gestionar devoluciones
                    </button>
                  )}
                  {dev
                    .filter((d) =>
                      pagos.some(
                        (p) =>
                          p.id_pago === d.id_pago && p.id_venta === v.id_venta,
                      ),
                    )
                    .map((d) => (
                      <div key={String(d.id_devolucion)}>
                        <p>
                          Devolución {d.estado} · {soles(Number(d.importe))}
                        </p>
                        {d.estado === "pendiente" && (
                          <Accion
                            texto="Marcar dinero devuelto"
                            ejecutar={() =>
                              ejecutar("confirmar_devolucion", {
                                p_devolucion: d.id_devolucion,
                              })
                            }
                          />
                        )}
                      </div>
                    ))}
                </div>
              </details>
            );
          })}
        <footer className="pie-historial">
          <div className="estado-historial" role="status">
            <span>
              {filtradas.length
                ? `Mostrando ${desde + 1}–${hasta} de ${filtradas.length} ${filtradas.length === 1 ? "operación" : "operaciones"}.`
                : "0 operaciones encontradas."}
            </span>
            {totalPaginas > 0 && (
              <span>
                Página {actual} de {totalPaginas}.
              </span>
            )}
          </div>
          {totalPaginas > 1 && (
            <nav
              className="paginas-historial"
              aria-label="Páginas del historial"
            >
              <button
                type="button"
                aria-label="Primera página"
                disabled={actual === 1}
                onClick={() => paginarHistorial(1)}
              >
                <ChevronFirst aria-hidden="true" size={18} />
              </button>
              <button
                type="button"
                aria-label="Página anterior"
                disabled={actual === 1}
                onClick={() => paginarHistorial(actual - 1)}
              >
                <ChevronLeft aria-hidden="true" size={18} />
              </button>
              {paginasCercanas(actual, totalPaginas).map((destino) =>
                typeof destino === "number" ? (
                  <button
                    type="button"
                    key={destino}
                    aria-label={`Página ${destino}`}
                    aria-current={actual === destino ? "page" : undefined}
                    onClick={() => paginarHistorial(destino)}
                  >
                    {destino}
                  </button>
                ) : (
                  <span key={destino} aria-hidden="true">
                    …
                  </span>
                ),
              )}
              <button
                type="button"
                aria-label="Página siguiente"
                disabled={actual === totalPaginas}
                onClick={() => paginarHistorial(actual + 1)}
              >
                <ChevronRight aria-hidden="true" size={18} />
              </button>
              <button
                type="button"
                aria-label="Última página"
                disabled={actual === totalPaginas}
                onClick={() => paginarHistorial(totalPaginas)}
              >
                <ChevronLast aria-hidden="true" size={18} />
              </button>
            </nav>
          )}
        </footer>
      </section>
      {decision && (
        <Ventana titulo={decision.titulo} cerrar={() => decidir(undefined)}>
          <p>{decision.detalle}</p>
          <p>
            Al confirmar se liberarán los números y se anularán sus boletos.
          </p>
          <DecisionDevolucion
            cuenta={decision.cuenta}
            cancelar
            motivoInicial={decision.motivo}
            detalles={decision.detalles}
            alGuardar={() => {
              decidir(undefined);
              recargar();
            }}
          />
        </Ventana>
      )}
      {detalleDevolucion && (
        <Ventana
          titulo="Devoluciones de la operación"
          cerrar={() => abrirDevolucion("")}
        >
          <ConsultarDevolucion
            id={detalleDevolucion}
            rifa={r.id_rifa}
            version={version}
            recargar={recargar}
          />
        </Ventana>
      )}
    </div>
  );
}
