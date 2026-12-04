import { strToU8, zipSync } from "fflate";
import { localPeru } from "./datos";
import {
  bajas,
  ganadores,
  hojaResumen,
  operaciones,
  pagos,
  participantes,
  estadoDevolucion,
  moneda,
  vistaSinIdentificadores,
  type Celda,
  type HojaReporte,
  type Tabla,
} from "./tablas-reportes";
import type { ReporteFinanciero } from "./finanzas";
import type { Comercial } from "./comercial";
import {
  seccionesComerciales,
  tablaNumerosComerciales,
  tablaOperacionesComerciales,
  tablaParticipantesComerciales,
  type SeccionComercial,
} from "./tablas-comerciales";

const hojaXml = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relaciones =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const documento = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escapeXml = (valor: unknown) =>
  String(valor)
    .replace(/_x(?=[\da-f]{4}_)/gi, "_x005F_x")
    // eslint-disable-next-line no-control-regex -- XML 1.0 prohíbe estos caracteres.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
function columna(i: number): string {
  return (
    (i >= 26 ? columna(Math.floor(i / 26) - 1) : "") +
    String.fromCharCode(65 + (i % 26))
  );
}
const formato = { moneda: 2, porcentaje: 3, fecha: 4, fechaHora: 5 };
function escribirCelda(celda: Celda, ref: string, estilo: number) {
  if (celda == null) return "";
  if (typeof celda === "string") {
    // El contenido de usuario se escribe siempre como texto, incluso al empezar por =, +, - o @.
    return `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(celda.slice(0, 32767))}</t></is></c>`;
  }
  if (typeof celda === "number")
    return Number.isFinite(celda)
      ? `<c r="${ref}" s="${estilo}"><v>${celda}</v></c>`
      : "";
  const valor =
    celda.tipo === "fecha"
      ? Date.parse(String(celda.valor) + "T00:00:00Z") / 86400000 + 25569
      : celda.tipo === "fechaHora"
        ? (Date.parse(String(celda.valor)) - 5 * 3600000) / 86400000 + 25569
        : celda.valor;
  return Number.isFinite(Number(valor))
    ? `<c r="${ref}" s="${formato[celda.tipo]}"><v>${valor}</v></c>`
    : "";
}

function escribirHoja(
  nombre: HojaReporte,
  tabla: Tabla,
  filtros: string,
  generado: string,
  totalRifas: number,
  secciones: SeccionComercial[] = [],
) {
  const encabezado = 5;
  const resumen = nombre === "Resumen financiero";
  const filas: Celda[][] = [
    [nombre],
    [filtros],
    ["Generado en Perú", { tipo: "fechaHora", valor: generado }],
    [],
    tabla.columnas,
    ...(tabla.filas.length
      ? tabla.filas
      : [["No existen resultados para los filtros aplicados."]]),
  ];
  if (resumen && !totalRifas)
    filas.push(["No existen rifas para los filtros aplicados."]);
  const finTabla =
    encabezado + (resumen ? totalRifas + 1 : Math.max(1, tabla.filas.length));
  const titulos = new Set([0, encabezado - 1]);
  for (const seccion of secciones) {
    filas.push([]);
    titulos.add(filas.length);
    filas.push([seccion.titulo]);
    titulos.add(filas.length);
    filas.push(seccion.tabla.columnas);
    for (const fila of seccion.tabla.filas) filas.push(fila);
    if (!seccion.tabla.filas.length) filas.push(["Sin resultados."]);
  }
  if (filas.length > 1048576)
    throw Error(
      `La hoja ${nombre} supera el límite de filas de Excel. Reduce el alcance de los filtros.`,
    );
  const columnas = Math.max(
    tabla.columnas.length,
    ...secciones.map((s) => s.tabla.columnas.length),
  );
  const anchos = Array.from({ length: columnas }, (_, i) => {
    const titulo = tabla.columnas[i] ?? "";
    const titulos = secciones.map((s) => s.tabla.columnas[i]?.length ?? 0);
    const adicional = Math.max(0, ...titulos);
    const min = i === 0 ? 24 : 14;
    const muestras = tabla.filas
      .slice(0, 50)
      .map((f) => (typeof f[i] === "string" ? String(f[i]).length + 2 : 0));
    const ancho = Math.min(
      52,
      Math.max(min, titulo.length + 3, adicional + 3, ...muestras),
    );
    return `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`;
  }).join("");
  return (
    documento +
    `<worksheet xmlns="${hojaXml}">
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="${encabezado}" topLeftCell="A${encabezado + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols>${anchos}</cols><sheetData>${filas
      .map((fila, i) => {
        const estilo = titulos.has(i) ? 1 : 0;
        return `<row r="${i + 1}">${fila.map((c, j) => escribirCelda(c, columna(j) + (i + 1), estilo)).join("")}</row>`;
      })
      .join(
        "",
      )}</sheetData><autoFilter ref="A${encabezado}:${columna(tabla.columnas.length - 1)}${finTabla}"/>
  </worksheet>`
  );
}

