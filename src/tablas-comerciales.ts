import { boletoHistorial, fechaHistorial, fechaEventoOperacion } from "./cronologia-reportes";
import {
  consolidarParticipante,
  descripcionOferta,
  detallePorNumero,
  escenarios,
  modalidadesComerciales,
  type Comercial,
  type DetalleComercial,
  type OperacionReporte,
} from "./comercial";
import { numero, soles } from "./datos";
import {
  estadosRifa,
  listarNumeros,
  pagoEstado,
  type ReporteFinanciero,
} from "./finanzas";
import {
  fechaHora,
  moneda,
  operaciones,
  participantes,
  porcentaje,
  type Celda,
  type Tabla,
} from "./tablas-reportes";

export const monedaConocida = (n: number | null) =>
  moneda(n) ?? "No disponible";
const precioPromedio = (n: number | null, cantidad: number) =>
  cantidad ? monedaConocida(n) : "No aplicable";
type Rendimiento = Comercial["periodo"];
type RifaComercial = Comercial["rifas"][number];
export type FilaIndicador = [string, Celda];
export type SeccionComercial = { titulo: string; tabla: Tabla };

export function indicadoresComerciales(c: Comercial): FilaIndicador[] {
  const t = c.actual;
  return [
    ["Cantidad total de números", t.cantidad],
    ["Números vendidos", t.vendidos],
    ["Reservados vigentes", t.reservados],
    ["Números disponibles o sin vender", t.disponibles],
    [
      "Porcentaje vendido",
      porcentaje(t.cantidad ? t.vendidos / t.cantidad : null),
    ],
    [
      "Precio normal de referencia",
      c.rifas.length === 1
        ? monedaConocida(c.rifas[0].precioReferencia)
        : "Según cada rifa",
    ],
    ["Recaudación teórica a precio normal", monedaConocida(t.teorica)],
    ["Importe comercial vendido", monedaConocida(t.ventas.importe)],
    [
      "Importe comprometido en reservas vigentes",
      monedaConocida(t.reservas.importe),
    ],
    [
      "Importe comercial comprometido total",
      monedaConocida(
        t.ventas.importe === null || t.reservas.importe === null
          ? null
          : t.ventas.importe + t.reservas.importe,
      ),
    ],
    ["Ingresos netos cobrados", moneda(t.neto)],
    ["Precio promedio de venta", precioPromedio(t.ventas.promedio, t.vendidos)],
    ["Paquetes vendidos identificados", t.ventas.paquetes],
    ["Operaciones mixtas de venta", t.mixtas],
    [
      "Descuentos conocidos por ofertas",
      monedaConocida(
        t.modalidades.find((m) => m.modalidad === "oferta")?.descuento ??
          (t.ventas.incompleta ? null : 0),
      ),
    ],
    [
      "Descuentos conocidos en vivo",
      monedaConocida(
        t.modalidades.find((m) => m.modalidad === "vivo")?.descuento ??
          (t.ventas.incompleta ? null : 0),
      ),
    ],
    ["Descuentos totales conocidos", monedaConocida(t.ventas.descuento)],
    ["Incrementos de precio conocidos", monedaConocida(t.ventas.incremento)],
    [
      c.rifas.length === 1 && c.rifas[0].cerrada
        ? "Valor teórico de números sin vender"
        : c.rifas.every((r) => !r.cerrada && r.fuente?.admite_ventas)
          ? "Potencial de números disponibles a precio normal"
          : "Valor teórico de los números libres",
      monedaConocida(t.valorLibre),
    ],
    [
      "Diferencia frente a la referencia y el importe vendido",
      monedaConocida(t.diferencia),
    ],
  ];
}

