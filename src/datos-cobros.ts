import { filas, rpc } from "./datos";
import type { DestinoRifa } from "./datos-participantes";

export type Cobro = {
  id_reserva: string;
  id_venta: string | null;
  id_persona: string;
  id_rifa: string;
  fecha_creacion: string;
  fecha_vencimiento: string | null;
  vencimiento_suspendido: boolean;
  tarifa_heredada: boolean;
  total: number;
  abonado: number;
  saldo: number;
  numeros: number[];
};

export type Recordatorio = {
  id_recordatorio: string;
  id_reserva: string;
  id_venta: string | null;
  id_perfil: string;
  fecha_confirmacion: string;
  canal: "WhatsApp";
  saldo_recordado: number;
  reserva: { id_persona: string; id_rifa: string; fecha_creacion?: string };
  perfil: { nombre: string } | null;
};

export const cargarCobros = () =>
  filas<Cobro>("vw_cobros_reserva", undefined, "id_reserva,id_venta");
export const cargarRecordatorios = () =>
  filas<Recordatorio>(
    "recordatorio_pago",
    undefined,
    "id_recordatorio",
    "id_recordatorio,id_reserva,id_venta,id_perfil,fecha_confirmacion,canal,saldo_recordado,reserva(id_persona,id_rifa,fecha_creacion),perfil(nombre)",
  );

export async function obtenerCobro(id: string) {
  const cobro = (
    await filas<Cobro>("vw_cobros_reserva", ["id_reserva", id], "id_reserva")
  )[0];
  if (!cobro)
    throw Error(
      "La reserva ya no tiene un saldo cobrable. Actualiza la consulta.",
    );
  return cobro;
}

export async function consultarMensaje(id: string) {
  const fila = (
    await filas<{ mensaje: string }>(
      "recordatorio_pago",
      ["id_recordatorio", id],
      "id_recordatorio",
      "mensaje",
    )
  )[0];
  if (!fila) throw Error("El recordatorio ya no está disponible.");
  return fila.mensaje;
}

export const confirmarRecordatorio = (
  solicitud: string,
  cobro: Cobro,
  mensaje: string,
) =>
  rpc<string>("confirmar_recordatorio_pago", {
    p_solicitud: solicitud,
    p_reserva: cobro.id_reserva,
    p_venta: cobro.id_venta,
    p_saldo: cobro.saldo,
    p_mensaje: mensaje,
  });

export function destinoCobro(
  idRifa: string,
  idReserva: string,
  idVenta?: string | null,
): DestinoRifa {
  return {
    id: idRifa,
    pestana: "Números y ventas",
    operacion: idVenta ? "venta:" + idVenta : "reserva:" + idReserva,
  };
}

const horasProximoVencimiento = 72;
export function estadoVencimiento(cobro: Cobro, ahora: number) {
  if (cobro.vencimiento_suspendido) return "Sin vencimiento automático";
  if (!cobro.fecha_vencimiento) return "Sin vencimiento";
  const vencimiento = Date.parse(cobro.fecha_vencimiento);
  if (vencimiento <= ahora) return "Vencida con cobro vigente";
  return vencimiento - ahora <= horasProximoVencimiento * 3600000
    ? "Próxima a vencer"
    : "Vigente";
}

const diaLima = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "America/Lima",
});
export function fechaLima(dato: string | number) {
  const partes = diaLima.formatToParts(new Date(dato));
  const valores = Object.fromEntries(
    partes.map((parte) => [parte.type, parte.value]),
  );
  return `${valores.year}-${valores.month.padStart(2, "0")}-${valores.day.padStart(2, "0")}`;
}
