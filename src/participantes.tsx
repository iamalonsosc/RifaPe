import { useId, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CircleCheck,
  Hash,
  Pencil,
  Ticket,
  Trophy,
  Users,
  MessageCircle,
  Plus,
  Star,
  UserRound,
  Wallet,
} from "lucide-react";
import { Campo, Accion } from "./controles";
import { Ventana } from "./controles-financieros";
import {
  fecha,
  filas as consultarFilas,
  nombre,
  numero,
  rpc,
  soles,
  type Persona,
  type Rifa,
} from "./datos";
import {
  cargarDirectorio,
  cargarPagos,
  cargarPerfil,
  clasificaciones,
  coincidePersona,
  normalizar,
  porFecha,
  resumirPersona,
  type DestinoRifa,
  type OperacionPersona,
  type Resultado,
} from "./datos-participantes";
import { FormularioPersona } from "./formulario-persona";
import { ImagenRifa } from "./biblioteca-rifas";
import { enlaceBoleto } from "./enlaces-publicos";
import { enlaceWhatsApp, telefonoWhatsApp } from "./whatsapp";
import {
  EstadoConsulta,
  VacioCentro,
  Indicadores,
  NumerosOperacion,
  OpcionesRifa,
  PestanasCentro,
  PieCentro,
  TamanoPagina,
  useConsulta,
  usePagina,
} from "./controles-participantes";
import {
  CentroCobros,
  ConfirmarEnvio,
  HistorialRecordatorios,
  PrepararRecordatorio,
  type BorradorEnviado,
} from "./cobros-participantes";
import { cargarCobros, cargarRecordatorios, type Cobro } from "./datos-cobros";
import "./participantes.css";

function Avatar({ persona }: { persona: Persona }) {
  const palabras = nombre(persona).split(/\s+/).filter(Boolean);
  const iniciales = [
    palabras[0],
    palabras.length > 1 ? palabras.at(-1) : undefined,
  ]
    .filter(Boolean)
    .map((palabra) => Array.from(palabra!)[0])
    .join("")
    .toLocaleUpperCase("es");
  return (
    <span className="centro-avatar" aria-hidden>
      {iniciales || <UserRound size={20} />}
    </span>
  );
}

function Clase({
  clase,
  reserva,
}: {
  clase: (typeof clasificaciones)[number];
  reserva?: boolean;
}) {
  const etiqueta =
    reserva && clase === "Sin participación" ? "Con reserva" : clase;
  return (
    <span
      className="centro-clase"
      data-clase={etiqueta}
      title="Rifas distintas con compra válida. Sin participación: 0 · Nuevo: 1 · Recurrente: 2–4 · Frecuente: 5 o más"
    >
      {clase === "Frecuente" && <Star size={14} aria-hidden />}
      {etiqueta}
    </span>
  );
}

export function Contacto({
  persona,
  mensaje = "",
  texto = "WhatsApp",
  compacto = false,
}: {
  persona: Persona;
  mensaje?: string;
  texto?: string;
  compacto?: boolean;
}) {
  const tel = telefonoWhatsApp(persona.telefono);
  return tel ? (
    <a
      className="boton boton-centro centro-whatsapp"
      title={compacto ? texto : undefined}
      aria-label={compacto ? texto + " de " + nombre(persona) : undefined}
      href={enlaceWhatsApp(mensaje, tel)}
      target="_blank"
      rel="noreferrer"
    >
      <MessageCircle size={16} aria-hidden />
      {!compacto && texto}
    </a>
  ) : (
    <span className="centro-contacto-invalido">
      <button type="button" disabled>
        {texto}
      </button>
      <small>Teléfono inválido o no registrado.</small>
    </span>
  );
}

const ordenes = [
  "Más recientes",
  "Más antiguos",
  "Nombre de A a Z",
  "Nombre de Z a A",
  "Más rifas participadas",
  "Más números adquiridos",
  "Mayor importe pagado",
  "Mayor saldo pendiente",
];
const tabsPerfil = [
  "Resumen",
  "Rifas y números",
  "Pagos",
  "Premios ganados",
  "Recordatorios",
] as const;
type ResumenPersona = ReturnType<typeof resumirPersona>;
type AbrirRifa = (destino: DestinoRifa) => void;
type BoletosPerfil = Awaited<ReturnType<typeof cargarPerfil>>["boletos"];

const estados: Record<string, string> = {
  activa: "Vigente",
  convertida: "Convertida en venta",
  vencida: "Cancelada por vencimiento",
  liberada: "Cancelada",
  pagada: "Pagada",
  pendiente: "Pendiente de pago",
  cancelada: "Cancelada",
  anulada: "Anulada",
};
const estadosRifa: Record<string, string> = {
  activa: "Activa",
  en_sorteo: "En sorteo",
  terminada: "Terminada",
  anulada: "Anulada",
};