export function tablaComercialRifas(c: Comercial): Tabla {
  return {
    columnas: [
      "Rifa",
      "Estado actual",
      "Números totales",
      "Vendidos",
      "Reservados",
      "Libres",
      "Precio normal actual",
      "Precio de referencia",
      "Fuente de referencia",
      "Recaudación teórica",
      "Vendido",
      "Reservas vigentes",
      "Neto cobrado",
      "Descuentos conocidos",
      "Paquetes identificados",
      "Precio promedio",
      "Valor teórico libre",
      "Diferencia frente a referencia",
      "Inversión",
      "Ganancia actual",
      "Margen actual",
    ],
    filas: c.rifas.map((r) => [
      r.nombre,
      estadosRifa[r.estado],
      r.cantidad_numeros,
      r.vendidos,
      r.reservados,
      r.disponibles,
      monedaConocida(
        r.fuente ? Math.round(r.fuente.precio_normal * 100) : null,
      ),
      monedaConocida(r.precioReferencia),
      r.estimada
        ? "Estimación con el precio disponible"
        : r.cerrada
          ? "Auditoría de cierre"
          : "Configuración actual",
      monedaConocida(r.teorica),
      monedaConocida(r.ventas.importe),
      monedaConocida(r.reservas.importe),
      moneda(r.balance.neto),
      monedaConocida(r.ventas.descuento),
      r.ventas.paquetes,
      precioPromedio(r.ventas.promedio, r.vendidos),
      monedaConocida(r.valorLibre),
      monedaConocida(r.diferencia),
      moneda(r.balance.inversion),
      moneda(r.balance.ganancia),
      porcentaje(r.balance.margen),
    ]),
  };
}

export function tablaModalidades(r: Rendimiento): Tabla {
  return {
    columnas: [
      "Modalidad",
      "Operaciones",
      "Números",
      "Paquetes",
      "Referencia histórica",
      "Importe acordado",
      "Descuento conocido",
      "Incremento conocido",
      "Cobrado neto atribuible",
      "Saldo atribuible",
    ],
    filas: [
      ...r.modalidades.map((m) => [
        modalidadesComerciales[m.modalidad],
        m.operaciones,
        m.cantidad,
        m.modalidad === "oferta" ? m.paquetes : null,
        monedaConocida(m.referencia),
        monedaConocida(m.importe),
        monedaConocida(m.descuento),
        monedaConocida(m.incremento),
        monedaConocida(m.cobrado),
        monedaConocida(m.saldo),
      ]),
      ...(r.operacionesVendidas
        ? [
            [
              "Total de ventas",
              r.operacionesVendidas,
              r.ventas.cantidad,
              r.ventas.paquetes,
              monedaConocida(r.ventas.referencia),
              monedaConocida(r.ventas.importe),
              monedaConocida(r.ventas.descuento),
              monedaConocida(r.ventas.incremento),
              moneda(r.cobrosVentas),
              monedaConocida(r.saldoVentas),
            ],
          ]
        : []),
    ],
  };
}

export function tablaOfertas(
  r: Rendimiento,
  nombre: (id: string) => string,
): Tabla {
  return {
    columnas: [
      "Rifa",
      "Oferta histórica",
      "Números por paquete",
      "Precio del paquete",
      "Paquetes",
      "Números vendidos",
      "Referencia normal",
      "Importe acordado",
      "Descuento conocido",
      "Precio promedio",
    ],
    filas: r.ofertas.map((o) => [
      nombre(o.idRifa),
      descripcionOferta(o.oferta, soles),
      o.oferta.cantidad,
      moneda(o.oferta.precio * 100),
      o.paquetes,
      o.cantidad,
      monedaConocida(o.referencia),
      monedaConocida(o.importe),
      monedaConocida(o.descuento),
      precioPromedio(o.promedio, o.cantidad),
    ]),
  };
}

