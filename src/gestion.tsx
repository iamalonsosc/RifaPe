import { FileText, Globe, Wallet, Trophy, ShieldAlert } from "lucide-react";
import { flushSync } from "react-dom";
import { EditorMetodo, metodoDe, validarMetodo } from "./metodo-pago";
import { ConfiguracionPublica } from "./disponibilidad";
import { EditorOfertas, AnularRifa, type Oferta } from "./ofertas";
import { ResumenPagos, type DatosResumen } from "./pagos";
import { Ayuda } from "./ayuda";
import { useEffect, useId, useState, useRef, type ReactNode } from "react";
import { Campo, Formulario, Accion } from "./controles";
import {
  db,
  campo,
  filas,
  rpc,
  imagen,
  localPeru,
  fecha,
  soles,
  nombre,
  numero,
  type Persona,
  type Rifa,
  type Premio,
  resumenBoletos,
  type Fila,
  type Numero,
} from "./datos";
import { Operaciones } from "./operaciones";
import { Boletos } from "./boletos";
import { Sorteo } from "./sorteo";
import type { CostoPremio } from "./finanzas";
function VentasEnVivo({ r, children }: { r: Rifa; children: ReactNode }) {
  const [permitir, cambiar] = useState(!!r.permitir_ventas_sorteo);
  const [importe, precio] = useState(
    String(r.precio_en_vivo ?? r.precio_numero),
  );
  return (
    <section>
      <h3>Ventas durante el sorteo</h3>
      <label className="interruptor">
        <input
          type="checkbox"
          role="switch"
          name="permitir_ventas"
          checked={permitir}
          onChange={(e) => cambiar(e.target.checked)}
        />{" "}
        Permitir ventas durante el sorteo
      </label>
      <p>Precio normal: {soles(r.precio_numero)}</p>
      <Campo titulo="Precio por número durante el sorteo (S/)">
        <input
          type="number"
          name="precio_en_vivo"
          step=".01"
          min=".01"
          required={permitir}
          disabled={!permitir}
          value={importe}
          onChange={(e) => precio(e.target.value)}
        />
      </Campo>
      {permitir && Number(importe) > 0 && Number(importe) < r.precio_numero && (
        <p>
          Descuento del{" "}
          {Number(((1 - Number(importe) / r.precio_numero) * 100).toFixed(2))}
          %.
        </p>
      )}
      {children}
    </section>
  );
}

function ReglasDelSorteo({ r }: { r: Rifa }) {
  const ayudaReservas = useId();
  return (
    <>
      <section>
        <h3>Participación en el sorteo</h3>
        <label className="interruptor">
          <input
            key={String(r.incluir_numeros_sin_pagar) + r.id_rifa}
            type="checkbox"
            role="switch"
            name="incluir"
            defaultChecked={!!r.incluir_numeros_sin_pagar}
          />
          Incluir Números sin pagar
        </label>
        <p>
          Al activarlo, participan las ventas vigentes con o sin abonos y las
          reservas vigentes. Al desactivarlo, solo participan las ventas pagadas
          al 100 %.
        </p>
      </section>
      <section>
        <h3>Reservas y pagos</h3>
        <div className="acciones">
          <label className="interruptor">
            <input
              key={String(r.mantener_reservas_despues_sorteo)}
              type="checkbox"
              role="switch"
              name="mantener"
              aria-describedby={ayudaReservas}
              defaultChecked={!!r.mantener_reservas_despues_sorteo}
            />{" "}
            Mantener reservas después del sorteo
          </label>
          <Ayuda tema="Mantener reservas" />
        </div>
        <p id={ayudaReservas}>
          Permite registrar abonos, completar pagos y cancelar reservas
          pendientes incluso después de finalizar la rifa.
        </p>
      </section>
      <VentasEnVivo r={r}>
        <div className="configuracion-incorporacion">
          <Campo
            titulo="Participación de nuevas ventas durante el sorteo"
            ayuda="Participación de nuevas ventas durante el sorteo"
          >
            <select
              key={r.incorporacion_ventas_sorteo}
              name="incorporacion"
              defaultValue={r.incorporacion_ventas_sorteo ?? "siguiente_premio"}
            >
              <option value="inmediata">Incorporación inmediata</option>
              <option value="siguiente_premio">
                A partir del siguiente premio
              </option>
            </select>
          </Campo>
          <p>
            Define desde qué premio participan los números adquiridos durante
            una rifa en vivo.
          </p>
        </div>
      </VentasEnVivo>
    </>
  );
}

type CambiosReglas = Partial<
  Pick<
    Rifa,
    | "incluir_numeros_sin_pagar"
    | "mantener_reservas_despues_sorteo"
    | "permitir_ventas_sorteo"
    | "precio_en_vivo"
    | "incorporacion_ventas_sorteo"
  >
>;

