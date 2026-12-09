import { agrupar, centimos, type ReporteFinanciero } from "./finanzas";

type Oferta = { cantidad: number; precio: number };
type Paquete = Oferta & { veces: number };
export type FuenteRifa = {
  id_rifa: string;
  precio_normal: number;
  precio_cierre: number | null;
  precio_en_vivo: number | null;
  admite_ventas: boolean;
  disponibles: number;
  ofertas: Oferta[];
};
type FuenteOperacion = {
  precio_normal: number | null;
  precio_en_vivo: number | null;
  modalidad: "normal" | "vivo" | null;
  importe_estimado?: boolean;
  versiones: Record<
    number,
    {
      cotizacion: { total: number; ofertas: Paquete[] } | null;
      valores?: Record<number, number>;
    }
  >;
};
export type FuentesComerciales = {
  rifas: FuenteRifa[];
  operaciones: Record<string, FuenteOperacion>;
};

export const modalidadesComerciales = {
  normal: "Precio normal",
  oferta: "Ofertas por paquetes",
  vivo: "Precio en vivo",
  mixta: "Operación mixta",
  desconocida: "Modalidad histórica no registrada",
} as const;
type Modalidad = Exclude<keyof typeof modalidadesComerciales, "mixta">;
type Tramo = {
  modalidad: Modalidad;
  cantidad: number;
  importe: number | null;
  referencia: number | null;
  paquete?: Paquete;
};
export type OperacionReporte = ReporteFinanciero["operaciones"][number];
const suma = <T>(filas: T[], valor: (fila: T) => number) =>
  filas.reduce((total, fila) => total + valor(fila), 0);
const conocido = (valores: (number | null)[]) =>
  valores.some((v) => v === null) ? null : suma(valores, (v) => v ?? 0);
const promedio = (total: number | null, cantidad: number) =>
  total === null || !cantidad ? null : Math.round(total / cantidad);
const diferencia = (referencia: number | null, importe: number | null) =>
  referencia === null || importe === null ? null : referencia - importe;
export const variacion = (
  referencia: number | null,
  importe: number | null,
) => {
  const delta = diferencia(referencia, importe);
  return {
    descuento: delta === null ? null : Math.max(0, delta),
    incremento: delta === null ? null : Math.max(0, -delta),
  };
};

function detalle(
  op: OperacionReporte,
  fuente?: FuenteOperacion,
  original = false,
) {
  const vigente = !original && op.vigentes.length > 0;
  const numeros = [...new Set(vigente ? op.vigentes : op.numeros)].sort(
    (a, b) => a - b,
  );
  const importe = fuente?.importe_estimado
    ? null
    : vigente && op.original !== null
      ? op.comprometido
      : op.original;
  const version = fuente?.versiones[numeros.length];
  const cotizacion = version?.cotizacion;
  const base =
    fuente?.precio_normal == null ? null : centimos(fuente.precio_normal);
  const vivo =
    fuente?.precio_en_vivo == null ? null : centimos(fuente.precio_en_vivo);
  const tramos: Tramo[] = [];
  if (
    cotizacion &&
    fuente?.modalidad &&
    centimos(cotizacion.total) === importe
  ) {
    for (const paquete of cotizacion.ofertas) {
      const cantidad = paquete.cantidad * paquete.veces;
      tramos.push({
        modalidad: "oferta",
        cantidad,
        paquete,
        importe: centimos(paquete.precio) * paquete.veces,
        referencia: base === null ? null : base * cantidad,
      });
    }
    const cantidad = numeros.length - suma(tramos, (t) => t.cantidad);
    if (cantidad > 0) {
      tramos.push({
        modalidad: fuente.modalidad,
        cantidad,
        importe: importe - suma(tramos, (t) => t.importe ?? 0),
        referencia: base === null ? null : base * cantidad,
      });
    }
    if (cantidad < 0 || suma(tramos, (t) => t.importe ?? 0) !== importe)
      tramos.length = 0;
  }
  if (!tramos.length)
    tramos.push({
      modalidad: "desconocida",
      cantidad: numeros.length,
      importe,
      referencia: null,
    });
  const tipos = new Set(tramos.map((t) => t.modalidad));
  const modalidad: keyof typeof modalidadesComerciales =
    tipos.size > 1 ? "mixta" : tramos[0].modalidad;
  const referencia = conocido(tramos.map((t) => t.referencia));
  return {
    op,
    numeros,
    importe,
    base,
    vivo,
    modalidad,
    tramos,
    referencia,
    promedio: promedio(importe, numeros.length),
    ...variacion(referencia, importe),
    valores: version?.valores,
    incompleta: modalidad === "desconocida" || referencia === null,
  };
}
export type DetalleComercial = ReturnType<typeof detalle>;