export const avisosComerciales = (c: Comercial) => [
  ...(c.incompleta
    ? [
        "El desglose histórico es incompleto. Los totales conocidos incluyen solo conceptos verificables.",
      ]
    : []),
  ...(c.rifas.some((r) => r.estimada)
    ? [
        "Algunas referencias de cierre son estimaciones con el precio disponible.",
      ]
    : []),
  "Cada modalidad cuenta las operaciones en las que participa. Una compra mixta puede aparecer en varias filas. Sus abonos se conservan a nivel de operación.",
];

export function seccionesPeriodo(c: Comercial): SeccionComercial[] {
  return [
    {
      titulo: "Altas vigentes al corte registradas en el período",
      tabla: {
        columnas: ["Indicador", "Resultado"],
        filas: [
          ["Números vendidos", c.periodo.ventas.cantidad],
          [
            "Importe comercial vendido",
            monedaConocida(c.periodo.ventas.importe),
          ],
          [
            "Importe de reservas del período",
            monedaConocida(c.periodo.reservas.importe),
          ],
          [
            "Ingresos netos por fecha de movimiento (todas las operaciones)",
            moneda(c.periodo.neto),
          ],
          [
            "Precio promedio",
            precioPromedio(
              c.periodo.ventas.promedio,
              c.periodo.ventas.cantidad,
            ),
          ],
          ["Descuentos conocidos", monedaConocida(c.periodo.ventas.descuento)],
        ],
      },
    },
    { titulo: "Modalidades del período", tabla: tablaModalidades(c.periodo) },
    {
      titulo: "Ofertas del período",
      tabla: tablaOfertas(c.periodo, c.nombreRifa),
    },
  ];
}

export function seccionesComerciales(
  c: Comercial,
  conFechas: boolean,
): SeccionComercial[] {
  const secciones = [
    {
      titulo: "Rendimiento comercial acumulado actual",
      tabla: {
        columnas: ["Indicador", "Resultado"],
        filas: [
          ...indicadoresComerciales(c),
          ...avisosComerciales(c).map((a) => ["Advertencia", a]),
        ],
      },
    },
    { titulo: "Resultado comercial por rifa", tabla: tablaComercialRifas(c) },
    {
      titulo: "Desglose de modalidades de ventas vigentes",
      tabla: tablaModalidades(c.actual),
    },
    {
      titulo: "Detalle de ofertas de ventas vigentes",
      tabla: tablaOfertas(c.actual, c.nombreRifa),
    },
  ];
  if (conFechas) secciones.push(...seccionesPeriodo(c));
  const proyeccion = tablaEscenarios(c.rifas);
  if (proyeccion.filas.length)
    secciones.push({
      titulo: "Proyección comercial simulada con inventario y balance actuales",
      tabla: proyeccion,
    });
  return secciones;
}

export function tablaEscenarios(rifas: RifaComercial[]): Tabla {
  return {
    columnas: [
      "Rifa",
      "Escenario",
      "Números simulados",
      "Ventas futuras simuladas",
      "Ingresos potenciales",
      "Ganancia potencial",
      "Margen potencial",
      "Equilibrio en números",
      "Equilibrio en paquetes",
      "Estado del equilibrio",
      "Costos",
    ],
    filas: rifas.flatMap((r) =>
      escenarios(r).map((e) => [
        r.nombre,
        e.nombre,
        e.numeros,
        moneda(e.futuras),
        moneda(e.ingresos),
        moneda(e.ganancia),
        porcentaje(e.margen),
        e.numerosEquilibrio,
        e.cantidad > 1 ? e.unidades : null,
        e.faltante === 0
          ? "Inversión recuperada"
          : e.alcanza
            ? "Alcanzable"
            : "Inventario insuficiente",
        r.balance.sinCosto ? "Provisional · premios sin costo" : "Registrados",
      ]),
    ),
  };
}

const columnasOperacion = [
  "Modalidad comercial",
  "Precio normal histórico unitario",
  "Importe normal de referencia",
  "Ofertas aplicadas",
  "Cantidad de paquetes",
  "Precio histórico del paquete",
  "Precio unitario en vivo",
  "Descuento aplicado",
  "Incremento de precio",
  "Importe final acordado",
  "Precio promedio por número",
  "Información histórica",
  "Números de la cotización",
  "Cantidad cotizada",
];

