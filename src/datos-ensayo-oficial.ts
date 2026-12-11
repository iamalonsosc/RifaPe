import type { Premio } from "./datos";
import type { DatosSorteo, Ganador, Seleccion } from "./datos-sorteo";
import type { IdJuego } from "./juegos-sorteo";
import { idCajas } from "./cajas-geometria";
import { idGarra } from "./garra-geometria";
import {
  avanzar,
  elegibles,
  ensayoInicial,
  siguientePremio,
} from "./ensayo-sorteo";

export function crearEnsayoOficial(
  cantidad: number,
  rondas: readonly number[],
  nombre = "Rifa ficticia de ensayo",
) {
  const totalPremios = rondas.length;
  const rifa = {
    id_rifa: "ensayo-local",
    nombre,
    estado: "activa",
    cantidad_numeros: cantidad,
    juego_sorteo: "balls" as IdJuego,
  };
  const numeros = Array.from({ length: cantidad }, (_, i) => i + 1);
  const premios: Premio[] = rondas.map((regla, i) => ({
    id_premio_rifa: String(i + 1),
    nombre: `Premio ficticio ${i + 1}`,
    orden_sorteo: i + 1,
    numero_extraccion_ganadora: regla,
    estado: "pendiente",
    descripcion: null,
    imagen_url: null,
    es_sorpresa: false,
    prioridad: null,
  }));
  let ensayo = ensayoInicial;
  let pendiente: string | undefined;
  const registro: Seleccion[] = [];
  const ganadores: Ganador[] = [];
  const solicitudes = new Map<string, Seleccion>();

  const datos: DatosSorteo = {
    historial: async () => [[...registro], [...ganadores]],
    async resumen(_rifa, premio) {
      const rondas = registro.filter(
        (ronda) => ronda.id_premio_rifa === premio,
      );
      const usados = new Set(rondas.map((ronda) => ronda.numero));
      const muestra =
        rondas[0]?.numeros_elegibles?.filter((numero) => !usados.has(numero)) ??
        elegibles(ensayo, numeros);
      return {
        estado_rifa: rifa.estado,
        extracciones: registro.length,
        ultimo_premio: registro.at(-1)?.id_premio_rifa,
        vendidos: cantidad,
        abiertas: false,
        puede_vender: false,
        participantes_bloqueados: rondas.length > 0,
        numeros: muestra.length,
        participantes: muestra.length,
        muestra,
        juego_sorteo: rifa.juego_sorteo,
      };
    },
    consultar: async ({ p_premio, p_orden }) =>
      registro.find(
        (ronda) =>
          ronda.id_premio_rifa === p_premio &&
          ronda.orden_extraccion === p_orden,
      ) ?? null,
    async extraer({ p_premio, p_orden }, solicitud, juego) {
      const anterior = solicitudes.get(solicitud);
      if (anterior) return anterior;
      if (
        rifa.estado !== "en_sorteo" ||
        pendiente ||
        juego !== rifa.juego_sorteo
      )
        throw new Error("Espera a que termine la presentación del ensayo");
      const siguiente = avanzar(ensayo, {
        tipo: "extraer",
        numeros,
        premios: totalPremios,
        regla: rondas[siguientePremio(ensayo) - 1],
        azar: Math.random(),
        juego,
        automatico: false,
      });
      const resultado = siguiente.actual;
      if (
        siguiente === ensayo ||
        !resultado ||
        !siguiente.muestra ||
        String(resultado.premio) !== p_premio ||
        resultado.ronda !== p_orden
      )
        throw new Error("La ronda del ensayo cambió");
      const fecha = new Date().toISOString();
      const seleccion: Seleccion = {
        id_extraccion: solicitud,
        id_premio_rifa: p_premio,
        orden_extraccion: p_orden,
        id_numero_rifa: String(resultado.n),
        numero: resultado.n,
        es_ganadora: resultado.ganadora,
        juego_sorteo: juego,
        numeros_elegibles: [...siguiente.muestra],
        participantes_elegibles: siguiente.muestra.length,
        presentada_en: null,
        fecha_extraccion: fecha,
      };
      ensayo = avanzar(avanzar(siguiente, { tipo: "salida" }), {
        tipo: "resultado",
        fecha,
        premios: totalPremios,
      });
      registro.push(seleccion);
      solicitudes.set(solicitud, seleccion);
      pendiente = solicitud;
      if (resultado.ganadora)
        ganadores.push({
          orden_sorteo: resultado.premio,
          premio: premios[resultado.premio - 1].nombre,
          numero: resultado.n,
          participante: `Participante ficticio ${resultado.n}`,
          fecha_resultado: fecha,
          juego_sorteo: juego,
        });
      return seleccion;
    },
    numero: async (id) => Number(id),
    async confirmar(_rifa, extraccion) {
      const indice = registro.findIndex(
        (ronda) => ronda.id_extraccion === extraccion,
      );
      if (indice < 0) throw new Error("Extracción desconocida en el ensayo");
      if (registro[indice].presentada_en) return;
      const confirmada = {
        ...registro[indice],
        presentada_en: new Date().toISOString(),
      };
      registro[indice] = confirmada;
      solicitudes.set(extraccion, confirmada);
      pendiente = undefined;
      ensayo = avanzar(ensayo, { tipo: "continuar" });
    },
    async configurarJuego(_rifa, premio, juego) {
      if (
        pendiente ||
        String(siguientePremio(ensayo)) !== premio ||
        registro.some((ronda) => ronda.id_premio_rifa === premio) ||
        (juego !== "balls" && juego !== "wheel" && juego !== idCajas && juego !== idGarra)
      )
        throw new Error("El juego se puede cambiar entre premios");
      rifa.juego_sorteo = juego;
    },
    async iniciar() {
      ensayo = avanzar(ensayo, { tipo: "iniciar" });
      rifa.estado = "en_sorteo";
    },
    async finalizar() {
      if (pendiente || ensayo.fase !== "finalizado")
        throw new Error("Todavía quedan premios en el ensayo");
      rifa.estado = "terminada";
    },
    async cambiarApertura() {
      throw new Error("El ensayo no registra ventas");
    },
  };
  return { rifa, premios, datos };
}
