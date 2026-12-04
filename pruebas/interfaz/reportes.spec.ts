import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

const idRifa = "42000000-0000-0000-0000-000000000005";
const idOtra = "42000000-0000-0000-0000-000000000006";
const usuario = "42000000-0000-0000-0000-000000000007";
const idPersona = "persona-1";
const idVenta = "venta-1";
const idPremio = "premio-1";
const idGasto = "gasto-1";
const fecha = "2026-11-01T05:00:00Z";
const rifa = {
  id_rifa: idRifa,
  nombre: "Gran Rifa Navideña",
  estado: "activa",
  precio_numero: 10,
  fecha_sorteo: "2026-12-14T18:00:00Z",
  fecha_creacion: fecha,
  cantidad_numeros: 30,
  mantener_reservas_despues_sorteo: false,
};
const otra = {
  ...rifa,
  id_rifa: idOtra,
  nombre: "Rifa finalizada",
  estado: "terminada",
};
const persona = {
  id_persona: idPersona,
  nombres: "=1+1",
  apellidos: "Lima",
  telefono: "009876543",
};
const venta = {
  id_venta: idVenta,
  id_rifa: idRifa,
  id_persona: idPersona,
  id_reserva_origen: null,
  estado: "cancelada",
  total: 50,
  fecha_venta: "2026-11-29T16:00:00Z",
  fecha_cancelacion: "2026-12-03T16:00:00Z",
  motivo_anulacion: "Cambio de planes",
  responsable_anulacion: usuario,
  estado_antes_anulacion: "pagada",
  durante_sorteo: false,
};
const premio = {
  id_premio_rifa: idPremio,
  id_rifa: idRifa,
  nombre: "Canasta",
  orden_sorteo: 1,
  estado: "pendiente",
};
const gasto = {
  id_gasto: idGasto,
  id_rifa: idRifa,
  categoria: "Transporte",
  concepto: "Boletos",
  importe: 12,
  fecha: "2026-11-29",
  observaciones: null,
  estado: "activo",
};
const pago = {
  id_pago: "pago-1",
  id_venta: idVenta,
  importe: 20,
  fecha_pago: "2026-12-01T04:59:59Z",
  medio_pago: "yape",
  referencia: "0001",
  id_perfil_registro: usuario,
};
const base = {
  generado: "2026-12-05T18:00:00Z",
  administradora: "Admin",
  rifas: [rifa, otra],
  ventas: [venta],
  reservas: [],
  personas: [persona],
  lineas_venta: [7, 8, 9].map((n) => ({
    id_venta: idVenta,
    numero: n,
    estado: "cancelado",
  })),
  lineas_reserva: [],
  boletos: [],
  ajustes: [],
  pagos: [
    pago,
    {
      ...pago,
      id_pago: "pago-2",
      importe: 30,
      fecha_pago: "2026-12-01T05:00:00Z",
    },
  ],
  devoluciones: [],
  compromisos: [
    {
      id_revision: 1,
      id_venta: idVenta,
      modalidad: "parcial",
      importe: 30,
      motivo: "Acuerdo",
      fecha_registro: "2026-12-03T16:00:00Z",
      id_perfil: usuario,
    },
  ],
  desembolsos: [
    {
      id_movimiento: "desembolso-1",
      id_venta: idVenta,
      id_compromiso: 1,
      importe: 10,
      fecha_efectiva: "2026-12-04T05:00:00Z",
      metodo: "transferencia",
      referencia: null,
      observaciones: null,
      id_perfil: usuario,
    },
  ],
  premios: [premio],
  costos: [],
  gastos: [gasto],
  historial_gastos: [
    {
      id_revision: 1,
      id_gasto: idGasto,
      accion: "registro",
      anterior: null,
      nuevo: gasto,
      motivo: null,
      fecha_registro: "2026-11-29T18:00:00Z",
      id_perfil: usuario,
    },
  ],
  extracciones: [],
  auditoria: [rifa, otra].map((r) => ({
    id_registro: r.id_rifa,
    entidad: "rifa",
    accion: "INSERT",
    fecha_creacion: fecha,
    id_perfil: usuario,
    nuevo: { estado: r.estado, cantidad_numeros: r.cantidad_numeros },
  })),
  comercial: {
    rifas: [rifa, otra].map((r) => ({
      id_rifa: r.id_rifa,
      precio_normal: 10,
      precio_cierre: r.estado === "terminada" ? 10 : null,
      precio_en_vivo: r.estado === "activa" ? 5 : null,
      admite_ventas: r.estado === "activa",
      disponibles: 30,
      ofertas: r.estado === "activa" ? [{ cantidad: 3, precio: 25 }] : [],
    })),
    operaciones: {},
  },
};

