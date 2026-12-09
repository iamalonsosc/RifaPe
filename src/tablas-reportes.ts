import { fecha, numero, soles } from "./datos";
import { compararCronologia } from "./cronologia-reportes";
import {
  estadosRifa,
  listarNumeros,
  type CuentaDevolucion,
  type ReporteFinanciero,
} from "./finanzas";

export const hojasReporte = [
  "Resumen financiero",
  "Participantes",
  "Ventas y reservas",
  "Historial de pagos",
  "Ganadores",
  "Cancelaciones y anulaciones",
] as const;
export type HojaReporte = (typeof hojasReporte)[number];
type Valor = {
  tipo: "moneda" | "porcentaje" | "fecha" | "fechaHora";
  valor: number | string;
};
export type Celda = string | number | null | undefined | Valor;
export type Tabla = { columnas: string[]; filas: Celda[][] };
export function vistaSinIdentificadores(
  tabla: Tabla,
  responsable?: (id: string) => string,
): Tabla {
  const indices = tabla.columnas.flatMap((nombre, i) =>
    /^ID\b|^UUID\b/i.test(nombre) ? [] : [i],
  );
  return {
    columnas: indices.map((i) => tabla.columnas[i]),
    filas: tabla.filas.map((fila) =>
      indices.map((i) => {
        const valor = fila[i];
        return tabla.columnas[i] === "Responsable" &&
          typeof valor === "string" &&
          /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(valor)
          ? (responsable?.(valor) ?? "Nombre no registrado")
          : valor;
      }),
    ),
  };
}
export const moneda = (n: number | null): Celda =>
  n === null ? null : { tipo: "moneda", valor: n / 100 };
export const porcentaje = (n: number | null): Celda =>
  n === null ? "No aplicable" : { tipo: "porcentaje", valor: n };
const dia = (d: string | null): Celda =>
  d ? { tipo: "fecha", valor: d } : null;
export const fechaHora = (d: string | null): Celda =>
  d ? { tipo: "fechaHora", valor: d } : null;
export const textoCelda = (c: Celda) => {
  if (c == null || c === "") return "—";
  if (typeof c !== "object") return c;
  if (c.tipo === "moneda") return soles(Number(c.valor));
  if (c.tipo === "porcentaje")
    return new Intl.NumberFormat("es-PE", {
      style: "percent",
      maximumFractionDigits: 2,
    }).format(Number(c.valor));
  if (c.tipo === "fecha") return String(c.valor).split("-").reverse().join("/");
  return fecha(String(c.valor));
};
export const modalidades: Record<string, string> = {
  completa: "Devolución completa",
  parcial: "Devolución parcial",
  sin_devolucion: "Sin devolución",
};
export const modalidadDevolucion = (c?: CuentaDevolucion) =>
  c?.acuerdo
    ? modalidades[c.acuerdo.modalidad]
    : c?.comprometido
      ? "Acuerdo anterior"
      : "Sin decisión registrada";
export const estadoDevolucion = (c?: CuentaDevolucion) =>
  !c?.comprometido
    ? c?.acuerdo
      ? "Sin devolución"
      : "Sin registro"
    : c.pendiente
      ? c.devuelto
        ? "Parcialmente devuelta"
        : "Pendiente"
      : "Completada";
export const estadoCosto = (p: ReporteFinanciero["premios"][number]) =>
  p.importe === null
    ? "Costo desconocido"
    : p.importe === 0
      ? "Premio sin costo"
      : "Costo registrado";

export const indicadores = (
  b: ReporteFinanciero["total"],
): [string, Celda][] => [
  ["Total comprometido", moneda(b.comprometido)],
  ["Ingresos brutos", moneda(b.bruto)],
  ["Devoluciones realizadas", moneda(b.devuelto)],
  ["Ingresos netos", moneda(b.neto)],
  ["Devoluciones pendientes", moneda(b.pendienteDevolucion)],
  ["Saldo pendiente de cobranza", moneda(b.saldo)],
  ["Costo de premios", moneda(b.premios)],
  ["Gastos adicionales", moneda(b.gastos)],
  ["Inversión registrada", moneda(b.inversion)],
  ["Ganancia actual", moneda(b.ganancia)],
  ...(b.pendienteDevolucion
    ? [["Ganancia actual ajustada", moneda(b.ajustada)] as [string, Celda]]
    : []),
  ["Ganancia proyectada", moneda(b.proyectada)],
  ["Margen", porcentaje(b.margen)],
  ["Premios sin costo registrado", b.sinCosto],
];

export const movimientosPeriodo = (
  p: ReporteFinanciero["periodo"],
): [string, Celda][] => [
  ["Pagos y abonos recibidos", moneda(p.cobrado)],
  ["Devoluciones realizadas", moneda(p.devuelto)],
  ["Costos y gastos del período", moneda(p.inversion)],
  ["Resultado del período", moneda(p.resultado)],
];

