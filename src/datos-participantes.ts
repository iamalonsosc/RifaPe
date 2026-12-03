import { filas, nombre, type Persona, type Rifa } from "./datos";
import { centimos } from "./finanzas";
import { telefonoWhatsApp } from "./whatsapp";

type Venta = {
  id_venta: string;
  id_rifa: string;
  id_persona: string;
  id_reserva_origen: string | null;
  estado: string;
  estado_antes_anulacion: string | null;
  fecha_venta: string;
  fecha_cancelacion: string | null;
  total: number;
};
type Reserva = {
  id_reserva: string;
  id_rifa: string;
  id_persona: string;
  estado: string;
  fecha_creacion: string;
  fecha_cambio: string | null;
  fecha_vencimiento: string | null;
  tarifa_heredada: boolean;
  saldo: number | null;
};
type LineaVenta = {
  id_venta: string;
  numero: number;
  estado_detalle: string;
  total_original: number;
};
type LineaReserva = { id_reserva: string; numero_rifa: { numero: number } };
type Saldo = { id_venta: string; saldo: number };
export type Resultado = {
  id_resultado: string;
  fecha_resultado: string;
  sorteo: { id_rifa: string };
  extraccion_sorteo: { id_persona: string; numero_rifa: { numero: number } };
  premio_rifa: {
    nombre: string;
    imagen_url: string | null;
    es_sorpresa: boolean;
  };
};
type Ganador = { id_persona: string; id_rifa: string };
export type BoletoExistente = {
  id_rifa: string;
  token_grupo: string;
  estados_numeros:
    { numero: number; estado_numero: "pagada" | "reservado" }[] | null;
  estado: string;
  numeros: number[];
};
type Emision = {
  id_boleto: string;
  id_rifa: string;
  id_venta: string | null;
  id_reserva: string | null;
  estado: string;
  numero: number | null;
};
export type PagoPersona = {
  id_pago: string;
  id_venta: string;
  fecha_pago: string;
  importe: number;
  total_historico: number;
  medio_pago: string;
  referencia: string | null;
};
type Ajuste = {
  id_ajuste: string;
  id_venta: string;
  id_rifa: string;
  fecha: string;
  motivo: string;
  numeros_retirados: number[] | null;
  total_anterior: number;
  total_nuevo: number;
};
type Reembolso = {
  id_devolucion: string;
  id_pago: string;
  importe: number;
  estado: string;
  fecha_devolucion: string | null;
};
type Desembolso = {
  id_movimiento: string;
  compromiso_devolucion: { id_venta: string };
  importe: number;
  fecha_efectiva: string;
};
export type DestinoRifa = {
  id: string;
  pestana?: "Números y ventas" | "Sorteo" | "Boletos";
  operacion?: string;
  compartir?: { persona: string; numero: number };
};
export type OperacionPersona = {
  clave: string;
  id: string;
  idPersona: string;
  idRifa: string;
  fecha: string;
  registro?: string;
  tipo: "Venta" | "Reserva" | "Anulación parcial";
  estado: string;
  numeros: number[];
  total: number | null;
  totalHistorico?: number;
  abonado: number;
  saldo: number;
  vencimiento: string | null;
  vencimientoSuspendido?: boolean;
  tarifaHeredada?: boolean;
  idReserva?: string;
  motivo?: string;
  emisiones?: Emision[];
};

export const clasificaciones = [
  "Sin participación",
  "Nuevo",
  "Recurrente",
  "Frecuente",
] as const;
export function clasificar(cantidad: number) {
  return clasificaciones[cantidad >= 5 ? 3 : cantidad >= 2 ? 2 : cantidad];
}

export function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("es")
    .trim()
    .replace(/\s+/g, " ");
}

export function coincidePersona(p: Persona, termino: string) {
  if (!termino) return true;
  if (normalizar(nombre(p)).includes(termino)) return true;
  if (!/^[+\d().\s-]+$/.test(termino)) return false;
  const digitos = termino.replace(/\D/g, "");
  return (
    !!digitos &&
    [p.telefono?.replace(/\D/g, ""), telefonoWhatsApp(p.telefono)].some((s) =>
      s?.includes(digitos),
    )
  );
}