async function guardarReglas(
  r: Rifa,
  f: FormData,
  cambios: CambiosReglas,
  guardarEditor: () => Promise<string>,
) {
  const p_rifa = r.id_rifa;
  const vigentes = { ...r, ...cambios };
  const p_incluir = f.has("incluir");
  const p_mantener = f.has("mantener");
  const p_modalidad =
    f.get("incorporacion") === "inmediata" ? "inmediata" : "siguiente_premio";
  const p_permitir = f.has("permitir_ventas");
  const p_precio = Number(f.get("precio_en_vivo") || r.precio_numero);

  try {
    if (p_incluir !== !!vigentes.incluir_numeros_sin_pagar) {
      await rpc("configurar_participacion", { p_rifa, p_incluir });
      cambios.incluir_numeros_sin_pagar = p_incluir;
    }
    if (p_mantener !== !!vigentes.mantener_reservas_despues_sorteo) {
      await rpc("configurar_reservas_despues_sorteo", { p_rifa, p_mantener });
      cambios.mantener_reservas_despues_sorteo = p_mantener;
    }
    if (
      p_permitir !== !!vigentes.permitir_ventas_sorteo ||
      (p_permitir && p_precio !== vigentes.precio_en_vivo)
    ) {
      await rpc("configurar_ventas_sorteo", { p_rifa, p_permitir, p_precio });
      cambios.permitir_ventas_sorteo = p_permitir;
      cambios.precio_en_vivo = p_permitir ? p_precio : undefined;
    }
    if (
      p_modalidad !==
      (vigentes.incorporacion_ventas_sorteo ?? "siguiente_premio")
    ) {
      await rpc("configurar_incorporacion_ventas_sorteo", {
        p_rifa,
        p_modalidad,
      });
      cambios.incorporacion_ventas_sorteo = p_modalidad;
    }
    return await guardarEditor();
  } catch (error) {
    if (!Object.keys(cambios).length) throw error;
    const detalle = error instanceof Error ? error.message : "Error al guardar";
    throw new Error(
      `Se guardaron algunos cambios. Vuelve a guardar para completar los pendientes. ${detalle}`,
      { cause: error },
    );
  }
}

const categoriasConfiguracion = [
  {
    id: "general",
    titulo: "Datos generales",
    descripcion: "Información básica de tu rifa",
    Icono: FileText,
  },
  {
    id: "difusion",
    titulo: "Enlace y difusión",
    descripcion: "Enlace público y visibilidad",
    Icono: Globe,
  },
  {
    id: "pagos",
    titulo: "Pagos y promociones",
    descripcion: "Método de pago y ofertas",
    Icono: Wallet,
  },
  {
    id: "reglas",
    titulo: "Reglas del sorteo",
    descripcion: "Participación, ganadores y reservas",
    Icono: Trophy,
  },
  {
    id: "peligro",
    titulo: "Zona de peligro",
    descripcion: "Anulación y eliminación",
    Icono: ShieldAlert,
  },
] as const;
type CategoriaConfiguracion = (typeof categoriasConfiguracion)[number]["id"];