export function detalleOperacion(d?: DetalleComercial): FilaIndicador[] {
  if (!d) return [];
  const ofertas = d.tramos.flatMap((t) => (t.paquete ? [t.paquete] : []));
  const valores: Celda[] = [
    modalidadesComerciales[d.modalidad],
    monedaConocida(d.base),
    monedaConocida(d.referencia),
    ofertas
      .map((o) => `${o.veces} × (${descripcionOferta(o, soles)})`)
      .join(" · ") || null,
    d.modalidad === "desconocida"
      ? "No disponible"
      : ofertas.reduce((t, o) => t + o.veces, 0),
    ofertas.length === 1
      ? moneda(ofertas[0].precio * 100)
      : ofertas.length
        ? "Ver ofertas aplicadas"
        : null,
    moneda(d.vivo),
    monedaConocida(d.descuento),
    monedaConocida(d.incremento),
    monedaConocida(d.importe),
    precioPromedio(d.promedio, d.numeros.length),
    d.incompleta ? "Incompleta" : "Verificable",
    listarNumeros(d.numeros),
    d.numeros.length,
  ];
  return columnasOperacion.map((titulo, i) => [titulo, valores[i]]);
}

export function tablaOperacionesComerciales(
  r: ReporteFinanciero,
  c: Comercial,
  registros = r.operaciones,
  completa = false,
): Tabla {
  const base = operaciones(r, registros);
  const detalles = registros.map((o) =>
    detalleOperacion(c.operaciones.get(o.id)),
  );
  const indices = completa ? columnasOperacion.map((_, i) => i) : [0, 9];
  return {
    columnas: [...base.columnas, ...indices.map((i) => columnasOperacion[i])],
    filas: base.filas.map((fila, i) => [
      ...fila,
      ...indices.map((j) => detalles[i][j]?.[1]),
    ]),
  };
}

export function tablaVentasVisible(
  r: ReporteFinanciero,
  c: Comercial,
  registros: OperacionReporte[],
  mostrarRifa: boolean,
): Tabla {
  return {
    columnas: [
      "Participante",
      "Teléfono",
      ...(mostrarRifa ? ["Rifa"] : []),
      "Fecha y hora",
      "Operación",
      "Números",
      "Importe acordado",
      "Pagado neto",
      "Saldo",
      "Estado de pago",
      "Boleto",
    ],
    filas: registros.map((o) => {
      const detalle = c.operaciones.get(o.id);
      const evento = fechaEventoOperacion(o);
      return [
        r.nombrePersona(o.idPersona),
        r.telefono(o.idPersona),
        ...(mostrarRifa ? [r.nombreRifa(o.idRifa)] : []),
        evento ? fechaHistorial(evento) : "Sin registro",
        o.estado,
        listarNumeros(o.numeros.slice(0, 6)) +
          (o.numeros.length > 6 ? ` +${o.numeros.length - 6}` : ""),
        monedaConocida(detalle?.importe ?? o.original),
        moneda(o.pagado),
        moneda(o.saldo),
        pagoEstado(o.pagado, o.saldo),
        boletoHistorial(o),
      ];
    }),
  };
}