export function coincidenciasPersona(
  personas: Persona[],
  nombreCompleto: string,
  telefono: string,
  excluir?: string,
) {
  const normal = normalizar(nombreCompleto);
  const tel =
    telefonoWhatsApp(telefono) ||
    (/^\+?[\d().\s-]+$/.test(telefono) ? telefono.replace(/\D/g, "") : "");
  return personas.flatMap((p) => {
    if (p.id_persona === excluir) return [];
    const mismoNombre = normal === normalizar(nombre(p));
    const otroTel = p.telefono || "";
    const mismoTelefono =
      !!tel &&
      tel ===
        (telefonoWhatsApp(otroTel) ||
          (/^\+?[\d().\s-]+$/.test(otroTel) ? otroTel.replace(/\D/g, "") : ""));
    if (!mismoNombre && !mismoTelefono) return [];
    return [
      {
        persona: p,
        motivo:
          mismoNombre && mismoTelefono
            ? "Mismo nombre y teléfono"
            : mismoNombre
              ? "Mismo nombre"
              : "Mismo teléfono",
      },
    ];
  });
}

export function agrupar<T>(lista: T[], clave: (item: T) => string) {
  const grupos = new Map<string, T[]>();
  for (const item of lista) {
    const id = clave(item);
    const grupo = grupos.get(id);
    if (grupo) grupo.push(item);
    else grupos.set(id, [item]);
  }
  return grupos;
}

const ventaCampos =
  "id_venta,id_rifa,id_persona,id_reserva_origen,estado,estado_antes_anulacion,fecha_venta,fecha_cancelacion,total";
const reservaCampos =
  "id_reserva,id_rifa,id_persona,estado,fecha_creacion,fecha_cambio,fecha_vencimiento,tarifa_heredada,saldo";
const lineaCampos = "id_venta,numero,estado_detalle,total_original";

function fuentes(id?: string) {
  const filtro: [string, string] | undefined = id
    ? ["id_persona", id]
    : undefined;
  return Promise.all([
    filas<Venta>("venta", filtro, "id_venta", ventaCampos),
    filas<Reserva>(
      "vw_historial_reservas",
      filtro,
      "id_reserva",
      reservaCampos,
    ),
    filas<Saldo>("vw_pagos_pendientes", filtro, "id_venta", "id_venta,saldo"),
  ]);
}

function ventaValida(v: Venta, r?: Rifa) {
  return (
    !!r && r.estado !== "anulada" && ["pagada", "pendiente"].includes(v.estado)
  );
}

function ventasAbiertas(r: Rifa, pendientes: Set<string>) {
  return (
    r.estado === "activa" ||
    (r.estado === "en_sorteo" &&
      !!r.permitir_ventas_sorteo &&
      !!r.ventas_abiertas &&
      pendientes.has(r.id_rifa))
  );
}

function reservaCobrable(
  s: Reserva,
  r: Rifa | undefined,
  pendientes: Set<string>,
  ahora: number,
) {
  return (
    !!r &&
    s.estado === "activa" &&
    (conserva(r) ||
      (ventasAbiertas(r, pendientes) &&
        (!s.fecha_vencimiento || Date.parse(s.fecha_vencimiento) > ahora)))
  );
}

const conserva = (r?: Rifa) =>
  r?.estado === "terminada" && !!r.mantener_reservas_despues_sorteo;
const sumar = (valores: number[]) =>
  valores.reduce((total, valor) => total + centimos(valor), 0) / 100;
const saldosPorVenta = (saldos: Saldo[]) =>
  new Map(saldos.map((s) => [s.id_venta, Math.max(0, Number(s.saldo))]));
const marcasApertura = () =>
  filas<{ id_rifa: string }>(
    "premio_rifa",
    ["estado", "pendiente"],
    "id_premio_rifa",
    "id_rifa",
  ).then((ps) => new Set(ps.map((p) => p.id_rifa)));

