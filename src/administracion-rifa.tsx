import { useId, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  ExternalLink,
  Gift,
  LayoutGrid,
  Settings,
  Share2,
  Tag,
  Ticket,
  TicketCheck,
  Trophy,
} from "lucide-react";
import { ImagenRifa } from "./biblioteca-rifas";
import {
  enlaceDisponibilidad,
  fecha,
  soles,
  type Fila,
  type Rifa,
} from "./datos";
import { gruposRifa } from "./resumen";
import { copiarTexto } from "./whatsapp";

const pestanas = [
  ["Premios", Gift],
  ["Números y ventas", LayoutGrid],
  ["Boletos", Ticket],
  ["Sorteo", Trophy],
  ["Configuración", Settings],
] as const;
export type PestanaRifa = (typeof pestanas)[number][0];

export function PestanasRifa({
  activa,
  seleccionar,
}: {
  activa: PestanaRifa;
  seleccionar: (pestana: PestanaRifa) => void;
}) {
  return (
    <nav className="rifa-pestanas" aria-label="Módulos de la rifa">
      <div>
        {pestanas.map(([etiqueta, Icono]) => (
          <button
            key={etiqueta}
            type="button"
            aria-pressed={activa === etiqueta}
            onClick={() => seleccionar(etiqueta)}
          >
            <Icono size={18} aria-hidden="true" /> {etiqueta}
          </button>
        ))}
      </div>
    </nav>
  );
}

const estadosNumero = [
  ["vendidos", "Números vendidos", TicketCheck],
  ["reservados", "Números reservados", Clock3],
  ["disponibles", "Números disponibles", Ticket],
] as const;
const formatoCantidad = new Intl.NumberFormat("es-PE");

function cantidad(valor: unknown) {
  if (typeof valor !== "number" && typeof valor !== "string") return undefined;
  if (typeof valor === "string" && !valor.trim()) return undefined;
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero >= 0 ? numero : undefined;
}

function mostrarCantidad(valor?: number) {
  return valor === undefined ? "Sin datos" : formatoCantidad.format(valor);
}

function IndicadoresRifa({
  resumen,
  total,
  premios,
}: {
  resumen?: Fila;
  total: number;
  premios?: number;
}) {
  const indicadores = estadosNumero.map(([estado, etiqueta, Icono]) => ({
    estado,
    etiqueta,
    Icono,
    valor: cantidad(resumen?.[estado]),
  }));
  const totalNumeros = cantidad(total);
  const suma = indicadores.reduce(
    (acumulado, { valor }) => acumulado + (valor ?? 0),
    0,
  );
  const completo =
    totalNumeros === suma &&
    indicadores.every(({ valor }) => valor !== undefined);
  const vendidos = indicadores[0].valor;
  const porcentaje = (valor: number) =>
    totalNumeros ? (100 * valor) / totalNumeros : 0;
  const porcentajeVendido =
    vendidos === undefined ||
    totalNumeros === undefined ||
    vendidos > totalNumeros
      ? undefined
      : Math.round(porcentaje(vendidos));
  return (
    <>
      <dl className="rifa-indicadores">
        {[
          ...indicadores,
          {
            estado: "premios",
            etiqueta: "Premios registrados",
            Icono: Gift,
            valor: premios,
          },
        ].map(({ estado, etiqueta, Icono, valor }) => (
          <div key={estado} data-tipo={estado}>
            <Icono size={20} aria-hidden="true" />
            <dt>{etiqueta}</dt>
            <dd>{mostrarCantidad(valor)}</dd>
          </div>
        ))}
      </dl>
      <div className="rifa-progreso">
        <div>
          <strong>Progreso de ventas</strong>
          <span>
            {porcentajeVendido !== undefined && (
              <strong>{porcentajeVendido}% vendido · </strong>
            )}
            Total: {mostrarCantidad(totalNumeros)}
          </span>
        </div>
        <div className="rifa-progreso-barra" aria-hidden="true">
          {suma <= (totalNumeros ?? 0) &&
            indicadores.map(({ estado, valor }) => (
              <span
                key={estado}
                data-tipo={estado}
                style={{ width: porcentaje(valor ?? 0) + "%" }}
              />
            ))}
        </div>
        {!completo && <small>Desglose de números incompleto.</small>}
      </div>
    </>
  );
}