function FilaOperacion({
  op,
  rifa,
  boletos,
  abrirRifa,
  recordar,
}: {
  op: OperacionPersona;
  rifa?: Rifa;
  boletos: BoletosPerfil;
  abrirRifa?: AbrirRifa;
  recordar?: () => void;
}) {
  const baja =
    ["anulada", "cancelada", "vencida", "liberada"].includes(op.estado) ||
    rifa?.estado === "anulada";
  const reserva = op.tipo === "Reserva";
  const vigente = reserva && op.estado === "activa" && !baja;
  const tipo = vigente
    ? "reservado"
    : op.tipo === "Venta" && op.estado === "pagada" && !baja
      ? "pagada"
      : undefined;
  const boleto = tipo
    ? boletos.find((b) => b.id_rifa === op.idRifa && b.estado === "emitido")
    : undefined;
  const numerosVigentes = new Set(
    boleto?.estados_numeros
      ?.filter((n) => n.estado_numero === tipo)
      .map((n) => n.numero),
  );
  const emisiones = new Map<number, string>();
  let numeroCompartir: number | undefined;
  for (const b of op.emisiones ?? []) {
    if (b.numero == null) continue;
    if (
      b.estado === "emitido" &&
      op.numeros.includes(b.numero) &&
      numerosVigentes.has(b.numero)
    ) {
      emisiones.set(
        b.numero,
        vigente ? "Comprobante de reserva" : "Boleto pagado",
      );
      numeroCompartir ??= b.numero;
    } else if (!emisiones.has(b.numero)) {
      emisiones.set(
        b.numero,
        b.estado === "anulado" || baja ? "Anulado" : "Emisión histórica",
      );
    }
  }
  const mostrarPago = !baja && op.estado !== "convertida";
  return (
    <article className="centro-fila centro-operacion">
      <div className="centro-operacion-cabecera">
        {rifa && (
          <div className="centro-foto">
            <ImagenRifa url={rifa.imagen_premio_url} />
          </div>
        )}
        <div>
          <strong>{rifa?.nombre || "Rifa"}</strong>
          {rifa && (
            <small>
              Sorteo {fecha(rifa.fecha_sorteo)} ·{" "}
              {estadosRifa[rifa.estado] ?? rifa.estado}
            </small>
          )}
        </div>
        <span
          className="centro-etiqueta"
          data-tono={
            baja
              ? "baja"
              : vigente || op.estado === "pendiente"
                ? "saldo"
                : op.estado === "pagada"
                  ? "exito"
                  : undefined
          }
        >
          {vigente
            ? "Reserva vigente"
            : op.estado === "pendiente" && op.abonado > 0
              ? "Pago parcial"
              : (estados[op.estado] ?? op.estado)}
        </span>
      </div>
      <div>
        <small>{reserva ? "Números reservados" : "Números asociados"}</small>
        <NumerosOperacion numeros={op.numeros} />
        {op.motivo && <small>{op.motivo}</small>}
      </div>
      {op.total != null && (
        <dl className="centro-metricas centro-importes">
          <div>
            <dt>Importe total</dt>
            <dd>{soles(op.total)}</dd>
            {op.totalHistorico != null && op.totalHistorico !== op.total && (
              <small>Original {soles(op.totalHistorico)}</small>
            )}
          </div>
          {mostrarPago && (
            <>
              <div>
                <dt>Abonado</dt>
                <dd>{soles(op.abonado)}</dd>
              </div>
              <div>
                <dt>Saldo pendiente</dt>
                <dd data-tono={op.saldo > 0 ? "saldo" : undefined}>
                  {soles(op.saldo)}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
      <div className="centro-operacion-fechas">
        <span>
          <CalendarDays size={15} aria-hidden /> Registro{" "}
          {fecha(op.registro ?? op.fecha)}
        </span>
        {reserva && (
          <span>
            {op.vencimientoSuspendido
              ? "Vencimiento automático suspendido"
              : op.vencimiento
                ? "Vencimiento " + fecha(op.vencimiento)
                : "Reserva sin vencimiento"}
          </span>
        )}
      </div>
      {emisiones.size > 0 && (
        <details className="centro-boletos">
          <summary>Números del boleto ({emisiones.size})</summary>
          <ul>
            {[...emisiones]
              .sort(([a], [b]) => a - b)
              .map(([n, estado]) => (
                <li key={n}>
                  <span>
                    <Ticket size={15} aria-hidden /> N.º {numero(n)}
                  </span>
                  <span
                    className="centro-etiqueta"
                    data-tono={
                      estado === "Anulado"
                        ? "baja"
                        : estado === "Comprobante de reserva"
                          ? "saldo"
                          : estado === "Boleto pagado"
                            ? "exito"
                            : undefined
                    }
                  >
                    {estado}
                  </span>
                </li>
              ))}
          </ul>
        </details>
      )}
      {rifa && abrirRifa && (
        <div className="acciones">
          <button
            className={vigente ? "principal" : undefined}
            onClick={() =>
              abrirRifa({
                id: op.idRifa,
                pestana: "Números y ventas",
                operacion: op.clave,
              })
            }
          >
            {vigente ? "Gestionar reserva" : "Ver operación"}
          </button>
          <button onClick={() => abrirRifa({ id: op.idRifa })}>
            Consultar rifa
          </button>
          {recordar && (
            <button className="centro-recordar" onClick={recordar}>
              <Bell size={15} aria-hidden /> Recordar pago
            </button>
          )}
          {boleto && numeroCompartir != null && (
            <>
              <a
                className="boton boton-centro"
                href={enlaceBoleto(boleto.token_grupo)}
                target="_blank"
                rel="noreferrer"
              >
                {vigente ? "Ver comprobante de reserva" : "Ver boleto emitido"}
              </a>
              {boleto.compartible && (
                <button
                  onClick={() =>
                    abrirRifa({
                      id: op.idRifa,
                      pestana: "Boletos",
                      compartir: {
                        persona: op.idPersona,
                        numero: numeroCompartir,
                      },
                    })
                  }
                >
                  {vigente ? "Compartir comprobante" : "Compartir boleto"}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </article>
  );
}

function TarjetaPremio({
  premio,
  rifa,
  persona,
  abrirRifa,
}: {
  premio: Resultado;
  rifa?: Rifa;
  persona: Persona;
  abrirRifa: AbrirRifa;
}) {
  const n = numero(premio.extraccion_sorteo.numero_rifa.numero);
  const [error, fallo] = useState(false);
  return (
    <article className="centro-fila centro-premio">
      <img
        src={
          !error && premio.premio_rifa.imagen_url
            ? premio.premio_rifa.imagen_url
            : "/regalo-sorpresa.svg"
        }
        alt=""
        loading="lazy"
        onError={() => fallo(true)}
      />
      <div>
        <strong>{premio.premio_rifa.nombre}</strong>
        <small>
          {rifa?.nombre || "Rifa"} · Número ganador {n}
          {rifa?.estado === "anulada" && " · Rifa anulada"}
        </small>
        <small>
          {fecha(premio.fecha_resultado)}
          {premio.premio_rifa.es_sorpresa ? " · Premio sorpresa" : ""}
        </small>
        <span className="centro-etiqueta" data-tono="premio">
          Premio adjudicado
        </span>
      </div>
      <div className="acciones">
        {rifa && (
          <button
            onClick={() => abrirRifa({ id: rifa.id_rifa, pestana: "Sorteo" })}
          >
            Consultar rifa
          </button>
        )}
        <Contacto
          persona={persona}
          texto="Felicitar por WhatsApp"
          mensaje={`¡Felicitaciones, ${nombre(persona)}! Tu número ${n} ganó ${premio.premio_rifa.nombre}${rifa ? " en " + rifa.nombre : ""}.`}
        />
      </div>
    </article>
  );
}

function OperacionesPerfil({
  recordarOperacion,
  operaciones,
  boletos,
  rifas,
  abrirRifa,
}: {
  recordarOperacion?: (op: OperacionPersona) => (() => void) | undefined;
  operaciones: OperacionPersona[];
  boletos: BoletosPerfil;
  rifas: Map<string, Rifa>;
  abrirRifa?: AbrirRifa;
}) {
  const pag = usePagina("operaciones");
  const [rifa, cambiarRifa] = useState(""),
    [estado, cambiarEstado] = useState("");
  const filtradas = operaciones.filter(
    (op) => (!rifa || op.idRifa === rifa) && (!estado || op.estado === estado),
  );
  return (
    <>
      <div className="centro-filtros">
        <Campo titulo="Rifa">
          <select
            value={rifa}
            onChange={(e) => {
              cambiarRifa(e.target.value);
              pag.cambiar(1);
            }}
          >
            <OpcionesRifa rifas={rifas} />
          </select>
        </Campo>
        <Campo titulo="Estado de la operación">
          <select
            value={estado}
            onChange={(e) => {
              cambiarEstado(e.target.value);
              pag.cambiar(1);
            }}
          >
            <option value="">Todos los estados</option>
            {Object.entries(estados).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </Campo>
        <TamanoPagina pag={pag} />
      </div>
      {pag.visibles(filtradas).map((op) => (
        <FilaOperacion
          key={op.clave}
          op={op}
          rifa={rifas.get(op.idRifa)}
          boletos={boletos}
          recordar={recordarOperacion?.(op)}
          abrirRifa={abrirRifa}
        />
      ))}
      {!filtradas.length && (
        <VacioCentro
          titulo="Sin operaciones"
          descripcion={
            operaciones.length
              ? "Ajusta los filtros para ver otras operaciones."
              : "Aquí aparecerán las ventas y reservas de la persona."
          }
        />
      )}
      <PieCentro
        pag={pag}
        cantidad={filtradas.length}
        singular="operación"
        plural="operaciones"
      />
    </>
  );
}

function PremiosPerfil({
  premios,
  rifas,
  persona,
  abrirRifa,
}: {
  premios: Resultado[];
  rifas: Map<string, Rifa>;
  persona: Persona;
  abrirRifa: AbrirRifa;
}) {
  const pag = usePagina("premios");
  return (
    <>
      <div className="centro-filtros">
        <TamanoPagina pag={pag} />
      </div>
      {pag.visibles(premios).map((premio) => (
        <TarjetaPremio
          key={premio.id_resultado}
          premio={premio}
          persona={persona}
          rifa={rifas.get(premio.sorteo.id_rifa)}
          abrirRifa={abrirRifa}
        />
      ))}
      {!premios.length && (
        <VacioCentro
          titulo="Sin premios ganados"
          descripcion="Aquí aparecerán los premios adjudicados a esta persona."
        />
      )}
      <PieCentro
        pag={pag}
        cantidad={premios.length}
        singular="premio"
        plural="premios"
      />
    </>
  );
}

function PagosPerfil({
  id,
  operaciones,
  rifas,
  version,
  recargar,
  abrirRifa,
}: {
  id: string;
  operaciones: OperacionPersona[];
  rifas: Map<string, Rifa>;
  version: number;
  recargar: () => void;
  abrirRifa: AbrirRifa;
}) {
  const consulta = useConsulta(() => cargarPagos(id), `${id}:${version}`);
  const pag = usePagina("pagos");
  if (!consulta?.datos)
    return <EstadoConsulta estado={consulta} reintentar={recargar} />;
  const [pagos, reembolsos, desembolsos] = consulta.datos;
  const porVenta = new Map(
    operaciones.filter((op) => op.tipo === "Venta").map((op) => [op.id, op]),
  );
  const pagosPorId = new Map(pagos.map((p) => [p.id_pago, p]));
  const movimientos = [
    ...pagos.map((p) => ({
      clave: p.id_pago,
      venta: p.id_venta,
      importe: p.importe,
      fecha: p.fecha_pago,
      descripcion: `${p.importe < p.total_historico ? "Abono" : "Pago"} · ${p.medio_pago}${p.referencia ? " · " + p.referencia : ""} · Total histórico ${soles(p.total_historico)}`,
    })),
    ...reembolsos.map((d) => ({
      clave: d.id_devolucion,
      venta: pagosPorId.get(d.id_pago)?.id_venta,
      importe: d.importe,
      fecha: d.fecha_devolucion,
      descripcion:
        d.estado === "realizada"
          ? "Devolución realizada"
          : "Devolución pendiente",
    })),
    ...desembolsos.map((d) => ({
      clave: d.id_movimiento,
      venta: d.compromiso_devolucion.id_venta,
      importe: d.importe,
      fecha: d.fecha_efectiva,
      descripcion: "Desembolso de devolución",
    })),
  ].sort(
    (a, b) => porFecha(a.fecha, b.fecha) || a.clave.localeCompare(b.clave),
  );
  return (
    <>
      <div className="centro-filtros">
        <TamanoPagina pag={pag} />
      </div>
      {movimientos.length ? (
        <div
          className="centro-tabla-pagos"
          role="table"
          aria-label="Historial de pagos"
        >
          <div className="centro-movimiento centro-pagos-cabecera" role="row">
            {["Fecha y rifa", "Movimiento", "Importe", "Acciones"].map((t) => (
              <span key={t} role="columnheader">
                {t}
              </span>
            ))}
          </div>
          {pag.visibles(movimientos).map((mov) => {
            const op = mov.venta ? porVenta.get(mov.venta) : undefined;
            return (
              <div className="centro-movimiento" role="row" key={mov.clave}>
                <div role="cell">
                  <strong>
                    {op ? (rifas.get(op.idRifa)?.nombre ?? "Rifa") : "Rifa"}
                  </strong>
                  <small>
                    {mov.fecha ? fecha(mov.fecha) : "Sin fecha registrada"}
                  </small>
                </div>
                <div role="cell">
                  {mov.descripcion}
                  {op && <small>{estados[op.estado] ?? op.estado}</small>}
                </div>
                <strong role="cell">{soles(mov.importe)}</strong>
                <div role="cell">
                  {op && rifas.has(op.idRifa) && (
                    <button
                      onClick={() =>
                        abrirRifa({
                          id: op.idRifa,
                          pestana: "Números y ventas",
                          operacion: op.clave,
                        })
                      }
                    >
                      Consultar pagos
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <VacioCentro
          titulo="Sin pagos registrados"
          descripcion="Aquí aparecerán los pagos, abonos y devoluciones de la persona."
        />
      )}
      <PieCentro
        pag={pag}
        cantidad={movimientos.length}
        singular="movimiento"
        plural="movimientos"
      />
    </>
  );
}

function Perfil({
  resumen,
  rifas,
  version,
  recargar,
  volver,
  textoVolver = "Volver al directorio",
  editar,
  abrirRifa,
  recordar,
  recordarOperacion,
  historial,
}: {
  resumen: ResumenPersona;
  rifas: Map<string, Rifa>;
  version: number;
  recargar: () => void;
  volver: () => void;
  textoVolver?: string;
  editar: () => void;
  abrirRifa: AbrirRifa;
  recordar?: () => void;
  recordarOperacion?: (op: OperacionPersona) => (() => void) | undefined;
  historial?: ReactNode;
}) {
  const {
    persona,
    clase,
    participadas,
    numeros,
    premios,
    pagado,
    saldo,
    reservas,
  } = resumen;
  const [tab, seleccionar] = useState<(typeof tabsPerfil)[number]>("Resumen");
  const consulta = useConsulta(
    () => cargarPerfil(persona.id_persona, rifas),
    `${persona.id_persona}:${version}`,
  );
  const ficha = consulta?.datos;
  return (
    <>
      <div className="centro-ruta">
        <button onClick={volver}>
          <ArrowLeft size={16} aria-hidden /> {textoVolver}
        </button>
        <span>Participantes / {nombre(persona)}</span>
      </div>
      <header className="centro-cabecera centro-cabecera-perfil">
        <div className="centro-identidad">
          <Avatar persona={persona} />
          <div>
            <h1 tabIndex={-1} id="titulo-perfil-participante">
              {nombre(persona)}
            </h1>
            <p>
              {persona.telefono || "Sin teléfono"}
              {persona.fecha_creacion && (
                <> · Registro {fecha(persona.fecha_creacion)}</>
              )}
            </p>
            <div className="centro-etiquetas">
              <Clase clase={clase} reserva={reservas > 0} />
              {reservas > 0 && clase !== "Sin participación" && (
                <span className="centro-etiqueta" data-tono="saldo">
                  Con reserva vigente
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="acciones">
          <button onClick={editar}>
            <Pencil size={15} aria-hidden /> Editar datos
          </button>
          <Contacto persona={persona} />
          {recordar && (
            <button className="centro-recordar" onClick={recordar}>
              <Bell size={16} aria-hidden /> Recordar pago
            </button>
          )}
        </div>
      </header>
      <Indicadores
        items={[
          {
            titulo: "Rifas participadas",
            icono: Ticket,
            valor: participadas.size,
          },
          { titulo: "Números adquiridos", icono: Hash, valor: numeros },
          {
            titulo: "Premios ganados",
            icono: Trophy,
            tono: "premio",
            valor: premios,
          },
          { titulo: "Total pagado", icono: CircleCheck, valor: soles(pagado) },
          {
            titulo: "Saldo pendiente",
            icono: Wallet,
            tono: saldo > 0 ? "saldo" : undefined,
            valor: soles(saldo),
          },
          {
            titulo: "Reservas vigentes",
            icono: CalendarDays,
            tono: reservas > 0 ? "saldo" : undefined,
            valor: reservas,
          },
        ]}
      />
      <PestanasCentro
        opciones={tabsPerfil}
        activa={tab}
        cambiar={seleccionar}
        etiqueta="Historial del participante"
      />
      {tab === "Recordatorios" ? (
        (historial ?? <p>Sin recordatorios registrados.</p>)
      ) : !ficha ? (
        <EstadoConsulta estado={consulta} reintentar={recargar} />
      ) : tab === "Rifas y números" ? (
        <OperacionesPerfil
          operaciones={ficha.operaciones}
          boletos={ficha.boletos}
          recordarOperacion={recordarOperacion}
          rifas={rifas}
          abrirRifa={abrirRifa}
        />
      ) : tab === "Pagos" ? (
        <PagosPerfil
          id={persona.id_persona}
          operaciones={ficha.operaciones}
          rifas={rifas}
          version={version}
          recargar={recargar}
          abrirRifa={abrirRifa}
        />
      ) : tab === "Premios ganados" ? (
        <PremiosPerfil
          premios={ficha.premios}
          persona={persona}
          rifas={rifas}
          abrirRifa={abrirRifa}
        />
      ) : (
        <div className="centro-resumen">
          <section>
            <h2>Actividad reciente</h2>
            {ficha.operaciones.length ? (
              ficha.operaciones
                .slice(0, 3)
                .map((op) => (
                  <FilaOperacion
                    key={op.clave}
                    op={op}
                    rifa={rifas.get(op.idRifa)}
                    boletos={ficha.boletos}
                    recordar={recordarOperacion?.(op)}
                    abrirRifa={abrirRifa}
                  />
                ))
            ) : (
              <p>Sin movimientos registrados.</p>
            )}
            <button onClick={() => seleccionar("Rifas y números")}>
              Ver rifas y números
            </button>
          </section>
          <section>
            <h2>Pagos pendientes</h2>
            <p>
              {saldo > 0
                ? `Saldo exigible ${soles(saldo)}.`
                : "Sin pagos pendientes."}
            </p>
            <button onClick={() => seleccionar("Pagos")}>
              Consultar pagos
            </button>
          </section>
          <section>
            <h2>Últimas participaciones</h2>
            {participadas.size ? (
              <ul>
                {[
                  ...new Set(
                    ficha.operaciones
                      .filter(
                        (op) =>
                          op.tipo === "Venta" &&
                          ["pagada", "pendiente"].includes(op.estado) &&
                          participadas.has(op.idRifa),
                      )
                      .map((op) => op.idRifa),
                  ),
                ]
                  .slice(0, 3)
                  .map((id) => (
                    <li key={id}>
                      <button onClick={() => abrirRifa({ id })}>
                        {rifas.get(id)?.nombre || "Consultar rifa"}
                      </button>
                    </li>
                  ))}
              </ul>
            ) : (
              <p>Sin compras válidas registradas.</p>
            )}
          </section>
          <section>
            <h2>Últimos premios</h2>
            {ficha.premios.length ? (
              ficha.premios
                .slice(0, 2)
                .map((premio) => (
                  <TarjetaPremio
                    key={premio.id_resultado}
                    premio={premio}
                    persona={persona}
                    rifa={rifas.get(premio.sorteo.id_rifa)}
                    abrirRifa={abrirRifa}
                  />
                ))
            ) : (
              <p>Sin premios ganados.</p>
            )}
            <button onClick={() => seleccionar("Premios ganados")}>
              Ver premios ganados
            </button>
          </section>
        </div>
      )}
    </>
  );
}

const tabsCentro = [
  "Directorio",
  "Cobros pendientes",
  "Recordatorios",
] as const;

export function Participantes({
  cuenta,
  rifas,
  version,
  ahora,
  recargar,
  abrirRifa,
  perfilInicial,
  volverAReportes,
}: {
  cuenta: string;
  rifas: Map<string, Rifa>;
  version: number;
  ahora: number;
  recargar: () => void;
  abrirRifa: AbrirRifa;
  perfilInicial?: string;
  volverAReportes?: () => void;
}) {
  const consulta = useConsulta(cargarDirectorio, version, true);
  const cobros = useConsulta(cargarCobros, version, true);
  const recordatorios = useConsulta(cargarRecordatorios, version, true);
  const historial = useMemo(
    () =>
      recordatorios?.datos
        ?.slice()
        .sort(
          (a, b) =>
            porFecha(a.fecha_confirmacion, b.fecha_confirmacion) ||
            a.id_recordatorio.localeCompare(b.id_recordatorio),
        ),
    [recordatorios],
  );
  const [tab, cambiarTab] = useState<(typeof tabsCentro)[number]>("Directorio");
  const [reserva, recordar] = useState<Cobro>();
  const [elegirReserva, mostrarReservas] = useState(false);
  const claveBorrador = "recordatorio-pago:" + cuenta;
  const [borrador, guardarBorrador] = useState<BorradorEnviado | undefined>(
    () => {
      try {
        const guardado = sessionStorage.getItem(claveBorrador);
        return guardado ? JSON.parse(guardado) : undefined;
      } catch {
        return undefined;
      }
    },
  );
  const [aviso, avisar] = useState("");
  function modificarBorrador(dato?: BorradorEnviado) {
    // La solicitud se conserva al reintentar una confirmación tras recargar.
    try {
      if (dato) sessionStorage.setItem(claveBorrador, JSON.stringify(dato));
      else sessionStorage.removeItem(claveBorrador);
    } catch {
      // La confirmación sigue disponible mientras la pantalla esté abierta.
    }
    guardarBorrador(dato);
  }
  const [busca, buscar] = useState(""),
    [clase, cambiarClase] = useState(""),
    [saldo, cambiarSaldo] = useState(""),
    [ganador, filtrarGanador] = useState(false),
    [rifa, cambiarRifa] = useState(""),
    [orden, ordenar] = useState(ordenes[0]);
  const [perfil, seleccionar] = useState(perfilInicial),
    [editor, editar] = useState<"nuevo" | "editar">(),
    [salto, guardarSalto] = useState(0);
  const pag = usePagina("directorio");
  const idDirectorio = useId();
  function abrirPerfil(id: string) {
    if (!perfil) guardarSalto(window.scrollY);
    seleccionar(id);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document
        .getElementById("titulo-perfil-participante")
        ?.focus({ preventScroll: true });
    });
  }
  function volver() {
    seleccionar(undefined);
    requestAnimationFrame(() => {
      document.getElementById(idDirectorio)?.focus({ preventScroll: true });
      window.scrollTo(0, salto);
    });
  }
  const datos = consulta?.datos;
  const filas = useMemo(
    () =>
      datos
        ? datos.personas.map((p) => resumirPersona(p, datos, rifas, ahora))
        : [],
    [datos, rifas, ahora],
  );
  const mapaPersonas = useMemo(
    () => new Map(datos?.personas.map((p) => [p.id_persona, p])),
    [datos],
  );
  const actual = filas.find((f) => f.persona.id_persona === perfil);
  const reservasPersona =
    actual &&
    cobros?.datos?.filter((c) => c.id_persona === actual.persona.id_persona);
  const historialPara = (idPersona?: string) =>
    historial && !recordatorios?.error ? (
      <HistorialRecordatorios
        historial={historial}
        personas={mapaPersonas}
        rifas={rifas}
        abrirRifa={abrirRifa}
        idPersona={idPersona}
      />
    ) : (
      <EstadoConsulta estado={recordatorios} reintentar={recargar} />
    );
  const termino = normalizar(busca);
  const filtradas = filas.filter(
    (f) =>
      coincidePersona(f.persona, termino) &&
      (!clase || clase === f.clase) &&
      (!saldo || (saldo === "con" ? f.saldo > 0 : f.saldo <= 0)) &&
      (!ganador || f.premios > 0) &&
      (!rifa || f.rifas.has(rifa)),
  );
  filtradas.sort((a, b) => {
    const alfabetico = nombre(a.persona).localeCompare(nombre(b.persona), "es");
    const reciente = porFecha(
      a.persona.fecha_creacion,
      b.persona.fecha_creacion,
    );
    const criterios = [
      reciente,
      -reciente,
      alfabetico,
      -alfabetico,
      b.participadas.size - a.participadas.size,
      b.numeros - a.numeros,
      b.pagado - a.pagado,
      b.saldo - a.saldo,
    ];
    return (
      criterios[ordenes.indexOf(orden)] ||
      alfabetico ||
      a.persona.id_persona.localeCompare(b.persona.id_persona)
    );
  });
  return (
    <section className="centro-participantes">
      {aviso && <p role="status">{aviso}</p>}
      {consulta?.error && datos && (
        <EstadoConsulta estado={consulta} reintentar={recargar} />
      )}
      {perfil && !actual && !datos ? (
        <EstadoConsulta estado={consulta} reintentar={recargar} />
      ) : actual ? (
        <Perfil
          key={actual.persona.id_persona}
          resumen={actual}
          rifas={rifas}
          version={version}
          recargar={recargar}
          volver={volverAReportes ?? volver}
          textoVolver={volverAReportes ? "Volver a Reportes" : undefined}
          editar={() => editar("editar")}
          abrirRifa={abrirRifa}
          historial={historialPara(actual.persona.id_persona)}
          recordarOperacion={(op) => {
            const cobro =
              historial &&
              telefonoWhatsApp(actual.persona.telefono) &&
              reservasPersona?.find((c) =>
                c.id_venta
                  ? op.tipo === "Venta" && c.id_venta === op.id
                  : op.tipo === "Reserva" && c.id_reserva === op.id,
              );
            return cobro ? () => recordar(cobro) : undefined;
          }}
          recordar={
            reservasPersona?.length &&
            historial &&
            telefonoWhatsApp(actual.persona.telefono)
              ? () => {
                  if (reservasPersona.length === 1)
                    recordar(reservasPersona[0]);
                  else mostrarReservas(true);
                }
              : undefined
          }
        />
      ) : (
        <>
          <header className="centro-cabecera">
            <div>
              <h1 tabIndex={-1} id={idDirectorio}>
                Participantes
              </h1>
              <p>Gestiona tu comunidad, sus pagos y participaciones.</p>
            </div>
            <button
              className="principal"
              disabled={!datos || !!consulta?.error}
              onClick={() => editar("nuevo")}
            >
              <Plus size={17} aria-hidden /> Nuevo participante
            </button>
          </header>
          <PestanasCentro
            opciones={tabsCentro}
            activa={tab}
            cambiar={cambiarTab}
            etiqueta="Gestión de participantes"
          />
          {tab === "Recordatorios" ? (
            historialPara()
          ) : tab === "Cobros pendientes" ? (
            datos && cobros?.datos ? (
              <>
                {(recordatorios?.error || recordatorios?.cargando) && (
                  <EstadoConsulta
                    estado={recordatorios}
                    reintentar={recargar}
                  />
                )}
                {(cobros.error || cobros.cargando) && (
                  <EstadoConsulta estado={cobros} reintentar={recargar} />
                )}
                <div
                  className="centro-seccion"
                  hidden={!!cobros.error || cobros.cargando}
                >
                  <CentroCobros
                    disponibles={cobros.datos}
                    personas={mapaPersonas}
                    rifas={rifas}
                    recordatorios={
                      recordatorios?.error || recordatorios?.cargando
                        ? undefined
                        : historial
                    }
                    ahora={ahora}
                    abrirRifa={abrirRifa}
                    abrirPerfil={abrirPerfil}
                    recordar={recordar}
                    recargar={recargar}
                  />
                </div>
              </>
            ) : (
              <EstadoConsulta
                estado={consulta?.error ? consulta : cobros}
                reintentar={recargar}
              />
            )
          ) : datos ? (
            <>
              <Indicadores
                items={[
                  {
                    titulo: "Participantes registrados",
                    icono: Users,
                    valor: filas.length,
                  },
                  {
                    titulo: "Participantes frecuentes",
                    icono: Star,
                    tono: "frecuente",
                    valor: filas.filter((p) => p.clase === "Frecuente").length,
                    activo: clase === "Frecuente",
                    activar: () => {
                      cambiarClase(clase === "Frecuente" ? "" : "Frecuente");
                      pag.cambiar(1);
                    },
                  },
                  {
                    titulo: "Participantes con saldo pendiente",
                    icono: Wallet,
                    tono: "saldo",
                    valor: filas.filter((p) => p.saldo > 0).length,
                    activo: saldo === "con",
                    activar: () => {
                      cambiarSaldo(saldo === "con" ? "" : "con");
                      pag.cambiar(1);
                    },
                  },
                  {
                    titulo: "Participantes ganadores",
                    icono: Trophy,
                    tono: "premio",
                    valor: filas.filter((p) => p.premios > 0).length,
                    activo: ganador,
                    activar: () => {
                      filtrarGanador(!ganador);
                      pag.cambiar(1);
                    },
                  },
                ]}
              />
              <div className="centro-filtros">
                <Campo titulo="Buscar por nombre o teléfono">
                  <input
                    type="search"
                    value={busca}
                    onChange={(e) => {
                      buscar(e.target.value);
                      pag.cambiar(1);
                    }}
                  />
                </Campo>
                <Campo titulo="Clasificación">
                  <select
                    value={clase}
                    onChange={(e) => {
                      cambiarClase(e.target.value);
                      pag.cambiar(1);
                    }}
                  >
                    <option value="">Todas las clasificaciones</option>
                    {clasificaciones.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Campo>
                <Campo titulo="Saldo">
                  <select
                    value={saldo}
                    onChange={(e) => {
                      cambiarSaldo(e.target.value);
                      pag.cambiar(1);
                    }}
                  >
                    <option value="">Todos los saldos</option>
                    <option value="con">Con saldo pendiente</option>
                    <option value="sin">Sin saldo pendiente</option>
                  </select>
                </Campo>
                <Campo titulo="Rifa">
                  <select
                    value={rifa}
                    onChange={(e) => {
                      cambiarRifa(e.target.value);
                      pag.cambiar(1);
                    }}
                  >
                    <OpcionesRifa rifas={rifas} />
                  </select>
                </Campo>
                <Campo titulo="Ordenar">
                  <select
                    value={orden}
                    title="Recientes y antiguos usan la fecha de registro"
                    onChange={(e) => {
                      ordenar(e.target.value);
                      pag.cambiar(1);
                    }}
                  >
                    {ordenes.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </Campo>
                <TamanoPagina pag={pag} />
              </div>
              {filtradas.length ? (
                <div
                  className="centro-directorio"
                  role="table"
                  aria-label="Directorio de participantes"
                >
                  <div className="centro-directorio-cabecera" role="row">
                    {[
                      "Participante",
                      "Clasificación",
                      "Rifas",
                      "Números",
                      "Pagado",
                      "Saldo",
                      "Acciones",
                    ].map((t) => (
                      <span key={t} role="columnheader">
                        {t}
                      </span>
                    ))}
                  </div>
                  {pag
                    .visibles(filtradas)
                    .map(
                      ({
                        persona,
                        clase,
                        participadas,
                        numeros,
                        pagado,
                        saldo,
                        reservas,
                      }) => (
                        <div
                          className="centro-persona"
                          key={persona.id_persona}
                          role="row"
                        >
                          <div className="centro-identidad" role="cell">
                            <Avatar persona={persona} />
                            <div>
                              <strong title={nombre(persona)}>
                                {nombre(persona)}
                              </strong>
                              <small>
                                {persona.telefono || "Sin teléfono"}
                              </small>
                            </div>
                          </div>
                          <div role="cell">
                            <Clase clase={clase} reserva={reservas > 0} />
                          </div>
                          {[
                            ["Rifas", participadas.size],
                            ["Números", numeros],
                            ["Pagado", soles(pagado)],
                            ["Saldo", soles(saldo)],
                          ].map(([t, v]) => (
                            <div
                              role="cell"
                              key={t}
                              className="centro-dato-directorio"
                              data-tono={
                                t === "Saldo" && saldo > 0 ? "saldo" : undefined
                              }
                            >
                              <span className="centro-etiqueta-dato">{t}</span>
                              <span>{v}</span>
                            </div>
                          ))}
                          <div className="acciones" role="cell">
                            <button
                              type="button"
                              aria-label={"Consultar a " + nombre(persona)}
                              onClick={() => abrirPerfil(persona.id_persona)}
                            >
                              Ver perfil
                            </button>
                            {telefonoWhatsApp(persona.telefono) && (
                              <Contacto persona={persona} compacto />
                            )}
                          </div>
                        </div>
                      ),
                    )}
                </div>
              ) : (
                <VacioCentro
                  titulo={
                    filas.length ? "Sin coincidencias" : "Directorio vacío"
                  }
                  descripcion={
                    filas.length
                      ? "Prueba con otra búsqueda o ajusta los filtros."
                      : "Registra a tu primer participante para comenzar."
                  }
                />
              )}
              <PieCentro
                pag={pag}
                cantidad={filtradas.length}
                singular="participante"
                plural="participantes"
              />
            </>
          ) : (
            <EstadoConsulta estado={consulta} reintentar={recargar} />
          )}
        </>
      )}
      {elegirReserva && reservasPersona && (
        <Ventana titulo="Elegir reserva" cerrar={() => mostrarReservas(false)}>
          {reservasPersona.map((c) => (
            <p key={c.id_reserva}>
              <button
                onClick={() => {
                  mostrarReservas(false);
                  recordar(c);
                }}
              >
                {rifas.get(c.id_rifa)?.nombre ?? "Rifa"} · {soles(c.saldo)} ·{" "}
                {c.numeros.length} números · {fecha(c.fecha_creacion)}
              </button>
            </p>
          ))}
        </Ventana>
      )}
      {reserva && (
        <PrepararRecordatorio
          id={reserva.id_reserva}
          previo={historial?.find((r) => r.id_reserva === reserva.id_reserva)}
          cerrar={() => recordar(undefined)}
          alAbrir={(dato) => {
            modificarBorrador(dato);
            recordar(undefined);
          }}
        />
      )}
      {borrador && (
        <ConfirmarEnvio
          borrador={borrador}
          cerrar={() => modificarBorrador()}
          guardado={() => {
            modificarBorrador();
            avisar("Recordatorio confirmado y registrado.");
            recargar();
          }}
        />
      )}
      {editor && datos && (
        <Ventana
          titulo={
            editor === "nuevo" ? "Nuevo participante" : "Editar participante"
          }
          cerrar={() => editar(undefined)}
        >
          <FormularioPersona
            actual={editor === "editar" ? actual?.persona : undefined}
            participaciones={
              new Map(
                filas.map((f) => [f.persona.id_persona, f.participadas.size]),
              )
            }
            cancelar={() => editar(undefined)}
            consultar={(p) => {
              editar(undefined);
              abrirPerfil(p.id_persona);
            }}
            alGuardar={(p) => {
              editar(undefined);
              abrirPerfil(p.id_persona);
              recargar();
            }}
          />
          {editor === "editar" && actual && (
            <Accion
              peligro
              texto="Eliminar participante"
              ejecutar={async () => {
                if (
                  !confirm(
                    `¿Eliminar a ${nombre(actual.persona)} del directorio?`,
                  )
                )
                  return;
                await rpc("eliminar_persona", {
                  p_persona: actual.persona.id_persona,
                });
                editar(undefined);
                volver();
                recargar();
              }}
            />
          )}
        </Ventana>
      )}
    </section>
  );
}

export function VistaPreviaParticipante({
  persona,
  cerrar,
}: {
  persona: Persona;
  cerrar: () => void;
}) {
  const [intento, reintentar] = useState(0);
  const consulta = useConsulta(async () => {
    const datosRifas = await consultarFilas<Rifa>(
      "rifa",
      undefined,
      "id_rifa",
      "id_rifa,nombre,estado,fecha_sorteo,imagen_premio_url",
    );
    const rifas = new Map(datosRifas.map((r) => [r.id_rifa, r]));
    return { rifas, ...(await cargarPerfil(persona.id_persona, rifas)) };
  }, intento);
  return (
    <Ventana titulo={nombre(persona)} cerrar={cerrar}>
      <p>
        {persona.telefono || "Sin teléfono registrado"}
        {persona.fecha_creacion && (
          <> · Registro {fecha(persona.fecha_creacion)}</>
        )}
      </p>
      {consulta?.datos ? (
        <>
          <h3>Rifas y números</h3>
          <OperacionesPerfil
            operaciones={consulta.datos.operaciones}
            boletos={consulta.datos.boletos}
            rifas={consulta.datos.rifas}
          />
        </>
      ) : (
        <EstadoConsulta
          estado={consulta}
          reintentar={() => reintentar(intento + 1)}
        />
      )}
    </Ventana>
  );
}
