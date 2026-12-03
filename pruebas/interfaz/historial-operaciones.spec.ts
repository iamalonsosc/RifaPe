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
  if (page.viewportSize()!.width < 700)
    await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Rifas", exact: true }).click();
  await page.getByRole("article", { name: "Rifa de historial" })
    .getByRole("button", { name: "Gestionar rifa" }).click();
  await page.getByRole("button", { name: "Números y ventas" }).click();
}

async function simularOperaciones(page: Page, cantidad: number, mixtas = false) {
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
      precio_numero: 10, cantidad_numeros: cantidad + 2, fecha_sorteo: fechaNueva,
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
        estado_antes_anulacion: id === "0002" ? "pagada" : "pendiente", total: 10,
      }));
    }
    if (ruta === "vw_pagos_historicos" && ids.includes("0002"))
      data = [{ id_pago: "pago", id_venta: "0002", importe: 10, fecha_pago: fecha, medio_pago: "yape" }];
    if (ruta === "vw_detalle_ventas") data = ids.map((id) => ({
      id_detalle_venta: id, id_venta: id, numero: Number(id), estado_detalle: "activo",
    }));
    if (ruta === "numero_rifa") data = [
      { id_numero_rifa: "extra-1", numero: cantidad + 1, estado: estado.vendida ? "vendido" : "disponible" },
      { id_numero_rifa: "extra-2", numero: cantidad + 2, estado: estado.reservada ? "reservado" : "disponible" },
    ];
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
    if (ruta === "cotizar_compra") data = { total: 10, ofertas: [] };
    if (ruta === "registrar_venta_cotizada") estado.vendida = true;
    if (ruta === "reservar_numeros") estado.reservada = true;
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
    await expect(categoria(page, `Todas · ${cantidad}`)).toBeVisible();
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
  await expect(page.getByText("Mostrando 1–10 de 68 operaciones.")).toBeVisible();
  const nav = navegacion(page);
  await nav.getByRole("button", { name: "Página 3", exact: true }).click();
  const tamano = page.getByLabel("Operaciones por página");
  await tamano.selectOption("20");
  await expect(page.getByText("Mostrando 1–20 de 68 operaciones.")).toBeVisible();
  await nav.getByRole("button", { name: "Última página" }).click();
  await categoria(page, "Ventas · 65").click();
  await expect(page.getByText("Mostrando 1–20 de 65 operaciones.")).toBeVisible();
  await nav.getByRole("button", { name: "Última página" }).click();
  const buscar = page.getByLabel("Buscar operaciones");
  await buscar.fill("persona");
  await expect(page.getByText("Mostrando 1–20 de 65 operaciones.")).toBeVisible();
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
  await expect(page.getByText(/Persona 0001 · Anulación parcial/)).toBeVisible();
  await buscar.clear();
  await categoria(page, "Todas · 68").click();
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
  await detalle.getByLabel("Motivo de cancelación").fill("Cancelación de prueba");
  page.once("dialog", (dialog) => dialog.accept());
  await detalle.getByRole("button", { name: "Cancelar venta", exact: true }).click();
  await expect(categoria(page, "Ventas · 10")).toHaveAttribute("aria-pressed", "true");
  await expect(categoria(page, "Cancelados · 1")).toBeVisible();
  await expect(buscar).toHaveValue("persona");
  await expect(page.getByText("Mostrando 1–10 de 10 operaciones.")).toBeVisible();

  await buscar.clear();
  await categoria(page, "Todas · 11").click();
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
  await expect(categoria(page, "Reservas · 1")).toBeVisible();
  await expect(page.getByText("Mostrando 11–13 de 13 operaciones.")).toBeVisible();
  await navegacion(page).getByRole("button", { name: "Primera página" }).click();
  await ventasVisibles(page).filter({ hasText: "Persona 0002" }).click();
  await page.getByRole("button", { name: "Anular venta", exact: true }).click();
  const dialogo = page.getByRole("dialog", { name: "Anular venta" });
  await dialogo.getByRole("combobox", { name: "¿Qué deseas hacer con el dinero recibido?" }).selectOption("sin_devolucion");
  await dialogo.getByLabel("Motivo de cancelación o anulación").fill("Anulación de prueba");
  await dialogo.getByRole("button", { name: "Confirmar cancelación o anulación" }).click();
  await categoria(page, "Anulados · 1").click();
  await expect(ventasVisibles(page)).toContainText("Persona 0002 · Anulado");
  await expect(categoria(page, "Todas · 13")).toBeVisible();
});