test("Reportes conserva filtros, distingue cortes de Perú y descarga hojas XLSX filtradas", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  const user = { id: usuario, aud: "authenticated", role: "authenticated" };
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((p) => Buffer.from(JSON.stringify(p)).toString("base64url"))
      .join(".") + ".AA";
  let solicitudes = 0;
  let conGanadores = false;
  let conVolumen = false;
  let fallarConsulta = false;
  const cambios: { nombre: string; args: Record<string, unknown> }[] = [];
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const nombre = new URL(route.request().url()).pathname.split("/").at(-1);
    let json: unknown = [];
    if (nombre === "token")
      json = {
        access_token: token,
        refresh_token: "prueba",
        expires_in: 3600,
        user,
      };
    if (nombre === "user") json = user;
    if (nombre === "perfil") json = [{ id_perfil: usuario }];
    if (nombre === "persona") json = [persona];
    if (nombre === "rifa") json = [rifa, otra];
    if (nombre === "vw_premios_rifa")
      json = [{ ...premio, prioridad: 1, numero_extraccion_ganadora: 3 }];
    if (
      nombre &&
      [
        "registrar_devolucion_operacion",
        "gestionar_gasto_rifa",
        "guardar_premio_con_costo",
      ].includes(nombre)
    ) {
      cambios.push({ nombre, args: route.request().postDataJSON() });
      json = null;
    }
    if (nombre === "fuentes_reportes") {
      solicitudes++;
      if (fallarConsulta) {
        fallarConsulta = false;
        await route.fulfill({
          status: 500,
          json: { message: "Fallo de consulta simulado" },
        });
        return;
      }
      const { p_rifa, p_estado } = route.request().postDataJSON();
      const rifas = base.rifas
        .filter(
          (r) =>
            (!p_rifa || p_rifa === r.id_rifa) &&
            (!p_estado || p_estado === r.estado),
        )
        .map((r) =>
          conVolumen && r.id_rifa === idRifa
            ? { ...r, cantidad_numeros: 100 }
            : r,
        );
      json = {
        ...base,
        ...(conVolumen && {
          ventas: [
            {
              ...venta,
              estado: "pendiente",
              total: 550,
              fecha_cancelacion: null,
            },
          ],
          lineas_venta: Array.from({ length: 55 }, (_, i) => ({
            id_venta: idVenta,
            numero: i + 1,
            estado: "activo",
          })),
          pagos: Array.from({ length: 60 }, (_, i) => ({
            ...pago,
            id_pago: `volumen-${i}`,
            importe: 1,
            referencia: `volumen-${String(i).padStart(3, "0")}`,
            fecha_pago: new Date(
              Date.parse("2026-12-01T04:00:00Z") + i * 60_000,
            ).toISOString(),
          })),
        }),
        ...(conGanadores && {
          premios: [{ ...premio, estado: "sorteado" }],
          extracciones: [
            { numero: 7, orden_extraccion: 1, es_ganadora: false },
            { numero: 8, orden_extraccion: 2, es_ganadora: false },
            { numero: 9, orden_extraccion: 3, es_ganadora: true },
          ].map((e) => ({
            ...e,
            id_extraccion: `extraccion-${e.orden_extraccion}`,
            id_rifa: idRifa,
            id_premio_rifa: idPremio,
            id_persona: idPersona,
            fecha_extraccion: "2026-12-02T18:00:00Z",
            fecha_resultado: e.es_ganadora ? "2026-12-02T18:00:00Z" : null,
          })),
        }),
        rifas,
        comercial: {
          ...base.comercial,
          rifas: base.comercial.rifas.filter((r) =>
            rifas.some((f) => f.id_rifa === r.id_rifa),
          ),
        },
      };
    }
    await route.fulfill({ json });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.getByRole("button", { name: "Reportes", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reportes" })).toBeVisible();
  const reporte = page.locator(".reportes");
  const monto = (etiqueta: string) =>
    reporte
      .locator(".reporte-indicador")
      .filter({ hasText: etiqueta })
      .locator("strong");
  await expect(monto("Ingresos netos cobrados")).toHaveText(/40\.00/);
  await expect(monto("Ganancia proyectada")).toHaveText(/8\.00/);
  await expect(
    reporte.getByText("1 premio(s) sin costo registrado.", { exact: false }),
  ).toBeVisible();
  const pestañas = reporte.getByRole("navigation", {
    name: "Secciones de reportes",
  });
  await page.clock.setFixedTime(new Date("2026-12-01T04:30:00Z"));
  const periodo = reporte.getByLabel("Período", { exact: true });
  await periodo.selectOption("Hoy");
  await expect(reporte.getByLabel("Desde", { exact: true })).toHaveValue(
    "2026-11-30",
  );
  await expect(reporte.getByLabel("Hasta", { exact: true })).toHaveValue(
    "2026-11-30",
  );
  await periodo.selectOption("Mes anterior");
  await expect(reporte.getByLabel("Desde", { exact: true })).toHaveValue(
    "2026-10-01",
  );
  await expect(reporte.getByLabel("Hasta", { exact: true })).toHaveValue(
    "2026-10-31",
  );
  await periodo.selectOption("Todo el historial");
  await reporte.getByLabel("Hasta", { exact: true }).fill("2026-11-30");
  await expect(monto("Total comprometido")).toHaveText(/50\.00/);
  await expect(monto("Ingresos netos cobrados")).toHaveText(/20\.00/);
  await expect(monto("Saldo pendiente de cobranza")).toHaveText(/30\.00/);
  await pestañas.getByRole("button", { name: "Pagos y abonos" }).click();
  const pagos = reporte.getByRole("table", { name: "Movimientos de dinero" });
  await expect(pagos.getByRole("row")).toHaveCount(2);
  await expect(pagos.getByText("0001")).toBeVisible();
  await pagos.getByRole("button", { name: "Ver detalle" }).click();
  const detallePago = page.getByRole("dialog", { name: "Abono" });
  await expect(
    detallePago.getByText("Saldo histórico antes del pago"),
  ).toBeVisible();
  await expect(
    detallePago.getByText("Saldo histórico después del pago"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(monto("Ingresos netos")).toHaveText(/20\.00/);
  await expect(
    pagos.getByRole("columnheader", { name: "ID de movimiento" }),
  ).toHaveCount(0);
  await expect(reporte.getByLabel("Registros por página").first()).toHaveValue(
    "10",
  );
  expect(solicitudes).toBe(1);
  await reporte.getByLabel("Registros por página").first().selectOption("20");
  await page.getByRole("button", { name: "Rifas", exact: true }).click();
  await page.getByRole("button", { name: "Reportes", exact: true }).click();
  await expect(
    pestañas.getByRole("button", { name: "Pagos y abonos" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(reporte.getByLabel("Hasta", { exact: true })).toHaveValue(
    "2026-11-30",
  );
  await expect(reporte.getByLabel("Registros por página").first()).toHaveValue(
    "20",
  );
  await reporte.getByLabel("Desde", { exact: true }).fill("2026-12-01");
  await expect(reporte.getByRole("alert")).toContainText("fecha inicial");
  await expect(
    reporte.getByRole("button", { name: "Exportar Excel" }),
  ).toBeDisabled();
  await reporte.getByRole("button", { name: "Limpiar filtros" }).click();
  await reporte.getByLabel("Estado", { exact: true }).selectOption("terminada");
  await pestañas.getByRole("button", { name: "Resumen", exact: true }).click();
  await expect(monto("Ingresos netos cobrados")).toHaveText(/0\.00/);
  await reporte.getByLabel("Rifa", { exact: true }).selectOption(idOtra);
  await pestañas.getByRole("button", { name: "Resumen", exact: true }).click();
  await expect(
    reporte.getByRole("heading", { name: "Resultado comercial de la rifa" }),
  ).toBeVisible();
  await pestañas
    .getByRole("button", { name: "Rentabilidad", exact: true })
    .click();
  await expect(
    reporte.getByRole("heading", { name: "Proyección comercial" }),
  ).toHaveCount(0);
  await reporte.getByLabel("Estado", { exact: true }).selectOption("");
  await reporte.getByLabel("Rifa", { exact: true }).selectOption(idRifa);
  await pestañas.getByRole("button", { name: "Resumen", exact: true }).click();
  await expect(monto("Ingresos netos cobrados")).toHaveText(/40\.00/);

  await pestañas
    .getByRole("button", { name: "Participantes", exact: true })
    .click();
  await reporte.getByLabel("Nombre, teléfono o número").fill("007");
  await expect(monto("Personas únicas")).toHaveText("1");
  await expect(monto("Total comprometido")).toHaveCount(0);
  await expect(
    reporte
      .getByRole("table", { name: "Participantes por rifa" })
      .getByText("009876543"),
  ).toBeVisible();
  await reporte
    .getByRole("table", { name: "Participantes por rifa" })
    .getByRole("button", { name: "Ver detalle" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Abrir perfil del participante" })
    .click();
  await expect(
    page.getByRole("heading", { name: "=1+1 Lima", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Volver a Reportes", exact: true })
    .click();
  await expect(reporte.getByLabel("Nombre, teléfono o número")).toHaveValue(
    "007",
  );
  await reporte.getByRole("button", { name: "Exportar Excel" }).click();
  let ventana = page.getByRole("dialog", { name: "Exportar Excel" });
  await expect(
    ventana.getByText("Gran Rifa Navideña", { exact: false }),
  ).toBeVisible();
  await ventana.getByRole("button", { name: "Deseleccionar todas" }).click();
  await expect(
    ventana.getByRole("button", { name: "Descargar XLSX" }),
  ).toBeDisabled();
  await ventana.getByLabel("Participantes", { exact: true }).check();
  let descarga = page.waitForEvent("download");
  await ventana.getByRole("button", { name: "Descargar XLSX" }).click();
  let archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(
    /^RifaPes_Reporte_Gran_Rifa_Navidena_\d{4}-\d{2}-\d{2}\.xlsx$/,
  );
  let zip = unzipSync(await readFile((await archivo.path())!));
  expect(strFromU8(zip["xl/workbook.xml"])).toContain('name="Participantes"');
  expect(zip["xl/worksheets/sheet2.xml"]).toBeUndefined();
  const participante = strFromU8(zip["xl/worksheets/sheet1.xml"]);
  expect(participante).toContain("009876543");
  expect(participante).toContain("007, 008, 009");
  expect(participante).toContain(">=1+1 Lima<");
  expect(participante).not.toContain("<f>");
  expect(participante).toContain('state="frozen"');
  expect(participante).toContain("autoFilter");
  expect(participante).toContain("Números con modalidad desconocida");
  expect(participante).not.toContain("ID de participante");
  expect(participante).not.toContain(idPersona);

  await reporte
    .getByLabel("Nombre, teléfono o número")
    .fill("sin coincidencia");
  await reporte.getByRole("button", { name: "Exportar Excel" }).click();
  ventana = page.getByRole("dialog", { name: "Exportar Excel" });
  await ventana.getByRole("radio", { name: "Pestaña actual" }).check();
  await expect(
    ventana.getByLabel("Incluir columnas técnicas para auditoría"),
  ).not.toBeChecked();
  descarga = page.waitForEvent("download");
  await ventana.getByRole("button", { name: "Descargar XLSX" }).click();
  const filtrado = unzipSync(await readFile((await (await descarga).path())!));
  const hojaFiltrada = strFromU8(filtrado["xl/worksheets/sheet1.xml"]);
  expect(hojaFiltrada).toContain("Búsqueda sin coincidencia");
  expect(hojaFiltrada).not.toContain("009876543");
  expect(filtrado["xl/worksheets/sheet2.xml"]).toBeUndefined();

  await reporte.getByLabel("Nombre, teléfono o número").fill("007");
  await reporte.getByRole("button", { name: "Exportar Excel" }).click();
  ventana = page.getByRole("dialog", { name: "Exportar Excel" });
  await ventana.getByRole("radio", { name: "Pestaña actual" }).check();
  await ventana.getByLabel("Incluir columnas técnicas para auditoría").check();
  descarga = page.waitForEvent("download");
  await ventana.getByRole("button", { name: "Descargar XLSX" }).click();
  const auditoria = unzipSync(await readFile((await (await descarga).path())!));
  expect(strFromU8(auditoria["xl/worksheets/sheet1.xml"])).toContain(idPersona);

  await reporte.getByRole("button", { name: "Exportar Excel" }).click();
  ventana = page.getByRole("dialog", { name: "Exportar Excel" });
  descarga = page.waitForEvent("download");
  await ventana.getByRole("button", { name: "Descargar XLSX" }).click();
  archivo = await descarga;
  await archivo.saveAs(info.outputPath("reporte-validacion.xlsx"));
  zip = unzipSync(await readFile((await archivo.path())!));
  expect(
    Object.keys(zip).filter((n) => /worksheets\/sheet\d+\.xml$/.test(n)),
  ).toHaveLength(6);
  expect(strFromU8(zip["xl/worksheets/sheet1.xml"])).toContain(
    's="2"><v>40</v>',
  );
  expect(strFromU8(zip["xl/worksheets/sheet1.xml"])).toContain(
    "rentabilidad es provisional",
  );
  const resumenComercial = strFromU8(zip["xl/worksheets/sheet1.xml"]);
  expect(resumenComercial).toContain("Rendimiento comercial acumulado actual");
  expect(resumenComercial).toContain("Proyección comercial simulada");
  const ventasComerciales = strFromU8(zip["xl/worksheets/sheet3.xml"]);
  expect(ventasComerciales).toContain("Detalle individual por número");
  expect(ventasComerciales).toContain("Modalidad histórica no registrada");
  expect(ventasComerciales).toContain(">007<");
  expect(ventasComerciales).toContain("No disponible");
  expect(strFromU8(zip["xl/worksheets/sheet4.xml"])).toContain(
    's="2"><v>-10</v>',
  );
  expect(strFromU8(zip["xl/worksheets/sheet5.xml"])).toContain(
    "No existen resultados",
  );
  expect(strFromU8(zip["xl/worksheets/sheet6.xml"])).toContain(
    "Parcialmente devuelta",
  );

  await pestañas.getByRole("button", { name: "Resumen", exact: true }).click();
  const detalleRifa = reporte
    .getByRole("table", { name: "Resumen acumulado por rifa" })
    .getByRole("button", { name: "Ver detalle" });
  await detalleRifa.click();
  const panelRifa = page.getByRole("dialog", { name: rifa.nombre });
  await expect(panelRifa).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detalleRifa).toBeFocused();
  await reporte
    .getByText("Referencias y cálculos comerciales", { exact: true })
    .click();
  await reporte
    .getByRole("button", { name: /Ayuda.*Recaudación teórica/ })
    .focus();
  await expect(page.getByRole("tooltip")).toContainText(
    "sin ofertas ni descuentos",
  );
  await reporte
    .getByText("Referencias y cálculos comerciales", { exact: true })
    .click();
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
  for (const width of [1280, 768, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath("reportes-movil.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await pestañas
    .getByRole("button", { name: "Ventas y reservas", exact: true })
    .click();
  await reporte.getByLabel("Modalidad comercial").selectOption("desconocida");
  await expect(monto("Ventas vigentes")).toHaveText("0");
  await reporte
    .getByLabel("Buscar operación por participante, teléfono o número")
    .fill("007");
  await expect(
    reporte
      .getByRole("group", { name: "Estado de la operación" })
      .getByRole("button", { name: "Anuladas 1" }),
  ).toBeVisible();
  await reporte.getByRole("button", { name: "Ver cotización" }).click();
  const cotizacion = page.getByRole("dialog", {
    name: "Cotización de la operación",
  });
  await expect(
    cotizacion.getByText("Modalidad histórica no registrada"),
  ).toBeVisible();
  await expect(
    cotizacion.getByRole("button", { name: "Abrir operación original" }),
  ).toBeVisible();
  await cotizacion.getByRole("button", { name: "Cerrar" }).click();
  await reporte
    .getByRole("button", { name: "Detalle por número", exact: true })
    .click();
  await expect(
    reporte
      .getByRole("table", { name: "Detalle individual por número" })
      .getByText("007"),
  ).toBeVisible();
  await pestañas
    .getByRole("button", { name: "Pagos y abonos", exact: true })
    .click();
  await reporte.getByText(/Devoluciones pendientes al corte/).click();
  await reporte.getByRole("button", { name: "Gestionar", exact: true }).click();
  const devolucion = page.getByRole("dialog", {
    name: "Devoluciones de la operación",
  });
  await devolucion
    .getByRole("button", { name: "Registrar devolución realizada" })
    .click();
  await devolucion.getByLabel("Importe devuelto (S/)").fill("5");
  await devolucion.getByLabel("Confirmo que ya efectué la devolución.").check();
  await devolucion
    .getByRole("button", { name: "Guardar devolución realizada" })
    .click();
  await expect(devolucion).toHaveCount(0);
  expect(cambios[0]).toMatchObject({
    nombre: "registrar_devolucion_operacion",
    args: { p_venta: idVenta, p_importe: 5 },
  });

  await pestañas
    .getByRole("button", { name: "Rentabilidad", exact: true })
    .click();
  const escrituras = cambios.length;
  await reporte.getByLabel("Supuesto de ventas").selectOption("Personalizado");
  await reporte.getByLabel("Números por vender").fill("0");
  await reporte.getByLabel("Cobranza esperada (%)").fill("0");
  await reporte.getByLabel("Gastos futuros estimados (S/)").fill("10");
  await expect(
    reporte
      .getByText("Resultado proyectado", { exact: true })
      .locator("..")
      .getByText(/[-−].*2\.00/),
  ).toBeVisible();
  await reporte
    .getByText("Simulador de ventas mixtas", { exact: true })
    .click();
  await reporte
    .getByLabel("Escenario comercial")
    .selectOption({ label: "Oferta 3 por S/ 25.00" });
  await expect(reporte.getByText(/10 × \(3 por S\/\s*25\.00\)/)).toBeVisible();
  await reporte.getByLabel("Escenario comercial").selectOption("mixta");
  await reporte.getByLabel("Números a precio normal").fill("30");
  await reporte.getByLabel("Números a precio en vivo").fill("1");
  await expect(reporte.getByRole("alert")).toContainText("como máximo 30");
  await reporte.getByRole("button", { name: "Restablecer simulación" }).click();
  await expect(reporte.getByRole("alert")).toHaveCount(0);
  expect(cambios).toHaveLength(escrituras);
  await reporte.getByText(/Costos de premios y gastos/).click();
  await reporte.getByRole("button", { name: "Registrar gasto" }).click();
  const registrar = page.getByRole("dialog", { name: "Registrar gasto" });
  await expect(registrar.locator("select[name=rifa]")).toHaveValue(idRifa);
  await registrar.locator("select[name=categoria]").selectOption("Otros");
  await registrar.getByLabel("Concepto").fill("Comisión de prueba");
  await registrar.getByLabel("Importe (S/)").fill("4.45");
  await registrar.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(registrar).toHaveCount(0);
  expect(cambios[1]).toMatchObject({
    nombre: "gestionar_gasto_rifa",
    args: { p_rifa: idRifa, p_importe: 4.45 },
  });

  await reporte.getByRole("button", { name: "Editar premio" }).click();
  const editor = page.getByRole("dialog", { name: "Editar Canasta" });
  await editor.getByLabel("Costo del premio (S/)").fill("0");
  await editor.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(editor).toHaveCount(0);
  expect(cambios[2]).toMatchObject({
    nombre: "guardar_premio_con_costo",
    args: { p_premio: idPremio, p_costo: 0 },
  });
  conGanadores = true;
  await pestañas
    .getByRole("button", { name: "Ganadores", exact: true })
    .click();
  await reporte.getByLabel("Rifa", { exact: true }).selectOption("");
  await expect(monto("Ganadores únicos")).toHaveText("1");
  await expect(
    reporte.locator(".reporte-premio").getByText("009 · =1+1 Lima"),
  ).toBeVisible();
  await reporte.getByLabel("Vista de ganadores").selectOption("tabla");
  await reporte
    .getByRole("table", { name: "Resultados de los sorteos" })
    .getByRole("button", { name: "Ver detalle" })
    .click();
  const ganador = page.getByRole("dialog", { name: "Canasta" });
  await expect(
    ganador
      .getByRole("table", { name: "Extracciones del premio" })
      .getByRole("row"),
  ).toHaveCount(4);
  await page.keyboard.press("Escape");

  conVolumen = true;
  await reporte.getByLabel("Rifa", { exact: true }).selectOption(idRifa);
  await pestañas
    .getByRole("button", { name: "Pagos y abonos", exact: true })
    .click();
  await expect(reporte.getByLabel("Registros por página").first()).toHaveValue(
    "20",
  );
  await reporte.getByLabel("Registros por página").first().selectOption("10");
  await expect(
    reporte.getByText("Mostrando 1–10 de 61 registros."),
  ).toBeVisible();
  await reporte
    .getByRole("button", { name: "Página siguiente" })
    .first()
    .click();
  await expect(
    reporte.getByText("Mostrando 11–20 de 61 registros."),
  ).toBeVisible();
  await pestañas.getByRole("button", { name: "Resumen", exact: true }).click();
  await pestañas
    .getByRole("button", { name: "Pagos y abonos", exact: true })
    .click();
  await expect(
    reporte.getByText("Mostrando 11–20 de 61 registros."),
  ).toBeVisible();
  await reporte.getByLabel("Registros por página").first().selectOption("50");
  await expect(
    reporte.getByText("Mostrando 1–50 de 61 registros."),
  ).toBeVisible();
  await reporte.getByLabel("Buscar movimiento").fill("volumen-000");
  await expect(
    reporte.getByRole("status").getByText("Mostrando 1–1 de 1 registro."),
  ).toBeVisible();
  await reporte.getByLabel("Buscar movimiento").clear();
  await pestañas
    .getByRole("button", { name: "Participantes", exact: true })
    .click();
  await reporte.getByLabel("Nombre, teléfono o número").clear();
  await reporte.getByRole("button", { name: "Ver los 55 números" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "=1+1 Lima" })
      .getByText(/054, 055/)
      .first(),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  for (const tema of ["oscuro", "claro"]) {
    if ((await page.locator("html").getAttribute("data-tema")) !== tema) {
      await page.getByRole("button", { name: "Cambiar tema" }).click();
    }
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    for (const width of [1440, 1024, 768, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const nombre of [
        "Resumen",
        "Participantes",
        "Ventas y reservas",
        "Pagos y abonos",
        "Ganadores",
        "Rentabilidad",
      ]) {
        const tab = pestañas.getByRole("button", { name: nombre, exact: true });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-pressed", "true");
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          `${nombre} ${tema} ${width}px`,
        ).toBeLessThanOrEqual(width);
      }
    }
  }

  fallarConsulta = true;
  await reporte.getByLabel("Rifa", { exact: true }).selectOption(idOtra);
  await expect(reporte.getByRole("alert")).toContainText(
    "Fallo de consulta simulado",
  );
  await reporte
    .getByRole("button", { name: "Reintentar", exact: true })
    .click();
  await expect(reporte.getByRole("alert")).toHaveCount(0);
  await expect(
    pestañas.getByRole("button", { name: "Rentabilidad" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("El cálculo y el XLSX incluyen más de una página de movimientos", async ({
  page,
}) => {
  await page.goto("/");
  const jul = await page.evaluate(
    async (fuentes) => {
      const { calcularReporte } = await import("/src/finanzas.ts");
      const { crearExcel } = await import("/src/excel-reportes.ts");
      const reporte = calcularReporte(fuentes, { desde: "", hasta: "" });
      return {
        total: reporte.total.bruto,
        movimientos: reporte.movimientos.length,
        archivo: Array.from(
          crearExcel(
            reporte,
            ["Historial de pagos", "Ganadores"],
            "Prueba",
            fuentes.generado,
          ),
        ),
      };
    },
    {
      ...base,
      pagos: Array.from({ length: 601 }, (_, i) => ({
        ...pago,
        id_pago: `movimiento-${i}`,
        referencia: String(i).padStart(5, "0"),
        importe: 0.01,
      })),
    },
  );
  expect(jul.movimientos).toBe(602);
  expect(jul.total).toBe(601);
  const archivos = unzipSync(new Uint8Array(jul.archivo));
  expect(
    Object.keys(archivos).filter((n) => /worksheets\/sheet\d+\.xml$/.test(n)),
  ).toHaveLength(2);
  const historial = strFromU8(archivos["xl/worksheets/sheet1.xml"]);
  expect(historial).toContain("00600");
  expect(historial).not.toContain("movimiento-600");
});

test("Concilia el caso comercial de 100 números, compras mixtas y proyecciones", async ({
  page,
}) => {
  await page.goto("/");
  const resultados = await page.evaluate(
    async ({ base, rifa, venta, pago, premio }) => {
      const { calcularReporte } = await import("/src/finanzas.ts");
      const {
        calcularComercial,
        consolidarParticipante,
        detallePorNumero,
        proyectarIngresos,
        escenarios,
        simular,
      } = await import("/src/comercial.ts");
      const { crearExcel } = await import("/src/excel-reportes.ts");
      const grupos = [
        {
          id: "normal",
          desde: 1,
          cantidad: 80,
          total: 800,
          modalidad: "normal",
          ofertas: [],
        },
        {
          id: "oferta",
          desde: 81,
          cantidad: 9,
          total: 75,
          modalidad: "normal",
          ofertas: [{ cantidad: 3, precio: 25, veces: 3 }],
        },
        {
          id: "vivo",
          desde: 90,
          cantidad: 10,
          total: 50,
          modalidad: "vivo",
          ofertas: [],
        },
      ];
      const final = { ...rifa, estado: "terminada", cantidad_numeros: 100 };
      const fuente = {
        ...base,
        rifas: [final],
        ventas: grupos.map((g) => ({
          ...venta,
          id_venta: g.id,
          estado: "pagada",
          total: g.total,
          fecha_cancelacion: null,
        })),
        lineas_venta: grupos.flatMap((g) =>
          Array.from({ length: g.cantidad }, (_, i) => ({
            id_venta: g.id,
            numero: g.desde + i,
            estado: "activo",
          })),
        ),
        pagos: grupos.map((g) => ({
          ...pago,
          id_venta: g.id,
          id_pago: g.id,
          importe: g.total,
        })),
        compromisos: [],
        desembolsos: [],
        gastos: [],
        historial_gastos: [],
        premios: [premio],
        costos: [
          {
            id_revision: 2,
            id_premio_rifa: premio.id_premio_rifa,
            costo: 350,
            fecha_adquisicion: "2026-11-29",
            fecha_registro: "2026-11-29T16:00:00Z",
          },
        ],
        comercial: {
          rifas: [
            {
              id_rifa: rifa.id_rifa,
              precio_normal: 12,
              precio_cierre: 10,
              precio_en_vivo: null,
              admite_ventas: false,
              disponibles: 1,
              ofertas: [],
            },
          ],
          operaciones: Object.fromEntries(
            grupos.map((g) => [
              g.id,
              {
                precio_normal: 10,
                precio_en_vivo: g.modalidad === "vivo" ? 5 : null,
                modalidad: g.modalidad,
                versiones: {
                  [g.cantidad]: {
                    cotizacion: { total: g.total, ofertas: g.ofertas },
                  },
                },
              },
            ]),
          ),
        },
      };
      const periodo = { desde: "", hasta: "" };
      const reporte = calcularReporte(fuente, periodo);
      const comercial = calcularComercial(reporte, reporte, fuente.comercial);
      const c = comercial.actual;
      const archivo = crearExcel(
        reporte,
        ["Resumen financiero", "Participantes", "Ventas y reservas"],
        "Rifa terminada",
        fuente.generado,
        comercial,
      );
      const numerosPaquetes = detallePorNumero(
        comercial.operaciones.get("oferta"),
      ).map((n) => n.importe);
      const r = comercial.rifas[0];
      const proyectada = {
        ...r,
        estado: "activa",
        disponibles: 40,
        fuente: {
          ...r.fuente,
          precio_normal: 10,
          precio_en_vivo: 5,
          admite_ventas: true,
          ofertas: [
            { cantidad: 3, precio: 25 },
            { cantidad: 5, precio: 40 },
          ],
        },
        balance: { ...r.balance, neto: 35000, saldo: 17000, proyectada: 17000 },
      };
      const simularMixta = { normal: 1, vivo: 2, paquetes: [3, 3] };
      const enVivo = {
        ...proyectada,
        estado: "en_sorteo",
        fuente: { ...proyectada.fuente, ofertas: [] },
      };
      const bloqueada = {
        ...enVivo,
        fuente: { ...enVivo.fuente, admite_ventas: false },
      };
      const sinRecuperar = {
        ...proyectada,
        balance: {
          ...proyectada.balance,
          neto: 100,
          saldo: 0,
          proyectada: -35800,
          pendienteDevolucion: 900,
          sinCosto: 1,
        },
      };
      const mixta = {
        ...fuente,
        ventas: [{ ...fuente.ventas[0], id_venta: "mixta", total: 35 }],
        lineas_venta: Array.from({ length: 4 }, (_, i) => ({
          id_venta: "mixta",
          numero: i + 1,
          estado: "activo",
        })),
        pagos: [{ ...pago, id_venta: "mixta", importe: 20 }],
        comercial: {
          ...fuente.comercial,
          operaciones: {
            mixta: {
              modalidad: "normal",
              precio_normal: 10,
              precio_en_vivo: null,
              versiones: {
                4: {
                  cotizacion: {
                    total: 35,
                    ofertas: [{ cantidad: 3, precio: 25, veces: 1 }],
                  },
                },
              },
            },
          },
        },
      };
      const reporteMixto = calcularReporte(mixta, periodo);
      const comercioMixto = calcularComercial(
        reporteMixto,
        reporteMixto,
        mixta.comercial,
      );
      const detalleMixto = comercioMixto.operaciones.get("mixta");
      const valoresRegistrados = detallePorNumero({
        ...detalleMixto,
        valores: { 1: 8.75, 2: 8.75, 3: 8.75, 4: 8.75 },
      }).map((n) => [n.importe, n.valorRegistrado, n.modalidadAsignada]);
      const participante = consolidarParticipante([
        ...comercioMixto.operaciones.values(),
      ]);
      const heredado = calcularComercial(
        reporteMixto,
        reporteMixto,
      ).operaciones.get("mixta");
      const vacia = { ...fuente, ventas: [], lineas_venta: [], pagos: [] };
      const reporteVacio = calcularReporte(vacia, periodo);
      const comercialVacio = calcularComercial(reporteVacio, reporteVacio);
      const reventa = {
        ...mixta,
        rifas: [{ ...final, estado: "activa" }],
        ventas: [...mixta.ventas, { ...venta, total: 10 }],
        lineas_venta: [
          ...mixta.lineas_venta,
          { id_venta: venta.id_venta, numero: 1, estado: "cancelado" },
        ],
        reservas: [
          {
            id_reserva: "reserva",
            id_rifa: rifa.id_rifa,
            id_persona: venta.id_persona,
            estado: "activa",
            fecha_creacion: venta.fecha_venta,
            fecha_vencimiento: null,
            fecha_cambio: null,
            total: 25,
            tarifa_heredada: false,
          },
        ],
        lineas_reserva: [5, 6, 7].map((numero) => ({
          id_reserva: "reserva",
          numero,
        })),
        comercial: {
          rifas: [{ ...proyectada.fuente, disponibles: 93 }],
          operaciones: mixta.comercial.operaciones,
        },
      };
      const reporteReventa = calcularReporte(reventa, periodo);
      const ventaUnaVez = calcularComercial(
        reporteReventa,
        reporteReventa,
        reventa.comercial,
      ).actual;
      return {
        principal: {
          vendidos: c.vendidos,
          teoria: c.teorica,
          vendido: c.ventas.importe,
          descuento: c.ventas.descuento,
          libre: c.valorLibre,
          diferencia: c.diferencia,
          promedio: c.ventas.promedio,
          paquetes: c.ventas.paquetes,
          neto: reporte.total.neto,
          ganancia: reporte.total.ganancia,
          margen: reporte.total.margen,
        },
        numerosPaquetes,
        archivo: Array.from(archivo),
        cerrada: escenarios(r).length,
        automaticos: escenarios(proyectada).map((e) => [
          e.futuras,
          e.ingresos,
          e.ganancia,
        ]),
        mixta: simular(proyectada, simularMixta),
        exceso: simular(proyectada, { ...simularMixta, normal: 100 }),
        sinLibres: escenarios({ ...proyectada, disponibles: 0 }),
        sinVentas: escenarios(bloqueada),
        incompatible: simular(enVivo, { normal: 1, vivo: 0, paquetes: [] }),
        equilibrada: escenarios(proyectada)[0].faltante,
        negativa: simular(sinRecuperar, {
          normal: 0,
          vivo: 0,
          paquetes: [0, 0],
        }).ganancia,
        equilibrioInalcanzable: escenarios(sinRecuperar).at(-1).alcanza,
        equilibrioPrecioCero: escenarios({
          ...sinRecuperar,
          fuente: { ...sinRecuperar.fuente, precio_normal: 0 },
        })[0].numerosEquilibrio,
        cobranzaConGasto: [0, 100, 101].map(
          (porcentaje) =>
            proyectarIngresos(proyectada.balance, 0, porcentaje, 500)
              ?.ganancia ?? null,
        ),
        equilibrioOferta: escenarios(sinRecuperar)[1].unidades,
        parcial: [
          reporteMixto.total.neto,
          reporteMixto.total.saldo,
          detalleMixto.modalidad,
          ...detallePorNumero(detalleMixto).map((n) => n.importe),
        ],
        cobroMixto: comercioMixto.actual.modalidades.map((m) => m.cobrado),
        valoresRegistrados,
        reventa: [
          ventaUnaVez.vendidos,
          ventaUnaVez.reservados,
          ventaUnaVez.disponibles,
          ventaUnaVez.ventas.importe,
          ventaUnaVez.reservas.importe,
        ],
        participante,
        heredado: [heredado.modalidad, heredado.descuento, heredado.promedio],
        promedioVacio: comercialVacio.actual.ventas.promedio,
      };
    },
    { base, rifa, venta, pago, premio },
  );
  expect(resultados.principal).toMatchObject({
    vendidos: 99,
    teoria: 100000,
    vendido: 92500,
    descuento: 6500,
    libre: 1000,
    diferencia: 7500,
    promedio: 934,
    paquetes: 3,
    neto: 92500,
    ganancia: 57500,
  });
  expect(resultados.principal.margen).toBeCloseTo(0.6216, 4);
  expect(resultados.numerosPaquetes).toEqual([
    833, 833, 834, 833, 833, 834, 833, 833, 834,
  ]);
  expect(resultados.automaticos).toEqual([
    [40000, 92000, 57000],
    [33500, 85500, 50500],
    [32000, 84000, 49000],
    [20000, 72000, 37000],
  ]);
  expect(resultados.mixta).toMatchObject({
    numeros: 27,
    restantes: 13,
    futuras: 21500,
  });
  expect(resultados.exceso).toBeNull();
  expect(resultados.sinLibres).toEqual([]);
  expect(resultados.sinVentas).toEqual([]);
  expect(resultados.incompatible).toBeNull();
  expect(resultados.cerrada).toBe(0);
  expect(resultados.equilibrada).toBe(0);
  expect(resultados.negativa).toBe(-35800);
  expect(resultados.equilibrioInalcanzable).toBe(false);
  expect(resultados.equilibrioPrecioCero).toBeNull();
  expect(resultados.cobranzaConGasto).toEqual([-500, 16500, null]);
  expect(resultados.equilibrioOferta).toBe(15);
  expect(resultados.parcial).toEqual([
    2000,
    1500,
    "mixta",
    833,
    833,
    834,
    1000,
  ]);
  expect(resultados.cobroMixto).toEqual([null, null]);
  expect(resultados.valoresRegistrados).toEqual(
    Array(4).fill([875, true, true]),
  );
  expect(resultados.reventa).toEqual([4, 3, 93, 3500, 2500]);
  expect(resultados.participante).toMatchObject({
    importe: 3500,
    descuento: 500,
    promedio: 875,
    paquetes: 1,
  });
  expect(resultados.heredado).toEqual(["desconocida", null, 875]);
  expect(resultados.promedioVacio).toBeNull();
  const zip = unzipSync(new Uint8Array(resultados.archivo));
  const resumen = strFromU8(zip["xl/worksheets/sheet1.xml"]);
  expect(resumen).toContain('s="2"><v>925</v>');
  expect(resumen).not.toContain("Proyección comercial simulada");
  expect(strFromU8(zip["xl/worksheets/sheet3.xml"])).toContain(
    's="2"><v>8.34</v>',
  );
});