export function detallePorNumero(d: DetalleComercial) {
  const valores = d.valores;
  const sumanImporte =
    valores &&
    d.importe !== null &&
    d.numeros.every((n) => valores[n] != null) &&
    suma(d.numeros, (n) => centimos(valores[n])) === d.importe;
  // Los valores registrados concilian la operación completa. En una compra
  // mixta, la modalidad individual sigue siendo una clasificación analítica.
  const usarValores = sumanImporte;
  let indice = 0;
  return d.tramos.flatMap((tramo) => {
    const reales = d.numeros.slice(indice, indice + tramo.cantidad);
    indice += tramo.cantidad;
    const precio =
      tramo.importe === null
        ? null
        : Math.floor(tramo.importe / tramo.cantidad);
    const resto = tramo.importe === null ? 0 : tramo.importe % tramo.cantidad;
    const tamano = tramo.paquete?.cantidad ?? tramo.cantidad;
    const paquete = tramo.paquete && centimos(tramo.paquete.precio);
    return reales.map((numero, i) => ({
      numero,
      tramo,
      modalidad: tramo.modalidad,
      importe: usarValores
        ? centimos(valores![numero])
        : paquete !== undefined
          ? Math.floor(paquete / tamano) +
            Number(i % tamano >= tamano - (paquete % tamano))
          : precio === null
            ? null
            : precio + Number(i >= tramo.cantidad - resto),
      valorRegistrado: !!usarValores,
      modalidadAsignada: d.tramos.length > 1,
    }));
  });
}

const vigente = (d: DetalleComercial) => d.op.vigentes.length > 0;
const vendido = (d: DetalleComercial) => d.op.estado === "Vendida";
export const descripcionOferta = (
  o: Oferta,
  moneda: (importe: number) => string,
) => `${o.cantidad} por ${moneda(o.precio)}`;
function totalesTramos(tramos: Tramo[]) {
  const divisiones = tramos.map((t) => variacion(t.referencia, t.importe));
  const descuentos = divisiones.flatMap((v) =>
    v.descuento === null ? [] : [v.descuento],
  );
  const incrementos = divisiones.flatMap((v) =>
    v.incremento === null ? [] : [v.incremento],
  );
  const cantidad = suma(tramos, (t) => t.cantidad);
  const importe = conocido(tramos.map((t) => t.importe));
  return {
    cantidad,
    importe,
    promedio: promedio(importe, cantidad),
    referencia: conocido(tramos.map((t) => t.referencia)),
    descuento:
      tramos.length && !descuentos.length ? null : suma(descuentos, (n) => n),
    incremento:
      tramos.length && !incrementos.length ? null : suma(incrementos, (n) => n),
    paquetes: suma(tramos, (t) => t.paquete?.veces ?? 0),
    incompleta: divisiones.some((v) => v.descuento === null),
  };
}
export function consolidarParticipante(ds: DetalleComercial[]) {
  const tramos = ds.filter(vigente).flatMap((d) => d.tramos);
  return {
    ...totalesTramos(tramos),
    cantidades: Object.fromEntries(
      [...agrupar(tramos, (t) => t.modalidad)].map(([m, ts]) => [
        m,
        suma(ts, (t) => t.cantidad),
      ]),
    ) as Partial<Record<Modalidad, number>>,
  };
}

function rendimiento(ds: DetalleComercial[], cobros: Map<string, number>) {
  const ventas = ds.filter(vendido);
  const reservas = ds.filter((d) => d.op.estado === "Reservada");
  const filas = ventas.flatMap((d) => d.tramos.map((t) => ({ ...t, d })));
  const modalidades = [...agrupar(filas, (f) => f.modalidad)].map(
    ([modalidad, ts]) => {
      const operaciones = [...new Set(ts.map((t) => t.d))];
      // Los abonos pertenecen a la operación. Solo se atribuyen cuando su
      // composición completa corresponde a la misma modalidad.
      const atribuibles = operaciones.every((d) => d.modalidad === modalidad);
      return {
        modalidad,
        ...totalesTramos(ts),
        operaciones: operaciones.length,
        cobrado: atribuibles
          ? suma(operaciones, (d) => cobros.get(d.op.id) ?? 0)
          : null,
        saldo: atribuibles
          ? conocido(operaciones.map((d) => d.op.saldo))
          : null,
      };
    },
  );
  const ofertas = [
    ...agrupar(
      filas.filter((f) => f.paquete),
      (f) => {
        const p = f.paquete!;
        return `${f.d.op.idRifa}/${p.cantidad}/${centimos(p.precio)}`;
      },
    ),
  ].map(([clave, ts]) => ({
    clave,
    idRifa: ts[0].d.op.idRifa,
    oferta: ts[0].paquete!,
    ...totalesTramos(ts),
  }));
  return {
    ventas: totalesTramos(filas),
    reservas: totalesTramos(reservas.flatMap((d) => d.tramos)),
    mixtas: ventas.filter((d) => d.modalidad === "mixta").length,
    operacionesVendidas: ventas.length,
    saldoVentas: conocido(ventas.map((d) => d.op.saldo)),
    cobrosVentas: suma(ventas, (d) => cobros.get(d.op.id) ?? 0),
    modalidades,
    ofertas,
  };
}

