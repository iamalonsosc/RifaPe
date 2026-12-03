import { useRef, useState } from "react";
import { Campo, Formulario } from "./controles";
import { Ventana } from "./controles-financieros";
import {
  fecha,
  filas,
  nombre,
  numero,
  soles,
  type Persona,
  type Rifa,
} from "./datos";
import {
  agrupar,
  coincidePersona,
  normalizar,
  porFecha,
  type DestinoRifa,
} from "./datos-participantes";
import {
  confirmarRecordatorio,
  consultarMensaje,
  destinoCobro,
  estadoVencimiento,
  fechaLima,
  obtenerCobro,
  type Cobro,
  type Recordatorio,
} from "./datos-cobros";
import {
  EstadoConsulta,
  Indicadores,
  NumerosOperacion,
  OpcionesRifa,
  PieCentro,
  TamanoPagina,
  useConsulta,
  usePagina,
} from "./controles-participantes";
import { metodoDe, mensajeMetodo } from "./metodo-pago";
import { copiarTexto, enlaceWhatsApp, telefonoWhatsApp } from "./whatsapp";

const abrirOperacion = (c: Cobro, abrir: (d: DestinoRifa) => void) =>
  abrir(destinoCobro(c.id_rifa, c.id_reserva, c.id_venta));
const importes = (c: Cobro) => [
  ["Total", soles(c.total)],
  ["Abonado", soles(c.abonado)],
  ["Saldo pendiente", soles(c.saldo)],
];