function metricasVenta(v: Venta, saldos: Map<string, number>) {
  const saldo = v.estado === "pendiente" ? saldos.get(v.id_venta) : 0;
  return {
    saldo: saldo ?? 0,
    abonado:
      saldo === undefined ? 0 : Math.max(0, sumar([Number(v.total), -saldo])),
  };
}

export async function cargarDirectorio() {
  const [
    [ventas, reservas, saldos],
    personas,
    lineas,
    ganadores,
    abiertas,
    desembolsos,
  ] = await Promise.all([
    fuentes(),
    filas<Persona>("persona", undefined, "id_persona"),
    filas<{ id_venta: string }>(
      "detalle_venta",
      ["estado", "activo"],
      "id_detalle_venta",
      "id_venta",
    ),
    filas<Ganador>(
      "vw_historial_ganadores",
      undefined,
      "id_rifa,id_persona,fecha_resultado,orden_sorteo",
      "id_persona,id_rifa",
    ),
    marcasApertura(),
    filas<Pick<Desembolso, "importe" | "compromiso_devolucion">>(
      "movimiento_devolucion",
      undefined,
      "id_movimiento",
      "importe,compromiso_devolucion!inner(id_venta)",
    ),
  ]);
  const cantidades = new Map<string, number>();
  for (const l of lineas)
    cantidades.set(l.id_venta, (cantidades.get(l.id_venta) ?? 0) + 1);
  const devoluciones = new Map<string, number>();
  for (const {
    importe,
    compromiso_devolucion: { id_venta },
  } of desembolsos) {
    devoluciones.set(
      id_venta,
      (devoluciones.get(id_venta) ?? 0) + centimos(Number(importe)),
    );
  }
  return {
    personas,
    cantidades,
    devoluciones,
    abiertas,
    saldos: saldosPorVenta(saldos),
    ventas: agrupar(ventas, (v) => v.id_persona),
    reservas: agrupar(reservas, (s) => s.id_persona),
    ganadores: agrupar(ganadores, (g) => g.id_persona),
  };
}

export function resumirPersona(
  p: Persona,
  datos: Awaited<ReturnType<typeof cargarDirectorio>>,
  rifas: Map<string, Rifa>,
  ahora: number,
) {
  const ventas = datos.ventas.get(p.id_persona) ?? [];
  const reservas = datos.reservas.get(p.id_persona) ?? [];
  const validas = ventas.filter(
    (v) =>
      ventaValida(v, rifas.get(v.id_rifa)) && datos.cantidades.has(v.id_venta),
  );
  const compradas = validas.filter(
    (v) =>
      !v.id_reserva_origen ||
      v.estado === "pagada" ||
      !conserva(rifas.get(v.id_rifa)),
  );
  const participadas = new Set(compradas.map((v) => v.id_rifa));
  const vigentes = reservas.filter((s) =>
    reservaCobrable(s, rifas.get(s.id_rifa), datos.abiertas, ahora),
  );
  const premios = datos.ganadores.get(p.id_persona)?.length ?? 0;
  const importes = validas.map((v) => metricasVenta(v, datos.saldos));
  return {
    persona: p,
    participadas,
    premios,
    clase: clasificar(participadas.size),
    numeros: compradas.reduce(
      (s, v) => s + (datos.cantidades.get(v.id_venta) ?? 0),
      0,
    ),
    pagado: sumar(
      importes.map(({ abonado }, i) =>
        Math.max(
          0,
          sumar([
            abonado,
            -(datos.devoluciones.get(validas[i].id_venta) ?? 0) / 100,
          ]),
        ),
      ),
    ),
    saldo: sumar([
      ...validas.map((v, i) => {
        const r = rifas.get(v.id_rifa)!;
        return ventasAbiertas(r, datos.abiertas) ||
          (conserva(r) && v.id_reserva_origen)
          ? importes[i].saldo
          : 0;
      }),
      ...vigentes.map((s) => Number(s.saldo ?? 0)),
    ]),
    reservas:
      reservas.filter((s) => {
        const r = rifas.get(s.id_rifa);
        return (
          !!r &&
          r.estado !== "anulada" &&
          s.estado === "activa" &&
          (conserva(r) ||
            (r.estado !== "terminada" &&
              (!s.fecha_vencimiento ||
                Date.parse(s.fecha_vencimiento) > ahora)))
        );
      }).length +
      validas.filter(
        (v) =>
          v.estado === "pendiente" &&
          v.id_reserva_origen &&
          conserva(rifas.get(v.id_rifa)),
      ).length,
    rifas: new Set([...ventas, ...reservas].map((op) => op.id_rifa)),
  };
}