export function tablaNumerosComerciales(
  r: ReporteFinanciero,
  c: Comercial,
  registros: OperacionReporte[] = r.operaciones,
  modalidad = "",
  soloDocumentados = false,
): Tabla {
  return {
    columnas: [
      "Rifa",
      "Número",
      "Participante",
      "ID de operación",
      "Fecha y hora",
      "Modalidad comercial",
      "Oferta aplicada",
      "Precio normal histórico",
      "Valor individual",
      "Estado",
      "Origen del valor",
    ],
    filas: registros.flatMap((o) => {
      const d = c.operaciones.get(o.id);
      if (!d) return [];
      const filas: Celda[][] = detallePorNumero(d)
        .filter(
          (n) =>
            !modalidad || modalidad === "mixta" || modalidad === n.modalidad,
        )
        .map((n) => [
          r.nombreRifa(o.idRifa),
          numero(n.numero),
          r.nombrePersona(o.idPersona),
          o.id,
          soloDocumentados
            ? (fechaHora(fechaEventoOperacion(o)) ?? "Sin registro")
            : fechaHora(o.fecha),
          modalidadesComerciales[n.modalidad],
          n.tramo.paquete ? descripcionOferta(n.tramo.paquete, soles) : null,
          monedaConocida(d.base),
          monedaConocida(
            soloDocumentados &&
              !n.valorRegistrado &&
              (n.modalidadAsignada ||
                n.tramo.paquete ||
                n.modalidad === "desconocida")
              ? null
              : n.importe,
          ),
          o.estado,
          n.importe === null
            ? "No disponible"
            : soloDocumentados &&
                !n.valorRegistrado &&
                (n.modalidadAsignada ||
                  n.tramo.paquete ||
                  n.modalidad === "desconocida")
              ? "Sin importe individual registrado"
              : n.valorRegistrado
                ? n.modalidadAsignada
                  ? "Asignación registrada · modalidad analítica"
                  : n.tramo.paquete
                    ? "Asignación registrada del paquete"
                    : "Valor registrado"
                : n.modalidadAsignada
                  ? "Distribución y modalidad analíticas"
                  : n.tramo.paquete || n.modalidad === "desconocida"
                    ? "Distribución analítica"
                    : "Tarifa unitaria pactada",
        ]);
      if (d.numeros.length < o.numeros.length) {
        const vigentes = new Set(d.numeros);
        const anterior = c.original(o);
        for (const n of detallePorNumero(anterior)) {
          if (
            vigentes.has(n.numero) ||
            (modalidad && modalidad !== "mixta" && modalidad !== n.modalidad)
          )
            continue;
          filas.push([
            r.nombreRifa(o.idRifa),
            numero(n.numero),
            r.nombrePersona(o.idPersona),
            o.id,
            soloDocumentados
              ? (fechaHora(fechaEventoOperacion(o)) ?? "Sin registro")
              : fechaHora(o.fecha),
            modalidadesComerciales[n.modalidad],
            n.tramo.paquete ? descripcionOferta(n.tramo.paquete, soles) : null,
            monedaConocida(anterior.base),
            null,
            "Retirado por ajuste",
            "Fuera de la cotización vigente",
          ]);
        }
      }
      return filas;
    }),
  };
}

export function tablaParticipantesComerciales(
  r: ReporteFinanciero,
  c: Comercial,
  registros = r.participaciones,
): Tabla {
  const tabla = participantes(r, registros);
  return {
    columnas: [
      ...tabla.columnas,
      "Números a precio normal",
      "Números de ofertas",
      "Números a precio en vivo",
      "Números con modalidad desconocida",
      "Paquetes identificados",
      "Referencia normal histórica",
      "Descuento recibido conocido",
      "Importe final acordado",
      "Precio promedio por número",
    ],
    filas: tabla.filas.map((fila, i) => {
      const p = registros[i];
      const d = consolidarParticipante(
        c.participantes.get(p.idRifa + "/" + p.id) ?? [],
      );
      return [
        ...fila,
        d.cantidades.normal ?? 0,
        d.cantidades.oferta ?? 0,
        d.cantidades.vivo ?? 0,
        d.cantidades.desconocida ?? 0,
        d.paquetes,
        monedaConocida(d.referencia),
        monedaConocida(d.descuento),
        monedaConocida(d.importe),
        precioPromedio(d.promedio, d.cantidad),
      ];
    }),
  };
}
