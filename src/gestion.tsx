import { FileText, Globe, Wallet, Trophy, ShieldAlert } from "lucide-react";
import { flushSync } from "react-dom";
import { EditorMetodo, metodoDe, validarMetodo } from "./metodo-pago";
import { ConfiguracionPublica } from "./disponibilidad";
import { EditorOfertas, AnularRifa, type Oferta } from "./ofertas";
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
  soles,
  type Rifa,
  type Premio,
  type Fila,
  type Numero,
} from "./datos";
import { Operaciones } from "./operaciones";
import { Boletos } from "./boletos";
import { Sorteo } from "./sorteo";
import { ModuloPremios } from "./premios";
import type { CostoPremio } from "./finanzas";
import { CabeceraRifa, PestanasRifa, type PestanaRifa } from "./administracion-rifa";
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
  resumen,
  vencida,
  pestanaInicial = "Premios",
  volverARifas,
  volverAlResumen,
  volverAParticipantes,
  volverAReportes,
  operacionInicial,
  compartirInicial,
  version,
  recargar,
}: {
  rifa: Rifa;
  resumen?: Fila;
  vencida: boolean;
  pestanaInicial?: PestanaRifa;
  volverARifas: () => void;
  volverAlResumen?: () => void;
  volverAParticipantes?: () => void;
  volverAReportes?: () => void;
  operacionInicial?: string;
  compartirInicial?: { persona: string; numero: number };
  version: number;
  recargar: () => void;
}) {
  const [tab, set] = useState<PestanaRifa>(pestanaInicial),
    [premiosConsultados, guardar] = useState<Premio[]>(),
    [costos, guardarCostos] = useState<CostoPremio[]>([]),
    [err, error] = useState("");
  const premios = premiosConsultados ?? [];
  const [inicioCompartir, prepararCompartir] = useState(compartirInicial);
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
      .catch((e) => {
        if (vivo) error(e.message);
      });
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
      {volverAParticipantes && <button type="button" onClick={volverAParticipantes}>← Volver a Participantes</button>}
      {volverAReportes && <button type="button" onClick={volverAReportes}>← Volver a Reportes</button>}
      <CabeceraRifa
        rifa={r}
        resumen={resumen}
        vencida={vencida}
        cantidadPremios={premiosConsultados?.length}
        volverARifas={volverARifas}
        volverAlResumen={volverAlResumen}
        gestionarVentas={() => set("Números y ventas")}
      />
      <PestanasRifa activa={tab} seleccionar={(destino) => { prepararCompartir(undefined); set(destino); }} />
      {err && tab !== "Premios" && <p role="alert">{err}</p>}
      {tab === "Configuración" ? (
        <ConfiguracionRifa key={r.id_rifa} r={r} cantidad={premios.length} recargar={recargar} />
      ) : tab === "Premios" ? (
        <ModuloPremios
          key={r.id_rifa}
          r={r}
          premios={premiosConsultados}
          costos={costos}
          error={err}
          recargar={recargar}
        />
      ) : tab === "Números y ventas" ? (
        <Operaciones r={r} version={version} recargar={recargar} operacionInicial={operacionInicial}
          compartirBoleto={(persona, numero) => { prepararCompartir({ persona, numero }); set("Boletos"); }} />
      ) : tab === "Sorteo" ? (
        <Sorteo
          key={r.id_rifa}
          volver={volverARifas}
          r={r}
          premios={premios}
          vendidosRifa={resumen?.vendidos == null ? undefined : Number(resumen.vendidos)}
          version={version}
          recargar={recargar}
        />
      ) : (
        <Boletos
          inicioCompartir={inicioCompartir}
          premios={premios}
          r={r}
          version={version}
          recargar={recargar}
        />
      )}
    </>
  );
}
export type { Numero };