function operacionReserva(
  s: Reserva,
  numeros: number[],
  r?: Rifa,
): OperacionPersona {
  return {
    clave: "reserva:" + s.id_reserva,
    id: s.id_reserva,
    idPersona: s.id_persona,
    idRifa: s.id_rifa,
    fecha: s.fecha_cambio ?? s.fecha_creacion,
    registro: s.fecha_creacion,
    tipo: "Reserva",
    estado:
      s.estado === "activa" &&
      !conserva(r) &&
      s.fecha_vencimiento &&
      Date.parse(s.fecha_vencimiento) <= Date.now()
        ? "vencida"
        : s.estado,
    numeros,
    total: s.saldo == null ? null : Number(s.saldo),
    abonado: 0,
    saldo: Number(s.saldo ?? 0),
    vencimiento: s.fecha_vencimiento,
    vencimientoSuspendido: conserva(r),
    tarifaHeredada: s.tarifa_heredada,
    idReserva: s.id_reserva,
  };
}

function operacionVenta(
  v: Venta,
  numeros: number[],
  saldos: Map<string, number>,
): OperacionPersona {
  return {
    clave: "venta:" + v.id_venta,
    id: v.id_venta,
    idPersona: v.id_persona,
    idRifa: v.id_rifa,
    fecha: v.fecha_cancelacion ?? v.fecha_venta,
    registro: v.fecha_venta,
    tipo: "Venta",
    estado:
      v.estado === "cancelada" && v.estado_antes_anulacion === "pagada"
        ? "anulada"
        : v.estado,
    numeros,
    total: Number(v.total),
    ...metricasVenta(v, saldos),
    vencimiento: null,
    idReserva: v.id_reserva_origen ?? undefined,
  };
}

const numerosOrdenados = (ns: number[]) =>
  [...new Set(ns)].sort((a, b) => a - b);
export const porFecha = (
  a: string | null | undefined,
  b: string | null | undefined,
) => {
  if (!a || !b) return Number(!!b) - Number(!!a);
  return Date.parse(b) - Date.parse(a) || b.localeCompare(a);
};

