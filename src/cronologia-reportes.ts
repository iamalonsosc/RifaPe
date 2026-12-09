import type { Rifa } from "./datos";
import type { ReporteFinanciero } from "./finanzas";

type OperacionReporte = Pick<
  ReporteFinanciero["operaciones"][number],
  "id" | "fecha" | "fechaBaja" | "fechaCambio" | "estado"
> & { reservaOrigen?: string | null };

export function fechaEventoOperacion(operacion: OperacionReporte) {
  switch (operacion.estado) {
    case "Convertida":
      return operacion.fechaCambio;
    case "Cancelada":
    case "Anulada":
    case "Vencida":
      return operacion.fechaBaja;
    default:
      return operacion.fecha;
  }
}

export function boletoHistorial(
  op: Pick<ReporteFinanciero["operaciones"][number], "estado" | "boleto">,
) {
  if (
    op.boleto === "Pendiente de emisión" &&
    ["Cancelada", "Anulada", "Convertida", "Vencida"].includes(op.estado)
  )
    return "Sin emisión vinculada";
  return op.boleto;
}

function microsegundos(fecha?: string | null) {
  const fraccion = fecha?.match(/:\d{2}\.(\d+)/)?.[1] ?? "";
  return Number(fraccion.padEnd(6, "0").slice(3, 6));
}

function compararInstantes(
  fechaA?: string | null,
  fechaB?: string | null,
  ascendente = false,
) {
  const a = Date.parse(fechaA ?? "");
  const b = Date.parse(fechaB ?? "");
  if (Number.isFinite(a) !== Number.isFinite(b))
    return Number.isFinite(a) ? -1 : 1;
  if (!Number.isFinite(a)) return 0;
  // PostgreSQL puede devolver microsegundos y Date.parse conserva milisegundos.
  return (
    (ascendente ? 1 : -1) *
    (a - b || microsegundos(fechaA) - microsegundos(fechaB))
  );
}

export function compararCronologia(
  fechaA: string | null | undefined,
  fechaB: string | null | undefined,
  claveA: string,
  claveB: string,
  ascendente = false,
) {
  return (
    compararInstantes(fechaA, fechaB, ascendente) ||
    claveA.localeCompare(claveB)
  );
}

export function ordenarRifasReporte<
  T extends Pick<Rifa, "estado" | "fecha_creacion" | "id_rifa">,
>(rifas: readonly T[]) {
  const grupo = (estado: string) =>
    estado === "activa" ? 0 : ["anulada", "terminada"].includes(estado) ? 2 : 1;
  return [...rifas].sort(
    (a, b) =>
      grupo(a.estado) - grupo(b.estado) ||
      compararCronologia(
        a.fecha_creacion,
        b.fecha_creacion,
        a.id_rifa,
        b.id_rifa,
        a.estado === "activa",
      ),
  );
}

const formatoDia = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const formatoHora = (segundos: boolean) =>
  new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
    ...(segundos && { second: "2-digit" }),
    hour12: true,
  });
const conSegundos = formatoHora(true),
  sinSegundos = formatoHora(false);
export function fechaHistorial(valor: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor))
    return valor.split("-").reverse().join("/");
  const instante = Date.parse(valor);
  if (!Number.isFinite(instante)) return "Fecha sin registro";
  const hora = /[T ]\d{2}:\d{2}:\d{2}/.test(valor) ? conSegundos : sinSegundos;
  return formatoDia.format(instante) + "\n" + hora.format(instante);
}

export function ordenarOperaciones<T extends OperacionReporte>(
  operaciones: readonly T[],
  ascendente = false,
) {
  return [...operaciones].sort((a, b) => {
    const tiempo = compararInstantes(
      fechaEventoOperacion(a),
      fechaEventoOperacion(b),
      ascendente,
    );
    if (tiempo) return tiempo;
    // Agrupar el flujo hace transitivo el desempate incluso si coincide un tercer evento.
    const flujo = (a.reservaOrigen ?? a.id).localeCompare(
      b.reservaOrigen ?? b.id,
    );
    return (
      flujo ||
      (ascendente ? 1 : -1) *
        (Number(!!a.reservaOrigen) - Number(!!b.reservaOrigen)) ||
      a.id.localeCompare(b.id)
    );
  });
}
