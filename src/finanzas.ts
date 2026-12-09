import { numero, type Persona } from "./datos";
import type { FuentesComerciales } from "./comercial";

export type EstadoRifa = "activa" | "en_sorteo" | "terminada" | "anulada";
type RifaReporte = {
  id_rifa: string;
  nombre: string;
  estado: EstadoRifa;
  fecha_sorteo: string;
  fecha_creacion: string;
  cantidad_numeros: number;
  mantener_reservas_despues_sorteo: boolean;
};
type Venta = {
  id_venta: string;
  id_rifa: string;
  id_persona: string;
  id_reserva_origen: string | null;
  estado: string;
  total: number;
  fecha_venta: string;
  fecha_cancelacion: string | null;
  motivo_anulacion: string | null;
  responsable_anulacion: string | null;
  estado_antes_anulacion: string | null;
  durante_sorteo: boolean;
};
type Reserva = {
  id_reserva: string;
  id_rifa: string;
  id_persona: string;
  estado: string;
  fecha_creacion: string;
  fecha_cambio: string | null;
  fecha_vencimiento: string | null;
  total: number | null;
  tarifa_heredada: boolean;
};
export type CostoPremio = {
  id_premio_rifa: string;
  costo: number | null;
  fecha_adquisicion: string | null;
};
type PremioReporte = {
  id_premio_rifa: string;
  id_rifa: string;
  nombre: string;
  orden_sorteo: number;
  estado: string;
  es_principal?: boolean;
};
type Revision = {
  id_revision: number;
  fecha_registro: string;
  id_perfil: string;
};
export type Gasto = {
  id_gasto: string;
  id_rifa: string;
  categoria: string;
  concepto: string;
  importe: number;
  fecha: string;
  observaciones: string | null;
  estado: string;
};
type HistorialGasto = Revision & {
  id_gasto: string;
  accion: string;
  anterior: Gasto | null;
  nuevo: Gasto;
  motivo: string | null;
};
export type Compromiso = Revision & {
  id_venta: string;
  modalidad: string;
  importe: number;
  motivo: string;
};
export type Desembolso = {
  id_movimiento: string;
  id_venta: string;
  id_compromiso: number;
  importe: number;
  fecha_efectiva: string;
  metodo: string | null;
  referencia: string | null;
  observaciones: string | null;
  id_perfil: string;
};
export type FuentesReportes = {
  comercial?: FuentesComerciales;
  generado: string;
  administradora: string;
  rifas: RifaReporte[];
  ventas: Venta[];
  reservas: Reserva[];
  personas: Persona[];
  lineas_venta: { id_venta: string; numero: number; estado: string }[];
  lineas_reserva: { id_reserva: string; numero: number }[];
  boletos: {
    id_venta: string | null;
    id_reserva: string | null;
    estado: string;
    fecha_emision: string;
    numero: number;
  }[];
  ajustes: {
    id_ajuste: string;
    id_venta: string;
    total_anterior: number;
    total_nuevo: number;
    fecha: string;
    numeros_retirados: number[] | null;
    motivo: string;
    id_perfil: string;
  }[];
  pagos: {
    id_pago: string;
    id_venta: string;
    importe: number;
    fecha_pago: string;
    medio_pago: string;
    referencia: string | null;
    id_perfil_registro: string | null;
  }[];
  devoluciones: {
    id_devolucion: string;
    id_venta: string;
    importe: number;
    estado: string;
    fecha_devolucion: string;
    motivo: string;
  }[];
  compromisos: Compromiso[];
  desembolsos: Desembolso[];
  premios: PremioReporte[];
  costos: (Revision & CostoPremio)[];
  gastos: Gasto[];
  historial_gastos: HistorialGasto[];
  extracciones: {
    id_extraccion: string;
    id_rifa: string;
    id_premio_rifa: string;
    id_persona: string | null;
    numero: number;
    orden_extraccion: number;
    es_ganadora: boolean;
    fecha_extraccion: string;
    fecha_resultado: string | null;
  }[];
  auditoria: {
    id_registro: string;
    entidad: string;
    accion: string;
    fecha_creacion: string;
    id_perfil: string;
    nuevo:
      | (Partial<Omit<PremioReporte & RifaReporte & Reserva, "estado">> & {
          estado?: string;
        })
      | null;
  }[];
};