export async function cargarPerfil(id: string, rifas: Map<string, Rifa>) {
  const filtro: [string, string] = ["id_persona", id];
  const [
    [ventas, reservas, saldos],
    lineas,
    detallesReserva,
    premios,
    boletos,
    ajustes,
    emisiones,
  ] = await Promise.all([
    fuentes(id),
    filas<LineaVenta>(
      "vw_detalle_ventas",
      filtro,
      "id_detalle_venta",
      lineaCampos,
    ),
    filas<LineaReserva>(
      "detalle_reserva",
      ["reserva.id_persona", id],
      "id_detalle_reserva",
      "id_reserva,reserva!inner(id_persona),numero_rifa(numero)",
    ),
    filas<Resultado>(
      "resultado_sorteo",
      ["extraccion_sorteo.id_persona", id],
      "id_resultado",
      "id_resultado,fecha_resultado,sorteo(id_rifa),extraccion_sorteo!inner(id_persona,numero_rifa(numero)),premio_rifa(nombre,imagen_url,es_sorpresa)",
      [["extraccion_sorteo.es_ganadora", "true"]],
    ),
    filas<BoletoExistente>(
      "vw_comprobantes_operacion",
      filtro,
      "token_grupo",
      "id_rifa,token_grupo,estados_numeros,estado,numeros",
    ),
    filas<Ajuste>(
      "vw_anulaciones_parciales",
      filtro,
      "id_ajuste",
      "id_ajuste,id_venta,id_rifa,fecha,motivo,numeros_retirados,total_anterior,total_nuevo",
    ),
    filas<Emision>(
      "vw_boletos_rifa",
      filtro,
      "id_boleto",
      "id_boleto,id_rifa,id_venta,id_reserva,estado,numero:datos_emision_historicos->numero",
    ),
  ]);
  const lineasVenta = agrupar(lineas, (l) => l.id_venta);
  const lineasReserva = agrupar(detallesReserva, (l) => l.id_reserva);
  const saldosVenta = saldosPorVenta(saldos);
  const emisionesPorOperacion = agrupar(emisiones, (b) =>
    b.id_venta ? "venta:" + b.id_venta : "reserva:" + b.id_reserva,
  );
  const emisionesVigentes = new Set(
    emisiones
      .filter((b) => b.estado === "emitido" && b.numero != null)
      .map(
        (b) =>
          `${b.id_rifa}:${b.numero}:${b.id_venta ? "pagada" : "reservado"}`,
      ),
  );
  const operaciones = [
    ...ventas.map((v) => {
      const ls = lineasVenta.get(v.id_venta) ?? [];
      const op = operacionVenta(
        v,
        numerosOrdenados(
          ls
            .filter(
              (l) => v.estado === "cancelada" || l.estado_detalle === "activo",
            )
            .map((l) => l.numero),
        ),
        saldosVenta,
      );
      return {
        ...op,
        totalHistorico:
          ls[0]?.total_original != null
            ? Number(ls[0].total_original)
            : undefined,
      };
    }),
    ...reservas.map((s) =>
      operacionReserva(
        s,
        numerosOrdenados(
          (lineasReserva.get(s.id_reserva) ?? []).map(
            (l) => l.numero_rifa.numero,
          ),
        ),
        rifas.get(s.id_rifa),
      ),
    ),
    ...ajustes.map((a): OperacionPersona => ({
      clave: "ajuste:" + a.id_ajuste,
      id: a.id_ajuste,
      idPersona: id,
      idRifa: a.id_rifa,
      tipo: "Anulación parcial",
      estado: "anulada",
      fecha: a.fecha,
      motivo: a.motivo,
      numeros: numerosOrdenados(a.numeros_retirados ?? []),
      total: Number(a.total_nuevo),
      totalHistorico: Number(a.total_anterior),
      abonado: 0,
      saldo: 0,
      vencimiento: null,
    })),
  ].sort(
    (a, b) => porFecha(a.fecha, b.fecha) || a.clave.localeCompare(b.clave),
  );
  return {
    operaciones: operaciones.map((op) => ({
      ...op,
      emisiones: emisionesPorOperacion.get(op.clave),
    })),
    boletos: boletos.map((b) => {
      const estados = new Map(
        b.estados_numeros?.map(({ numero, estado_numero }) => [
          numero,
          estado_numero,
        ]),
      );
      return {
        ...b,
        compartible:
          b.estado === "emitido" &&
          b.numeros.length > 0 &&
          b.numeros.every((n) =>
            emisionesVigentes.has(`${b.id_rifa}:${n}:${estados.get(n)}`),
          ),
      };
    }),
    premios: premios.sort(
      (a, b) =>
        porFecha(a.fecha_resultado, b.fecha_resultado) ||
        a.id_resultado.localeCompare(b.id_resultado),
    ),
  };
}

export async function cargarPagos(id: string) {
  return Promise.all([
    filas<PagoPersona>(
      "vw_pagos_historicos",
      ["venta.id_persona", id],
      "id_pago",
      "id_pago,id_venta,fecha_pago,importe,total_historico,medio_pago,referencia,venta!inner(id_persona)",
    ),
    filas<Reembolso>(
      "devolucion",
      ["pago.venta.id_persona", id],
      "id_devolucion",
      "id_devolucion,id_pago,importe,estado,fecha_devolucion,pago!inner(venta!inner(id_persona))",
    ),
    filas<Desembolso>(
      "movimiento_devolucion",
      ["compromiso_devolucion.venta.id_persona", id],
      "id_movimiento",
      "id_movimiento,importe,fecha_efectiva,compromiso_devolucion!inner(id_venta,venta!inner(id_persona))",
    ),
  ]);
}
