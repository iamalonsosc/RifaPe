import {
  ChevronDown,
  CircleCheck,
  History,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import {
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import { juegos } from "./catalogo-juegos";
import { fecha, numero, type Premio } from "./datos";
import type { Ganador, Seleccion } from "./datos-sorteo";
import "./historial-sorteo.css";

const porPagina = 10;
const numerosPorPagina = 100;
type Vista = "ganadores" | "extracciones";
type RegistroPremio = {
  orden: number;
  nombre: string;
  ganador?: Ganador;
  rondas: Seleccion[];
  rondaGanadora?: number;
};
export type AbrirHistorial = { abrirGanadores(): void };

const mostrarNumero = (n: number | undefined) => (n == null ? "—" : numero(n));

function agrupar(
  premios: Premio[],
  ganadores: Ganador[],
  extracciones: Seleccion[],
) {
  const porPremio = new Map<string, Seleccion[]>();
  for (const ronda of extracciones) {
    const grupo = porPremio.get(ronda.id_premio_rifa) ?? [];
    grupo.push(ronda);
    porPremio.set(ronda.id_premio_rifa, grupo);
  }
  const resultados = new Map(ganadores.map((g) => [Number(g.orden_sorteo), g]));
  const registros: RegistroPremio[] = [];
  for (const premio of premios) {
    const ganador = resultados.get(premio.orden_sorteo);
    const rondas = porPremio.get(premio.id_premio_rifa) ?? [];
    if (ganador || rondas.length)
      registros.push({
        orden: premio.orden_sorteo,
        nombre: premio.nombre,
        ganador,
        rondas: rondas.sort((a, b) => a.orden_extraccion - b.orden_extraccion),
        rondaGanadora: premio.numero_extraccion_ganadora,
      });
    resultados.delete(premio.orden_sorteo);
  }
  for (const [orden, ganador] of resultados) {
    registros.push({ orden, nombre: ganador.premio, ganador, rondas: [] });
  }
  return registros.sort((a, b) => b.orden - a.orden);
}

export function HistorialSorteo({
  ref,
  premios,
  ganadores,
  extracciones,
  universo,
  ocultar,
}: {
  ref: Ref<AbrirHistorial>;
  premios: Premio[];
  ganadores: Ganador[];
  extracciones: Seleccion[];
  universo?: number;
  ocultar?: Pick<Seleccion, "id_premio_rifa" | "orden_extraccion">;
}) {
  const contenedor = useRef<HTMLDetailsElement>(null);
  const resumen = useRef<HTMLElement>(null);
  const [abierto, mostrar] = useState(false);
  const [vista, elegirVista] = useState<Vista>("ganadores");
  const [pagina, cambiarPagina] = useState(0);
  const [detalle, abrirDetalle] = useState<number>();
  const visibles = useMemo(
    () =>
      extracciones.filter(
        (ronda) =>
          !(
            ronda.id_premio_rifa === ocultar?.id_premio_rifa &&
            Number(ronda.orden_extraccion) === ocultar?.orden_extraccion
          ),
      ),
    [extracciones, ocultar?.id_premio_rifa, ocultar?.orden_extraccion],
  );
  const registros = useMemo(
    () => (abierto ? agrupar(premios, ganadores, visibles) : []),
    [abierto, premios, ganadores, visibles],
  );

  useImperativeHandle(
    ref,
    () => ({
      abrirGanadores() {
        if (!contenedor.current) return;
        contenedor.current.open = true;
        mostrar(true);
        elegirVista("ganadores");
        cambiarPagina(0);
        abrirDetalle(undefined);
        resumen.current?.focus({ preventScroll: true });
        contenedor.current.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      },
    }),
    [],
  );

  const lista =
    vista === "ganadores"
      ? registros.filter((r) => r.ganador)
      : registros.filter((r) => r.rondas.length);
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const actual = Math.min(pagina, paginas - 1);
  const inicio = actual * porPagina;

  return (
    <details
      className="historial-sorteo"
      id="historial-sorteo-oficial"
      ref={contenedor}
      onToggle={(e) => mostrar(e.currentTarget.open)}
    >
      <summary ref={resumen} className="historial-encabezado">
        <History size={21} aria-hidden="true" />
        <span>
          <strong>Historial del sorteo ({ganadores.length})</strong>
          <small>Ganadores, extracciones y números elegibles</small>
        </span>
        <ChevronDown
          size={18}
          className="historial-flecha"
          aria-hidden="true"
        />
      </summary>
      {abierto && (
        <div className="historial-cuerpo">
          <dl className="historial-cifras">
            <div>
              <dt>Premios sorteados</dt>
              <dd>{ganadores.length}</dd>
            </div>
            <div>
              <dt>Ganadores registrados</dt>
              <dd>{ganadores.length}</dd>
            </div>
            <div>
              <dt>Extracciones realizadas</dt>
              <dd>{visibles.length}</dd>
            </div>
          </dl>
          <div
            className="historial-vistas"
            role="group"
            aria-label="Vista del historial"
          >
            {(["ganadores", "extracciones"] as const).map((opcion) => (
              <button
                type="button"
                key={opcion}
                aria-pressed={vista === opcion}
                onClick={() => {
                  if (vista === opcion) return;
                  elegirVista(opcion);
                  cambiarPagina(0);
                  abrirDetalle(undefined);
                }}
              >
                {opcion === "ganadores" ? "Ganadores" : "Extracciones"}
              </button>
            ))}
          </div>
          {lista.length ? (
            <>
              <ol
                className="historial-registros"
                aria-label={
                  vista === "ganadores"
                    ? "Premios sorteados"
                    : "Extracciones por premio"
                }
              >
                {lista.slice(inicio, inicio + porPagina).map((registro) => (
                  <Registro
                    key={registro.orden}
                    registro={registro}
                    abierto={detalle === registro.orden}
                    alternar={() =>
                      abrirDetalle(
                        detalle === registro.orden ? undefined : registro.orden,
                      )
                    }
                    universo={universo}
                    mostrarRondas={vista === "extracciones"}
                  />
                ))}
              </ol>
              <Paginacion
                actual={actual}
                paginas={paginas}
                total={lista.length}
                limite={porPagina}
                etiqueta="premios"
                seleccionar={(n) => {
                  cambiarPagina(n);
                  abrirDetalle(undefined);
                }}
              />
            </>
          ) : (
            <p>
              {vista === "ganadores"
                ? "Todavía no se han sorteado premios."
                : "Todavía no hay extracciones registradas."}
            </p>
          )}
        </div>
      )}
    </details>
  );
}

function Registro({
  registro,
  abierto,
  alternar,
  universo,
  mostrarRondas,
}: {
  registro: RegistroPremio;
  abierto: boolean;
  alternar: () => void;
  universo?: number;
  mostrarRondas: boolean;
}) {
  const id = useId();
  const { ganador, rondas, rondaGanadora } = registro;
  const juego = juegos.find(
    (j) => j.id === (ganador?.juego_sorteo ?? rondas.at(-1)?.juego_sorteo),
  );
  const [rondaSolicitada, solicitarRonda] = useState<string>();
  const momento =
    ganador?.fecha_resultado ??
    rondas.find((r) => r.es_ganadora)?.fecha_extraccion;
  const modalidad =
    rondaGanadora === 1
      ? "Primera extracción válida"
      : rondaGanadora === 3
        ? "A las tres es la vencida"
        : rondaGanadora
          ? `Extracción ${rondaGanadora} válida`
          : "Sin registro";
  return (
    <li className="historial-premio">
      <div className="historial-fila">
        <b
          className="historial-numero"
          data-numero-estado={
            ganador ? "ganador" : rondas.length ? "extraido" : undefined
          }
        >
          {mostrarNumero(ganador?.numero ?? rondas.at(-1)?.numero)}
        </b>
        <div className="historial-premio-info">
          <strong>{registro.nombre}</strong>
          {ganador?.participante && <span>{ganador.participante}</span>}
          <small>{juego?.nombre ?? "Juego sin registro"}</small>
        </div>
        <span
          className="historial-estado"
          data-ganador={!!ganador || undefined}
        >
          {ganador ? (
            <>
              <CircleCheck size={15} aria-hidden="true" /> Ganador
            </>
          ) : (
            "Sin ganador registrado"
          )}
        </span>
        <button
          type="button"
          className="historial-ver"
          aria-expanded={abierto}
          aria-controls={abierto ? id : undefined}
          aria-label={`${abierto ? "Ocultar detalle" : "Ver detalle"} de ${registro.nombre}`}
          onClick={() => {
            solicitarRonda(undefined);
            alternar();
          }}
        >
          {abierto ? "Ocultar detalle" : "Ver detalle"}
          <ChevronDown
            size={15}
            className="historial-flecha"
            aria-hidden="true"
          />
        </button>
      </div>
      {mostrarRondas && !abierto && (
        <Rondas
          rondas={rondas}
          elegir={(ronda) => {
            solicitarRonda(ronda.id_extraccion);
            alternar();
          }}
        />
      )}
      {abierto && (
        <div className="historial-detalle" id={id}>
          <h3>Información del premio</h3>
          <dl className="historial-datos">
            <div>
              <dt>Modalidad</dt>
              <dd>{modalidad}</dd>
            </div>
            {momento && Number.isFinite(Date.parse(momento)) && (
              <div>
                <dt>Fecha y hora del resultado</dt>
                <dd>
                  <time dateTime={momento}>{fecha(momento)}</time>
                </dd>
              </div>
            )}
          </dl>
          <DetalleRondas
            rondas={rondas}
            universo={universo}
            solicitada={rondaSolicitada}
          />
        </div>
      )}
    </li>
  );
}

const nombreRonda = (ronda: Seleccion) =>
  ronda.es_ganadora ? "Ronda ganadora" : "Ronda " + ronda.orden_extraccion;
const estadoRonda = (ronda: Seleccion) =>
  ronda.es_ganadora ? "ganador" : "extraido";
const clasificacion = {
  elegible: "Elegible",
  excluido: "No elegible",
  extraido: "Extraído sin premio",
  ganador: "Ganador",
};

function Rondas({
  rondas,
  elegida,
  elegir,
}: {
  rondas: Seleccion[];
  elegida?: string;
  elegir: (ronda: Seleccion) => void;
}) {
  if (!rondas.length)
    return <p>No se dispone de un registro de las rondas de este premio.</p>;
  return (
    <div
      className="historial-rondas"
      role="group"
      aria-label="Rondas realizadas"
    >
      {rondas.map((ronda) => (
        <button
          type="button"
          key={ronda.id_extraccion}
          data-numero-estado={estadoRonda(ronda)}
          aria-pressed={elegida === ronda.id_extraccion}
          onClick={() => elegir(ronda)}
        >
          <span>{nombreRonda(ronda)}</span>
          {ronda.es_ganadora ? (
            <Trophy size={15} aria-hidden="true" />
          ) : (
            <CircleCheck size={15} aria-hidden="true" />
          )}
          <strong>{mostrarNumero(ronda.numero)}</strong>
          <small>
            {ronda.es_ganadora ? "Ganador del premio" : "Extraído sin premio"}
          </small>
        </button>
      ))}
    </div>
  );
}

function DetalleRondas({
  rondas,
  universo,
  solicitada,
}: {
  rondas: Seleccion[];
  universo?: number;
  solicitada?: string;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  const [abierto, mostrar] = useState(!!solicitada);
  const [seleccion, seleccionar] = useState(solicitada);
  const [visita, reiniciarPagina] = useState(0);
  const actual =
    rondas.find((ronda) => ronda.id_extraccion === seleccion) ?? rondas[0];

  function elegir(ronda: Seleccion) {
    seleccionar(ronda.id_extraccion);
    reiniciarPagina((v) => v + 1);
    if (panel.current) panel.current.open = true;
    mostrar(true);
  }

  return (
    <>
      <Rondas
        rondas={rondas}
        elegida={abierto ? actual?.id_extraccion : undefined}
        elegir={elegir}
      />
      <details
        ref={panel}
        open={abierto}
        className="historial-elegibles"
        onToggle={(e) => mostrar(e.currentTarget.open)}
      >
        <summary className="historial-encabezado">
          <ShieldCheck size={19} aria-hidden="true" />
          <span>
            <strong>Historial de números elegibles</strong>
            <small>Consulta los números considerados en cada ronda.</small>
          </span>
          <ChevronDown
            size={16}
            className="historial-flecha"
            aria-hidden="true"
          />
        </summary>
        {abierto && (
          <>
            {rondas.length > 1 && (
              <div
                className="historial-vistas historial-selector-rondas"
                role="group"
                aria-label="Seleccionar ronda"
              >
                {rondas.map((ronda) => (
                  <button
                    type="button"
                    key={ronda.id_extraccion}
                    aria-pressed={ronda.id_extraccion === actual?.id_extraccion}
                    onClick={() => elegir(ronda)}
                  >
                    {nombreRonda(ronda)}
                  </button>
                ))}
              </div>
            )}
            <CuadriculaHistorica
              key={actual?.id_extraccion + ":" + visita}
              universo={universo}
              ronda={actual}
            />
          </>
        )}
      </details>
    </>
  );
}

function CuadriculaHistorica({
  universo,
  ronda,
}: {
  universo?: number;
  ronda?: Seleccion;
}) {
  const muestra = ronda?.numeros_elegibles;
  const extraido = ronda?.numero;
  const ganador = ronda?.es_ganadora;
  const resultado = ronda ? estadoRonda(ronda) : undefined;
  const titulo = ronda
    ? "Números elegibles al iniciar la " + nombreRonda(ronda).toLowerCase()
    : "Números elegibles al iniciar el premio";
  const elegibles = useMemo(
    () => (Array.isArray(muestra) ? new Set(muestra) : undefined),
    [muestra],
  );
  const total = useMemo(
    () =>
      universo &&
      Array.isArray(muestra) &&
      muestra.every((n) => Number.isSafeInteger(n) && n >= 1 && n <= universo)
        ? universo
        : undefined,
    [muestra, universo],
  );
  const muestraOrdenada = useMemo(
    () => (!total && elegibles ? [...elegibles].sort((a, b) => a - b) : []),
    [elegibles, total],
  );
  // El rango consecutivo solo se usa con el universo de la rifa acreditado.
  const posicion =
    extraido == null
      ? -1
      : total &&
          Number.isSafeInteger(extraido) &&
          extraido >= 1 &&
          extraido <= total
        ? extraido - 1
        : muestraOrdenada.indexOf(extraido);
  const [pagina, seleccionar] = useState(
    Math.max(0, Math.floor(posicion / numerosPorPagina)),
  );
  const cantidad = total ?? elegibles?.size ?? 0;
  const paginas = Math.max(1, Math.ceil(cantidad / numerosPorPagina));
  const actual = Math.min(pagina, paginas - 1);
  const inicio = actual * numerosPorPagina;
  const numeros = total
    ? Array.from(
        { length: Math.min(numerosPorPagina, total - inicio) },
        (_, i) => inicio + i + 1,
      )
    : muestraOrdenada.slice(inicio, inicio + numerosPorPagina);
  const inconsistente =
    extraido != null && !!elegibles && !elegibles.has(extraido);

  return (
    <div className="historial-cuadricula-contenido">
      <h4>{titulo}</h4>
      {elegibles ? (
        <>
          <p>
            {elegibles.size} números considerados{total ? " de " + total : ""}
          </p>
          <div className="historial-leyenda">
            {Object.entries(clasificacion).map(([estado, etiqueta]) => (
              <span key={estado} data-numero-estado={estado}>
                {etiqueta}
              </span>
            ))}
          </div>
          {!total && (
            <p>
              El registro conserva los elegibles. El total histórico de números
              no está disponible.
            </p>
          )}
          <ul className="historial-cuadricula" aria-label={titulo}>
            {numeros.map((n) => {
              const estado = !elegibles.has(n)
                ? "excluido"
                : n === extraido && resultado
                  ? resultado
                  : "elegible";
              return (
                <li key={n} data-numero-estado={estado}>
                  {numero(n)}
                  <span className="sr-only"> · {clasificacion[estado]}</span>
                </li>
              );
            })}
          </ul>
          {paginas > 1 && (
            <Paginacion
              actual={actual}
              paginas={paginas}
              total={cantidad}
              limite={numerosPorPagina}
              etiqueta="números"
              seleccionar={seleccionar}
            />
          )}
        </>
      ) : (
        <p>
          No se dispone del registro histórico de números elegibles para esta
          ronda.
        </p>
      )}
      {inconsistente && (
        <p className="historial-aviso">
          El número extraído {mostrarNumero(extraido)} no figura entre los
          elegibles registrados para esta ronda.
        </p>
      )}
      {ronda && (
        <>
          <dl className="historial-cifras">
            <div data-numero-estado="elegible">
              <dt>Elegibles</dt>
              <dd>{elegibles?.size ?? "—"}</dd>
            </div>
            <div data-numero-estado="excluido">
              <dt>No elegibles</dt>
              <dd>{total && elegibles ? total - elegibles.size : "—"}</dd>
            </div>
            <div data-numero-estado={resultado}>
              <dt>{ganador ? "Ganador" : "Número extraído"}</dt>
              <dd>{mostrarNumero(extraido)}</dd>
            </div>
          </dl>
          <p className="historial-nota">
            {ganador
              ? "Esta extracción determina al ganador definitivo del premio."
              : "Esta extracción no otorga el premio."}
          </p>
        </>
      )}
      {elegibles && (
        <p className="historial-nota">
          Registro histórico de los números considerados al iniciar esta ronda.
        </p>
      )}
    </div>
  );
}

function Paginacion({
  actual,
  paginas,
  total,
  limite,
  etiqueta,
  seleccionar,
}: {
  actual: number;
  paginas: number;
  total: number;
  limite: number;
  etiqueta: string;
  seleccionar: (pagina: number) => void;
}) {
  return (
    <div
      className="historial-paginacion"
      aria-label={`Paginación de ${etiqueta}`}
    >
      {paginas > 1 && (
        <button
          type="button"
          disabled={actual === 0}
          onClick={() => seleccionar(actual - 1)}
        >
          Anterior
        </button>
      )}
      <span>
        Mostrando {actual * limite + 1}–{Math.min((actual + 1) * limite, total)}{" "}
        de {total} {etiqueta}
      </span>
      {paginas > 1 && (
        <button
          type="button"
          disabled={actual + 1 === paginas}
          onClick={() => seleccionar(actual + 1)}
        >
          Siguiente
        </button>
      )}
    </div>
  );
}
