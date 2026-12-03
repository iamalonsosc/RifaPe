import { expect, test, type Page } from "@playwright/test";

const rifa = "10000000-e0be-4550-9189-94d4563b4bb4";
const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const fecha = "2026-11-29T15:00:00Z";
const fechaNueva = "2026-11-30T15:00:00Z";
const clave = (n: number) => String(n).padStart(4, "0");

async function abrirHistorial(page: Page) {
  await page.goto("/");
  const mail = page.getByLabel("Correo electrónico");
  if (await mail.isVisible()) {
    await mail.fill("admin@example.invalid");
    await page.getByLabel("Contraseña").fill("solo-prueba");
    await page.getByRole("button", { name: "Ingresar" }).click();
  }
  if (page.viewportSize()!.width <= 960)
    await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Rifas", exact: true }).click();
  await page.getByRole("article", { name: "Rifa de historial" })
    .getByRole("button", { name: "Gestionar rifa" }).click();
  await page.getByRole("button", { name: "Números y ventas" }).click();
}

type EscenarioInventario = {
  cantidad: number;
  conOfertasHistoricas?: boolean;
  consultar?: () => Promise<boolean>;
  vender?: (numeros: string[], total: number) => Promise<boolean>;
  reservar?: (numeros: string[], vencimiento: string | null) => void;
};

async function simularOperaciones(page: Page, cantidad: number, mixtas = false, inventario?: EscenarioInventario) {
  const user = { id: usuario, aud: "authenticated", role: "authenticated" };
  const token = [
    { alg: "HS256", typ: "JWT" },
    { sub: usuario, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 },
  ].map((parte) => Buffer.from(JSON.stringify(parte)).toString("base64url")).join(".") + ".AA";
  const estado = { canceladas: new Set<string>(), vendida: false, reservada: false };
  const consultas: number[] = [];
  const ids = Array.from({ length: cantidad - (mixtas ? 3 : 0) }, (_, i) => clave(i + 1));
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const peticion = route.request();
    const url = new URL(peticion.url());
    const ruta = url.pathname.split("/").at(-1);
    const args = peticion.postDataJSON();
    let data: unknown = [];
    if (ruta === "token") data = { access_token: token, refresh_token: "prueba", expires_in: 3600, user };
    if (ruta === "perfil") data = [{ id_perfil: usuario }];
    if (ruta === "rifa") data = [{
      id_rifa: rifa, nombre: "Rifa de historial", estado: "activa",
      precio_numero: 10, cantidad_numeros: inventario?.cantidad ?? cantidad + 2, fecha_sorteo: fechaNueva,
      regla_ganador: "numero",
    }];
    if (ruta === "persona") data = [
      ...ids.map((id) => ({ id_persona: id, nombres: "Persona " + id })),
      { id_persona: "extra", nombres: "Lucía", apellidos: "Pérez", telefono: "+51 (987) 654-321" },
    ];
    if (ruta === "venta") {
      consultas.push(Number(url.searchParams.get("offset") ?? 0));
      data = [...ids, ...(estado.vendida ? ["nueva"] : [])].map((id) => ({
        id_venta: id, id_persona: id === "nueva" ? "extra" : id,
        estado: estado.canceladas.has(id) ? "cancelada" : id === "0002" ? "pagada" : "pendiente",
        fecha_venta: id === "0002" ? "2026-11-29T15:00:00.000001Z" : id === "nueva" ? fechaNueva : fecha,
        fecha_cancelacion: estado.canceladas.has(id) ? fechaNueva : null,
        estado_antes_anulacion: id === "0002" ? "pagada" : "pendiente",
        total: inventario?.conOfertasHistoricas ? 17 : 10,
        precio_base: 10,
        ofertas_originales: inventario?.conOfertasHistoricas ? [{ cantidad: 2, precio: 17 }] : [],
      }));
    }
    if (ruta === "vw_pagos_historicos" && ids.includes("0002"))
      data = [{ id_pago: "pago", id_venta: "0002", importe: inventario?.conOfertasHistoricas ? 17 : 10, fecha_pago: fecha, medio_pago: "yape" }];
    if (ruta === "vw_detalle_ventas") data = ids.flatMap((id) =>
      Array.from({ length: inventario?.conOfertasHistoricas ? 2 : 1 }, (_, i) => ({
        id_detalle_venta: id + i, id_venta: id, numero: Number(id) + i, estado_detalle: "activo",
      })),
    );
    if (ruta === "numero_rifa") {
      if (inventario?.consultar && !await inventario.consultar())
        return route.fulfill({ status: 400, json: { message: "Inventario no disponible" } });
      data = inventario ? Array.from({ length: inventario.cantidad }, (_, i) => ({
        id_numero_rifa: clave(i + 1), numero: i + 1,
        estado: i === 0 ? "vendido" : i === 1 ? "reservado" : "disponible",
      })) : [
        { id_numero_rifa: "extra-1", numero: cantidad + 1, estado: estado.vendida ? "vendido" : "disponible" },
        { id_numero_rifa: "extra-2", numero: cantidad + 2, estado: estado.reservada ? "reservado" : "disponible" },
      ];
    }
    if (ruta === "vw_historial_reservas") data = [
      ...(mixtas ? [
        { id_reserva: "reserva", id_persona: "extra", estado: "activa", fecha_creacion: fecha, saldo: 10 },
        { id_reserva: "liberada", id_persona: "extra", estado: "liberada", fecha_creacion: fecha },
      ] : []),
      ...(estado.reservada ? [{ id_reserva: "nueva", id_persona: "extra", estado: "activa", fecha_creacion: fechaNueva, saldo: 10 }] : []),
    ];
    if (ruta === "detalle_reserva") data = [{ id_reserva: mixtas ? "reserva" : "nueva", id_numero_rifa: "extra-2" }];
    if (ruta === "vw_anulaciones_parciales" && mixtas)
      data = [{ id_ajuste: "ajuste", id_venta: "0001", id_persona: "0001",
        fecha, fecha_venta: fecha, numeros_retirados: [777], total_anterior: 20, total_nuevo: 10 }];
    if (inventario && ruta === "oferta_rifa") data = [
      { cantidad: 2, precio: 17, activa: true }, { cantidad: 3, precio: 25, activa: true },
    ];
    if (ruta === "fuentes_comerciales_reportes" && inventario?.conOfertasHistoricas) data = {
      rifas: [],
      operaciones: Object.fromEntries(ids.map((id) => [id, {
        versiones: { 2: { cotizacion: { total: 17, ofertas: [{ cantidad: 2, precio: 17, veces: 1 }] } } },
      }])),
    };
    if (ruta === "cotizar_compra") data = args.p_cantidad === 5 ? {
      total: 42, ofertas: [{ cantidad: 2, precio: 17, veces: 1 }, { cantidad: 3, precio: 25, veces: 1 }],
    } : { total: args.p_cantidad * 10, ofertas: [] };
    if (ruta === "registrar_venta_cotizada") {
      if (inventario?.vender && !await inventario.vender(args.p_numeros, args.p_total))
        return route.fulfill({ status: 400, json: { message: "La venta no se pudo registrar" } });
      estado.vendida = true;
    }
    if (ruta === "reservar_numeros") {
      inventario?.reservar?.(args.p_numeros, args.p_vencimiento);
      estado.reservada = true;
    }
    if (ruta === "cancelar_venta" || ruta === "gestionar_compromiso_devolucion")
      estado.canceladas.add(args.p_venta);
    if (Array.isArray(data) && url.searchParams.has("limit")) {
      const desde = Number(url.searchParams.get("offset") ?? 0);
      data = data.slice(desde, desde + Number(url.searchParams.get("limit")));
    }
    await route.fulfill({ json: data });
  });
  return consultas;
}