export function EditarRifa({
  r,
  alGuardar,
  categoria,
  alCompletar,
}: {
  r?: Rifa;
  alCompletar?: () => void;
  categoria?: CategoriaConfiguracion;
  alGuardar: (id: string) => void;
}) {
  const [metodo, cambiarMetodo] = useState(() => metodoDe(r));
  const [conMovimientos, registrarMovimientos] = useState(false);
  const reglasGuardadas = useRef<{ r?: Rifa; cambios: CambiosReglas }>({
    r,
    cambios: {},
  });
  const [ofertas, cambiar] = useState<Oferta[]>([]),
    [base, precio] = useState(r?.precio_numero ?? 0),
    [listas, listo] = useState(!r),
    [error, avisar] = useState("");
  useEffect(() => {
    if (!r) return;
    let vivo = true;
    listo(false);
    Promise.all([
      filas<Oferta>("oferta_rifa", ["id_rifa", r.id_rifa], "cantidad"),
      db!.from("venta").select("id_venta").eq("id_rifa", r.id_rifa).limit(1),
      db!
        .from("reserva")
        .select("id_reserva")
        .eq("id_rifa", r.id_rifa)
        .limit(1),
    ])
      .then(([o, ventas, reservas]) => {
        if (vivo) {
          registrarMovimientos(
            !!(
              ventas.error ||
              reservas.error ||
              ventas.data?.length ||
              reservas.data?.length
            ),
          );
          cambiar(o);
          listo(true);
        }
      })
      .catch((e) => {
        if (vivo) avisar(e.message);
      });
    return () => {
      vivo = false;
    };
  }, [r]);
  const datos = (
    <>
      <Campo titulo={categoria ? "Nombre de la rifa" : "Nombre"}>
        <input name="nombre" required defaultValue={r?.nombre} />
      </Campo>
      <Campo titulo="Descripción">
        <input name="descripcion" defaultValue={r?.descripcion || ""} />
      </Campo>
    </>
  );
  const precioCantidadFecha = (
    <>
      <Campo titulo="Precio por número (S/)">
        <input
          name="precio"
          type="number"
          min=".01"
          step=".01"
          value={base || ""}
          onChange={(e) => precio(Number(e.target.value))}
          required
        />
      </Campo>
      <Campo titulo="Cantidad de números">
        <input
          name="cantidad"
          type="number"
          list="cantidades"
          min={r?.cantidad_numeros ?? 1}
          max={100000}
          defaultValue={r?.cantidad_numeros ?? 100}
          required
        />
        <datalist id="cantidades">
          <option>50</option>
          <option>100</option>
          <option>200</option>
        </datalist>
      </Campo>
      <Campo titulo="Fecha y hora de la rifa">
        <input
          type="datetime-local"
          name="fecha"
          required
          defaultValue={r ? localPeru(r.fecha_sorteo) : ""}
        />
      </Campo>
    </>
  );
  const ganadores = (
    <Campo titulo="Regla de ganadores">
      <select name="regla" defaultValue={r?.regla_ganador}>
        <option value="numero">Un premio por número</option>
        <option value="persona">Un premio por persona</option>
        <option value="repeticion">Permitir repetición</option>
      </select>
    </Campo>
  );
  const imagenRifa = (
    <Campo titulo="Imagen de la rifa · 1200 × 1200 px recomendados">
      <input name="foto" type="file" accept="image/png,image/webp,image/jpeg" />
    </Campo>
  );
  const metodoPago = (
    <EditorMetodo
      metodo={metodo}
      cambiar={cambiarMetodo}
      conMovimientos={conMovimientos}
    />
  );
  const promociones = (
    <EditorOfertas lista={ofertas} cambiar={cambiar} base={base} />
  );
  const formulario = (
    <>
      {error && <p role="alert">{error}</p>}
      <Formulario
        accion={categoria ? "Guardar cambios" : undefined}
        deshabilitado={!listas}
        alCompletar={alCompletar}
        guardar={async (f) => {
          const metodoValidado = validarMetodo(metodo);
          const guardarEditor = async () =>
            rpc<string>("guardar_rifa_ofertas", {
              p_ofertas: ofertas,
              p_metodo_pago: metodoValidado,
              p_nombre: campo(f, "nombre"),
              p_descripcion: campo(f, "descripcion"),
              p_precio: Number(f.get("precio")),
              p_cantidad: Number(f.get("cantidad")),
              p_fecha: campo(f, "fecha") + ":00-05:00",
              p_regla: campo(f, "regla"),
              p_imagen: await imagen(f, "foto", r?.imagen_premio_url),
              p_rifa: r?.id_rifa ?? null,
            });
          if (reglasGuardadas.current.r !== r) {
            reglasGuardadas.current = { r, cambios: {} };
          }
          const id =
            categoria === "reglas" && r
              ? await guardarReglas(
                  r,
                  f,
                  reglasGuardadas.current.cambios,
                  guardarEditor,
                )
              : await guardarEditor();
          alGuardar(id);
        }}
      >
        {categoria ? (
          <>
            <section
              data-categoria-editor="general"
              hidden={categoria !== "general"}
            >
              <h3>Datos generales de la rifa</h3>
              <p>Información principal y precio base.</p>
              <div className="configuracion-campos">{datos}</div>
              <div className="configuracion-precio">{precioCantidadFecha}</div>
              <div className="configuracion-imagen">
                {imagenRifa}
                {r?.imagen_premio_url && (
                  <img
                    className="foto"
                    src={r.imagen_premio_url}
                    alt="Premio de la rifa"
                  />
                )}
              </div>
            </section>
            <div data-categoria-editor="pagos" hidden={categoria !== "pagos"}>
              {metodoPago}
              {promociones}
            </div>
            <section
              data-categoria-editor="reglas"
              hidden={categoria !== "reglas"}
            >
              <h3>Regla de ganadores</h3>
              <p>
                Define cómo se excluyen los números o participantes que ya
                ganaron.
              </p>
              {ganadores}
            </section>
            {r && (
              <div
                className="configuracion-reglas"
                data-categoria-editor="reglas"
                hidden={categoria !== "reglas"}
              >
                <fieldset disabled={categoria !== "reglas"}>
                  <ReglasDelSorteo r={r} />
                </fieldset>
              </div>
            )}
            <p className="configuracion-alcance">
              {categoria === "reglas"
                ? "También se guardan los cambios pendientes en datos generales, método de pago y ofertas."
                : "Se guardan juntos los datos generales, el método de pago, las ofertas y la regla de ganadores."}
            </p>
          </>
        ) : (
          <>
            {datos}
            {precioCantidadFecha}
            {ganadores}
            {imagenRifa}
            {metodoPago}
            {promociones}
          </>
        )}
      </Formulario>
    </>
  );
  return categoria ? formulario : <section>{formulario}</section>;
}