const estilos =
  documento +
  `<styleSheet xmlns="${hojaXml}">
  <numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;S/ &quot;#,##0.00;[Red]-&quot;S/ &quot;#,##0.00"/>
    <numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy hh:mm:ss"/></numFmts>
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF226343"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    ${[164, 10, 165, 166].map((id) => `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join("")}
  </cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const generarTabla: Record<HojaReporte, (r: ReporteFinanciero) => Tabla> = {
  "Resumen financiero": hojaResumen,
  Participantes: participantes,
  "Ventas y reservas": operaciones,
  "Historial de pagos": pagos,
  Ganadores: ganadores,
  "Cancelaciones y anulaciones": bajas,
};
export type OpcionesExcel = {
  tecnicas?: boolean;
  responsable?: (id: string) => string;
  modalidad?: string;
  secciones?: Partial<Record<HojaReporte, SeccionComercial[]>>;
};

export function crearExcel(
  reporte: ReporteFinanciero,
  hojas: readonly HojaReporte[],
  filtros: string,
  generado: string,
  comercial?: Comercial,
  conFechas = false,
  opciones: OpcionesExcel = {},
) {
  if (!hojas.length) throw Error("Selecciona al menos una hoja.");
  const ids = hojas.map((_, i) => i + 1);
  const archivos: Record<string, Uint8Array> = {};
  const guardar = (ruta: string, contenido: string) => {
    archivos[ruta] = strToU8(contenido);
  };
  guardar(
    "[Content_Types].xml",
    documento +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    ${ids.map((id) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
  );
  guardar(
    "_rels/.rels",
    documento +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="${relaciones}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  guardar(
    "xl/workbook.xml",
    documento +
      `<workbook xmlns="${hojaXml}" xmlns:r="${relaciones}">
    <bookViews><workbookView/></bookViews><sheets>${hojas.map((h, i) => `<sheet name="${escapeXml(h)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
  );
  guardar(
    "xl/_rels/workbook.xml.rels",
    documento +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    ${ids.map((id) => `<Relationship Id="rId${id}" Type="${relaciones}/worksheet" Target="worksheets/sheet${id}.xml"/>`).join("")}
    <Relationship Id="rIdEstilos" Type="${relaciones}/styles" Target="styles.xml"/></Relationships>`,
  );
  guardar("xl/styles.xml", estilos);
  hojas.forEach((h, i) => {
    let tabla = generarTabla[h](reporte);
    let secciones: SeccionComercial[] = [];
    if (comercial && h === "Resumen financiero")
      secciones = seccionesComerciales(comercial, conFechas);
    if (comercial && h === "Participantes")
      tabla = tablaParticipantesComerciales(reporte, comercial);
    if (comercial && h === "Ventas y reservas") {
      tabla = tablaOperacionesComerciales(
        reporte,
        comercial,
        reporte.operaciones,
        true,
      );
      secciones = [
        {
          titulo: "Detalle individual por número",
          tabla: tablaNumerosComerciales(
            reporte,
            comercial,
            reporte.operaciones,
            opciones.modalidad,
          ),
        },
      ];
    }
    if (h === "Ganadores") {
      const sorteados = new Set(
        reporte.resultadosAlCorte
          .filter((r) => r.ganador)
          .map((r) => r.id_premio_rifa),
      );
      secciones.push({
        titulo: "Premios al corte",
        tabla: {
          columnas: ["Premio", "Rifa", "Orden", "Estado", "ID de premio"],
          filas: reporte.premios.map((p) => [
            p.nombre,
            reporte.nombreRifa(p.id_rifa),
            p.orden_sorteo,
            p.estado === "sorteado" || sorteados.has(p.id_premio_rifa)
              ? "Sorteado"
              : "Pendiente",
            p.id_premio_rifa,
          ]),
        },
      });
    }
    if (h === "Historial de pagos") {
      secciones.push({
        titulo: "Devoluciones pendientes al corte",
        tabla: {
          columnas: [
            "Participante",
            "Rifa",
            "Acordado",
            "Devuelto",
            "Pendiente",
            "Estado",
            "ID de operación",
          ],
          filas: [...reporte.cuentas.values()]
            .filter((c) => c.pendiente > 0)
            .map((c) => {
              const op = reporte.operacionesPorId.get(c.id)!;
              return [
                reporte.nombrePersona(op.idPersona),
                reporte.nombreRifa(op.idRifa),
                moneda(c.comprometido),
                moneda(c.devuelto),
                moneda(c.pendiente),
                estadoDevolucion(c),
                c.id,
              ];
            }),
        },
      });
    }
    secciones.push(...(opciones.secciones?.[h] ?? []));
    if (!opciones.tecnicas) {
      tabla = vistaSinIdentificadores(tabla, opciones.responsable);
      secciones = secciones.map((s) => ({
        ...s,
        tabla: vistaSinIdentificadores(s.tabla, opciones.responsable),
      }));
    }
    guardar(
      `xl/worksheets/sheet${i + 1}.xml`,
      escribirHoja(
        h,
        tabla,
        filtros,
        generado,
        reporte.resumen.length,
        secciones,
      ),
    );
  });
  return zipSync(archivos);
}

export function descargarExcel(
  reporte: ReporteFinanciero,
  hojas: readonly HojaReporte[],
  filtros: string,
  rifa: string,
  comercial?: Comercial,
  conFechas = false,
  opciones: OpcionesExcel = {},
) {
  const generado = new Date().toISOString();
  const archivo = crearExcel(
    reporte,
    hojas,
    filtros,
    generado,
    comercial,
    conFechas,
    opciones,
  );
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(archivo)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const enlace = document.createElement("a");
  const nombre = rifa
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .slice(0, 70);
  enlace.href = url;
  enlace.download = `RifaPes_Reporte_${nombre || "General"}_${localPeru(generado).slice(0, 10)}.xlsx`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