export function calcularComercial(
  reporte: ReporteFinanciero,
  actual: ReporteFinanciero,
  fuentes?: FuentesComerciales,
) {
  const leer = (r: ReporteFinanciero) =>
    new Map(
      [...r.operacionesPorId].map(([id, op]) => [
        id,
        detalle(op, fuentes?.operaciones[id]),
      ]),
    );
  const operaciones = leer(reporte);
  const acumuladas = reporte === actual ? operaciones : leer(actual);
  const activas = [...acumuladas.values()].filter(vigente);
  const porRifa = agrupar(activas, (d) => d.op.idRifa);
  const cobrosPeriodo = new Map(
    [...agrupar(reporte.movimientos, (m) => m.operacion)].map(([id, ms]) => [
      id,
      suma(ms, (m) => m.importe),
    ]),
  );
  const cobrosActuales = new Map(activas.map((d) => [d.op.id, d.op.pagado]));
  const configuracion = new Map(fuentes?.rifas.map((r) => [r.id_rifa, r]));
  const rifas = actual.resumen.map((r) => {
    const fuente = configuracion.get(r.id_rifa);
    const cerrada = r.estado === "terminada" || r.estado === "anulada";
    const referencia =
      (cerrada ? fuente?.precio_cierre : null) ?? fuente?.precio_normal;
    const precioReferencia = referencia == null ? null : centimos(referencia);
    const teorica =
      precioReferencia === null ? null : precioReferencia * r.cantidad_numeros;
    const rendimientoRifa = rendimiento(
      porRifa.get(r.id_rifa) ?? [],
      cobrosActuales,
    );
    return {
      ...r,
      ...rendimientoRifa,
      fuente,
      cerrada,
      precioReferencia,
      teorica,
      estimada: cerrada && fuente?.precio_cierre == null,
      disponibles: fuente?.disponibles ?? r.disponibles,
      diferencia: diferencia(teorica, rendimientoRifa.ventas.importe),
      valorLibre:
        precioReferencia === null
          ? null
          : precioReferencia * (fuente?.disponibles ?? r.disponibles),
    };
  });
  const teorica = conocido(rifas.map((r) => r.teorica));
  const totalRendimiento = rendimiento(activas, cobrosActuales);
  return {
    operaciones,
    alCorte: reporte === actual ? totalRendimiento : rendimiento(
      [...operaciones.values()],
      new Map([...operaciones].map(([id, d]) => [id, d.op.pagado])),
    ),
    nombreRifa: actual.nombreRifa,
    original: (op: OperacionReporte) =>
      detalle(op, fuentes?.operaciones[op.id], true),
    participantes: agrupar(
      [...operaciones.values()],
      (d) => d.op.idRifa + "/" + d.op.idPersona,
    ),
    rifas,
    actual: {
      ...totalRendimiento,
      teorica,
      diferencia: diferencia(teorica, totalRendimiento.ventas.importe),
      neto: actual.total.neto,
      valorLibre: conocido(rifas.map((r) => r.valorLibre)),
      cantidad: suma(rifas, (r) => r.cantidad_numeros),
      vendidos: suma(rifas, (r) => r.vendidos),
      reservados: suma(rifas, (r) => r.reservados),
      disponibles: suma(rifas, (r) => r.disponibles),
    },
    periodo: {
      ...rendimiento(
        [...operaciones.values()].filter(
          (d) => vigente(d) && reporte.altasPeriodo.has(d.op.id),
        ),
        cobrosPeriodo,
      ),
      neto: reporte.periodo.cobrado - reporte.periodo.devuelto,
    },
    incompleta:
      !fuentes ||
      [...operaciones.values(), ...activas].some((d) => d.incompleta),
  };
}
export type Comercial = ReturnType<typeof calcularComercial>;
type RifaComercial = Comercial["rifas"][number];
export type Asignacion = { normal: number; vivo: number; paquetes: number[] };