export function EditorPremio({
  r,
  p,
  siguiente,
  premios,
  recargar,
  costo,
}: {
  r: Rifa;
  p?: Premio;
  siguiente: number;
  premios: Premio[];
  recargar: () => void;
  costo?: { costo: number | null; fecha_adquisicion: string | null };
}) {
  const sorpresaId = useId();
  const [destacar, cambiar] = useState(p?.prioridad != null);
  const ocupados = premios.filter(
    (x) => x.prioridad != null && x.id_premio_rifa !== p?.id_premio_rifa,
  );
  const prioridades = Array.from(
    new Set([
      ...Array.from(
        { length: Math.max(3, premios.length + 1) },
        (_, i) => i + 1,
      ),
      ...premios.flatMap((x) => (x.prioridad ? [x.prioridad] : [])),
    ]),
  ).sort((a, b) => a - b);
  const soloCosto = r.estado !== "activa";
  const camposCosto = <>
    <Campo titulo="Costo del premio (S/)">
      <input type="number" min="0" max="9999999999.99" step="0.01" name="costo" defaultValue={costo?.costo ?? ""} />
    </Campo>
    <Campo titulo="Fecha de adquisición">
      <input type="date" name="fecha_adquisicion" defaultValue={costo?.fecha_adquisicion ?? ""} />
    </Campo>
  </>;
  if (soloCosto) return (
    <Formulario guardar={async (f) => {
      await rpc("guardar_costo_premio", {
        p_rifa: r.id_rifa, p_premio: p?.id_premio_rifa,
        p_costo: campo(f, "costo") === "" ? null : Number(campo(f, "costo")), p_fecha: campo(f, "fecha_adquisicion") || null,
      });
      recargar();
    }}>
      {camposCosto}
    </Formulario>
  );
  return (
    <Formulario
      limpiar={!p}
      guardar={async (f) => {
        const p_costo = campo(f, "costo") === "" ? null : Number(campo(f, "costo"));
        const p_fecha = campo(f, "fecha_adquisicion") || null;
        const conCosto = p_costo !== null || p_fecha !== null || costo?.costo != null || costo?.fecha_adquisicion != null;
        await rpc(conCosto ? "guardar_premio_con_costo" : "guardar_premio_con_prioridad", {
          p_rifa: r.id_rifa,
          p_premio: p?.id_premio_rifa ?? null,
          p_nombre: campo(f, "nombre"),
          p_descripcion: campo(f, "desc"),
          p_imagen: await imagen(f, "foto", p?.imagen_url),
          p_orden: Number(f.get("orden")),
          p_extraccion: Number(f.get("extraccion")),
          p_sorpresa: f.has("sorpresa"),
          p_prioridad: destacar ? Number(f.get("prioridad")) : null,
          ...(conCosto && { p_costo, p_fecha }),
        });
        recargar();
      }}
    >
      <Campo titulo="Nombre del premio">
        <input name="nombre" required defaultValue={p?.nombre} />
      </Campo>
      {camposCosto}
      <Campo titulo="Descripción">
        <input name="desc" defaultValue={p?.descripcion || ""} />
      </Campo>
      <Campo titulo="Posición">
        <input
          type="number"
          name="orden"
          min="1"
          required
          defaultValue={p?.orden_sorteo ?? siguiente}
        />
      </Campo>
      <Campo titulo="Número ganador" ayuda="Número ganador">
        <input
          name="extraccion"
          type="number"
          min="1"
          required
          defaultValue={p?.numero_extraccion_ganadora ?? 1}
        />
      </Campo>
      <div className="interruptor">
        <span className="etiqueta">
          <label htmlFor={sorpresaId}>Sorpresa</label>
          <Ayuda tema="Sorpresa" />
        </span>
        <input
          role="switch"
          name="sorpresa"
          id={sorpresaId}
          type="checkbox"
          defaultChecked={p?.es_sorpresa}
        />
      </div>
      <label className="interruptor">
        Destacar en boleto
        <input
          role="switch"
          type="checkbox"
          checked={destacar}
          onChange={(e) => cambiar(e.target.checked)}
        />
      </label>
      {destacar && (
        <Campo titulo="Prioridad en el boleto" ayuda="Prioridad">
          <select
            name="prioridad"
            defaultValue={
              p?.prioridad ??
              prioridades.find((n) => !ocupados.some((x) => x.prioridad === n))
            }
          >
            {prioridades.map((n) => {
              const otro = ocupados.find((x) => x.prioridad === n);
              return (
                <option key={n} value={n} disabled={!!otro && !p?.prioridad}>
                  {n}
                  {otro
                    ? " · " +
                      otro.nombre +
                      (p?.prioridad ? " (intercambiar)" : "")
                    : ""}
                </option>
              );
            })}
          </select>
        </Campo>
      )}
      <Campo titulo="Foto del premio · 800 × 800 px recomendados">
        <input
          type="file"
          name="foto"
          accept="image/png,image/jpeg,image/webp"
        />
      </Campo>
    </Formulario>
  );
}
function ConfiguracionRifa({
  r,
  cantidad,
  recargar,
}: {
  r: Rifa;
  cantidad: number;
  recargar: () => void;
}) {
  const [categoria, elegir] = useState<CategoriaConfiguracion>("general");
  const confirmacion = useRef<HTMLDialogElement>(null);
  const tituloConfirmacion = useId();
  const activa = r.estado === "activa";
  const puedeAnular = activa || r.estado === "en_sorteo";
  return (
    <div className="configuracion-rifa">
      <div className="configuracion-encabezado">
        <h2>Configuración de la rifa</h2>
        <p>
          Administra los datos, la difusión, los pagos y las reglas de tu rifa.
        </p>
      </div>
      <div className="configuracion-distribucion">
        <nav
          className="configuracion-menu"
          aria-label="Categorías de configuración"
        >
          {categoriasConfiguracion.map(({ id, titulo, descripcion, Icono }) => (
            <button
              key={id}
              type="button"
              className={
                id === "peligro" ? "configuracion-menu-peligro" : undefined
              }
              aria-pressed={categoria === id}
              onClick={() => elegir(id)}
            >
              <Icono size={18} aria-hidden="true" />
              <span>
                <strong>{titulo}</strong>
                <small>{descripcion}</small>
              </span>
            </button>
          ))}
        </nav>
        <div className="configuracion-contenido">
          {activa && (
            <div
              className="configuracion-editor"
              hidden={categoria === "difusion" || categoria === "peligro"}
              onInvalidCapture={(e) => {
                // El guardado compartido valida también los campos de otras categorías.
                const campoInvalido = e.target as HTMLInputElement;
                const primero = campoInvalido.form?.querySelector<HTMLElement>(
                  "input:invalid, select:invalid, textarea:invalid",
                );
                const panel = primero?.closest<HTMLElement>(
                  "[data-categoria-editor]",
                );
                if (panel?.hidden) {
                  const destino = panel.dataset
                    .categoriaEditor as CategoriaConfiguracion;
                  flushSync(() => elegir(destino));
                }
                if (campoInvalido.closest("[data-categoria-editor][hidden]")) {
                  e.preventDefault();
                }
              }}
            >
              <EditarRifa
                key={r.id_rifa + JSON.stringify(metodoDe(r))}
                r={r}
                alGuardar={recargar}
                alCompletar={() => confirmacion.current?.showModal()}
                categoria={categoria}
              />
            </div>
          )}
          <div hidden={categoria !== "difusion"}>
            <ConfiguracionPublica
              r={r}
              cantidad={cantidad}
              recargar={recargar}
            />
          </div>
          <div hidden={categoria !== "peligro"}>
            <section className="configuracion-peligro">
              <h3>Zona de peligro</h3>
              {puedeAnular && (
                <div>
                  <h4>Anular rifa</h4>
                  <p>
                    Cierra las operaciones y deja los pagos pendientes de
                    devolución.
                  </p>
                  <AnularRifa
                    id={r.id_rifa}
                    nombre={r.nombre}
                    enSorteo={r.estado === "en_sorteo"}
                    recargar={recargar}
                  />
                </div>
              )}
              {activa && (
                <div>
                  <h4>Eliminar rifa sin movimientos</h4>
                  <p>
                    Elimina la rifa y sus premios si todavía no tiene
                    movimientos.
                  </p>
                  <Accion
                    texto="Eliminar rifa sin movimientos"
                    peligro
                    ejecutar={async () => {
                      if (confirm("¿Eliminar esta rifa y sus premios?")) {
                        await rpc("eliminar_rifa_sin_movimientos", {
                          p_rifa: r.id_rifa,
                        });
                        recargar();
                      }
                    }}
                  />
                </div>
              )}
              {!puedeAnular && (
                <p>No hay acciones disponibles para este estado de la rifa.</p>
              )}
            </section>
          </div>
          {!activa && (
            <section
              hidden={categoria === "difusion" || categoria === "peligro"}
            >
              <h3>
                {
                  categoriasConfiguracion.find(({ id }) => id === categoria)
                    ?.titulo
                }
              </h3>
              <p>
                {r.estado === "anulada"
                  ? "La rifa fue anulada. Puedes gestionar las devoluciones desde Números y ventas."
                  : "La configuración quedó fijada al iniciar el sorteo."}
                {r.estado === "terminada" &&
                  r.mantener_reservas_despues_sorteo &&
                  " Puedes cobrar o cancelar las reservas pendientes desde Números y ventas."}
                {categoria === "reglas" && r.estado === "en_sorteo" && (
                  <>
                    {" "}
                    Participación de nuevas ventas durante el sorteo.{" "}
                    {r.incorporacion_ventas_sorteo === "inmediata"
                      ? "Incorporación inmediata."
                      : "A partir del siguiente premio."}
                  </>
                )}
              </p>
            </section>
          )}
        </div>
      </div>
      <dialog
        ref={confirmacion}
        className="configuracion-confirmacion"
        aria-labelledby={tituloConfirmacion}
      >
        <h3 id={tituloConfirmacion}>Guardado con éxito</h3>
        <p>Los cambios de configuración se guardaron.</p>
        <form method="dialog">
          <button className="principal">Aceptar</button>
        </form>
      </dialog>
    </div>
  );
}