export function resumenPorRifa(r: ReporteFinanciero): Tabla {
  return {
    columnas: [
      "Rifa",
      "Estado",
      "Fecha del sorteo",
      "Participantes",
      "Comprometido",
      "Ingresos netos",
      "Saldo pendiente",
      "Inversión",
      "Ganancia actual",
      "Ganancia proyectada",
    ],
    filas: r.resumen.map((s) => [
      s.nombre,
      estadosRifa[s.estado],
      fechaHora(s.fecha_sorteo),
      s.participantes,
      moneda(s.balance.comprometido),
      moneda(s.balance.neto),
      moneda(s.balance.saldo),
      moneda(s.balance.inversion),
      moneda(s.balance.ganancia),
      moneda(s.balance.proyectada),
    ]),
  };
}
export function participantes(
  r: ReporteFinanciero,
  registros = r.participaciones,
): Tabla {
  return {
    columnas: [
      "Participante",
      "Teléfono",
      "Rifa",
      "Cantidad",
      "Números vigentes",
      "Números históricos",
      "Comprometido",
      "Pagado neto",
      "Saldo",
      "Estado de pago",
      "Premios ganados",
      "Premios",
      "ID de participante",
    ],
    filas: registros.map((p) => [
      r.nombrePersona(p.id),
      r.telefono(p.id),
      r.nombreRifa(p.idRifa),
      p.numeros.length,
      listarNumeros(p.numeros),
      listarNumeros(p.historicos),
      moneda(p.comprometido),
      moneda(p.pagado),
      moneda(p.saldo),
      p.estado,
      p.premios.length,
      p.premios.join(", "),
      p.id,
    ]),
  };
}
export function operaciones(
  r: ReporteFinanciero,
  registros = r.operaciones,
): Tabla {
  return {
    columnas: [
      "Rifa",
      "Participante",
      "Fecha y hora",
      "Tipo",
      "Números",
      "Cantidad",
      "Importe original",
      "Importe pagado",
      "Saldo",
      "Estado",
      "Boleto",
      "ID de operación",
    ],
    filas: registros.map((o) => [
      r.nombreRifa(o.idRifa),
      r.nombrePersona(o.idPersona),
      fechaHora(o.fecha),
      o.tipo,
      listarNumeros(o.numeros),
      o.numeros.length,
      moneda(o.original),
      moneda(o.bruto),
      moneda(o.saldo),
      o.estado,
      o.boleto,
      o.id,
    ]),
  };
}
export function pagos(r: ReporteFinanciero, registros = r.movimientos): Tabla {
  return {
    columnas: [
      "Rifa",
      "Participante",
      "Fecha y hora",
      "Movimiento",
      "Importe",
      "Método",
      "Referencia",
      "Saldo histórico",
      "Responsable",
      "ID de movimiento",
      "ID de operación",
      "ID de devolución",
    ],
    filas: registros.map((m) => [
      r.nombreRifa(m.idRifa),
      r.nombrePersona(m.idPersona),
      fechaHora(m.fecha),
      m.tipo,
      moneda(m.importe),
      m.metodo,
      m.referencia,
      moneda(m.saldo ?? null),
      m.responsable,
      m.id,
      m.operacion,
      m.devolucion,
    ]),
  };
}
export function ganadores(r: ReporteFinanciero): Tabla {
  return {
    columnas: [
      "Rifa",
      "Premio",
      "Orden",
      "Número",
      "Participante",
      "Teléfono",
      "Fecha y hora",
      "Estado de pago al sortear",
      "Resultado",
      "Extracción",
      "ID de premio",
      "ID de extracción",
      "ID de participante",
      "ID de operación",
    ],
    filas: r.resultados.map((e) => [
      r.nombreRifa(e.id_rifa),
      e.premio,
      e.orden,
      numero(e.numero),
      r.nombrePersona(e.id_persona),
      r.telefono(e.id_persona),
      fechaHora(e.fecha),
      e.pago,
      e.ganador ? "Ganador" : "Extracción sin premio",
      e.orden_extraccion,
      e.id_premio_rifa,
      e.id_extraccion,
      e.id_persona,
      e.operacion,
    ]),
  };
}
export function bajas(r: ReporteFinanciero): Tabla {
  const totales = r.bajas.map((o) => {
    const c = r.cuentas.get(o.id);
    return {
      fecha: o.fechaBaja,
      clave: o.id,
      fila: [
        r.nombreRifa(o.idRifa),
        r.nombrePersona(o.idPersona),
        listarNumeros(o.numeros),
        o.estado,
        fechaHora(o.fecha),
        fechaHora(o.fechaBaja) ?? "Sin registro",
        moneda(o.original),
        moneda(o.bruto),
        c && o.bruto > 0 ? modalidadDevolucion(c) : null,
        moneda(c?.comprometido ?? 0),
        moneda(c?.devuelto ?? 0),
        moneda(c?.pendiente ?? 0),
        moneda(Math.max(0, o.bruto - (c?.comprometido ?? 0))),
        estadoDevolucion(c),
        o.motivo,
        o.responsable,
        o.id,
      ],
    };
  });
  const parciales = r.anulacionesParciales.map((a) => {
    const o = r.operacionesPorId.get(a.id_venta)!;
    return {
      fecha: a.fecha,
      clave: a.id_ajuste,
      fila: [
        r.nombreRifa(o.idRifa),
        r.nombrePersona(o.idPersona),
        a.numeros_retirados
          ? listarNumeros(a.numeros_retirados)
          : "Sin registro",
        "Anulación parcial",
        fechaHora(o.fecha),
        fechaHora(a.fecha),
        moneda(o.original),
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        a.motivo,
        a.id_perfil,
        o.id,
      ],
    };
  });
  return {
    columnas: [
      "Rifa",
      "Participante",
      "Números",
      "Estado",
      "Fecha original",
      "Fecha de baja",
      "Importe original",
      "Dinero recibido",
      "Modalidad de devolución",
      "Acordado",
      "Devuelto",
      "Por devolver",
      "Sin compromiso",
      "Estado de devolución",
      "Motivo",
      "Responsable",
      "ID de operación",
    ],
    filas: [...totales, ...parciales]
      .sort((a, b) => compararCronologia(a.fecha, b.fecha, a.clave, b.clave))
      .map(({ fila }) => fila),
  };
}
export function tablaCostos(r: ReporteFinanciero): Tabla {
  return {
    columnas: [
      "Premio",
      "Rifa",
      "Costo",
      "Fecha de adquisición",
      "Estado del costo",
    ],
    filas: r.premios.map((p) => [
      p.nombre,
      r.nombreRifa(p.id_rifa),
      moneda(p.importe),
      dia(p.fecha),
      estadoCosto(p) + (p.importe !== null && !p.fecha ? " · Sin fecha" : ""),
    ]),
  };
}
export function tablaGastos(r: ReporteFinanciero): Tabla {
  return {
    columnas: [
      "Concepto",
      "Categoría",
      "Rifa",
      "Importe",
      "Fecha",
      "Estado",
      "Observaciones",
    ],
    filas: r.gastos.map((g) => [
      g.concepto,
      g.categoria,
      r.nombreRifa(g.id_rifa),
      moneda(g.importeCentimos),
      dia(g.fecha),
      g.estado === "activo" ? "Activo" : "Anulado",
      g.observaciones,
    ]),
  };
}
export function hojaResumen(r: ReporteFinanciero): Tabla {
  const financiera = (b: ReporteFinanciero["total"]) => [
    moneda(b.comprometido),
    moneda(b.bruto),
    moneda(b.devuelto),
    moneda(b.pendienteDevolucion),
    moneda(b.neto),
    moneda(b.saldo),
    moneda(b.premios),
    moneda(b.gastos),
    moneda(b.inversion),
    moneda(b.ganancia),
    moneda(b.pendienteDevolucion ? b.ajustada : null),
    moneda(b.proyectada),
    porcentaje(b.margen),
    b.sinCosto,
  ];
  const suma = (
    campo: "cantidad_numeros" | "vendidos" | "reservados" | "disponibles",
  ) => r.resumen.reduce((total, s) => total + s[campo], 0);
  const detalle = (titulo: string, tabla: Tabla): Celda[][] => [
    [],
    [titulo],
    tabla.columnas,
    ...tabla.filas,
  ];
  return {
    columnas: [
      "Rifa",
      "Estado",
      "Fecha del sorteo",
      "Números totales",
      "Vendidos",
      "Reservados",
      "Disponibles",
      "Participantes únicos",
      "Comprometido",
      "Ingresos brutos",
      "Devoluciones realizadas",
      "Devoluciones pendientes",
      "Ingresos netos",
      "Saldo pendiente",
      "Costo de premios",
      "Gastos",
      "Inversión",
      "Ganancia actual",
      "Ganancia ajustada",
      "Ganancia proyectada",
      "Margen",
      "Premios sin costo registrado",
    ],
    filas: [
      ...r.resumen.map((s) => [
        s.nombre,
        estadosRifa[s.estado],
        fechaHora(s.fecha_sorteo),
        s.cantidad_numeros,
        s.vendidos,
        s.reservados,
        s.disponibles,
        s.participantes,
        ...financiera(s.balance),
      ]),
      [
        "Consolidado acumulado",
        null,
        null,
        suma("cantidad_numeros"),
        suma("vendidos"),
        suma("reservados"),
        suma("disponibles"),
        r.personas,
        ...financiera(r.total),
      ],
      [],
      ["Movimientos del período"],
      ...movimientosPeriodo(r.periodo),
      ...detalle("Costos de premios", tablaCostos(r)),
      ...detalle("Gastos adicionales al corte", tablaGastos(r)),
      ...(r.advertencias.length
        ? [[], ["Advertencias"], ...r.advertencias.map((a) => [a])]
        : []),
    ],
  };
}
