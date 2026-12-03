import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Gift,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Campo, Formulario } from "./controles";
import { campo, filas, rpc, type Premio, type Rifa } from "./datos";
import { EditorPremio, FotoPremio, SeleccionGanadora } from "./editor-premio";
import { normalizar } from "./seleccion-persona";
import type { CostoPremio } from "./finanzas";
import "./premios.css";

const claveVista = "rifapes-vista-premios";
type Vista = "tarjetas" | "lista";
type Filtro = "todos" | "pendiente" | "sorteado" | "sorpresa";
type Edicion = { premio?: Premio; posicion?: boolean };
type Movimiento = { id: string; posicion: number };

function IconoBoton({
  etiqueta,
  children,
  pulsado,
  peligro,
  deshabilitado,
  onClick,
}: {
  etiqueta: string;
  children: ReactNode;
  pulsado?: boolean;
  peligro?: boolean;
  deshabilitado?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`premio-icono${peligro ? " peligro" : ""}`}
      aria-label={etiqueta}
      aria-pressed={pulsado}
      title={etiqueta}
      disabled={deshabilitado}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function DialogoPremio({
  titulo,
  lateral,
  cerrar,
  children,
}: {
  titulo: string;
  lateral?: boolean;
  cerrar: () => void;
  children: ReactNode;
}) {
  const tituloId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialogo = ref.current!;
    dialogo.showModal();
    dialogo.querySelector<HTMLElement>("[data-foco-inicial]")?.focus();
    return () => dialogo.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={tituloId}
      className={`premio-dialogo${lateral ? " premio-dialogo-lateral" : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <div className="premio-dialogo-titulo">
        <h3 id={tituloId}>{titulo}</h3>
        {lateral && (
          <IconoBoton etiqueta="Cerrar panel" onClick={cerrar}>
            <X />
          </IconoBoton>
        )}
      </div>
      {children}
    </dialog>
  );
}

function PanelEdicion({
  edicion,
  r,
  premios,
  costo,
  cerrar,
  alGuardar,
}: {
  edicion: Edicion;
  r: Rifa;
  premios: Premio[];
  costo?: CostoPremio;
  cerrar: () => void;
  alGuardar: () => void;
}) {
  const [modificado, modificar] = useState(false);
  const [confirmar, mostrarConfirmacion] = useState(false);
  const guardando = useRef(false);
  useEffect(() => {
    if (!modificado) return;
    function advertir(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", advertir);
    return () => window.removeEventListener("beforeunload", advertir);
  }, [modificado]);
  function salir() {
    if (guardando.current) return;
    if (modificado) mostrarConfirmacion(true);
    else cerrar();
  }
  return (
    <DialogoPremio
      titulo={
        edicion.premio
          ? r.estado === "activa"
            ? "Editar premio"
            : "Editar costo del premio"
          : "Agregar premio"
      }
      lateral
      cerrar={salir}
    >
      {r.estado !== "activa" && <p>{edicion.premio?.nombre}</p>}
      <div onChange={() => modificar(true)}>
        <EditorPremio
          r={r}
          p={edicion.premio}
          premios={premios}
          costo={costo}
          siguiente={(premios.at(-1)?.orden_sorteo ?? 0) + 1}
          recargar={alGuardar}
          panel={{
            cancelar: salir,
            alProcesar: (ocupado) => {
              guardando.current = ocupado;
            },
            enfocarPosicion: !!edicion.posicion,
          }}
        />
      </div>
      {confirmar && (
        <DialogoPremio
          titulo="¿Descartar los cambios?"
          cerrar={() => mostrarConfirmacion(false)}
        >
          <p>Los cambios de este premio se perderán.</p>
          <div className="premio-acciones-dialogo">
            <button
              type="button"
              data-foco-inicial
              onClick={() => mostrarConfirmacion(false)}
            >
              Seguir editando
            </button>
            <button
              type="button"
              className="principal peligro"
              onClick={cerrar}
            >
              Descartar cambios
            </button>
          </div>
        </DialogoPremio>
      )}
    </DialogoPremio>
  );
}

function EliminarPremio({
  premio,
  r,
  cerrar,
  alEliminar,
}: {
  premio: Premio;
  r: Rifa;
  cerrar: () => void;
  alEliminar: () => void;
}) {
  const guardando = useRef(false);
  function salir() {
    if (!guardando.current) cerrar();
  }
  return (
    <DialogoPremio titulo="Eliminar premio" cerrar={salir}>
      <p>
        Se eliminará <strong>{premio.nombre}</strong> de la rifa. Esta acción es
        definitiva.
      </p>
      <Formulario
        accion="Eliminar premio"
        peligro
        cancelar={salir}
        alProcesar={(ocupado) => {
          guardando.current = ocupado;
        }}
        guardar={() =>
          rpc("eliminar_premio", {
            p_rifa: r.id_rifa,
            p_premio: premio.id_premio_rifa,
          })
        }
        alCompletar={alEliminar}
      >
        {null}
      </Formulario>
    </DialogoPremio>
  );
}

function previsualizar(premios: Premio[], movimiento?: Movimiento) {
  const origen = premios.find((p) => p.id_premio_rifa === movimiento?.id);
  if (!movimiento || !origen || origen.orden_sorteo === movimiento.posicion)
    return premios;
  const desde = origen.orden_sorteo;
  const hasta = movimiento.posicion;
  // La RPC desplaza solo el tramo entre ambas posiciones y conserva los huecos.
  return premios
    .map((p) => {
      const orden = p.orden_sorteo;
      if (p === origen) return { ...p, orden_sorteo: hasta };
      if (orden < Math.min(desde, hasta) || orden > Math.max(desde, hasta))
        return p;
      return { ...p, orden_sorteo: orden + (desde > hasta ? 1 : -1) };
    })
    .sort((a, b) => a.orden_sorteo - b.orden_sorteo);
}

function OrganizarPremios({
  premios,
  r,
  cancelar,
  alGuardar,
  recargar,
}: {
  premios: Premio[];
  r: Rifa;
  cancelar: () => void;
  alGuardar: () => void;
  recargar: () => void;
}) {
  const [movimiento, mover] = useState<Movimiento>();
  const [arrastre, arrastrar] = useState<string>();
  const [ocupado, procesar] = useState(false);
  const encabezado = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => encabezado.current?.focus({ preventScroll: true }), []);
  const secuencia = previsualizar(premios, movimiento);
  const origen = premios.find((p) => p.id_premio_rifa === movimiento?.id);
  const cambio = !!movimiento && origen?.orden_sorteo !== movimiento.posicion;
  function desplazar(p: Premio, destino: Premio) {
    if (p === destino) return;
    const original = premios.find(
      (fila) => fila.id_premio_rifa === p.id_premio_rifa,
    )!;
    const posicion = premios[secuencia.indexOf(destino)].orden_sorteo;
    mover(
      posicion === original.orden_sorteo
        ? undefined
        : { id: p.id_premio_rifa, posicion },
    );
  }
  return (
    <div className="premios-orden">
      <h3 ref={encabezado} tabIndex={-1}>
        Organizar orden del sorteo
      </h3>
      <p>Mueve un premio por vez. Aquí se muestra la secuencia completa.</p>
      <ol className="premios-orden-lista">
        {secuencia.map((p, i) => {
          const seleccionado = origen?.id_premio_rifa === p.id_premio_rifa;
          const movible = !ocupado && (!cambio || seleccionado);
          return (
            <li
              key={p.id_premio_rifa}
              data-seleccionado={seleccionado}
              draggable={movible}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", p.id_premio_rifa);
                e.dataTransfer.effectAllowed = "move";
                arrastrar(p.id_premio_rifa);
              }}
              onDragEnd={() => arrastrar(undefined)}
              onDragOver={(e) => {
                if (arrastre && !ocupado) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!arrastre || ocupado) return;
                e.preventDefault();
                const fuente = secuencia.find(
                  (fila) => fila.id_premio_rifa === arrastre,
                );
                if (fuente) desplazar(fuente, p);
                arrastrar(undefined);
              }}
            >
              <span
                className="premio-posicion"
                aria-label={`Posición ${p.orden_sorteo}`}
              >
                {p.orden_sorteo}
              </span>
              <strong title={p.nombre}>{p.nombre}</strong>
              <div className="premio-acciones">
                <IconoBoton
                  etiqueta={`Subir ${p.nombre}`}
                  deshabilitado={!movible || i === 0}
                  onClick={() => desplazar(p, secuencia[i - 1])}
                >
                  <ArrowUp />
                </IconoBoton>
                <IconoBoton
                  etiqueta={`Bajar ${p.nombre}`}
                  deshabilitado={!movible || i === secuencia.length - 1}
                  onClick={() => desplazar(p, secuencia[i + 1])}
                >
                  <ArrowDown />
                </IconoBoton>
              </div>
            </li>
          );
        })}
      </ol>
      <p role="status">
        {cambio && `${origen?.nombre} · Posición ${movimiento.posicion}`}
      </p>
      <Formulario
        accion="Guardar orden"
        deshabilitado={!cambio}
        cancelar={cancelar}
        textoCancelar="Cancelar cambios"
        alProcesar={procesar}
        guardar={async () => {
          if (!movimiento || !origen) return;
          const vigentes = await filas<Premio>(
            "vw_premios_rifa",
            ["id_rifa", r.id_rifa],
            "orden_sorteo",
          );
          const actual = vigentes.find(
            (p) => p.id_premio_rifa === origen.id_premio_rifa,
          );
          const ordenCambio =
            vigentes.length !== premios.length ||
            vigentes.some(
              (p, i) =>
                p.id_premio_rifa !== premios[i].id_premio_rifa ||
                p.orden_sorteo !== premios[i].orden_sorteo ||
                p.estado !== premios[i].estado,
            );
          if (!actual || ordenCambio) {
            recargar();
            throw Error(
              "El orden cambió en otra consulta. Cancela y vuelve a abrir el organizador.",
            );
          }
          await rpc("guardar_premio", {
            p_rifa: r.id_rifa,
            p_premio: actual.id_premio_rifa,
            p_nombre: actual.nombre,
            p_descripcion: actual.descripcion,
            p_imagen: actual.imagen_url,
            p_orden: movimiento.posicion,
            p_extraccion: actual.numero_extraccion_ganadora,
            p_sorpresa: actual.es_sorpresa,
          });
        }}
        alCompletar={alGuardar}
      >
        {null}
      </Formulario>
    </div>
  );
}

function AgregarPuestos({ r, alGuardar }: { r: Rifa; alGuardar: () => void }) {
  return (
    <details className="premios-puestos">
      <summary>Agregar sorteo por puestos</summary>
      <Formulario
        accion="Agregar los tres puestos"
        limpiar
        guardar={(f) =>
          rpc("agregar_puestos", {
            p_rifa: r.id_rifa,
            p_tercero: campo(f, "tercero"),
            p_segundo: campo(f, "segundo"),
            p_primero: campo(f, "primero"),
          })
        }
        alCompletar={alGuardar}
      >
        <p>Se sortearán del tercer puesto al primero.</p>
        {["tercero", "segundo", "primero"].map((puesto) => (
          <Campo key={puesto} titulo={"Premio del puesto " + puesto}>
            <input name={puesto} required />
          </Campo>
        ))}
      </Formulario>
    </details>
  );
}

export function ModuloPremios({
  r,
  premios,
  costos,
  error,
  recargar,
}: {
  r: Rifa;
  premios?: Premio[];
  costos: CostoPremio[];
  error: string;
  recargar: () => void;
}) {
  const [vista, cambiarVista] = useState<Vista>(() =>
    localStorage.getItem(claveVista) === "lista" ? "lista" : "tarjetas",
  );
  const [busqueda, buscar] = useState("");
  const [filtro, filtrar] = useState<Filtro>("todos");
  const [edicion, editar] = useState<Edicion>();
  const [eliminar, confirmarEliminacion] = useState<Premio>();
  const [organizar, organizarOrden] = useState(false);
  const [aviso, avisar] = useState("");
  const titulo = useRef<HTMLHeadingElement>(null);
  const activa = r.estado === "activa";
  const puedeOrganizar =
    activa &&
    !!premios &&
    premios.length > 1 &&
    premios.every((p) => p.estado === "pendiente");
  const pendientes = premios?.filter((p) => p.estado === "pendiente").length;
  const sorteados = premios?.filter((p) => p.estado === "sorteado").length;
  const sorpresas = premios?.filter((p) => p.es_sorpresa).length;
  const consulta = normalizar(busqueda);
  const visibles = premios?.filter(
    (p) =>
      normalizar(p.nombre).includes(consulta) &&
      (filtro === "todos" ||
        (filtro === "sorpresa" ? p.es_sorpresa : p.estado === filtro)),
  );
  const costosPorPremio = new Map(costos.map((c) => [c.id_premio_rifa, c]));
  function elegirVista(valor: Vista) {
    cambiarVista(valor);
    localStorage.setItem(claveVista, valor);
  }
  function completar(mensaje: string) {
    avisar(mensaje);
    recargar();
  }
  return (
    <section className="premios-modulo" aria-labelledby="premios-titulo">
      <div className="premios-encabezado">
        <div>
          <h2 id="premios-titulo" tabIndex={-1} ref={titulo}>
            Premios de la rifa
          </h2>
          <p>Organiza los premios y su orden de sorteo</p>
        </div>
        {activa && premios && !error && !organizar && (
          <button
            type="button"
            className="principal premio-boton"
            onClick={() => editar({})}
          >
            <Plus aria-hidden="true" /> Agregar premio
          </button>
        )}
      </div>
      {!error && premios && (
        <dl className="premios-indicadores">
          <div>
            <dt>Total</dt>
            <dd>{premios.length}</dd>
          </div>
          <div>
            <dt>Pendientes</dt>
            <dd>{pendientes}</dd>
          </div>
          <div>
            <dt>Sorteados</dt>
            <dd>{sorteados}</dd>
          </div>
          <div>
            <dt>Sorpresa</dt>
            <dd>{sorpresas}</dd>
          </div>
        </dl>
      )}
      <p className="premios-aviso" role="status">
        {aviso}
      </p>
      {error ? (
        <div className="premios-vacio">
          <p role="alert">No se pudieron consultar los premios. {error}</p>
          <button type="button" onClick={recargar}>
            Reintentar
          </button>
        </div>
      ) : !premios ? (
        <p role="status" className="premios-vacio">
          Cargando premios…
        </p>
      ) : organizar && puedeOrganizar ? (
        <OrganizarPremios
          premios={premios}
          r={r}
          recargar={recargar}
          cancelar={() => {
            organizarOrden(false);
            requestAnimationFrame(() =>
              titulo.current?.focus({ preventScroll: true }),
            );
          }}
          alGuardar={() => {
            organizarOrden(false);
            completar("Orden guardado.");
            requestAnimationFrame(() =>
              titulo.current?.focus({ preventScroll: true }),
            );
          }}
        />
      ) : (
        <>
          {premios.length > 0 && (
            <div className="premios-herramientas">
              <label className="premios-buscador">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Buscar premios por nombre"
                  placeholder="Buscar por nombre"
                  value={busqueda}
                  onChange={(e) => buscar(e.target.value)}
                />
              </label>
              <select
                aria-label="Filtrar premios"
                value={filtro}
                onChange={(e) => filtrar(e.target.value as Filtro)}
              >
                <option value="todos">Todos los premios</option>
                <option value="pendiente">Pendientes</option>
                <option value="sorteado">Sorteados</option>
                <option value="sorpresa">Premios sorpresa</option>
              </select>
              <div
                className="premio-acciones premios-selector"
                role="group"
                aria-label="Vista de premios"
              >
                <IconoBoton
                  etiqueta="Vista de tarjetas"
                  pulsado={vista === "tarjetas"}
                  onClick={() => elegirVista("tarjetas")}
                >
                  <LayoutGrid />
                </IconoBoton>
                <IconoBoton
                  etiqueta="Vista de lista"
                  pulsado={vista === "lista"}
                  onClick={() => elegirVista("lista")}
                >
                  <List />
                </IconoBoton>
              </div>
              {puedeOrganizar && (
                <button
                  type="button"
                  className="premio-boton"
                  onClick={() => organizarOrden(true)}
                >
                  <ArrowDownUp aria-hidden="true" /> Organizar orden
                </button>
              )}
            </div>
          )}
          {premios.length === 0 ? (
            <div className="premios-vacio">
              <Gift aria-hidden="true" />
              <h3>Aún no hay premios registrados</h3>
              {activa && (
                <button
                  type="button"
                  className="principal premio-boton"
                  onClick={() => editar({})}
                >
                  <Plus aria-hidden="true" /> Agregar primer premio
                </button>
              )}
            </div>
          ) : visibles?.length === 0 ? (
            <div className="premios-vacio">
              <Search aria-hidden="true" />
              <h3>No hay premios que coincidan</h3>
              <button
                type="button"
                onClick={() => {
                  buscar("");
                  filtrar("todos");
                }}
              >
                Limpiar búsqueda y filtros
              </button>
            </div>
          ) : (
            <ul className={`premios-catalogo premios-${vista}`}>
              {visibles?.map((p) => {
                const protegido = costosPorPremio.has(p.id_premio_rifa);
                const puedeCambiar = activa && p.estado === "pendiente";
                return (
                  <li className="premio-item" key={p.id_premio_rifa}>
                    <FotoPremio
                      key={p.imagen_url}
                      url={p.imagen_url}
                      sorpresa={p.es_sorpresa}
                    />
                    <span
                      className="premio-posicion"
                      aria-label={`Posición ${p.orden_sorteo}`}
                    >
                      {p.orden_sorteo}
                    </span>
                    <div className="premio-identidad">
                      <h3 title={p.nombre}>{p.nombre}</h3>
                      {p.descripcion && (
                        <p className="premio-descripcion" title={p.descripcion}>
                          {p.descripcion}
                        </p>
                      )}
                    </div>
                    <div className="premio-etiquetas">
                      <span className="premio-estado" data-estado={p.estado}>
                        {p.estado === "sorteado" ? "Sorteado" : "Pendiente"}
                      </span>
                      {p.es_sorpresa && (
                        <span className="premio-sorpresa">
                          <img src="/regalo-sorpresa.svg" alt="" />
                          Premio sorpresa
                        </span>
                      )}
                    </div>
                    <p className="premio-seleccion">
                      <SeleccionGanadora
                        numero={p.numero_extraccion_ganadora}
                      />
                    </p>
                    <div className="premio-acciones">
                      {(puedeCambiar || !activa) && (
                        <IconoBoton
                          etiqueta={
                            puedeCambiar
                              ? "Editar premio"
                              : "Editar costo del premio"
                          }
                          onClick={() => editar({ premio: p })}
                        >
                          <Pencil />
                        </IconoBoton>
                      )}
                      {puedeCambiar && (
                        <>
                          <IconoBoton
                            etiqueta="Cambiar posición"
                            onClick={() =>
                              editar({ premio: p, posicion: true })
                            }
                          >
                            <ArrowDownUp />
                          </IconoBoton>
                          <IconoBoton
                            etiqueta={
                              protegido
                                ? "El historial de costos debe conservarse"
                                : "Eliminar premio"
                            }
                            peligro
                            deshabilitado={protegido}
                            onClick={() => confirmarEliminacion(p)}
                          >
                            <Trash2 />
                          </IconoBoton>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {activa && (
            <AgregarPuestos
              r={r}
              alGuardar={() => completar("Premios por puestos agregados.")}
            />
          )}
        </>
      )}
      {edicion && premios && (
        <PanelEdicion
          edicion={edicion}
          r={r}
          premios={premios}
          costo={costosPorPremio.get(edicion.premio?.id_premio_rifa ?? "")}
          cerrar={() => editar(undefined)}
          alGuardar={() => {
            editar(undefined);
            completar(
              edicion.premio ? "Cambios guardados." : "Premio agregado.",
            );
            requestAnimationFrame(() =>
              titulo.current?.focus({ preventScroll: true }),
            );
          }}
        />
      )}
      {eliminar && (
        <EliminarPremio
          premio={eliminar}
          r={r}
          cerrar={() => confirmarEliminacion(undefined)}
          alEliminar={() => {
            confirmarEliminacion(undefined);
            completar("Premio eliminado.");
            requestAnimationFrame(() =>
              titulo.current?.focus({ preventScroll: true }),
            );
          }}
        />
      )}
    </section>
  );
}
