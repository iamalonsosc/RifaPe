import { filas, rpc } from "./datos";

export type Seleccion = {
  id_extraccion: string;
  id_premio_rifa: string;
  id_numero_rifa: string;
  orden_extraccion: number;
  es_ganadora: boolean;
  numero?: number;
  numeros_elegibles?: number[] | null;
  fecha_extraccion?: string | null;
  participantes_elegibles?: number;
  juego_sorteo?: string | null;
  presentada_en?: string | null;
};

export type Ganador = {
  orden_sorteo: number;
  premio: string;
  numero: number;
  participante: string;
  fecha_resultado?: string | null;
  juego_sorteo?: string | null;
};

export type Resumen = {
  estado_rifa: string;
  extracciones: number;
  ultimo_premio?: string;
  vendidos: number;
  abiertas: boolean;
  puede_vender?: boolean;
  motivo_venta?: string | null;
  participantes_bloqueados?: boolean;
  numeros: number;
  participantes: number;
  muestra: number[] | null;
  juego_sorteo?: string;
};

type Ronda = { p_rifa: string; p_premio: string; p_orden: number };

export type DatosSorteo = {
  historial(rifa: string): Promise<[Seleccion[], Ganador[]]>;
  resumen(
    rifa: string,
    premio: string | null,
    integrada: boolean,
    signal: AbortSignal,
  ): Promise<Resumen | null>;
  consultar(
    ronda: Ronda,
    integrada: boolean,
    signal: AbortSignal,
  ): Promise<Seleccion | null>;
  extraer(
    ronda: Ronda,
    solicitud: string,
    juego: string,
    integrada: boolean,
    signal: AbortSignal,
  ): Promise<Seleccion>;
  numero(id: string): Promise<number>;
  confirmar(
    rifa: string,
    extraccion: string,
    signal: AbortSignal,
  ): Promise<void>;
  configurarJuego(
    rifa: string,
    premio: string,
    juego: string,
    signal: AbortSignal,
  ): Promise<void>;
  iniciar(rifa: string): Promise<void>;
  finalizar(rifa: string): Promise<void>;
  cambiarApertura(rifa: string, abiertas: boolean): Promise<void>;
};

const selecciones = (rifa: string) =>
  filas<Seleccion>(
    "vw_selecciones_rifa",
    ["id_rifa", rifa],
    "fecha_extraccion",
  );

export const datosSorteoOficial: DatosSorteo = {
  historial(rifa) {
    return Promise.all([
      selecciones(rifa),
      filas<Ganador>(
        "vw_historial_ganadores",
        ["id_rifa", rifa],
        "orden_sorteo",
      ),
    ]);
  },
  resumen(rifa, premio, integrada, signal) {
    return rpc(
      integrada ? "resumen_presentacion_sorteo" : "resumen_candidatos",
      { p_rifa: rifa, p_premio: premio },
      signal,
    );
  },
  async consultar(ronda, integrada, signal) {
    if (integrada)
      return rpc("consultar_extraccion_presentacion", ronda, signal);
    return (
      (await selecciones(ronda.p_rifa)).find(
        (x) =>
          x.id_premio_rifa === ronda.p_premio &&
          Number(x.orden_extraccion) === ronda.p_orden,
      ) ?? null
    );
  },
  extraer(ronda, solicitud, juego, integrada, signal) {
    return integrada
      ? rpc(
          "extraer_presentacion_sorteo",
          { ...ronda, p_solicitud: solicitud, p_juego: juego },
          signal,
        )
      : rpc(
          "extraer_numero_sorteo",
          { ...ronda, p_solicitud: solicitud, p_elegibles: null },
          signal,
        );
  },
  async numero(id) {
    const [fila] = await filas<{ numero: number }>("numero_rifa", [
      "id_numero_rifa",
      String(id),
    ]);
    if (fila?.numero == null)
      throw new Error("Falta el número de la extracción");
    return Number(fila.numero);
  },
  confirmar: (rifa, extraccion, signal) =>
    rpc(
      "confirmar_presentacion_sorteo",
      { p_rifa: rifa, p_extraccion: extraccion },
      signal,
    ),
  configurarJuego: (rifa, premio, juego, signal) =>
    rpc(
      "configurar_juego_sorteo",
      { p_rifa: rifa, p_premio: premio, p_juego: juego },
      signal,
    ),
  iniciar: (rifa) => rpc("iniciar_sorteo", { p_rifa: rifa }),
  finalizar: (rifa) => rpc("finalizar_sorteo", { p_rifa: rifa }),
  cambiarApertura: (rifa, abiertas) =>
    rpc("cambiar_apertura_ventas", { p_rifa: rifa, p_abrir: abiertas }),
};