const navegacion = (page: Page) => page.getByRole("navigation", { name: "Páginas del historial" });
const categoria = (page: Page, texto: string) => page
  .getByRole("navigation", { name: "Operaciones", exact: true })
  .getByRole("button", { name: texto, exact: true });
const ventasVisibles = (page: Page) => page.locator("summary[data-operacion]");

for (const cantidad of [0, 1, 10, 11, 500, 1001]) {
  test(`Paginar un historial con ${cantidad} operaciones`, async ({ page }) => {
    const consultas = await simularOperaciones(page, cantidad);
    await abrirHistorial(page);
    await expect(categoria(page, `Total · ${cantidad}`)).toBeVisible();
    await expect(ventasVisibles(page)).toHaveCount(Math.min(cantidad, 10));
    await expect(page.getByLabel("Operaciones por página")).toHaveValue("10");
    if (cantidad <= 10) {
      await expect(navegacion(page)).toHaveCount(0);
      await expect(page.getByText(cantidad ? `Mostrando 1–${cantidad} de ${cantidad}` : "0 operaciones encontradas.")).toBeVisible();
      return;
    }
    const totalPaginas = Math.ceil(cantidad / 10);
    const nav = navegacion(page);
    await expect(nav.getByRole("button", { name: "Primera página" })).toBeDisabled();
    await expect(nav.getByRole("button", { name: "Página anterior" })).toBeDisabled();
    await expect(ventasVisibles(page).first()).toContainText("Persona 0002");
    const primera = await ventasVisibles(page).allTextContents();
    await nav.getByRole("button", { name: "Página siguiente" }).press("Enter");
    await expect(page.getByText(`Página 2 de ${totalPaginas}.`)).toBeVisible();
    const segunda = await ventasVisibles(page).allTextContents();
    expect(segunda.some((texto) => primera.includes(texto))).toBe(false);
    await nav.getByRole("button", { name: "Página anterior" }).click();
    expect(await ventasVisibles(page).allTextContents()).toEqual(primera);
    await nav.getByRole("button", { name: "Última página" }).click();
    await expect(nav.getByRole("button", { name: "Página siguiente" })).toBeDisabled();
    await expect(nav.getByRole("button", { name: "Última página" })).toBeDisabled();
    await expect(ventasVisibles(page).last()).toContainText(`Persona ${clave(cantidad)}`);
    await expect(page.getByText(`Mostrando ${(totalPaginas - 1) * 10 + 1}–${cantidad} de ${cantidad} operaciones.`)).toBeVisible();
    if (cantidad > 11) await expect(nav.getByText("…", { exact: true })).toBeVisible();
    await nav.getByRole("button", { name: "Primera página" }).click();
    await expect(nav.getByRole("button", { name: "Página 1", exact: true })).toHaveAttribute("aria-current", "page");
    if (cantidad >= 500) {
      await page.getByLabel("Buscar operaciones").fill(String(cantidad));
      await expect(ventasVisibles(page)).toHaveCount(1);
      await expect(ventasVisibles(page)).toContainText(`Persona ${clave(cantidad)}`);
    }
    expect(consultas).toEqual(Array.from({ length: Math.floor(cantidad / 500) + 1 }, (_, i) => i * 500));
  });
}

