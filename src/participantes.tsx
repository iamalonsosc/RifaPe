import { useId, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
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
  type BoletoExistente,
} from "./datos-participantes";
import { FormularioPersona } from "./formulario-persona";
import { ImagenRifa } from "./biblioteca-rifas";
import { enlaceBoleto } from "./enlaces-publicos";
import { enlaceWhatsApp, telefonoWhatsApp } from "./whatsapp";
import {
  EstadoConsulta,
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

function Clase({ clase }: { clase: (typeof clasificaciones)[number] }) {
  return (
    <span
      className="centro-clase"
      data-clase={clase}
      title="Rifas distintas con compra válida. Sin participación: 0 · Nuevo: 1 · Recurrente: 2–4 · Frecuente: 5 o más"
    >
      {clase === "Frecuente" && <Star size={14} aria-hidden />}
      {clase}
    </span>
  );
}

export function Contacto({
  persona,
  mensaje = "",
  texto = "WhatsApp",
}: {
  persona: Persona;
  mensaje?: string;
  texto?: string;
}) {
  const tel = telefonoWhatsApp(persona.telefono);
  return tel ? (
    <a
      className="boton boton-centro"
      href={enlaceWhatsApp(mensaje, tel)}
      target="_blank"
      rel="noreferrer"
    >
      <MessageCircle size={16} aria-hidden />
      {texto}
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
}: {
  op: OperacionPersona;
  rifa?: Rifa;
  boletos: BoletoExistente[];
  abrirRifa?: AbrirRifa;
}) {
  const boleto = ![
    "anulada",
    "cancelada",
    "vencida",
    "liberada",
    "convertida",
  ].includes(op.estado)
    ? boletos.find((b) => b.id_rifa === op.idRifa && b.estado !== "anulado")
    : undefined;
  const numeroCompartir = boleto?.estados_numeros?.find(
    (n) =>
      op.numeros.includes(n.numero) &&
      (n.estado_numero === "pagada" || n.estado_numero === "reservado"),
  )?.numero;
  return (
    <article className="centro-fila centro-operacion">
      {rifa && (
        <div className="centro-foto">
          <ImagenRifa url={rifa.imagen_premio_url} />
        </div>
      )}
      <div>
        <strong>{rifa?.nombre || "Rifa"}</strong>
        <small>
          {op.tipo} · {estados[op.estado] || op.estado} · {fecha(op.fecha)}
        </small>
        {rifa && (
          <small>
            {estadosRifa[rifa.estado] ?? rifa.estado} · Sorteo{" "}
            {fecha(rifa.fecha_sorteo)}
          </small>
        )}
        <NumerosOperacion numeros={op.numeros} />
        {op.total != null && (
          <small>
            Importe {soles(op.total)}
            {op.totalHistorico != null && op.totalHistorico !== op.total
              ? ` · Original ${soles(op.totalHistorico)}`
              : ""}
          </small>
        )}
        {op.motivo && <small>{op.motivo}</small>}
        {!!op.emisiones?.length && (
          <details>
            <summary>Boletos registrados ({op.emisiones.length})</summary>
            <ul>
              {op.emisiones.map((b) => (
                <li key={b.id_boleto}>
                  <small>
                    {b.estado === "anulado" ? "Anulado" : "Emitido"} ·{" "}
                    {b.id_boleto}
                  </small>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      {rifa && abrirRifa && (
        <div className="acciones">
          <button
            onClick={() =>
              abrirRifa({
                id: op.idRifa,
                pestana: "Números y ventas",
                operacion: op.clave,
              })
            }
          >
            {op.tipo === "Reserva" && op.estado === "activa"
              ? "Gestionar reserva"
              : "Ver operación"}
          </button>
          <button onClick={() => abrirRifa({ id: op.idRifa })}>
            Consultar rifa
          </button>
          {boleto && numeroCompartir !== undefined && (
            <>
              <a
                className="boton boton-centro"
                href={enlaceBoleto(boleto.token_grupo)}
                target="_blank"
                rel="noreferrer"
              >
                Ver boleto emitido
              </a>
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
                Compartir boleto
              </button>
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
        <small>Resultado {premio.id_resultado}</small>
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
  operaciones,
  boletos,
  rifas,
  abrirRifa,
}: {
  operaciones: OperacionPersona[];
  boletos: BoletoExistente[];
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
          abrirRifa={abrirRifa}
        />
      ))}
      {!filtradas.length && (
        <p>
          {operaciones.length
            ? "Sin operaciones que coincidan con los filtros."
            : "Sin participaciones registradas."}
        </p>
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
      {!premios.length && <p>Esta persona todavía no tiene premios ganados.</p>}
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
      {pag.visibles(movimientos).map((mov) => {
        const op = mov.venta ? porVenta.get(mov.venta) : undefined;
        return (
          <article className="centro-fila" key={mov.clave}>
            <div>
              <strong>{mov.descripcion}</strong>
              <small>
                {op ? rifas.get(op.idRifa)?.nombre : ""} ·{" "}
                {mov.fecha ? fecha(mov.fecha) : "Sin fecha registrada"}
              </small>
              {op && (
                <small>
                  {estados[op.estado]} · Operación {op.id}
                </small>
              )}
            </div>
            <strong>{soles(mov.importe)}</strong>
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
          </article>
        );
      })}
      {!movimientos.length && <p>Sin pagos registrados.</p>}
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
  editar,
  abrirRifa,
  recordar,
  historial,
}: {
  resumen: ResumenPersona;
  rifas: Map<string, Rifa>;
  version: number;
  recargar: () => void;
  volver: () => void;
  editar: () => void;
  abrirRifa: AbrirRifa;
  recordar?: () => void;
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
          <ArrowLeft size={16} aria-hidden /> Volver al directorio
        </button>
        <span>Participantes / {nombre(persona)}</span>
      </div>
      <header className="centro-cabecera">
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
            <Clase clase={clase} />
          </div>
        </div>
        <div className="acciones">
          <button onClick={editar}>Editar datos</button>
          <Contacto persona={persona} />
          {recordar && (
            <button className="principal" onClick={recordar}>
              <Wallet size={16} aria-hidden /> Recordar pago
            </button>
          )}
        </div>
      </header>
      <Indicadores
        items={[
          { titulo: "Rifas participadas", valor: participadas.size },
          { titulo: "Números adquiridos", valor: numeros },
          { titulo: "Premios ganados", valor: premios },
          { titulo: "Total pagado", valor: soles(pagado) },
          { titulo: "Saldo pendiente", valor: soles(saldo) },
          { titulo: "Reservas vigentes", valor: reservas },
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
}: {
  cuenta: string;
  rifas: Map<string, Rifa>;
  version: number;
  ahora: number;
  recargar: () => void;
  abrirRifa: AbrirRifa;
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
  const [perfil, seleccionar] = useState<string>(),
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
          volver={volver}
          editar={() => editar("editar")}
          abrirRifa={abrirRifa}
          historial={historialPara(actual.persona.id_persona)}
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
                  { titulo: "Participantes registrados", valor: filas.length },
                  {
                    titulo: "Participantes frecuentes",
                    valor: filas.filter((p) => p.clase === "Frecuente").length,
                    activo: clase === "Frecuente",
                    activar: () => {
                      cambiarClase(clase === "Frecuente" ? "" : "Frecuente");
                      pag.cambiar(1);
                    },
                  },
                  {
                    titulo: "Participantes con saldo pendiente",
                    valor: filas.filter((p) => p.saldo > 0).length,
                    activo: saldo === "con",
                    activar: () => {
                      cambiarSaldo(saldo === "con" ? "" : "con");
                      pag.cambiar(1);
                    },
                  },
                  {
                    titulo: "Participantes ganadores",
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
                  }) => (
                    <article
                      className="centro-fila centro-persona"
                      key={persona.id_persona}
                    >
                      <div className="centro-identidad">
                        <Avatar persona={persona} />
                        <div>
                          <strong>{nombre(persona)}</strong>
                          <small>{persona.telefono || "Sin teléfono"}</small>
                        </div>
                      </div>
                      <Clase clase={clase} />
                      <dl className="centro-metricas">
                        <div>
                          <dt>Rifas</dt>
                          <dd>{participadas.size}</dd>
                        </div>
                        <div>
                          <dt>Números</dt>
                          <dd>{numeros}</dd>
                        </div>
                        <div>
                          <dt>Pagado</dt>
                          <dd>{soles(pagado)}</dd>
                        </div>
                        <div>
                          <dt>Saldo</dt>
                          <dd>{soles(saldo)}</dd>
                        </div>
                      </dl>
                      <div className="acciones">
                        <button
                          aria-label={`Consultar a ${nombre(persona)}`}
                          onClick={() => abrirPerfil(persona.id_persona)}
                        >
                          Ver perfil
                        </button>
                        {telefonoWhatsApp(persona.telefono) && (
                          <Contacto persona={persona} />
                        )}
                      </div>
                    </article>
                  ),
                )}
              {!filtradas.length && (
                <p>
                  {filas.length
                    ? "Sin participantes que coincidan con los filtros."
                    : "Todavía no hay participantes registrados."}
                </p>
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
