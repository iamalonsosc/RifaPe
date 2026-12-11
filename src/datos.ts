import { createClient } from "@supabase/supabase-js";
import { urlPublica } from "./enlaces-publicos";
import type { IdJuego } from "./juegos-sorteo";
const url = import.meta.env.VITE_SUPABASE_URL,
  clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const consultasPublicas = [
  "/functions/v1/consultar-boleto",
  "/functions/v1/consultar-disponibilidad",
];
const opcionesLocales = import.meta.env.DEV && url ? {
  global: {
    fetch: (solicitud: RequestInfo | URL, opciones?: RequestInit) => {
      const destino = consultasPublicas.find((ruta) => solicitud === new URL(ruta, url).href);
      return fetch(destino ?? solicitud, opciones);
    },
  },
} : undefined;
export const db = url && clave ? createClient(url, clave, opcionesLocales) : null;
export type Fila = { [campo: string]: string | number | boolean | null };
export type TipoMetodoPago = "Yape" | "Plin" | "Otros";
export interface MetodoPago {
  tipo: TipoMetodoPago;
  nombre: string;
  referencia: string;
}
export interface Rifa {
  juego_sorteo?: IdJuego;
  tipo_metodo_pago?: TipoMetodoPago | null;
  nombre_metodo_pago?: string | null;
  referencia_pago?: string | null;
  token_disponibilidad: string;
  disponibilidad_habilitada: boolean;
  mostrar_foto_publica: boolean;
  mostrar_precio_publico: boolean;
  mostrar_fecha_publica: boolean;
  mostrar_premios_publicos: boolean;
  incluir_numeros_sin_pagar?: boolean;
  mantener_reservas_despues_sorteo?: boolean;
  incorporacion_ventas_sorteo?: "inmediata" | "siguiente_premio";
  permitir_ventas_sorteo?: boolean;
  ventas_abiertas?: boolean;
  precio_en_vivo?: number;
  token_consulta?: string;
  id_rifa: string;
  nombre: string;
  descripcion: string | null;
  precio_numero: number;
  cantidad_numeros: number;
  fecha_creacion?: string;
  fecha_sorteo: string;
  regla_ganador: string;
  estado: string;
  imagen_premio_url: string | null;
}

export function enlaceDisponibilidad(rifa: Rifa) {
  return rifa.disponibilidad_habilitada && rifa.token_disponibilidad
    ? urlPublica("/disponibilidad/" + encodeURIComponent(rifa.token_disponibilidad))
    : undefined;
}