export function proyectarIngresos(balance: RifaComercial["balance"], futuras: number, porcentajeCobranza = 100, gastoFuturo = 0) {
  if (!Number.isFinite(porcentajeCobranza) || porcentajeCobranza < 0 || porcentajeCobranza > 100 ||
      !Number.isSafeInteger(gastoFuturo) || gastoFuturo < 0 || !Number.isSafeInteger(futuras) || futuras < 0) return null;
  const cobranza = Math.round(balance.saldo * porcentajeCobranza / 100);
  const ingresos = balance.neto + cobranza + futuras;
  const ganancia = balance.proyectada - balance.saldo + cobranza + futuras - gastoFuturo;
  return { cobranza, ingresos, ganancia, margen: ingresos > 0 ? ganancia / ingresos : null };
}

export function simular(rifa: RifaComercial, asignacion: Asignacion) {
  const { fuente, disponibles, balance, estado } = rifa;
  const { normal, vivo, paquetes } = asignacion;
  if (!fuente?.admite_ventas || disponibles <= 0 || !["activa", "en_sorteo"].includes(estado)) return null;
  if (
    ![normal, vivo, ...paquetes].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    paquetes.length !== fuente.ofertas.length ||
    (vivo > 0 && fuente.precio_en_vivo === null) ||
    (estado === "en_sorteo" && (normal > 0 || paquetes.some(Boolean)))
  )
    return null;
  const numeros =
    normal +
    vivo +
    fuente.ofertas.reduce((t, o, i) => t + o.cantidad * paquetes[i], 0);
  if (numeros > disponibles) return null;
  const base = centimos(fuente.precio_normal);
  const normales = normal * base;
  const ofertas = fuente.ofertas.reduce(
    (t, o, i) => t + centimos(o.precio) * paquetes[i],
    0,
  );
  const enVivo = vivo * centimos(fuente.precio_en_vivo ?? 0);
  const futuras = normales + ofertas + enVivo;
  const proyeccion = proyectarIngresos(balance, futuras);
  if (!proyeccion) return null;
  const ahorroOfertas = base * (numeros - normal - vivo) - ofertas;
  const cambioEnVivo = variacion(base * vivo, enVivo);
  return {
    numeros,
    restantes: disponibles - numeros,
    normales,
    ofertas,
    enVivo,
    futuras,
    descuento: ahorroOfertas + (cambioEnVivo.descuento ?? 0),
    incremento: cambioEnVivo.incremento,
    ...proyeccion,
  };
}

export function escenarios(rifa: RifaComercial) {
  const { fuente, disponibles } = rifa;
  if (!fuente?.admite_ventas || !disponibles) return [];
  const vacia = { normal: 0, vivo: 0, paquetes: fuente.ofertas.map(() => 0) };
  const lista: {
    nombre: string;
    asignacion: Asignacion;
    unidad: number;
    cantidad: number;
  }[] = [];
  if (rifa.estado === "activa") {
    lista.push({
      nombre: modalidadesComerciales.normal,
      asignacion: { ...vacia, normal: disponibles },
      unidad: fuente.precio_normal,
      cantidad: 1,
    });
    for (const [i, o] of fuente.ofertas.entries()) {
      if (o.cantidad > disponibles) continue;
      lista.push({
        nombre: `Oferta ${o.cantidad} por S/ ${o.precio.toFixed(2)}`,
        asignacion: {
          ...vacia,
          normal: disponibles % o.cantidad,
          paquetes: vacia.paquetes.map((_, j) =>
            j === i ? Math.floor(disponibles / o.cantidad) : 0,
          ),
        },
        unidad: o.precio,
        cantidad: o.cantidad,
      });
    }
  }
  if (fuente.precio_en_vivo !== null)
    lista.push({
      nombre:
        rifa.estado === "activa"
          ? "En vivo · condicionado al sorteo"
          : modalidadesComerciales.vivo,
      asignacion: { ...vacia, vivo: disponibles },
      unidad: fuente.precio_en_vivo,
      cantidad: 1,
    });
  const ajustado = rifa.balance.neto - rifa.balance.pendienteDevolucion;
  const faltante = Math.max(0, rifa.balance.inversion - ajustado);
  return lista.flatMap((e) => {
    const proyeccion = simular(rifa, e.asignacion);
    const precio = centimos(e.unidad);
    const unidades = faltante === 0 ? 0 : precio > 0 ? Math.ceil(faltante / precio) : null;
    const numerosEquilibrio = unidades === null ? null : unidades * e.cantidad;
    return proyeccion
      ? [
          {
            ...e,
            ...proyeccion,
            ajustado,
            faltante,
            unidades,
            numerosEquilibrio,
            alcanza: numerosEquilibrio !== null && numerosEquilibrio <= disponibles,
          },
        ]
      : [];
  });
}