export type Periodo = { desde: string; hasta: string };
export const estadosRifa: Record<EstadoRifa, string> = {
  activa: "Activa",
  en_sorteo: "En sorteo",
  terminada: "Finalizada",
  anulada: "Anulada",
};
export const centimos = (importe: number) => Math.round(importe * 100);
export const listarNumeros = (numeros: number[]) =>
  [...new Set(numeros)]
    .sort((a, b) => a - b)
    .map(numero)
    .join(", ");
const sumar = <T>(filas: T[], valor: (fila: T) => number) =>
  filas.reduce((total, fila) => total + valor(fila), 0);
const instante = (fecha: string | null | undefined) =>
  fecha ? Date.parse(fecha) : NaN;
const diaPeru = (fecha: string) =>
  new Date(instante(fecha) - 5 * 3600000).toISOString().slice(0, 10);
function ultimo<T>(filas: T[] | undefined, cumple: (fila: T) => boolean) {
  for (let i = (filas?.length ?? 0) - 1; i >= 0; i--) {
    const fila = filas![i];
    if (cumple(fila)) return fila;
  }
}
export function agrupar<T, K>(filas: T[], clave: (fila: T) => K) {
  const grupos = new Map<K, T[]>();
  for (const fila of filas) {
    const id = clave(fila);
    const grupo = grupos.get(id);
    if (grupo) grupo.push(fila);
    else grupos.set(id, [fila]);
  }
  return grupos;
}
const nombreCompleto = (persona?: Persona) =>
  persona
    ? [persona.nombres, persona.apellidos].filter(Boolean).join(" ")
    : "Sin registro";
export const pagoEstado = (pagado: number, saldo: number | null) =>
  saldo === null
    ? "Sin saldo vigente"
    : saldo === 0
      ? "Pagado"
      : pagado > 0
        ? "Pago parcial"
        : "Sin pagos";

type Importes = {
  comprometido: number;
  bruto: number;
  devuelto: number;
  pendienteDevolucion: number;
  saldo: number;
  premios: number;
  gastos: number;
  sinCosto: number;
};
const clavesImportes = [
  "comprometido",
  "bruto",
  "devuelto",
  "pendienteDevolucion",
  "saldo",
  "premios",
  "gastos",
  "sinCosto",
] as const;
function balance(importes: Importes) {
  const { bruto, devuelto, premios, gastos, saldo, pendienteDevolucion } =
    importes;
  const neto = bruto - devuelto,
    inversion = premios + gastos,
    ganancia = neto - inversion;
  return {
    ...importes,
    neto,
    inversion,
    ganancia,
    ajustada: ganancia - pendienteDevolucion,
    proyectada: ganancia + saldo - pendienteDevolucion,
    margen: neto > 0 ? ganancia / neto : null,
  };
}

type Operacion = {
  id: string;
  reservaOrigen?: string | null;
  idRifa: string;
  idPersona: string;
  fecha: string;
  tipo: string;
  estado: string;
  numeros: number[];
  vigentes: number[];
  original: number | null;
  comprometido: number;
  bruto: number;
  pagado: number;
  saldo: number | null;
  boleto: string;
  fechaBaja: string | null;
  motivo: string | null;
  responsable: string | null;
  fechaCambio: string | null;
};
export type Movimiento = {
  id: string;
  operacion: string;
  idRifa: string;
  idPersona: string;
  fecha: string;
  tipo: string;
  importe: number;
  metodo?: string | null;
  referencia?: string | null;
  responsable?: string | null;
  saldo?: number | null;
  saldoAnterior?: number;
  saldoConfiable?: boolean;
  devolucion?: string;
};
export type CuentaDevolucion = {
  id: string;
  bruto: number;
  devuelto: number;
  pendiente: number;
  disponible: number;
  comprometido: number;
  anteriorPendiente: number;
  anteriorDevuelto: number;
  acuerdo?: Compromiso;
  historial: Compromiso[];
  desembolsos: Desembolso[];
};