export interface Premio {
  id_premio_rifa: string;
  nombre: string;
  descripcion: string | null;
  imagen_url: string | null;
  orden_sorteo: number;
  numero_extraccion_ganadora: number;
  es_sorpresa: boolean;
  prioridad: number | null;
  estado: string;
}
export interface Persona {
  id_persona: string;
  nombres: string;
  apellidos: string | null;
  telefono: string | null;
  fecha_creacion?: string;
}
export interface Numero {
  id_numero_rifa: string;
  numero: number;
  estado: string;
}
export interface Visual {
  mostrar_fotos_premios?: boolean;
  titulo: string;
  tema: string;
  mostrar_premio: boolean;
  mostrar_lugar: boolean;
  mostrar_qr: boolean;
  fondo_url: string | null;
}
export interface Ticket {
  metodo_pago?: MetodoPago | null;
  saldo_pendiente?: number;
  tiene_abonos?: boolean;
  importes?: {total: number; saldo: number} | null;
  incluir_numeros_sin_pagar?: boolean;
  premios_publicos?: {
    orden: number;
    nombre: string;
    descripcion?: string;
    imagen?: string;
    sorpresa: boolean;
  }[];
  numeros_anulados?: number[];
  numeros?: number[];
  codigo_grupo?: string;
  estado_rifa?: string;
  estados_numeros?: { numero: number; estado_numero: string }[];
  participante: string;
  numero: number;
  rifa: string;
  fecha: string;
  premio: string;
  destacados?: string[];
  fotos_destacadas?: (string | null)[];
  mas_premios?: boolean;
  imagen?: string | null;
  telefono?: string | null;
  plantilla: Visual;
  estado: string;
  codigo: string;
  direccion?: string;
  enlace_mapa?: string;
  modalidad?: string;
  destino?: string;
}
export interface Boleto {
  id_detalle_venta: string | null;
  token_publico: string;
  estado: string;
  datos_emision_historicos: Ticket;
}
export async function filas<T>(
  tabla: string,
  filtro?: [string, string],
  orden?: string,
  columnas = "*",
  filtros: [string, string][] = [],
): Promise<T[]> {
  if (!db) throw Error("Configura las variables de Supabase.");
  const resultado: T[] = [];
  for (let desde = 0; ; desde += 500) {
    let consulta = db.from(tabla).select(columnas);
    for (const condicion of filtros) consulta = consulta.eq(...condicion);
    if (filtro) consulta = consulta.eq(...filtro);
    if (orden) for (const columna of orden.split(",")) consulta = consulta.order(columna);
    const { data, error } = await consulta.range(desde, desde + 499);
    if (error) throw Error(error.message);
    resultado.push(...(data as T[]));
    if (data.length < 500) return resultado;
  }
}
export async function rpc<T = unknown>(
  nombre: string,
  parametros: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const consulta = db!.rpc(nombre, parametros);
  const { data, error } = await (signal ? consulta.abortSignal(signal) : consulta);
  if (error) throw Error(error.message);
  return data as T;
}
export function resumenBoletos(lineas: Fila[], boletos: Fila[]) {
  const anulados = new Set(
    boletos
      .filter((b) => b.estado === "anulado")
      .map((b) => b.id_detalle_venta),
  );
  const retirados: number[] = [],
    vigentes: number[] = [];
  for (const linea of lineas) {
    const lista =
      linea.estado_detalle === "cancelado" ||
      anulados.has(linea.id_detalle_venta)
        ? retirados
        : vigentes;
    lista.push(Number(linea.numero));
  }
  const listar = (ns: number[]) =>
    ns
      .sort((a, b) => a - b)
      .map(numero)
      .join(", ");
  if (retirados.length && vigentes.length)
    return (
      "Boleto parcialmente anulado · Números vigentes: " +
      listar(vigentes) +
      " · Números anulados: " +
      listar(retirados)
    );
  if (retirados.length)
    return "Boleto anulado · Números anulados: " + listar(retirados);
  return boletos.length || lineas.some((l) => l.id_boleto)
    ? "Boleto vigente"
    : "Pendiente de emisión";
}
export const soles = (n: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(
    n,
  );
export const fecha = (v: string) =>
  new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(new Date(v));
export const numero = (n: number) => String(n).padStart(3, "0");
export const nombre = (p: Persona) =>
  [p.nombres, p.apellidos].filter(Boolean).join(" ");
export const localPeru = (v: string) =>
  new Date(new Date(v).valueOf() - 5 * 3600000).toISOString().slice(0, 16);
export const campo = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export async function imagen(
  f: FormData,
  key: string,
  actual: string | null = null,
) {
  const file = f.get(key);
  if (!(file instanceof File) || !file.size) return actual;
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 5242880
  )
    throw Error("Selecciona una imagen PNG, JPEG o WebP de hasta 5 MB.");
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  const {
    data: { user },
  } = await db!.auth.getUser();
  if (!user) throw Error("Inicia sesión.");
  const ruta =
    user.id + "/" + crypto.randomUUID() + "." + file.type.split("/")[1];
  const bucket = db!.storage.from("rifafacil-imagenes");
  const { error } = await bucket.upload(ruta, file);
  if (error) throw Error(error.message);
  return bucket.getPublicUrl(ruta).data.publicUrl;
}