test("Combinar búsqueda, categorías y tamaño persistente en móvil oscuro", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.addInitScript(() => localStorage.setItem("tema", "oscuro"));
  await simularOperaciones(page, 68, true);
  await abrirHistorial(page);
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
  const filtros = page.getByRole("navigation", { name: "Operaciones", exact: true }).getByRole("button");
  await expect(filtros).toHaveText(["Total · 68", "Ventas · 65", "Reservas · 1", "Cancelados · 1", "Anulados · 1"]);
  const estilos = [
    ["layers", "rgb(238, 245, 240)"],
    ["ticket", "rgb(103, 223, 154)"],
    ["clock", "rgb(247, 213, 146)"],
    ["circle-x", "rgb(255, 119, 119)"],
    ["ban", "rgb(255, 119, 119)"],
  ];
  for (const [i, [icono, color]] of estilos.entries()) {
    await expect(filtros.nth(i).locator("svg")).toHaveClass(new RegExp(`lucide-${icono}`));
    await expect(filtros.nth(i)).toHaveCSS("color", color);
  }
  await expect(filtros.first()).toHaveAttribute("aria-pressed", "true");
  await expect(filtros.first()).toHaveCSS("border-top-color", "rgb(99, 214, 160)");
  await expect(page.getByText("Mostrando 1–10 de 68 operaciones.")).toBeVisible();
  const nav = navegacion(page);
  await nav.getByRole("button", { name: "Página 3", exact: true }).click();
  const tamano = page.getByLabel("Operaciones por página");
  await tamano.selectOption("25");
  await expect(page.getByText("Mostrando 1–25 de 68 operaciones.")).toBeVisible();
  await nav.getByRole("button", { name: "Última página" }).click();
  await categoria(page, "Ventas · 65").click();
  await expect(categoria(page, "Ventas · 65")).toHaveCSS("border-top-color", "rgb(103, 223, 154)");
  await expect(page.getByText("Mostrando 1–25 de 65 operaciones.")).toBeVisible();
  await nav.getByRole("button", { name: "Última página" }).click();
  const buscar = page.getByLabel("Buscar operaciones");
  await buscar.fill("persona");
  await expect(page.getByText("Mostrando 1–25 de 65 operaciones.")).toBeVisible();
  await buscar.fill("007");
  await expect(ventasVisibles(page)).toHaveCount(1);
  await expect(ventasVisibles(page)).toContainText("Persona 0007");
  await expect(categoria(page, "Ventas · 65")).toBeVisible();
  await expect(nav).toHaveCount(0);
  await buscar.fill("  LUCIA  PEREZ ");
  await expect(page.getByText("0 operaciones encontradas.")).toBeVisible();
  await categoria(page, "Reservas · 1").click();
  await expect(page.getByText("Mostrando 1–1 de 1 operación.")).toBeVisible();
  await buscar.fill("70");
  await expect(page.getByText("Mostrando 1–1 de 1 operación.")).toBeVisible();
  await buscar.fill("+51 987-654-321");
  await categoria(page, "Cancelados · 1").click();
  await expect(page.getByText("Mostrando 1–1 de 1 operación.")).toBeVisible();
  await buscar.fill("777");
  await categoria(page, "Anulados · 1").click();
  await expect(ventasVisibles(page)).toContainText("Anulación parcial");
  await expect(filtros).toHaveText(["Total · 68", "Ventas · 65", "Reservas · 1", "Cancelados · 1", "Anulados · 1"]);
  await buscar.clear();
  await categoria(page, "Total · 68").click();
  await tamano.selectOption("50");
  await expect(page.getByText("Mostrando 1–50 de 68 operaciones.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await abrirHistorial(page);
  await expect(tamano).toHaveValue("50");
  await expect(page.getByText("Mostrando 1–50 de 68 operaciones.")).toBeVisible();
});

test("Actualizar historial y contadores tras venta, reserva, cancelación y anulación", async ({ page }) => {
  await simularOperaciones(page, 11);
  await abrirHistorial(page);
  await categoria(page, "Ventas · 11").click();
  const buscar = page.getByLabel("Buscar operaciones");
  await buscar.fill("persona");
  await navegacion(page).getByRole("button", { name: "Última página" }).click();
  const ultima = ventasVisibles(page).filter({ hasText: "Persona 0011" });
  await ultima.click();
  const detalle = page.locator("details").filter({ has: ultima });
  await detalle.getByRole("button", { name: "Más acciones" }).click();
  await detalle.getByText("Cancelar venta", { exact: true }).click();
  await detalle.getByLabel("Motivo de cancelación").fill("Cancelación de prueba");
  page.once("dialog", (dialog) => dialog.accept());
  await detalle.getByRole("button", { name: "Confirmar cancelación", exact: true }).click();
  await expect(categoria(page, "Ventas · 10")).toHaveAttribute("aria-pressed", "true");
  await expect(categoria(page, "Cancelados · 1")).toBeVisible();
  await expect(buscar).toHaveValue("persona");
  await expect(page.getByText("Mostrando 1–10 de 10 operaciones.")).toBeVisible();

  await buscar.clear();
  await categoria(page, "Total · 11").click();
  await navegacion(page).getByRole("button", { name: "Última página" }).click();
  async function asignar(numero: number, modo: "venta" | "reserva") {
    await page.getByRole("button", { name: `Número ${numero}, disponible` }).click();
    await page.getByLabel("Buscar participante").fill("lucia");
    await page.getByRole("button", { name: /Lucía Pérez/ }).click();
    await page.getByRole("combobox", { name: "Operación", exact: true }).selectOption(modo);
    await page.getByRole("button", { name: modo === "venta" ? "Registrar venta" : "Reservar", exact: true }).click();
  }
  await asignar(12, "venta");
  await expect(categoria(page, "Ventas · 11")).toBeVisible();
  await expect(page.getByText("Mostrando 11–12 de 12 operaciones.")).toBeVisible();
  await asignar(13, "reserva");
  const aviso = page.locator(".notificacion-operacion");
  await expect(aviso.getByRole("status")).toHaveText("Reserva registrada.");
  await expect(aviso).toHaveCSS("background-color", "rgb(255, 237, 201)");
  await aviso.getByRole("button", { name: "Cerrar notificación de reserva" }).click();
  await expect(aviso.getByRole("status")).toBeEmpty();
  await expect(categoria(page, "Reservas · 1")).toBeVisible();
  await expect(page.getByText("Mostrando 11–13 de 13 operaciones.")).toBeVisible();
  await navegacion(page).getByRole("button", { name: "Primera página" }).click();
  await ventasVisibles(page).filter({ hasText: "Persona 0002" }).click();
  await page.getByRole("button", { name: "Más acciones" }).click();
  await page.getByRole("button", { name: "Anular venta", exact: true }).click();
  const dialogo = page.getByRole("dialog", { name: "Anular venta" });
  await dialogo.getByRole("combobox", { name: "¿Qué deseas hacer con el dinero recibido?" }).selectOption("sin_devolucion");
  await dialogo.getByLabel("Motivo de cancelación o anulación").fill("Anulación de prueba");
  await dialogo.getByRole("button", { name: "Confirmar cancelación o anulación" }).click();
  await categoria(page, "Anulados · 1").click();
  await expect(ventasVisibles(page).locator(".estado-operacion")).toHaveText("Anulado");
  await expect(categoria(page, "Total · 13")).toBeVisible();
});

for (const { cantidad, ancho, tema } of [
  { cantidad: 100, ancho: 1280, tema: "claro" },
  { cantidad: 150, ancho: 768, tema: "oscuro" },
  { cantidad: 500, ancho: 390, tema: "claro" },
  { cantidad: 1000, ancho: 320, tema: "oscuro" },
]) {
  test(`Operar una cuadrícula de ${cantidad} números a ${ancho} px en tema ${tema}`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 840 });
    await page.addInitScript((tema) => localStorage.setItem("tema", tema), tema);
    await simularOperaciones(page, 0, false, { cantidad });
    await abrirHistorial(page);

    const grid = page.locator(".cuadricula-operaciones");
    const buscar = page.getByRole("searchbox", { name: "Buscar número", exact: true });
    const filtros = page.getByRole("group", { name: "Filtrar números" });
    const resumen = page.getByRole("region", { name: "Asignar números" });
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    await expect(grid.getByRole("button")).toHaveCount(100);
    await expect(page.getByText(`${cantidad} números encontrados`)).toBeVisible();
    await expect(grid.getByRole("button", { name: "Número 1, vendido", exact: true })).toBeDisabled();
    await expect(grid.getByRole("button", { name: "Número 2, reservado", exact: true })).toBeDisabled();
    await grid.getByRole("button", { name: "Número 3, disponible", exact: true }).press("Enter");
    const oscuro = tema === "oscuro";
    const rgb = (hex: string) => `rgb(${hex.match(/../g)!.map((v) => Number.parseInt(v, 16)).join(", ")})`;
    const indicadores = page.locator(".indicadores-inventario");
    const fondoIndicador = rgb(oscuro ? "1c3026" : "ffffff");
    const bordeIndicador = rgb(oscuro ? "375044" : "cdded2");
    const neutro = rgb(oscuro ? "eef5f0" : "162a20");
    const colorEtiqueta = rgb(oscuro ? "bacdc0" : "52655c");
    const total = indicadores.locator('[data-estado="todos"]');
    await expect(total).toHaveCSS("background-color", fondoIndicador);
    await expect(total).toHaveCSS("border-top-color", bordeIndicador);
    await expect(total.locator("dt")).toHaveCSS("color", colorEtiqueta);
    await expect(total.locator("dd")).toHaveCSS("color", neutro);
    await expect(total.locator("svg")).toHaveClass(/lucide-layers/);
    await expect(total.locator("dd")).toHaveText(String(cantidad));

    const casos = [
      ["disponible", "Disponible", 4, "disponible", "", "ticket", oscuro ? ["20342b", "dce9e1", "40594b"] : ["f5f8f6", "344b3e", "cddbd2"]],
      ["vendido", "Vendido", 1, "vendido", "lock-keyhole", "lock-keyhole", oscuro ? ["19394d", "8ed5fa", "315c77"] : ["e1f1fc", "18618d", "afcfe3"]],
      ["reservado", "Reservado", 2, "reservado", "clock", "clock", oscuro ? ["3d3020", "ffc179", "715332"] : ["fff1dc", "a25c15", "eccb9c"]],
      ["seleccionado", "Seleccionado", 3, "disponible", "check", "circle-check", oscuro ? ["21523a", "86efac", "4ade80"] : ["d7f5e2", "166534", "34a853"]],
    ] as const;
    for (const [estado, etiqueta, n, estadoCelda, icono, iconoIndicador, colores] of casos) {
      const [fondo, tinta, borde] = colores.map(rgb);
      const leyenda = page.getByRole("list", { name: "Leyenda de números" }).getByText(etiqueta, { exact: true });
      const celda = grid.getByRole("button", { name: `Número ${n}, ${estadoCelda}`, exact: true });
      for (const elemento of [leyenda, celda]) {
        await expect(elemento).toHaveCSS("background-color", fondo);
        await expect(elemento).toHaveCSS("color", tinta);
        await expect(elemento).toHaveCSS("border-top-color", borde);
        if (icono) await expect(elemento.locator("svg")).toHaveClass(new RegExp(`lucide-${icono}`));
        else await expect(elemento.locator("svg")).toHaveCount(0);
      }
      const indicador = indicadores.locator(`[data-estado="${estado}"]`);
      await expect(indicador).toHaveCSS("background-color", fondoIndicador);
      await expect(indicador).toHaveCSS("border-top-color", bordeIndicador);
      await expect(indicador.locator("dt")).toHaveCSS("color", colorEtiqueta);
      await expect(indicador.locator("dd")).toHaveCSS("color", estado === "disponible" ? neutro : tinta);
      await expect(indicador.locator("svg")).toHaveClass(new RegExp(`lucide-${iconoIndicador}`));
    }
    if (ancho === 1280) {
      const filasIndicadores = await indicadores.locator(":scope > div").evaluateAll((tarjetas) =>
        tarjetas.map((tarjeta) => Math.round(tarjeta.getBoundingClientRect().top)),
      );
      expect(new Set(filasIndicadores).size).toBe(1);
      const libre = grid.getByRole("button", { name: "Número 4, disponible", exact: true });
      const normal = await libre.boundingBox();
      await libre.hover();
      await expect(libre).not.toHaveCSS("background-color", rgb("f5f8f6"));
      const resaltado = await libre.boundingBox();
      expect([resaltado?.width, resaltado?.height]).toEqual([normal?.width, normal?.height]);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(libre).toHaveCSS("transition-duration", "0s");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    const seleccionados = page.locator('.indicadores-inventario [data-estado="seleccionado"] dd');
    await expect(seleccionados).toHaveText("1");
    await expect(page.locator('.indicadores-inventario [data-estado="disponible"] dd')).toHaveText(String(cantidad - 2));
    await expect(resumen.getByText("Total a pagar", { exact: true })).toBeVisible();
    await expect(resumen.locator(".total-operacion")).toContainText("10.00");
    await expect(resumen.getByText("Descuento total")).toHaveCount(0);

    await filtros.getByRole("button", { name: "Vendidos" }).click();
    await expect(grid.getByRole("button")).toHaveCount(1);
    await expect(page.getByText("Fuera del filtro: 1 de 1 seleccionados.")).toBeVisible();
    await filtros.getByRole("button", { name: "Reservados" }).click();
    await expect(grid.getByRole("button", { name: "Número 2, reservado" })).toBeVisible();
    await filtros.getByRole("button", { name: "Disponibles" }).click();
    await buscar.fill("000" + cantidad);
    await expect(grid.getByRole("button", { name: `Número ${cantidad}, disponible`, exact: true })).toBeVisible();
    await buscar.fill("99999");
    await expect(page.getByText("No hay números que coincidan con los filtros.")).toBeVisible();
    await filtros.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(grid.getByRole("button", { name: "Número 3, disponible", exact: true })).toHaveAttribute("aria-pressed", "true");
    for (const n of [4, 5, 6, 7]) await grid.getByRole("button", { name: `Número ${n}, disponible`, exact: true }).click();
    await expect(resumen.getByText("1 × paquete de 2")).toBeVisible();
    await expect(resumen.getByText("1 × paquete de 3")).toBeVisible();
    await expect(resumen.locator(".total-operacion")).toContainText("42.00");
    await expect(resumen.getByText("Descuento total")).toBeVisible();
    await resumen.getByRole("button", { name: "Retirar número 007" }).click();
    await expect(grid.getByRole("button", { name: "Número 7, disponible", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(grid.getByRole("button", { name: "Número 7, disponible", exact: true })).toHaveCSS("background-color", rgb(oscuro ? "20342b" : "f5f8f6"));
    if (cantidad > 100) {
      await page.getByRole("navigation", { name: "Páginas de números" }).getByRole("button", { name: "Siguiente" }).click();
      await expect(page.getByText("Seleccionados en otras páginas: 4.")).toBeVisible();
    }
    await resumen.getByRole("button", { name: "Limpiar selección" }).click();
    await expect(seleccionados).toHaveText("0");
    await expect(resumen.getByText("Selecciona números disponibles para cotizar una venta o reserva.")).toBeVisible();
    const tamano = page.getByRole("combobox", { name: "Tamaño de la cuadrícula" });
    await tamano.selectOption("ampliada");
    await expect(grid).toHaveAttribute("data-densidad", "ampliada");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
    if (cantidad === 100 || cantidad === 1000) {
      await abrirHistorial(page);
      await expect(tamano).toHaveValue("ampliada");
      await grid.getByRole("button", { name: "Número 3, disponible", exact: true }).click();
      await page.locator(".punto-venta").screenshot({ path: test.info().outputPath(`punto-venta-${tema}.png`) });
      if (ancho === 320) {
        await page.getByRole("link", { name: "Ir a la asignación" }).click();
        const encabezado = page.getByRole("heading", { name: "Asignar números" });
        await expect(encabezado).toBeInViewport();
        await expect(encabezado).toBeFocused();
      }
    }
  });
}

test("Recuperar la carga y conservar la selección mientras se registra una venta", async ({ page }) => {
  let reintento = false;
  let ventas = 0;
  let aceptarConsulta!: () => void;
  let rechazarVenta!: () => void;
  const consulta = new Promise<void>((resolver) => { aceptarConsulta = resolver; });
  const ventaPendiente = new Promise<void>((resolver) => { rechazarVenta = resolver; });
  await simularOperaciones(page, 0, false, {
    cantidad: 100,
    consultar: async () => { await consulta; return reintento; },
    vender: async (numeros, total) => {
      expect(numeros).toEqual(Array.from({ length: 14 }, (_, i) => clave(i + 3)));
      expect(total).toBe(140);
      ventas++;
      if (ventas === 1) await ventaPendiente;
      return ventas > 1;
    },
  });
  await abrirHistorial(page);
  await expect(page.getByText("Cargando números y operaciones…")).toBeVisible();
  aceptarConsulta();
  await expect(page.getByRole("alert").filter({ hasText: "Inventario no disponible" })).toBeVisible();
  reintento = true;
  await page.getByRole("button", { name: "Reintentar consulta" }).click();
  await expect(page.getByText("100 números encontrados")).toBeVisible();
  for (let n = 3; n <= 16; n++) await page.getByRole("button", { name: `Número ${n}, disponible`, exact: true }).click();
  const resumen = page.getByRole("region", { name: "Asignar números" });
  await resumen.getByText("Ver 2 números más").click();
  await expect(resumen.getByRole("button", { name: "Retirar número 016" })).toBeVisible();
  await resumen.getByRole("searchbox", { name: "Buscar participante" }).fill("lucia");
  await resumen.getByRole("button", { name: /Lucía Pérez/ }).click();
  const registrar = resumen.getByRole("button", { name: "Registrar venta", exact: true });
  await registrar.click();
  await expect(resumen.getByRole("button", { name: "Procesando…" })).toBeDisabled();
  await expect(resumen.getByRole("button", { name: "Retirar número 016" })).toBeDisabled();
  await expect(page.getByText(/Venta registrada\./)).toHaveCount(0);
  rechazarVenta();
  await expect(resumen.getByText("La venta no se pudo registrar")).toBeVisible();
  await expect(resumen.getByText("14 números seleccionados")).toBeVisible();
  await expect(resumen.getByText("Lucía Pérez")).toBeVisible();
  expect(ventas).toBe(1);
  await page.clock.install();
  await registrar.click();
  const aviso = page.locator(".notificacion-operacion");
  await expect(aviso.getByRole("status")).toHaveText("Venta registrada.");
  await expect(aviso).toHaveCSS("position", "fixed");
  await expect(aviso.getByRole("button", { name: "Cerrar notificación de venta" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(categoria(page, "Ventas · 1")).toBeVisible();
  expect(ventas).toBe(2);
  await page.clock.fastForward(8000);
  await expect(aviso.getByRole("status")).toBeEmpty();
});

test("Consultar el desglose histórico y el progreso de una venta pagada", async ({ page }) => {
  await simularOperaciones(page, 2, false, { cantidad: 100, conOfertasHistoricas: true });
  let consultas = 0;
  page.on("request", (peticion) => {
    if (peticion.url().endsWith("/rpc/fuentes_comerciales_reportes")) consultas++;
  });
  await abrirHistorial(page);
  for (const id of ["0002", "0001"]) {
    const tarjeta = page.locator(".operacion-historica").filter({
      has: page.locator("summary", { hasText: "Persona " + id }),
    });
    await tarjeta.locator(":scope > summary").click();
    await tarjeta.getByRole("button", { name: "Detalles", exact: true }).click();
    await expect(tarjeta.getByText(/Precio individual histórico/)).toBeVisible();
    await expect(tarjeta.getByText(/Importe original/)).toContainText("17.00");
    if (id === "0002")
      await expect(tarjeta.getByRole("progressbar", { name: "Progreso de pago" })).toHaveAttribute("value", "100");
    await tarjeta.getByRole("button", { name: "Consultar ofertas aplicadas" }).click();
    await expect(tarjeta.getByText(/1 × paquete de 2 a/)).toContainText("17.00");
  }
  expect(consultas).toBe(1);
});

test("Registrar un vencimiento futuro en hora de Perú", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tema", "oscuro"));
  const dia = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  let vencimientoConfirmado = "";
  await simularOperaciones(page, 0, false, {
    cantidad: 100,
    reservar: (numeros, vencimiento) => {
      expect(numeros).toEqual(["0003"]);
      vencimientoConfirmado = String(vencimiento);
    },
  });
  await abrirHistorial(page);
  await page.getByRole("button", { name: "Número 3, disponible", exact: true }).click();
  await page.getByRole("searchbox", { name: "Buscar participante" }).fill("lucia");
  await page.getByRole("button", { name: /Lucía Pérez/ }).click();
  await page.getByRole("combobox", { name: "Operación", exact: true }).selectOption("reserva");
  const vencimiento = page.getByRole("switch", { name: /La reserva tiene vencimiento/ });
  const fechaVence = page.getByLabel("Fecha de vencimiento (Perú)");
  await expect(fechaVence).toBeDisabled();
  await vencimiento.check();
  await fechaVence.fill("2021-12-01");
  await page.getByLabel("Hora de vencimiento (Perú)").fill("18:20");
  const reservar = page.getByRole("button", { name: "Reservar", exact: true });
  await reservar.click();
  await expect(page.getByText("Indica una fecha y hora futuras de Perú.")).toBeVisible();
  expect(vencimientoConfirmado).toBe("");
  const aviso = page.locator(".notificacion-operacion");
  await expect(aviso.getByRole("status")).toBeEmpty();
  await fechaVence.fill(dia);
  await page.clock.install();
  await reservar.click();
  await expect(aviso.getByRole("status")).toHaveText("Reserva registrada.");
  await expect(aviso).toHaveCSS("position", "fixed");
  await expect(aviso).toHaveCSS("background-color", "rgb(75, 57, 29)");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(vencimientoConfirmado).toBe(`${dia}T23:20:00.000Z`);
  await page.clock.fastForward(8000);
  await expect(aviso.getByRole("status")).toBeEmpty();
});

test("Acordeón, borrador, filtros y registro idempotente de abonos", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("tema", "oscuro"));
  await simularOperaciones(page, 0);
  const nombre = "María Participante con un nombre largo para revisar el ancho de la operación";
  const pagos: { id_pago: string; id_venta: string; importe: number; fecha_pago: string; medio_pago: string; referencia: string }[] = [];
  const solicitudes: string[] = [];
  let responderError!: () => void;
  const demora = new Promise<void>((resolver) => { responderError = resolver; });
  await page.route("https://pruebas.supabase.co/rest/v1/**", async (route) => {
    const recurso = new URL(route.request().url()).pathname.split("/").at(-1);
    const abonado = pagos.reduce((s, p) => s + p.importe, 0);
    switch (recurso) {
      case "persona": return route.fulfill({ json: [
        { id_persona: "larga", nombres: nombre, telefono: "+51 987654321" },
        { id_persona: "luz", nombres: "Luz Herrera" },
        { id_persona: "ana", nombres: "Ana Torres" },
      ] });
      case "venta": return route.fulfill({ json: [
        { id_venta: "v50", id_persona: "larga", total: 50, estado: abonado === 50 ? "pagada" : "pendiente",
          precio_base: 1, fecha_venta: fechaNueva },
        { id_venta: "v2", id_persona: "luz", total: 10, estado: "pendiente", fecha_venta: fecha },
        { id_venta: "v3", id_persona: "ana", total: 10, estado: "pagada", fecha_venta: fecha },
      ] });
      case "vw_detalle_ventas": return route.fulfill({ json: Array.from({ length: 52 }, (_, i) => {
        const id_venta = i < 50 ? "v50" : i === 50 ? "v2" : "v3";
        return { id_venta, numero: i + 1, id_detalle_venta: clave(i + 1), estado_detalle: "activo" };
      }) });
      case "vw_pagos_pendientes": return route.fulfill({ json: [
        { id_venta: "v2", saldo: 10 },
        ...(abonado < 50 ? [{ id_venta: "v50", saldo: 50 - abonado }] : []),
      ] });
      case "vw_pagos_historicos": return route.fulfill({ json: pagos });
      case "confirmar_pago": {
        const args = route.request().postDataJSON();
        expect(args.p_venta).toBe("v50");
        expect(args.p_solicitud).toMatch(/^[\da-f-]{36}$/);
        solicitudes.push(args.p_solicitud);
        if (solicitudes.length === 1) {
          await demora;
          return route.fulfill({ status: 400, json: { message: "No se registró el abono de prueba" } });
        }
        pagos.push({
          id_pago: String(solicitudes.length), id_venta: args.p_venta, importe: args.p_importe,
          fecha_pago: solicitudes.length === 2 ? fecha : fechaNueva,
          medio_pago: args.p_medio, referencia: args.p_referencia,
        });
        return route.fulfill({ json: null });
      }
      default: return route.fallback();
    }
  });
  await abrirHistorial(page);
  const buscar = page.getByLabel("Buscar operaciones");
  const tarjeta = page.locator(".operacion-historica").filter({ has: page.locator("summary", { hasText: nombre }) });
  const cabecera = tarjeta.locator(":scope > summary");
  const importe = tarjeta.getByLabel("Importe del abono");
  const registrar = tarjeta.getByRole("button", { name: "Registrar abono", exact: true });
  const ventas = categoria(page, "Ventas · 3");
  await expect(page.locator(".operacion-historica[open]")).toHaveCount(0);
  await ventas.click();
  await buscar.fill("050");
  await expect(cabecera).toContainText("50 números");
  await expect(cabecera).toContainText("004 + 46 más");
  const etiqueta = tarjeta.locator(".estado-operacion");
  await expect(etiqueta).toHaveCSS("color", "rgb(255, 173, 85)");
  await expect(etiqueta.locator("svg")).toHaveClass(/lucide-clock/);
  await expect(ventas).toBeVisible();
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await cabecera.click();
  await expect(importe).toBeHidden();
  await tarjeta.getByRole("button", { name: "Historial de pagos (0)" }).click();
  await expect(tarjeta.getByText("No hay pagos registrados.")).toBeVisible();
  await tarjeta.getByRole("button", { name: "Detalles", exact: true }).click();
  await expect(tarjeta.getByText(/Números:.*050/)).toBeVisible();
  await expect(tarjeta.getByText(/Precio individual histórico/)).toContainText("1.00");
  await registrar.click();
  await importe.fill("51");
  await expect(registrar).toBeDisabled();
  await importe.fill("20");
  await tarjeta.getByLabel("Referencia (opcional)").fill("00123456");
  await page.locator(".cabecera-operacion").filter({ hasText: "Luz Herrera" }).click();
  await expect(tarjeta).not.toHaveAttribute("open", "");
  await expect(page.locator(".operacion-historica[open]")).toHaveCount(1);
  await cabecera.click();
  await expect(importe).toHaveValue("20");
  await expect(tarjeta.getByLabel("Referencia (opcional)")).toHaveValue("00123456");
  await registrar.evaluate((boton) => {
    const formulario = (boton as HTMLButtonElement).form!;
    formulario.requestSubmit();
    formulario.requestSubmit();
  });
  await expect(tarjeta.getByRole("button", { name: "Procesando…" })).toBeDisabled();
  await expect.poll(() => solicitudes.length).toBe(1);
  responderError();
  await expect(tarjeta.getByText("No se registró el abono de prueba")).toBeVisible();
  await expect(importe).toHaveValue("20");
  await registrar.click();
  await expect(page.getByText("Abono registrado.")).toBeVisible();
  await expect(tarjeta).toHaveAttribute("open", "");
  await expect(importe).toBeHidden();
  await expect(ventas).toHaveAttribute("aria-pressed", "true");
  expect(solicitudes[1]).toBe(solicitudes[0]);

  await buscar.fill("Participante inexistente");
  await expect(page.getByText("Sin operaciones que coincidan con la búsqueda.")).toBeVisible();
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await cabecera.click();
  await expect(tarjeta.getByRole("progressbar")).toHaveAttribute("value", "40");
  await expect(etiqueta).toHaveCSS("color", "rgb(125, 211, 252)");
  await expect(etiqueta.locator("svg")).toHaveClass(/lucide-wallet/);
  await tarjeta.getByRole("button", { name: "Completar pago" }).click();
  await tarjeta.getByRole("button", { name: "Pagar saldo completo" }).click();
  await expect(importe).toHaveValue("30.00");
  expect(pagos).toHaveLength(1);
  await registrar.click();
  await expect(ventas).toHaveAttribute("aria-pressed", "true");
  await expect(tarjeta).toHaveAttribute("open", "");
  await expect(importe).toBeHidden();
  await expect(tarjeta.getByRole("progressbar")).toHaveAttribute("value", "100");
  await expect(etiqueta).toHaveCSS("color", "rgb(103, 223, 154)");
  await expect(etiqueta.locator("svg")).toHaveClass(/lucide-circle-check/);
  await expect(tarjeta.getByRole("link", { name: "Ver boleto" })).toHaveCount(0);
  await tarjeta.getByRole("button", { name: "Historial de pagos (2)" }).click();
  const movimientos = tarjeta.locator("tbody tr");
  await expect(movimientos.first()).toContainText("30.00");
  await expect(movimientos.first()).toContainText("—");
  await expect(movimientos.last()).toContainText("00123456");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