export function CabeceraRifa({
  rifa,
  resumen,
  vencida,
  cantidadPremios,
  volverARifas,
  volverAlResumen,
  gestionarVentas,
}: {
  rifa: Rifa;
  resumen?: Fila;
  vencida: boolean;
  cantidadPremios?: number;
  volverARifas: () => void;
  volverAlResumen?: () => void;
  gestionarVentas: () => void;
}) {
  const [expandida, expandir] = useState(true);
  const [copiando, indicarCopia] = useState(false);
  const [enlaceCopiado, marcarCopia] = useState("");
  const copiaManual = useRef<HTMLDialogElement>(null);
  const detalle = useId();
  const titulo = useId();
  const tituloCopia = useId();
  const enlace = enlaceDisponibilidad(rifa);
  const urlPublica = enlace ? new URL(enlace, window.location.origin).href : "";
  const copiado = !!urlPublica && enlaceCopiado === urlPublica;
  const etiquetaCopia = copiando
    ? "Copiando…"
    : copiado
      ? "Copiado"
      : "Copiar enlace";
  const ventasAbiertas =
    rifa.estado === "activa" ||
    (rifa.estado === "en_sorteo" && rifa.ventas_abiertas);
  const estado = gruposRifa.find((grupo) => grupo.estado === rifa.estado);
  const fechaValida = Number.isFinite(Date.parse(rifa.fecha_sorteo));

  async function copiarEnlace() {
    if (copiando) return;
    indicarCopia(true);
    marcarCopia("");
    let limite: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        copiarTexto(urlPublica),
        new Promise<never>((_, rechazar) => {
          limite = setTimeout(
            () => rechazar(new Error("Copia sin respuesta")),
            2000,
          );
        }),
      ]);
      marcarCopia(urlPublica);
    } catch {
      copiaManual.current?.showModal();
    } finally {
      clearTimeout(limite);
      indicarCopia(false);
    }
  }

  return (
    <>
      <div className="rifa-retorno">
        {volverAlResumen && (
          <button type="button" onClick={volverAlResumen}>
            <ArrowLeft size={16} aria-hidden="true" /> Volver al resumen
          </button>
        )}
        <nav aria-label="Ruta de la rifa">
          <button
            type="button"
            onClick={volverARifas}
            aria-label="Volver a rifas"
          >
            {!volverAlResumen && <ArrowLeft size={16} aria-hidden="true" />}
            Rifas
          </button>
          <ChevronRight size={15} aria-hidden="true" />
          <span aria-current="page" title={rifa.nombre}>
            {rifa.nombre}
          </span>
        </nav>
      </div>
      <section
        className="rifa-cabecera"
        data-expandida={expandida}
        aria-labelledby={titulo}
      >
        <ImagenRifa
          key={rifa.imagen_premio_url}
          url={rifa.imagen_premio_url}
          alt="Imagen de la rifa"
        />
        <div className="rifa-identidad">
          <div className="rifa-titulo">
            <div>
              <h1 id={titulo}>{rifa.nombre}</h1>
              <div className="rifa-estado">
                <span className="biblioteca-etiqueta" data-estado={rifa.estado}>
                  {estado?.etiqueta ?? rifa.estado}
                </span>
                {expandida && vencida && (
                  <span className="biblioteca-etiqueta" data-estado="vencida">
                    <CircleAlert size={14} aria-hidden="true" /> Fecha vencida
                  </span>
                )}
                {fechaValida && (
                  <time dateTime={rifa.fecha_sorteo}>
                    <CalendarDays size={16} aria-hidden="true" />{" "}
                    {fecha(rifa.fecha_sorteo)}
                  </time>
                )}
              </div>
            </div>
            <button
              type="button"
              className="panel-boton rifa-control"
              aria-label={expandida ? "Contraer cabecera" : "Expandir cabecera"}
              aria-expanded={expandida}
              aria-controls={detalle}
              onClick={() => expandir(!expandida)}
            >
              <ChevronDown size={21} aria-hidden="true" />
            </button>
          </div>
          <div
            className="rifa-detalle"
            id={detalle}
            inert={!expandida}
            aria-hidden={!expandida}
          >
            <div>
              <div className="rifa-acciones">
                <span className="rifa-precio">
                  <Tag size={17} aria-hidden="true" />{" "}
                  <strong>{soles(rifa.precio_numero)}</strong> por número
                </span>
                {ventasAbiertas && (
                  <button
                    type="button"
                    className="principal"
                    onClick={gestionarVentas}
                  >
                    <LayoutGrid size={17} aria-hidden="true" /> Gestionar ventas
                  </button>
                )}
                {urlPublica && (
                  <>
                    <a href={enlace} target="_blank" rel="noreferrer">
                      <ExternalLink size={17} aria-hidden="true" /> Página
                      pública
                    </a>
                    <button
                      className="rifa-copiar"
                      type="button"
                      aria-disabled={copiando}
                      data-copiado={copiado}
                      onClick={() => void copiarEnlace()}
                    >
                      {copiado ? (
                        <Check size={17} aria-hidden="true" />
                      ) : (
                        <Share2 size={17} aria-hidden="true" />
                      )}
                      <span className="rifa-copiar-texto">
                        <span aria-hidden="true">Copiar enlace</span>
                        <span>{etiquetaCopia}</span>
                      </span>
                    </button>
                  </>
                )}
              </div>
              {urlPublica && (
                <p className="rifa-aviso" role="status">
                  {copiado ? "Enlace copiado." : copiando ? "Copiando…" : ""}
                </p>
              )}
              <IndicadoresRifa
                resumen={resumen}
                total={rifa.cantidad_numeros}
                premios={cantidadPremios}
              />
            </div>
          </div>
        </div>
      </section>
      {urlPublica && (
        <dialog
          className="rifa-copia-manual"
          ref={copiaManual}
          aria-labelledby={tituloCopia}
        >
          <h2 id={tituloCopia}>Copiar enlace de disponibilidad</h2>
          <p>
            La copia automática no se confirmó. El enlace está seleccionado para
            que puedas copiarlo.
          </p>
          <input
            aria-label="Enlace de disponibilidad"
            readOnly
            value={urlPublica}
            onFocus={(e) => e.currentTarget.select()}
          />
          <form method="dialog">
            <button type="submit">Cerrar</button>
          </form>
        </dialog>
      )}
    </>
  );
}