export function CentroCobros({
  disponibles,
  personas,
  rifas,
  recordatorios,
  ahora,
  abrirRifa,
  abrirPerfil,
  recordar,
  recargar,
}: {
  disponibles: Cobro[];
  personas: Map<string, Persona>;
  rifas: Map<string, Rifa>;
  recordatorios?: Recordatorio[];
  ahora: number;
  abrirRifa: (destino: DestinoRifa) => void;
  abrirPerfil: (id: string) => void;
  recordar: (c: Cobro) => void;
  recargar: () => void;
}) {
  const pag = usePagina("cobros");
  const [busca, buscar] = useState(""),
    [rifa, elegirRifa] = useState(""),
    [pago, filtrarPago] = useState("");
  const [plazo, filtrarPlazo] = useState(""),
    [comunicacion, filtrarComunicacion] = useState(""),
    [orden, ordenar] = useState("mayor");
  const historial = agrupar(recordatorios ?? [], (r) => r.id_reserva);
  const termino = normalizar(busca);
  const numeroBuscado = /^\d+$/.test(termino) ? Number(termino) : NaN;
  const filtrados = disponibles
    .filter((c) => {
      const p = personas.get(c.id_persona);
      const estado = estadoVencimiento(c, ahora);
      return (
        (!rifa || rifa === c.id_rifa) &&
        (!termino ||
          (!!p && coincidePersona(p, termino)) ||
          c.numeros.includes(numeroBuscado)) &&
        (!pago || (pago === "parcial" ? c.abonado > 0 : c.abonado <= 0)) &&
        (!plazo ||
          (plazo === "Sin vencimiento"
            ? estado.startsWith(plazo)
            : estado === plazo)) &&
        (!comunicacion ||
          (comunicacion === "con") === historial.has(c.id_reserva))
      );
    })
    .sort((a, b) => {
      const vence = (c: Cobro) =>
        c.fecha_vencimiento && !c.vencimiento_suspendido
          ? Date.parse(c.fecha_vencimiento)
          : Infinity;
      const criterios: Record<string, number> = {
        mayor: b.saldo - a.saldo,
        menor: a.saldo - b.saldo,
        vence: vence(a) - vence(b),
        antigua: porFecha(b.fecha_creacion, a.fecha_creacion),
        recordatorio: porFecha(
          historial.get(a.id_reserva)?.[0]?.fecha_confirmacion,
          historial.get(b.id_reserva)?.[0]?.fecha_confirmacion,
        ),
      };
      return criterios[orden] || a.id_reserva.localeCompare(b.id_reserva);
    });
  return (
    <>
      <div className="centro-ruta">
        <h2>Cobros pendientes</h2>
        <button onClick={recargar}>Actualizar cobros</button>
      </div>
      <p className="centro-nota">
        Indicadores de todas las reservas que coinciden con los filtros.
      </p>
      <Indicadores
        items={[
          {
            titulo: "Total por cobrar",
            valor: soles(
              filtrados.reduce((s, c) => s + Math.round(c.saldo * 100), 0) /
                100,
            ),
          },
          {
            titulo: "Participantes con saldo",
            valor: new Set(filtrados.map((c) => c.id_persona)).size,
          },
          { titulo: "Reservas pendientes", valor: filtrados.length },
          {
            titulo: "Reservas sin recordatorio",
            valor: recordatorios
              ? filtrados.filter((c) => !historial.has(c.id_reserva)).length
              : "—",
          },
        ]}
      />
      <div className="centro-filtros">
        <Campo titulo="Buscar por nombre, teléfono o número">
          <input
            type="search"
            value={busca}
            onChange={(e) => {
              buscar(e.target.value);
              pag.cambiar(1);
            }}
          />
        </Campo>
        <Campo titulo="Rifa">
          <select
            value={rifa}
            onChange={(e) => {
              elegirRifa(e.target.value);
              pag.cambiar(1);
            }}
          >
            <OpcionesRifa rifas={rifas} />
          </select>
        </Campo>
        <Campo titulo="Estado de pago">
          <select
            value={pago}
            onChange={(e) => {
              filtrarPago(e.target.value);
              pag.cambiar(1);
            }}
          >
            <option value="">Todos los pagos</option>
            <option value="sin">Sin pagos</option>
            <option value="parcial">Con abonos parciales</option>
          </select>
        </Campo>
        <Campo titulo="Vencimiento">
          <select
            value={plazo}
            onChange={(e) => {
              filtrarPlazo(e.target.value);
              pag.cambiar(1);
            }}
          >
            <option value="">Todos los vencimientos</option>
            {[
              "Vigente",
              "Próxima a vencer",
              "Sin vencimiento",
              "Vencida con cobro vigente",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Campo>
        <Campo titulo="Recordatorios">
          <select
            disabled={!recordatorios}
            value={comunicacion}
            onChange={(e) => {
              filtrarComunicacion(e.target.value);
              pag.cambiar(1);
            }}
          >
            <option value="">Todos los recordatorios</option>
            <option value="sin">Sin recordatorios</option>
            <option value="con">Con recordatorios previos</option>
          </select>
        </Campo>
        <Campo titulo="Ordenar">
          <select
            value={orden}
            onChange={(e) => {
              ordenar(e.target.value);
              pag.cambiar(1);
            }}
          >
            <option value="mayor">Mayor saldo pendiente</option>
            <option value="menor">Menor saldo pendiente</option>
            <option value="vence">Próximo vencimiento</option>
            <option value="antigua">Mayor antigüedad</option>
            <option value="recordatorio">Último recordatorio</option>
          </select>
        </Campo>
        <TamanoPagina pag={pag} />
      </div>
      {pag.visibles(filtrados).map((c) => {
        const p = personas.get(c.id_persona),
          r = rifas.get(c.id_rifa),
          previos = historial.get(c.id_reserva) ?? [];
        const porcentaje = Math.round((100 * c.abonado) / c.total);
        const estado = estadoVencimiento(c, ahora);
        return (
          <article className="centro-fila centro-cobro" key={c.id_reserva}>
            <div>
              <strong>{p ? nombre(p) : "Participante"}</strong>
              <small>
                {p?.telefono || "Sin teléfono"} · {r?.nombre || "Rifa"}
              </small>
              <small>
                {estado}
                {c.fecha_vencimiento && !c.vencimiento_suspendido && (
                  <> · {fecha(c.fecha_vencimiento)}</>
                )}
              </small>
              <NumerosOperacion numeros={c.numeros} />
              {c.tarifa_heredada && (
                <small>
                  Tarifa heredada. Verifica el importe con el participante.
                </small>
              )}
            </div>
            <div>
              <dl className="centro-metricas">
                {importes(c).map(([titulo, valor]) => (
                  <div key={titulo}>
                    <dt>{titulo}</dt>
                    <dd>{valor}</dd>
                  </div>
                ))}
              </dl>
              <label className="centro-progreso">
                <span>{porcentaje}% pagado</span>
                <progress max={100} value={porcentaje} />
              </label>
            </div>
            <div>
              <small>
                {recordatorios
                  ? previos.length
                    ? `${previos.length} confirmados · Último ${fecha(previos[0].fecha_confirmacion)}`
                    : "Sin recordatorios confirmados"
                  : "Historial pendiente de consulta"}
              </small>
              <div className="acciones">
                <button
                  onClick={() => recordar(c)}
                  disabled={!telefonoWhatsApp(p?.telefono) || !recordatorios}
                >
                  Recordar pago
                </button>
                <button
                  onClick={() => abrirOperacion(c, abrirRifa)}
                  disabled={!r}
                >
                  Ver operación
                </button>
                <button onClick={() => abrirPerfil(c.id_persona)} disabled={!p}>
                  Ver perfil
                </button>
              </div>
              {!telefonoWhatsApp(p?.telefono) && (
                <small>
                  Teléfono inválido o no registrado. Puedes editarlo desde el
                  perfil.
                </small>
              )}
            </div>
          </article>
        );
      })}
      {!filtrados.length && (
        <p>
          {disponibles.length
            ? "Sin reservas que coincidan con los filtros."
            : "Sin reservas con saldo cobrable."}
        </p>
      )}
      <PieCentro
        pag={pag}
        cantidad={filtrados.length}
        singular="reserva"
        plural="reservas"
      />
    </>
  );
}

export function HistorialRecordatorios({
  historial,
  personas,
  rifas,
  abrirRifa,
  idPersona,
}: {
  historial: Recordatorio[];
  personas: Map<string, Persona>;
  rifas: Map<string, Rifa>;
  abrirRifa: (destino: DestinoRifa) => void;
  idPersona?: string;
}) {
  const pag = usePagina(idPersona ? "recordatorios-perfil" : "recordatorios");
  const [busca, buscar] = useState(""),
    [rifa, elegirRifa] = useState(""),
    [participante, elegirPersona] = useState("");
  const [desde, elegirDesde] = useState(""),
    [hasta, elegirHasta] = useState(""),
    [operacion, elegirOperacion] = useState("");
  const [mensaje, consultar] = useState<Recordatorio>();
  const registros = idPersona
    ? historial.filter((r) => r.reserva.id_persona === idPersona)
    : historial;
  const contactados = new Set(registros.map((r) => r.reserva.id_persona));
  const termino = normalizar(busca);
  const filtrados = registros.filter((r) => {
    const dia = fechaLima(r.fecha_confirmacion),
      p = personas.get(r.reserva.id_persona);
    return (
      (!termino || (!!p && coincidePersona(p, termino))) &&
      (!rifa || rifa === r.reserva.id_rifa) &&
      (!participante || participante === r.reserva.id_persona) &&
      (!desde || dia >= desde) &&
      (!hasta || dia <= hasta) &&
      (!operacion.trim() ||
        [r.id_reserva, r.id_venta].some((id) =>
          id?.includes(operacion.trim().toLowerCase()),
        ))
    );
  });
  return (
    <>
      {!idPersona && (
        <Indicadores
          items={[
            { titulo: "Recordatorios confirmados", valor: registros.length },
            { titulo: "Participantes contactados", valor: contactados.size },
            {
              titulo: "Operaciones contactadas",
              valor: new Set(registros.map((r) => r.id_reserva)).size,
            },
          ]}
        />
      )}
      <div className="centro-filtros">
        {!idPersona && (
          <>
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
            <Campo titulo="Participante">
              <select
                value={participante}
                onChange={(e) => {
                  elegirPersona(e.target.value);
                  pag.cambiar(1);
                }}
              >
                <option value="">Todos los participantes</option>
                {[...contactados]
                  .map((id) => personas.get(id))
                  .filter((p) => p != null)
                  .sort((a, b) => nombre(a).localeCompare(nombre(b), "es"))
                  .map((p) => (
                    <option key={p.id_persona} value={p.id_persona}>
                      {nombre(p)}
                    </option>
                  ))}
              </select>
            </Campo>
          </>
        )}
        <Campo titulo="Rifa">
          <select
            value={rifa}
            onChange={(e) => {
              elegirRifa(e.target.value);
              pag.cambiar(1);
            }}
          >
            <OpcionesRifa rifas={rifas} />
          </select>
        </Campo>
        <Campo titulo="Desde (Perú)">
          <input
            type="date"
            value={desde}
            max={hasta || undefined}
            onChange={(e) => {
              elegirDesde(e.target.value);
              pag.cambiar(1);
            }}
          />
        </Campo>
        <Campo titulo="Hasta (Perú)">
          <input
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(e) => {
              elegirHasta(e.target.value);
              pag.cambiar(1);
            }}
          />
        </Campo>
        <Campo titulo="Identificador de la operación">
          <input
            value={operacion}
            onChange={(e) => {
              elegirOperacion(e.target.value);
              pag.cambiar(1);
            }}
          />
        </Campo>
        <TamanoPagina pag={pag} />
      </div>
      {pag.visibles(filtrados).map((r) => {
        const p = personas.get(r.reserva.id_persona);
        const rifa = rifas.get(r.reserva.id_rifa);
        return (
          <article className="centro-fila" key={r.id_recordatorio}>
            <div>
              <strong>
                {p ? nombre(p) : "Participante"} · {rifa?.nombre || "Rifa"}
              </strong>
              <small>
                Reserva {r.id_reserva}
                {r.id_venta && <> · Venta {r.id_venta}</>}
              </small>
              <small>
                {fecha(r.fecha_confirmacion)} · {r.canal}
                {r.perfil && <> · {r.perfil.nombre}</>}
              </small>
              <small>Envío confirmado por administrador</small>
            </div>
            <div>
              <small>Saldo informado</small>
              <strong>{soles(r.saldo_recordado)}</strong>
            </div>
            <div className="acciones">
              <button onClick={() => consultar(r)}>Ver mensaje</button>
              {rifa && (
                <button
                  onClick={() =>
                    abrirRifa(
                      destinoCobro(rifa.id_rifa, r.id_reserva, r.id_venta),
                    )
                  }
                >
                  Ver operación
                </button>
              )}
            </div>
          </article>
        );
      })}
      {!filtrados.length && (
        <p>
          {registros.length
            ? "Sin recordatorios que coincidan con los filtros."
            : "Sin recordatorios confirmados."}
        </p>
      )}
      <PieCentro
        pag={pag}
        cantidad={filtrados.length}
        singular="recordatorio"
        plural="recordatorios"
      />
      {mensaje && (
        <MensajeRecordatorio
          key={mensaje.id_recordatorio}
          id={mensaje.id_recordatorio}
          cerrar={() => consultar(undefined)}
        />
      )}
    </>
  );
}

function MensajeRecordatorio({
  id,
  cerrar,
}: {
  id: string;
  cerrar: () => void;
}) {
  const [intento, reintentar] = useState(0);
  const consulta = useConsulta(() => consultarMensaje(id), intento);
  return (
    <Ventana titulo="Mensaje confirmado" cerrar={cerrar}>
      {consulta?.datos ? (
        <p className="centro-mensaje">{consulta.datos}</p>
      ) : (
        <EstadoConsulta
          estado={consulta}
          reintentar={() => reintentar(intento + 1)}
        />
      )}
    </Ventana>
  );
}

const plantillas = ["Amigable", "Formal", "Directo"] as const;
type Plantilla = (typeof plantillas)[number];
type OpcionesMensaje = {
  numeros: boolean;
  vencimiento: boolean;
  metodo: boolean;
};
export type BorradorEnviado = {
  solicitud: string;
  cobro: Cobro;
  mensaje: string;
};

function plantillaPago(
  p: Persona,
  r: Rifa,
  c: Cobro,
  estilo: Plantilla,
  opciones: OpcionesMensaje,
) {
  const introduccion = {
    Amigable: `¡Hola, ${p.nombres}! 👋 Te escribimos por tu reserva en ${r.nombre}.`,
    Formal: `Hola, ${nombre(p)}. Le informamos del saldo pendiente de su reserva en ${r.nombre}.`,
    Directo: `${p.nombres}, este es el estado de tu reserva en ${r.nombre}.`,
  };
  return [
    introduccion[estilo],
    "",
    `Total de la reserva: ${soles(c.total)}`,
    `Importe abonado: ${soles(c.abonado)}`,
    `Saldo pendiente: ${soles(c.saldo)}`,
    opciones.numeros && c.numeros.length
      ? "Números: " + c.numeros.map(numero).join(", ")
      : "",
    opciones.vencimiento && c.fecha_vencimiento && !c.vencimiento_suspendido
      ? "Vencimiento: " + fecha(c.fecha_vencimiento)
      : "",
    opciones.metodo ? mensajeMetodo(metodoDe(r)) : "",
    estilo === "Amigable" ? "¡Gracias por participar!" : "",
  ]
    .filter((l) => l !== "" && l != null)
    .join("\n");
}

export async function validarCobro(id: string) {
  const cobro = await obtenerCobro(id);
  const [[persona], [rifa]] = await Promise.all([
    filas<Persona>("persona", ["id_persona", cobro.id_persona], "id_persona"),
    filas<Rifa>("rifa", ["id_rifa", cobro.id_rifa], "id_rifa"),
  ]);
  if (!persona || !rifa)
    throw Error(
      "No se pudo consultar el participante o la rifa de la reserva.",
    );
  if (!telefonoWhatsApp(persona.telefono))
    throw Error("El participante necesita un teléfono válido.");
  return { cobro, persona, rifa };
}

export function PrepararRecordatorio({
  id,
  previo,
  cerrar,
  alAbrir,
}: {
  id: string;
  previo?: Recordatorio;
  cerrar: () => void;
  alAbrir: (dato: BorradorEnviado) => void;
}) {
  const [intento, reintentar] = useState(0);
  const [advertencia, advertir] = useState(
    !!previo && fechaLima(previo.fecha_confirmacion) === fechaLima(Date.now()),
  );
  const consulta = useConsulta(() => validarCobro(id), intento);
  return (
    <Ventana titulo="Recordar pago" cerrar={cerrar}>
      {advertencia && previo ? (
        <>
          <p role="alert">Ya registraste un recordatorio hoy.</p>
          <p>
            {fecha(previo.fecha_confirmacion)} · Reserva {id}
          </p>
          <div className="acciones">
            <button onClick={cerrar}>Cancelar</button>
            <button onClick={() => advertir(false)}>
              Preparar otro recordatorio
            </button>
          </div>
        </>
      ) : consulta?.datos ? (
        <EditorRecordatorio
          key={intento}
          {...consulta.datos}
          alAbrir={alAbrir}
          cerrar={cerrar}
          reintentar={() => reintentar(intento + 1)}
        />
      ) : (
        <EstadoConsulta
          estado={consulta}
          reintentar={() => reintentar(intento + 1)}
        />
      )}
    </Ventana>
  );
}

function EditorRecordatorio({
  cobro,
  persona,
  rifa,
  alAbrir,
  cerrar,
  reintentar,
}: Awaited<ReturnType<typeof validarCobro>> & {
  alAbrir: (dato: BorradorEnviado) => void;
  cerrar: () => void;
  reintentar: () => void;
}) {
  const [estilo, elegir] = useState<Plantilla>("Amigable");
  const [opciones, configurar] = useState<OpcionesMensaje>({
    numeros: true,
    vencimiento: true,
    metodo: false,
  });
  const plantilla = plantillaPago(persona, rifa, cobro, estilo, opciones);
  const [personalizado, editar] = useState<string>();
  const mensaje = personalizado ?? plantilla;
  const [aviso, avisar] = useState(""),
    [error, indicarError] = useState(""),
    [ocupado, ocupar] = useState(false);
  const bloqueo = useRef(false);
  function cambiar(estiloNuevo: Plantilla, opcionesNuevas: OpcionesMensaje) {
    if (
      personalizado !== undefined &&
      personalizado !== plantilla &&
      !confirm("¿Reemplazar el mensaje personalizado por la plantilla?")
    )
      return;
    editar(undefined);
    elegir(estiloNuevo);
    configurar(opcionesNuevas);
  }
  async function preparar(accion: "copiar" | "abrir") {
    if (bloqueo.current) return;
    bloqueo.current = true;
    ocupar(true);
    indicarError("");
    avisar("");
    // Abrir de forma síncrona permite mantener el gesto de usuario tras revalidar.
    const ventana =
      accion === "abrir" ? window.open("about:blank", "_blank") : null;
    if (ventana) ventana.opener = null;
    try {
      if (accion === "abrir" && !ventana)
        throw Error("Permite las ventanas emergentes para abrir WhatsApp.");
      if (!mensaje.trim() || mensaje.length > 4000)
        throw Error("Escribe un mensaje de hasta 4000 caracteres.");
      if (!mensaje.includes(soles(cobro.saldo)))
        throw Error(
          `Incluye el saldo pendiente de ${soles(cobro.saldo)} en el mensaje.`,
        );
      const vigente = await validarCobro(cobro.id_reserva);
      if (
        vigente.cobro.id_venta !== cobro.id_venta ||
        vigente.cobro.saldo !== cobro.saldo ||
        vigente.cobro.abonado !== cobro.abonado ||
        vigente.cobro.total !== cobro.total ||
        vigente.cobro.fecha_vencimiento !== cobro.fecha_vencimiento ||
        vigente.cobro.vencimiento_suspendido !== cobro.vencimiento_suspendido ||
        vigente.cobro.numeros.join(",") !== cobro.numeros.join(",") ||
        telefonoWhatsApp(vigente.persona.telefono) !==
          telefonoWhatsApp(persona.telefono) ||
        nombre(vigente.persona) !== nombre(persona) ||
        vigente.rifa.nombre !== rifa.nombre ||
        mensajeMetodo(metodoDe(vigente.rifa)) !== mensajeMetodo(metodoDe(rifa))
      )
        throw Error(
          "La reserva o los datos de contacto cambiaron. Actualiza y revisa el mensaje.",
        );
      if (ventana) {
        ventana.location.href = enlaceWhatsApp(
          mensaje,
          telefonoWhatsApp(persona.telefono),
        );
        alAbrir({ solicitud: crypto.randomUUID(), cobro, mensaje });
      } else {
        await copiarTexto(mensaje);
        avisar("Mensaje copiado.");
      }
    } catch (e) {
      ventana?.close();
      indicarError((e as Error).message);
    } finally {
      ocupar(false);
      bloqueo.current = false;
    }
  }
  return (
    <>
      <p>
        <strong>{nombre(persona)}</strong> · {persona.telefono} · {rifa.nombre}
      </p>
      <small>
        Reserva {cobro.id_reserva}
        {cobro.id_venta && <> · Venta {cobro.id_venta}</>}
      </small>
      <NumerosOperacion numeros={cobro.numeros} />
      <dl className="centro-metricas">
        {importes(cobro).map(([t, v]) => (
          <div key={t}>
            <dt>{t}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p>
        {cobro.vencimiento_suspendido
          ? "Sin vencimiento automático"
          : cobro.fecha_vencimiento
            ? "Vence " + fecha(cobro.fecha_vencimiento)
            : "Sin vencimiento"}
      </p>
      {metodoDe(rifa) && (
        <p className="centro-mensaje">{mensajeMetodo(metodoDe(rifa))}</p>
      )}
      {cobro.tarifa_heredada && (
        <p>
          Tarifa heredada. Verifica el importe con el participante antes de
          enviar.
        </p>
      )}
      <Campo titulo="Plantilla">
        <select
          value={estilo}
          onChange={(e) => cambiar(e.target.value as Plantilla, opciones)}
        >
          {plantillas.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Campo>
      <div className="centro-opciones-mensaje">
        {(
          [
            ["numeros", "Incluir números"],
            ["vencimiento", "Incluir vencimiento"],
            ["metodo", "Incluir método de pago"],
          ] as const
        ).map(([k, titulo]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={opciones[k]}
              onChange={(e) =>
                cambiar(estilo, { ...opciones, [k]: e.target.checked })
              }
              disabled={
                (k === "vencimiento" &&
                  (!cobro.fecha_vencimiento || cobro.vencimiento_suspendido)) ||
                (k === "metodo" && !metodoDe(rifa))
              }
            />
            {titulo}
          </label>
        ))}
      </div>
      <Campo titulo="Editar mensaje">
        <textarea
          rows={7}
          value={mensaje}
          maxLength={4000}
          onChange={(e) => editar(e.target.value)}
        />
      </Campo>
      <div className="centro-vista-mensaje">
        <strong>Vista previa</strong>
        <p className="centro-mensaje">{mensaje}</p>
      </div>
      {error && <p role="alert">{error}</p>}
      {aviso && <p role="status">{aviso}</p>}
      <div className="acciones">
        <button disabled={ocupado} onClick={cerrar}>
          Cancelar
        </button>
        {error && (
          <button disabled={ocupado} onClick={reintentar}>
            Actualizar datos
          </button>
        )}
        <button disabled={ocupado} onClick={() => void preparar("copiar")}>
          Copiar mensaje
        </button>
        <button
          className="principal"
          disabled={ocupado}
          onClick={() => void preparar("abrir")}
        >
          Abrir WhatsApp
        </button>
      </div>
    </>
  );
}

export function ConfirmarEnvio({
  borrador,
  cerrar,
  guardado,
}: {
  borrador: BorradorEnviado;
  cerrar: () => void;
  guardado: () => void;
}) {
  return (
    <Ventana titulo="¿Enviaste el recordatorio por WhatsApp?" cerrar={cerrar}>
      <p>
        Abrir WhatsApp no garantiza que el mensaje haya sido enviado. Confirma
        solamente si realizaste el envío.
      </p>
      <p className="centro-mensaje">{borrador.mensaje}</p>
      <Formulario
        accion="Sí, registrar recordatorio"
        cancelar={cerrar}
        textoCancelar="No registrar"
        guardar={async () => {
          await confirmarRecordatorio(
            borrador.solicitud,
            borrador.cobro,
            borrador.mensaje,
          );
          guardado();
        }}
      >
        {null}
      </Formulario>
    </Ventana>
  );
}