export function PanelRifa({
  rifa: r,
  version,
  recargar,
}: {
  rifa: Rifa;
  version: number;
  recargar: () => void;
}) {
  const [tab, set] = useState("Premios"),
    [premios, guardar] = useState<Premio[]>([]),
    [costos, guardarCostos] = useState<CostoPremio[]>([]),
    [err, error] = useState("");
  useEffect(() => {
    let vivo = true;
    Promise.all([
      filas<Premio>("vw_premios_rifa", ["id_rifa", r.id_rifa], "orden_sorteo"),
      filas<CostoPremio>("vw_costos_premio", ["id_rifa", r.id_rifa], "id_premio_rifa"),
    ]).then(([p, costos]) => {
        if (vivo) {
          guardar(p);
          guardarCostos(costos);
          error("");
        }
      })
      .catch((e) => error(e.message));
    return () => {
      vivo = false;
    };
  }, [r.id_rifa, version]);
  const refrescar = useRef(recargar);
  useEffect(() => {
    refrescar.current = recargar;
  }, [recargar]);
  useEffect(() => {
    if (
      tab !== "Números y ventas" ||
      !["activa", "en_sorteo"].includes(r.estado)
    )
      return;
    let vigente = true,
      timer: ReturnType<typeof setTimeout>;
    async function consultarApertura() {
      if (!document.hidden && db) {
        const { data } = await db
          .from("rifa")
          .select("estado,ventas_abiertas")
          .eq("id_rifa", r.id_rifa)
          .maybeSingle();
        if (
          vigente &&
          data &&
          (data.estado !== r.estado ||
            !!data.ventas_abiertas !== !!r.ventas_abiertas)
        )
          refrescar.current();
      }
      if (vigente) timer = setTimeout(consultarApertura, 3500);
    }
    function enfocar() {
      refrescar.current();
    }
    timer = setTimeout(consultarApertura, 3500);
    window.addEventListener("focus", enfocar);
    return () => {
      vigente = false;
      clearTimeout(timer);
      window.removeEventListener("focus", enfocar);
    };
  }, [r.id_rifa, r.estado, r.ventas_abiertas, tab]);
  return (
    <>
      <p className="ceja">{r.estado.toUpperCase().replace("_", " ")}</p>
      <h1>{r.nombre}</h1>
      {r.token_consulta && (
        <a href={"/rifa/" + r.token_consulta} target="_blank" rel="noreferrer">
          Abrir página pública de la rifa
        </a>
      )}
      <p>
        {fecha(r.fecha_sorteo)} · {soles(r.precio_numero)} por número
      </p>
      {r.imagen_premio_url && (tab !== "Configuración" || r.estado !== "activa") && (
        <img
          className="foto"
          src={r.imagen_premio_url}
          alt="Premio de la rifa"
        />
      )}
      <div className="pestanas">
        {[
          "Premios",
          "Números y ventas",
          "Boletos",
          "Sorteo",
          "Configuración",
        ].map((s) => (
          <button key={s} aria-pressed={s === tab} onClick={() => set(s)}>
            {s}
          </button>
        ))}
      </div>
      {err && <p role="alert">{err}</p>}
      {tab === "Configuración" ? (
        <ConfiguracionRifa key={r.id_rifa} r={r} cantidad={premios.length} recargar={recargar} />
      ) : tab === "Premios" ? (
        <>
          <h2>Premios en orden de sorteo</h2>
          {premios.map((p) => {
            const costo = costos.find((c) => c.id_premio_rifa === p.id_premio_rifa);
            return (
              <details key={p.id_premio_rifa}>
                <summary>
                  {p.orden_sorteo}. {p.nombre} · número ganador en la selección{" "}
                  {p.numero_extraccion_ganadora}
                  {p.es_sorpresa ? " · Sorpresa" : ""}
                </summary>
                {(p.es_sorpresa || p.imagen_url) && (
                  <img
                    className="foto"
                    src={p.es_sorpresa ? "/regalo-sorpresa.svg" : p.imagen_url!}
                    alt={p.es_sorpresa ? "Premio sorpresa" : p.nombre}
                  />
                )}
                <p>{p.descripcion}</p>
                <EditorPremio
                  key={JSON.stringify([p, costo])}
                  premios={premios}
                  r={r}
                  p={p}
                  costo={costo}
                  siguiente={1}
                  recargar={recargar}
                />
                {r.estado === "activa" && (
                  <>
                    {costo && <p>El historial de costos de este premio debe conservarse.</p>}
                    <Accion
                      texto="Eliminar premio"
                      peligro
                      deshabilitado={!!costo}
                      ejecutar={async () => {
                        if (confirm("¿Eliminar este premio?")) {
                          await rpc("eliminar_premio", {
                            p_rifa: r.id_rifa,
                            p_premio: p.id_premio_rifa,
                          });
                          recargar();
                        }
                      }}
                    />
                  </>
                )}
              </details>
            );
          })}
          {r.estado === "activa" && (
            <section>
              <details>
                <summary>Agregar sorteo por puestos</summary>
                <Formulario
                  accion="Agregar los tres puestos"
                  limpiar
                  guardar={async (f) => {
                    await rpc("agregar_puestos", {
                      p_rifa: r.id_rifa,
                      p_tercero: campo(f, "tercero"),
                      p_segundo: campo(f, "segundo"),
                      p_primero: campo(f, "primero"),
                    });
                    recargar();
                  }}
                >
                  <p>
                    Se sortearán en este orden. Puedes editar la foto y la
                    prioridad de cada puesto después.
                  </p>
                  {["tercero", "segundo", "primero"].map((puesto) => (
                    <Campo key={puesto} titulo={"Premio del puesto " + puesto}>
                      <input name={puesto} required />
                    </Campo>
                  ))}
                </Formulario>
              </details>
              <h3>Agregar premio</h3>
              <EditorPremio
                key={premios.length}
                premios={premios}
                r={r}
                siguiente={(premios.at(-1)?.orden_sorteo ?? 0) + 1}
                recargar={recargar}
              />
            </section>
          )}
        </>
      ) : tab === "Números y ventas" ? (
        <Operaciones r={r} version={version} recargar={recargar} />
      ) : tab === "Sorteo" ? (
        <Sorteo r={r} premios={premios} version={version} recargar={recargar} />
      ) : (
        <Boletos
          premios={premios}
          r={r}
          version={version}
          recargar={recargar}
        />
      )}
    </>
  );
}
import { normalizar } from "./seleccion-persona";
export function Participantes({
  version,
  recargar,
}: {
  version: number;
  recargar: () => void;
}) {
  const [ps, set] = useState<Persona[]>([]),
    [busca, buscar] = useState(""),
    [id, abrir] = useState(""),
    [edicion, editar] = useState(""),
    [finanzas, guardarFinanzas] = useState<DatosResumen[]>([]),
    [hist, guardar] = useState<string[]>([]),
    [err, error] = useState("");
  useEffect(() => {
    filas<Persona>("persona", undefined, "id_persona")
      .then(set)
      .catch((e) => error(e.message));
  }, [version]);
  useEffect(() => {
    let vivo = true;
    async function ficha() {
      if (!id) return;
      const ventas = await filas<Fila>(
        "vw_detalle_ventas",
        ["id_persona", id],
        "id_detalle_venta",
      );
      const rifas = await filas<Rifa>("rifa", undefined, "id_rifa");
      const resultados = await filas<Fila>(
        "vw_historial_ganadores",
        ["id_persona", id],
        "fecha_resultado",
      );
      const mostrar = (i: unknown) =>
        rifas.find((r) => r.id_rifa === i)?.nombre || "Rifa";
      const textos: string[] = [];
      const cuentas: DatosResumen[] = [];
      const ajustes = await filas<Fila>(
        "vw_anulaciones_parciales",
        ["id_persona", id],
        "fecha",
      );
      ajustes.forEach((a) =>
        textos.push(
          mostrar(a.id_rifa) +
            " · Anulación parcial · " +
            fecha(String(a.fecha)) +
            " · " +
            a.motivo +
            " · Venta " +
            a.id_venta +
            " · " +
            soles(Number(a.total_anterior)) +
            " → " +
            soles(Number(a.total_nuevo)),
        ),
      );
      for (const venta of new Set(ventas.map((v) => String(v.id_venta)))) {
        const lineas = ventas.filter((v) => v.id_venta === venta);
        const pagos = await filas<Fila>(
          "vw_pagos_historicos",
          ["id_venta", venta],
          "id_pago",
        );
        const neto = await rpc<number>("cobro_vigente", { p_venta: venta });
        cuentas.push({
          cantidad: lineas.length,
          total: Number(lineas[0].total),
          cobrado:
            lineas[0].estado === "cancelada"
              ? pagos.reduce((a, p) => a + Number(p.importe), 0)
              : Number(neto),
          anulada: lineas[0].estado_antes_anulacion === "pagada",
          cancelada: lineas[0].estado === "cancelada",
          identidad: [
            mostrar(lineas[0].id_rifa),
            fecha(String(lineas[0].fecha_venta)),
            ...(lineas[0].fecha_cancelacion
              ? [
                  fecha(String(lineas[0].fecha_cancelacion)),
                  "Importe original " +
                    soles(Number(lineas[0].total_original ?? lineas[0].total)),
                  lineas[0].motivo_anulacion,
                  "Venta " + venta,
                  "Responsable " +
                    (lineas[0].responsable_anulacion ?? "sin registro"),
                  "Boletos " +
                    lineas
                      .map((l) => l.id_boleto)
                      .filter(Boolean)
                      .join(", "),
                ]
              : []),
            resumenBoletos(lineas, []),
            lineas
              .map(
                (v) =>
                  "N.º " +
                  numero(Number(v.numero)) +
                  (v.estado_detalle === "cancelado" ? " (anulado)" : ""),
              )
              .join(", "),
          ].join(" · "),
          movimientos: pagos,
        });
      }
      const boletos = await filas<{
        id_rifa: string;
        token_grupo: string;
        estado: string;
        numeros: number[];
      }>("vw_comprobantes", ["id_persona", id], "token_grupo");
      boletos.forEach((b) =>
        textos.push(
          mostrar(b.id_rifa) +
            " · Boleto agrupado " +
            b.estado +
            " · " +
            b.numeros.map(numero).join(", "),
        ),
      );
      resultados.forEach((p) =>
        textos.push(
          mostrar(p.id_rifa) +
            " · Ganó " +
            p.premio +
            " con " +
            numero(Number(p.numero)),
        ),
      );
      if (vivo) {
        guardar(textos);
        guardarFinanzas(cuentas);
      }
    }
    guardar([]);
    void ficha().catch((e) => error(e.message));
    return () => {
      vivo = false;
    };
  }, [id, version]);
  const [limite, ampliar] = useState(20);
  const filtrados = ps
    .filter((p) =>
      normalizar(nombre(p) + " " + (p.telefono || "")).includes(
        normalizar(busca),
      ),
    )
    .sort((a, b) => nombre(a).localeCompare(nombre(b), "es"));
  const actual = ps.find((p) => p.id_persona === id);
  function enfocarFicha() {
    requestAnimationFrame(() =>
      document
        .getElementById("ficha-participante")
        ?.scrollIntoView({ block: "start" }),
    );
  }
  async function eliminar(p: Persona) {
    if (!confirm("¿Eliminar a " + nombre(p) + " del directorio?")) return;
    try {
      await rpc("eliminar_persona", { p_persona: p.id_persona });
      if (id === p.id_persona) abrir("");
      if (edicion === p.id_persona) editar("");
      error("");
      recargar();
    } catch (e) {
      error((e as Error).message);
    }
  }
  function acciones(p: Persona) {
    return (
      <div className="acciones-persona">
        <button
          onClick={() => {
            editar(p.id_persona);
            abrir(p.id_persona);
            enfocarFicha();
          }}
        >
          Editar
        </button>
        <button className="peligro" onClick={() => eliminar(p)}>Eliminar</button>
      </div>
    );
  }
  return (
    <>
      <h1>Participantes</h1>
      <p>{ps.length} participantes registrados</p>
      <Campo titulo="Buscar por nombre o teléfono">
        <input
          type="search"
          value={busca}
          onChange={(e) => {
            buscar(e.target.value);
            ampliar(20);
          }}
        />
      </Campo>
      {err && <p role="alert">{err}</p>}
      <div className="directorio">
        {filtrados.slice(0, limite).map((p) => (
          <div className="persona-fila" key={p.id_persona}>
            <div>
              <strong>{nombre(p)}</strong>
              <small>{p.telefono || "Sin teléfono"}</small>
            </div>
            <div className="acciones-persona">
              <button
                onClick={() => {
                  abrir(p.id_persona);
                  editar("");
                  enfocarFicha();
                }}
                aria-label={"Consultar a " + nombre(p)}
              >
                Consultar
              </button>
              {acciones(p)}
            </div>
          </div>
        ))}
      </div>
      {!filtrados.length && <p>Sin participantes que mostrar.</p>}
      {filtrados.length > limite && (
        <button onClick={() => ampliar(limite + 20)}>
          Mostrar más participantes
        </button>
      )}
      {actual && (
        <section id="ficha-participante">
          <h2>{nombre(actual)}</h2>
          <p>{actual.telefono}</p>
          {acciones(actual)}
          {edicion === actual.id_persona && (
            <Formulario
              key={edicion}
              accion="Guardar cambios"
              guardar={async (f) => {
                const nombres = campo(f, "nombres");
                if (!nombres) throw Error("Escribe el nombre.");
                await rpc("guardar_persona", {
                  p_persona: edicion,
                  p_nombres: nombres,
                  p_apellidos: campo(f, "apellidos") || null,
                  p_telefono: campo(f, "telefono") || null,
                });
                editar("");
                error("");
                recargar();
              }}
            >
              <Campo titulo="Nombres">
                <input name="nombres" required defaultValue={actual.nombres} />
              </Campo>
              <Campo titulo="Apellidos">
                <input name="apellidos" defaultValue={actual.apellidos || ""} />
              </Campo>
              <Campo titulo="Teléfono">
                <input
                  name="telefono"
                  type="tel"
                  defaultValue={actual.telefono || ""}
                />
              </Campo>
              <button type="button" onClick={() => editar("")}>
                Cancelar
              </button>
            </Formulario>
          )}
          {finanzas.map((cuenta, i) => (
            <ResumenPagos key={i} {...cuenta} />
          ))}
          {hist.length
            ? hist.map((s, i) => <p key={i}>{s}</p>)
            : !finanzas.length && <p>Sin movimientos registrados.</p>}
        </section>
      )}
      <section>
        <h2>Registrar participante</h2>
        <Formulario
          limpiar
          guardar={async (f) => {
            const n = campo(f, "nombres"),
              a = campo(f, "apellidos"),
              tel = campo(f, "telefono");
            if (
              ps.some(
                (p) =>
                  nombre(p).toLowerCase() ===
                    [n, a].filter(Boolean).join(" ").toLowerCase() ||
                  (tel && p.telefono === tel),
              ) &&
              !confirm(
                "Ya existe una coincidencia. ¿Crear una persona distinta?",
              )
            )
              throw Error("Selecciona la persona existente.");
            const nuevo = await rpc<string>("guardar_persona", {
              p_nombres: n,
              p_apellidos: a || null,
              p_telefono: tel || null,
            });
            abrir(nuevo);
            recargar();
          }}
        >
          <Campo titulo="Nombres">
            <input name="nombres" required />
          </Campo>
          <Campo titulo="Apellidos">
            <input name="apellidos" />
          </Campo>
          <Campo titulo="Teléfono">
            <input name="telefono" type="tel" />
          </Campo>
        </Formulario>
      </section>
    </>
  );
}
export type { Numero };
