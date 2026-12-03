import { useId, useState, type ReactNode } from "react";
import {
  Ban,
  ChevronDown,
  CircleCheck,
  CircleX,
  Clock,
  Ellipsis,
  FileText,
  History,
  Layers,
  MessageCircle,
  Ticket,
  Wallet,
} from "lucide-react";
import { fecha, numero, soles, type Fila } from "./datos";
import { HistorialPagosCompacto } from "./pagos";

export const estadosOperacion = {
  pendiente: {
    etiqueta: "Pendiente de pago",
    filtro: "Pendientes",
    Icono: Clock,
  },
  parcial: { etiqueta: "Pago parcial", filtro: "Pago parcial", Icono: Wallet },
  pagada: { etiqueta: "Pagado", filtro: "Pagadas", Icono: CircleCheck },
  cancelada: { etiqueta: "Cancelado", filtro: "Canceladas", Icono: CircleX },
  anulada: { etiqueta: "Anulado", filtro: "Anuladas", Icono: Ban },
  reservada: { etiqueta: "Reservado", filtro: "Reservas", Icono: Clock },
  convertida: { etiqueta: "Convertida en venta", Icono: CircleCheck },
  ajuste: { etiqueta: "Anulación parcial", Icono: Ban },
};
export type EstadoOperacion = keyof typeof estadosOperacion;

export const filtrosOperaciones = [
  { id: "todas", texto: "Todas", Icono: Layers },
  { id: "pendiente", texto: "Pendientes", Icono: Clock },
  { id: "parcial", texto: "Pago parcial", Icono: Wallet },
  { id: "pagada", texto: "Pagadas", Icono: CircleCheck },
  { id: "cancelada", texto: "Canceladas", Icono: CircleX },
  { id: "anulada", texto: "Anuladas", Icono: Ban },
  { id: "ventas", texto: "Ventas", Icono: Ticket },
  { id: "reservas", texto: "Reservas", Icono: Clock },
] as const;
export type FiltroOperacion = (typeof filtrosOperaciones)[number]["id"];

export function CabeceraOperacion({
  nombre,
  estado,
  tipo,
  numeros,
  momento,
  saldo,
  total,
}: {
  nombre: string;
  estado: EstadoOperacion;
  tipo: string;
  numeros: string[];
  momento: unknown;
  saldo?: number | null;
  total?: number | null;
}) {
  const { etiqueta, Icono } = estadosOperacion[estado];
  const limite = 4;
  return (
    <summary className="cabecera-operacion" data-operacion={tipo}>
      <strong className="persona-operacion" title={nombre}>
        {nombre}
      </strong>
      <span className="estado-operacion" data-tono={estado}>
        <Icono size={15} aria-hidden />
        {etiqueta}
      </span>
      <ChevronDown className="flecha-operacion" size={18} aria-hidden />
      <small className="meta-operacion">
        <span>
          {numeros.length} {numeros.length === 1 ? "número" : "números"} ·{" "}
          {fecha(String(momento))}
        </span>
        {saldo != null && saldo > 0 ? (
          <strong className="importe-meta">Saldo {soles(saldo)}</strong>
        ) : total != null ? (
          <span className="importe-meta">{soles(total)}</span>
        ) : null}
      </small>
      {numeros.length > 0 && (
        <small className="numeros-previos">
          Números:{" "}
          {numeros
            .slice(0, limite)
            .map((n) => numero(Number(n)))
            .join(", ")}
          {numeros.length > limite && ` + ${numeros.length - limite} más`}
        </small>
      )}
    </summary>
  );
}

export function PanelOperacion({
  resumen,
  movimientos = [],
  total = 0,
  abono,
  completar,
  detalles,
  mas,
  boleto,
}: {
  resumen?: ReactNode;
  movimientos?: Fila[];
  total?: number;
  abono?: (cerrar: () => void) => ReactNode;
  completar?: boolean;
  detalles: ReactNode;
  mas?: ReactNode;
  boleto?: { url: string; compartir?: () => void };
}) {
  const id = useId();
  const [panel, abrir] = useState("");
  const [abonoVisitado, prepararAbono] = useState(false);
  const alternar = (destino: string) => {
    if (destino === "abono") prepararAbono(true);
    abrir(panel === destino ? "" : destino);
  };
  const accion = (destino: string, texto: string, Icono: typeof Wallet) => (
    <button
      type="button"
      aria-controls={id + destino}
      aria-expanded={panel === destino}
      onClick={() => alternar(destino)}
    >
      <Icono size={16} aria-hidden />
      {texto}
    </button>
  );
  return (
    <div className="detalle-operacion">
      {resumen}
      <div className="acciones-operacion">
        {abono &&
          accion(
            "abono",
            panel === "abono"
              ? "Ocultar abono"
              : completar
                ? "Completar pago"
                : "Registrar abono",
            Wallet,
          )}
        {boleto && (
          <>
            <a href={boleto.url} target="_blank" rel="noreferrer">
              <Ticket size={16} aria-hidden />
              Ver boleto
            </a>
            {boleto.compartir && (
              <button type="button" onClick={boleto.compartir}>
                <MessageCircle size={16} aria-hidden />
                WhatsApp
              </button>
            )}
          </>
        )}
        {accion("pagos", `Historial de pagos (${movimientos.length})`, History)}
        {accion("detalles", "Detalles", FileText)}
        {mas && accion("mas", "Más acciones", Ellipsis)}
      </div>
      {abono && (
        <div
          id={id + "abono"}
          className="panel-accion-operacion"
          hidden={panel !== "abono"}
        >
          {abonoVisitado &&
            abono(() => abrir((actual) => (actual === "abono" ? "" : actual)))}
        </div>
      )}
      <div
        id={id + "pagos"}
        className="panel-accion-operacion"
        hidden={panel !== "pagos"}
      >
        {panel === "pagos" && (
          <HistorialPagosCompacto movimientos={movimientos} total={total} />
        )}
      </div>
      <div
        id={id + "detalles"}
        className="panel-accion-operacion"
        hidden={panel !== "detalles"}
      >
        {detalles}
      </div>
      {mas && (
        <div
          id={id + "mas"}
          className="panel-accion-operacion"
          hidden={panel !== "mas"}
        >
          {mas}
        </div>
      )}
    </div>
  );
}