export function calcularReporte(datos: FuentesReportes, periodo: Periodo) {
  const generado = instante(datos.generado);
  const inicio = periodo.desde
    ? instante(periodo.desde + "T00:00:00-05:00")
    : -Infinity;
  const fin = periodo.hasta
    ? instante(periodo.hasta + "T00:00:00-05:00") + 86400000
    : Infinity;
  const corte = Math.min(fin, generado + 1);
  const pasado = (fecha: string | null | undefined) => instante(fecha) < corte;
  const enPeriodo = (fecha: string | null) =>
    pasado(fecha) && instante(fecha) >= inicio;
  const historico = fin <= generado;
  const diaCorte = diaPeru(new Date(corte - 1).toISOString());
  const enDias = (dia: string) =>
    (!periodo.desde || dia >= periodo.desde) && dia <= diaCorte;
  const avisos = new Set<string>();
  const personas = new Map(datos.personas.map((p) => [p.id_persona, p]));
  const auditoria = agrupar(datos.auditoria, (a) => a.id_registro);
  const rifas = datos.rifas
    .filter((r) => pasado(r.fecha_creacion))
    .map((r) => {
      if (!historico) return r;
      const registro = ultimo(auditoria.get(r.id_rifa), (a) =>
        pasado(a.fecha_creacion),
      );
      if (!registro)
        avisos.add(
          "La configuración anterior de algunas rifas no se pudo reconstruir.",
        );
      return {
        ...r,
        estado: (registro?.nuevo?.estado as EstadoRifa | undefined) ?? r.estado,
        cantidad_numeros:
          registro?.nuevo?.cantidad_numeros ?? r.cantidad_numeros,
      };
    });
  const porRifa = new Map(rifas.map((r) => [r.id_rifa, r]));
  const ventasPorId = new Map(datos.ventas.map((v) => [v.id_venta, v]));
  const ventasPorReserva = new Map(
    datos.ventas
      .filter((v) => v.id_reserva_origen)
      .map((v) => [v.id_reserva_origen, v]),
  );
  const lineasVenta = agrupar(datos.lineas_venta, (l) => l.id_venta);
  const lineasReserva = agrupar(datos.lineas_reserva, (l) => l.id_reserva);
  const boletos = agrupar(datos.boletos, (b) => {
    const venta = b.id_venta && ventasPorId.get(b.id_venta);
    if (venta && venta.id_reserva_origen && !pasado(venta.fecha_venta))
      return venta.id_reserva_origen;
    return b.id_venta ?? b.id_reserva;
  });
  const ajustes = agrupar(datos.ajustes, (a) => a.id_venta);
  const cobros = agrupar(datos.pagos, (p) => p.id_venta);
  const anteriores = agrupar(datos.devoluciones, (d) => d.id_venta);
  const compromisos = agrupar(datos.compromisos, (c) => c.id_venta);
  const desembolsos = agrupar(datos.desembolsos, (d) => d.id_venta);
  const operaciones: Operacion[] = [],
    movimientos: Movimiento[] = [];
  const cuentas = new Map<string, CuentaDevolucion>();

  function boletoDe(id: string, vigentes: number[], baja = false) {
    const emitidos = (boletos.get(id) ?? []).filter((b) =>
      pasado(b.fecha_emision),
    );
    if (!emitidos.length) return "Pendiente de emisión";
    const activos = new Set(vigentes);
    const cantidad = emitidos.filter(
      (b) => activos.has(b.numero) && (historico || b.estado === "emitido"),
    ).length;
    return baja || cantidad === 0
      ? "Anulado"
      : cantidad < emitidos.length
        ? "Parcialmente anulado"
        : "Emitido";
  }

  for (const v of datos.ventas) {
    const rifa = porRifa.get(v.id_rifa);
    if (!rifa || !pasado(v.fecha_venta)) continue;
    const cambios = ajustes.get(v.id_venta) ?? [];
    const inicial = centimos(cambios[0]?.total_anterior ?? v.total);
    const totalEn = (fecha: number) =>
      centimos(
        cambios.find((a) => instante(a.fecha) >= fecha)?.total_anterior ??
          v.total,
      );
    const baja =
      v.estado === "cancelada" &&
      (pasado(v.fecha_cancelacion) || (!v.fecha_cancelacion && !historico));
    if (v.estado === "cancelada" && !v.fecha_cancelacion)
      avisos.add("Hay ventas antiguas sin fecha de baja verificable.");
    if (baja && !v.estado_antes_anulacion)
      avisos.add(
        "Algunas bajas antiguas carecen del estado de la venta anterior a la cancelación.",
      );
    const lineas = lineasVenta.get(v.id_venta) ?? [];
    const numeros = lineas.map((l) => l.numero);
    const retirados = new Set(
      cambios
        .filter((a) => pasado(a.fecha))
        .flatMap((a) => a.numeros_retirados ?? []),
    );
    if (
      historico &&
      cambios.some((a) => a.total_nuevo > 0 && !a.numeros_retirados)
    )
      avisos.add(
        "Algunos ajustes antiguos no identifican los números retirados. El inventario histórico puede estar incompleto.",
      );
    const vigentes = baja
      ? []
      : lineas
          .filter((l) =>
            historico ? !retirados.has(l.numero) : l.estado === "activo",
          )
          .map((l) => l.numero);
    let anteriorDevuelto = 0,
      anteriorPendiente = 0;
    const devolucionesVenta: Movimiento[] = [];
    for (const d of anteriores.get(v.id_venta) ?? []) {
      const registros = auditoria.get(d.id_devolucion) ?? [];
      const alta = registros.find((a) => a.accion === "INSERT")?.fecha_creacion;
      if (!alta)
        avisos.add(
          "Hay devoluciones anteriores sin fecha de compromiso verificable.",
        );
      if (d.estado === "realizada" && pasado(d.fecha_devolucion)) {
        anteriorDevuelto += centimos(d.importe);
        devolucionesVenta.push({
          id: d.id_devolucion,
          devolucion: d.id_devolucion,
          operacion: v.id_venta,
          idRifa: v.id_rifa,
          idPersona: v.id_persona,
          fecha: d.fecha_devolucion,
          tipo: "Devolución realizada",
          importe: -centimos(d.importe),
          responsable: ultimo(registros, (a) => a.accion === "UPDATE")
            ?.id_perfil,
        });
      } else if (
        pasado(alta) ||
        (!alta &&
          (d.estado === "pendiente" ? pasado(d.fecha_devolucion) : !historico))
      ) {
        anteriorPendiente += centimos(d.importe);
      }
    }
    const historial = (compromisos.get(v.id_venta) ?? []).filter((c) =>
      pasado(c.fecha_registro),
    );
    const acuerdo = historial.at(-1);
    const salidas = (desembolsos.get(v.id_venta) ?? []).filter((d) =>
      pasado(d.fecha_efectiva),
    );
    const devueltoNuevo = sumar(salidas, (d) => centimos(d.importe));
    for (const d of salidas) {
      devolucionesVenta.push({
        id: d.id_movimiento,
        devolucion: d.id_movimiento,
        operacion: v.id_venta,
        idRifa: v.id_rifa,
        idPersona: v.id_persona,
        fecha: d.fecha_efectiva,
        tipo: "Devolución realizada",
        importe: -centimos(d.importe),
        metodo: d.metodo,
        referencia: d.referencia,
        responsable: d.id_perfil,
      });
    }
    let bruto = 0;
    const cobrosVenta = (cobros.get(v.id_venta) ?? []).filter((p) =>
      pasado(p.fecha_pago),
    );
    const porFecha = [...devolucionesVenta].sort(
      (a, b) => instante(a.fecha) - instante(b.fecha),
    );
    const eventosPorInstante = agrupar(
      [
        ...cobrosVenta.map((p) => p.fecha_pago),
        ...porFecha.map((d) => d.fecha),
        ...cambios.map((a) => a.fecha),
      ],
      instante,
    );
    let salida = 0,
      cursor = 0;
    for (const [i, p] of cobrosVenta.entries()) {
      while (
        cursor < porFecha.length &&
        instante(porFecha[cursor].fecha) < instante(p.fecha_pago)
      )
        salida -= porFecha[cursor++].importe;
      bruto += centimos(p.importe);
      const totalPago = totalEn(instante(p.fecha_pago));
      const saldoConfiable =
        eventosPorInstante.get(instante(p.fecha_pago))?.length === 1;
      movimientos.push({
        id: p.id_pago,
        operacion: v.id_venta,
        idRifa: v.id_rifa,
        idPersona: v.id_persona,
        fecha: p.fecha_pago,
        tipo: i === 0 && bruto === totalPago ? "Pago" : "Abono",
        importe: centimos(p.importe),
        metodo: p.medio_pago,
        referencia: p.referencia,
        responsable: p.id_perfil_registro,
        saldo: Math.max(0, totalPago - bruto + salida),
        saldoAnterior: saldoConfiable
          ? Math.max(0, totalPago - bruto + centimos(p.importe) + salida)
          : undefined,
        saldoConfiable,
      });
    }
    movimientos.push(...devolucionesVenta);
    const total = totalEn(corte);
    const pagado = bruto - anteriorDevuelto - devueltoNuevo;
    const cobroVigente = Math.max(0, pagado - anteriorPendiente);
    const comprometido = centimos(acuerdo?.importe ?? 0);
    cuentas.set(v.id_venta, {
      id: v.id_venta,
      bruto,
      devuelto: anteriorDevuelto + devueltoNuevo,
      pendiente: anteriorPendiente + Math.max(0, comprometido - devueltoNuevo),
      disponible: Math.max(0, bruto - anteriorDevuelto - anteriorPendiente),
      comprometido: comprometido + anteriorDevuelto + anteriorPendiente,
      anteriorDevuelto,
      anteriorPendiente,
      acuerdo,
      historial,
      desembolsos: salidas,
    });
    const reservaConservada =
      !!v.id_reserva_origen &&
      rifa.estado === "terminada" &&
      rifa.mantener_reservas_despues_sorteo &&
      cobroVigente < total;
    const estado = baja
      ? v.estado_antes_anulacion === "pagada"
        ? "Anulada"
        : "Cancelada"
      : reservaConservada
        ? "Reservada"
        : "Vendida";
    operaciones.push({
      id: v.id_venta,
      reservaOrigen: v.id_reserva_origen,
      idRifa: v.id_rifa,
      idPersona: v.id_persona,
      fecha: v.fecha_venta,
      tipo: reservaConservada
        ? "Reserva con abonos"
        : v.durante_sorteo
          ? "Venta en vivo"
          : "Venta",
      estado,
      numeros,
      vigentes,
      original: inicial,
      comprometido: baja ? 0 : total,
      bruto,
      pagado,
      saldo: baja ? null : Math.max(0, total - cobroVigente),
      boleto: boletoDe(v.id_venta, vigentes, baja),
      fechaBaja: baja ? v.fecha_cancelacion : null,
      motivo: baja ? v.motivo_anulacion : null,
      responsable: baja ? v.responsable_anulacion : null,
      fechaCambio: ultimo(cambios, (a) => pasado(a.fecha))?.fecha ?? null,
    });
  }

  for (const s of datos.reservas) {
    const rifa = porRifa.get(s.id_rifa);
    if (!rifa || !pasado(s.fecha_creacion)) continue;
    const cambio =
      pasado(s.fecha_cambio) ||
      (!s.fecha_cambio && !historico && s.estado !== "activa");
    const origen = ventasPorReserva.get(s.id_reserva);
    const convertida = origen
      ? pasado(origen.fecha_venta)
      : cambio && s.estado === "convertida";
    const version = historico
      ? ultimo(auditoria.get(s.id_reserva), (a) => pasado(a.fecha_creacion))
          ?.nuevo
      : undefined;
    const vence =
      version && "fecha_vencimiento" in version
        ? version.fecha_vencimiento
        : s.fecha_vencimiento;
    const venceria =
      pasado(vence) &&
      !(rifa.estado === "terminada" && rifa.mantener_reservas_despues_sorteo);
    const estado = convertida
      ? "Convertida"
      : cambio && s.estado === "liberada"
        ? "Cancelada"
        : (cambio && s.estado === "vencida") || venceria
          ? "Vencida"
          : "Reservada";
    const vigente = estado === "Reservada" && rifa.estado !== "anulada";
    const original = s.total === null ? null : centimos(s.total);
    if (vigente && (original === null || s.tarifa_heredada))
      avisos.add(
        "Hay reservas antiguas con un importe original incompleto o recuperado de las tarifas disponibles en la migración.",
      );
    if (historico && s.estado !== "activa" && !s.fecha_cambio && !origen)
      avisos.add(
        "Algunas reservas antiguas carecen de fecha de cambio verificable.",
      );
    if (historico && convertida && !origen)
      avisos.add(
        "Algunos boletos de reservas antiguas carecen de un vínculo verificable con su venta posterior.",
      );
    const numeros = (lineasReserva.get(s.id_reserva) ?? []).map(
      (l) => l.numero,
    );
    operaciones.push({
      id: s.id_reserva,
      idRifa: s.id_rifa,
      idPersona: s.id_persona,
      fecha: s.fecha_creacion,
      tipo: "Reserva",
      estado,
      numeros,
      vigentes: vigente ? numeros : [],
      original,
      comprometido: vigente ? (original ?? 0) : 0,
      bruto: 0,
      pagado: 0,
      saldo: vigente ? original : null,
      boleto: boletoDe(s.id_reserva, vigente ? numeros : [], !vigente),
      fechaBaja:
        estado === "Cancelada" || estado === "Vencida"
          ? cambio
            ? s.fecha_cambio
            : null
          : null,
      motivo: null,
      responsable:
        estado === "Cancelada"
          ? (ultimo(
              auditoria.get(s.id_reserva),
              (a) => a.nuevo?.estado === "liberada" && pasado(a.fecha_creacion),
            )?.id_perfil ?? null)
          : null,
      fechaCambio: cambio ? s.fecha_cambio : null,
    });
  }

  const premiosHistoricos = new Map(
    datos.premios.map((p) => [p.id_premio_rifa, p]),
  );
  if (historico) {
    for (const [id, registros] of auditoria) {
      if (registros[0].entidad !== "premio_rifa") continue;
      const registro = ultimo(registros, (a) => pasado(a.fecha_creacion));
      if (
        registro?.accion === "DELETE" ||
        (!registro && registros.some((a) => a.accion === "INSERT"))
      ) {
        premiosHistoricos.delete(id);
      } else if (registro?.nuevo?.id_rifa) {
        premiosHistoricos.set(id, {
          ...registro.nuevo,
          id_premio_rifa: id,
        } as PremioReporte);
      }
    }
  }
  const costosPorPremio = agrupar(datos.costos, (c) => c.id_premio_rifa);
  const premios = [...premiosHistoricos.values()]
    .filter((p) => porRifa.has(p.id_rifa))
    .map((p) => {
      const versiones = costosPorPremio.get(p.id_premio_rifa) ?? [];
      const costo =
        ultimo(versiones, (c) => pasado(c.fecha_registro)) ??
        (versiones[0]?.fecha_adquisicion &&
        versiones[0].fecha_adquisicion <= diaCorte
          ? versiones[0]
          : undefined);
      const importe = costo?.costo == null ? null : centimos(costo.costo);
      return {
        ...p,
        importe,
        fecha: costo?.fecha_adquisicion ?? null,
        inversion:
          importe !== null &&
          (!costo?.fecha_adquisicion || costo.fecha_adquisicion <= diaCorte)
            ? importe
            : 0,
      };
    });
  const historialGastos = agrupar(datos.historial_gastos, (h) => h.id_gasto);
  const gastos = datos.gastos
    .filter((g) => porRifa.has(g.id_rifa))
    .flatMap((g) => {
      const historial = historialGastos.get(g.id_gasto) ?? [];
      const revision =
        ultimo(historial, (h) => pasado(h.fecha_registro)) ??
        (historial[0]?.nuevo.fecha <= diaCorte ? historial[0] : undefined);
      return revision
        ? [
            {
              ...revision.nuevo,
              revision: revision.id_revision,
              importeCentimos: centimos(revision.nuevo.importe),
              historial,
            },
          ]
        : [];
    });

  const operacionesPorRifa = agrupar(operaciones, (o) => o.idRifa);
  const movimientosPorRifa = agrupar(movimientos, (m) => m.idRifa);
  const premiosPorRifa = agrupar(premios, (p) => p.id_rifa);
  const gastosPorRifa = agrupar(gastos, (g) => g.id_rifa);
  const bajas = operaciones.filter(
    (o) =>
      o.estado === "Cancelada" ||
      o.estado === "Anulada" ||
      o.estado === "Vencida",
  );
  const operacionesPorId = new Map(operaciones.map((o) => [o.id, o]));
  const anulacionesParciales = datos.ajustes.filter(
    (a) =>
      a.total_nuevo > 0 &&
      enPeriodo(a.fecha) &&
      operacionesPorId.has(a.id_venta),
  );
  const parcialesPorRifa = agrupar(
    anulacionesParciales,
    (a) => operacionesPorId.get(a.id_venta)!.idRifa,
  );
  const resumen = rifas.map((r) => {
    const ops = operacionesPorRifa.get(r.id_rifa) ?? [];
    const mov = movimientosPorRifa.get(r.id_rifa) ?? [];
    const ps = premiosPorRifa.get(r.id_rifa) ?? [];
    const gs = gastosPorRifa.get(r.id_rifa) ?? [];
    const vendidos = new Set(
      ops.filter((o) => o.estado === "Vendida").flatMap((o) => o.vigentes),
    );
    const reservados = new Set(
      ops
        .filter((o) => o.estado === "Reservada")
        .flatMap((o) => o.vigentes)
        .filter((n) => !vendidos.has(n)),
    );
    return {
      ...r,
      vendidos: vendidos.size,
      reservados: reservados.size,
      disponibles: Math.max(
        0,
        r.cantidad_numeros - vendidos.size - reservados.size,
      ),
      participantes: new Set(ops.map((o) => o.idPersona)).size,
      canceladas: ops.filter(
        (o) => o.estado === "Cancelada" && enPeriodo(o.fechaBaja),
      ).length,
      anuladas:
        ops.filter((o) => o.estado === "Anulada" && enPeriodo(o.fechaBaja))
          .length + (parcialesPorRifa.get(r.id_rifa)?.length ?? 0),
      totalPremios: ps.length,
      sorteados: ps.filter((p) => p.estado === "sorteado").length,
      balance: balance({
        comprometido: sumar(ops, (o) => o.comprometido),
        bruto: sumar(mov, (m) => Math.max(0, m.importe)),
        devuelto: sumar(mov, (m) => Math.max(0, -m.importe)),
        pendienteDevolucion: sumar(
          ops,
          (o) => cuentas.get(o.id)?.pendiente ?? 0,
        ),
        saldo: sumar(ops, (o) => o.saldo ?? 0),
        premios: sumar(ps, (p) => p.inversion),
        gastos: sumar(
          gs.filter((g) => g.estado === "activo" && g.fecha <= diaCorte),
          (g) => g.importeCentimos,
        ),
        sinCosto: ps.filter((p) => p.importe === null).length,
      }),
    };
  });
  const total = balance(
    Object.fromEntries(
      clavesImportes.map((k) => [k, sumar(resumen, (r) => r.balance[k])]),
    ) as Importes,
  );
  if (total.sinCosto)
    avisos.add(
      `${total.sinCosto} premio(s) sin costo registrado. La rentabilidad es provisional.`,
    );
  if (total.pendienteDevolucion)
    avisos.add(
      "Hay devoluciones pendientes. La ganancia ajustada refleja ese compromiso.",
    );
  const costosSinFecha = premios.filter((p) => p.importe !== null && !p.fecha);
  if (costosSinFecha.length)
    avisos.add(
      `${costosSinFecha.length} premio(s) con costo sin fecha de adquisición. Su costo forma parte del balance, sin asignarse a un período.`,
    );
  const asignaciones = agrupar(
    [...operaciones].sort((a, b) => instante(a.fecha) - instante(b.fecha)),
    (o) => o.idRifa + "/" + o.idPersona,
  );
  const resultados = datos.extracciones
    .filter((e) => pasado(e.fecha_resultado ?? e.fecha_extraccion))
    .map((e) => {
      const idPersona = e.id_persona;
      const candidatas = idPersona
        ? (asignaciones.get(e.id_rifa + "/" + idPersona) ?? []).filter(
            (o) =>
              o.numeros.includes(e.numero) &&
              instante(o.fecha) <= instante(e.fecha_extraccion) &&
              (!o.fechaBaja ||
                instante(o.fechaBaja) > instante(e.fecha_extraccion)) &&
              !(ajustes.get(o.id) ?? []).some(
                (a) =>
                  instante(a.fecha) <= instante(e.fecha_extraccion) &&
                  a.numeros_retirados?.includes(e.numero),
              ),
          )
        : [];
      const op = candidatas.at(-1);
      const recibido = op
        ? sumar(
            (cobros.get(op.id) ?? []).filter(
              (p) => instante(p.fecha_pago) <= instante(e.fecha_extraccion),
            ),
            (p) => centimos(p.importe),
          )
        : 0;
      const importe = op
        ? centimos(
            (ajustes.get(op.id) ?? []).find(
              (a) => instante(a.fecha) > instante(e.fecha_extraccion),
            )?.total_anterior ??
              ventasPorId.get(op.id)?.total ??
              (op.original === null ? 0 : op.original / 100),
          )
        : 0;
      return {
        ...e,
        operacion: candidatas.length === 1 ? op?.id : undefined,
        fecha: e.fecha_resultado ?? e.fecha_extraccion,
        ganador: !!e.fecha_resultado,
        premio:
          premiosHistoricos.get(e.id_premio_rifa)?.nombre ?? "Sin registro",
        orden: premiosHistoricos.get(e.id_premio_rifa)?.orden_sorteo,
        pago:
          op && importe > 0
            ? pagoEstado(recibido, Math.max(0, importe - recibido))
            : "Sin registro",
      };
    });
  const ganadores = agrupar(
    resultados.filter((e) => e.ganador && e.id_persona),
    (e) => e.id_rifa + "/" + e.id_persona,
  );
  const participaciones = [
    ...agrupar(operaciones, (o) => o.idRifa + "/" + o.idPersona),
  ].map(([clave, ops]) => {
    const [primera] = ops;
    const vigentes = ops.filter(
      (o) => o.estado === "Vendida" || o.estado === "Reservada",
    );
    const saldo = vigentes.length ? sumar(vigentes, (o) => o.saldo ?? 0) : null;
    const pagadoVigente = sumar(vigentes, (o) => o.pagado);
    const premios = ganadores.get(clave) ?? [];
    return {
      id: primera.idPersona,
      idRifa: primera.idRifa,
      numeros: [...new Set(vigentes.flatMap((o) => o.vigentes))],
      adquiridos: new Set(
        vigentes
          .filter((o) => o.estado === "Vendida")
          .flatMap((o) => o.vigentes),
      ).size,
      historicos: [...new Set(ops.flatMap((o) => o.numeros))],
      comprometido: sumar(vigentes, (o) => o.comprometido),
      pagado: sumar(ops, (o) => o.pagado),
      pagadoVigente,
      saldo,
      estado: pagoEstado(pagadoVigente, saldo),
      premios: premios.map((p) => p.premio),
    };
  });
  const movimientosPeriodo = movimientos
    .filter((m) => enPeriodo(m.fecha))
    .sort((a, b) => instante(b.fecha) - instante(a.fecha));
  const gastosPeriodo = gastos.filter((g) => enDias(g.fecha));
  const costosPeriodo = premios.filter(
    (p) => p.importe !== null && p.fecha && enDias(p.fecha),
  );
  const periodoBruto = sumar(movimientosPeriodo, (m) => Math.max(0, m.importe));
  const periodoDevuelto = sumar(movimientosPeriodo, (m) =>
    Math.max(0, -m.importe),
  );
  const periodoCostos =
    sumar(
      gastosPeriodo.filter((g) => g.estado === "activo"),
      (g) => g.importeCentimos,
    ) + sumar(costosPeriodo, (p) => p.importe ?? 0);
  return {
    resumen,
    total,
    altasPeriodo: new Set(
      operaciones.filter((o) => enPeriodo(o.fecha)).map((o) => o.id),
    ),
    historico,
    diaCorte,
    advertencias: [...avisos],
    premios,
    gastos,
    gastosPeriodo,
    costosPeriodo,
    cuentas,
    personas: new Set(operaciones.map((o) => o.idPersona)).size,
    nombreRifa: (id: string) => porRifa.get(id)?.nombre ?? "Sin registro",
    nombrePersona: (id: string | null) =>
      nombreCompleto(id ? personas.get(id) : undefined),
    telefono: (id: string | null) =>
      id ? (personas.get(id)?.telefono ?? "") : "",
    participaciones,
    operacionesPorId,
    anulacionesParciales,
    operaciones: operaciones
      .filter((o) => [o.fecha, o.fechaBaja, o.fechaCambio].some(enPeriodo))
      .sort((a, b) => instante(b.fecha) - instante(a.fecha)),
    bajas: bajas.filter(
      (o) =>
        enPeriodo(o.fechaBaja) ||
        (!o.fechaBaja && !periodo.desde && !periodo.hasta),
    ),
    resultados: resultados
      .filter((e) => enPeriodo(e.fecha))
      .sort((a, b) => instante(b.fecha) - instante(a.fecha)),
    resultadosAlCorte: resultados,
    movimientos: movimientosPeriodo,
    periodo: {
      cobrado: periodoBruto,
      devuelto: periodoDevuelto,
      inversion: periodoCostos,
      resultado: periodoBruto - periodoDevuelto - periodoCostos,
    },
  };
}
export type ReporteFinanciero = ReturnType<typeof calcularReporte>;

export function tieneCostos(report: ReporteFinanciero) {
  return (
    report.total.gastos > 0 ||
    report.premios.some((p) => p.importe === 0 || p.inversion > 0)
  );
}
