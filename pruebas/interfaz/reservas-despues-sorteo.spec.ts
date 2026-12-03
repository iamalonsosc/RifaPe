import { test, expect, type Page } from "@playwright/test";

const rifa = "10000000-e0be-4550-9189-94d4563b4bb4";
const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const fecha = "2026-11-29T15:00:00Z";
const opcion = "Mantener reservas después del sorteo";

for (const { ancho, tema } of [
  { ancho: 1280, tema: "claro" },
  { ancho: 390, tema: "oscuro" },
]) {
  test(`Gestionar reservas después del sorteo en ${tema} a ${ancho} px`, async ({ page }) => {
    test.setTimeout(55_000);
    async function abrirRifa(p: Page) {
      if (ancho === 390) await p.getByRole("button", { name: "Abrir menú" }).click();
      await p.getByRole("navigation", { name: "Módulos" })
        .getByRole("button", { name: "Rifas", exact: true }).click();
      await p.getByRole("article", { name: "Rifa con reservas" })
        .getByRole("button", { name: /^(Gestionar rifa|Ver detalles)$/ }).click();
    }
    await page.setViewportSize({ width: ancho, height: 844 });
    const user = { id: usuario, aud: "authenticated", role: "authenticated" };
    const token = [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 },
    ].map((parte) => Buffer.from(JSON.stringify(parte)).toString("base64url")).join(".") + ".AA";
    let mantener = false;
    let estado = "activa";
    let liberada = false;
    let emitida = false;
    let primerAbono = 0;
    const pagos = [20];
    await page.context().route("https://pruebas.supabase.co/**", async (route) => {
      const ruta = new URL(route.request().url()).pathname.split("/").at(-1);
      const args = route.request().postDataJSON();
      const saldo = 50 - pagos.reduce((total, importe) => total + importe, 0);
      let data: unknown = [];
      if (ruta === "token") data = { access_token: token, refresh_token: "prueba", expires_in: 3600, user };
      if (ruta === "perfil") data = [{ id_perfil: usuario }];
      if (ruta === "rifa") data = [{
        id_rifa: rifa, nombre: "Rifa con reservas", estado,
        tipo_metodo_pago: "Yape", referencia_pago: "987654321",
        mantener_reservas_despues_sorteo: mantener,
        incluir_numeros_sin_pagar: false, precio_numero: 10,
        cantidad_numeros: 8, fecha_sorteo: fecha, regla_ganador: "numero",
      }];
      if (ruta === "configurar_reservas_despues_sorteo") {
        expect(args).toEqual({ p_rifa: rifa, p_mantener: true });
        mantener = args.p_mantener;
      }
      if (ruta === "persona") data = [
        { id_persona: "parcial", nombres: "Elena", telefono: "987654321" },
        { id_persona: "sin-abono", nombres: "Sol", telefono: "991654321" },
        { id_persona: "primer-abono", nombres: "Luz" },
      ];
      if (ruta === "numero_rifa") data = Array.from({ length: 8 }, (_, i) => ({
        id_numero_rifa: String(i + 1), numero: i + 1,
        estado: i < 5 ? (saldo ? "reservado" : "vendido") :
          i === 7 ? (primerAbono ? "vendido" : "reservado") :
          i === 5 && !liberada ? "reservado" : "disponible",
      }));
      if (ruta === "vw_historial_reservas") data = [
        { id_reserva: "sin-abono", id_persona: "sin-abono", estado: liberada ? "liberada" : "activa", saldo: liberada ? null : 10, fecha_creacion: fecha, fecha_vencimiento: fecha },
        { id_reserva: "primer-abono", id_persona: "primer-abono", estado: primerAbono ? "convertida" : "activa", saldo: primerAbono ? null : 10, fecha_creacion: fecha },
      ];
      if (ruta === "detalle_reserva") data = [
        { id_reserva: "sin-abono", id_numero_rifa: "6" },
        { id_reserva: "primer-abono", id_numero_rifa: "8" },
      ];
      if (ruta === "venta") data = [
        { id_venta: "cobro", id_reserva_origen: "reserva-parcial", id_persona: "parcial", estado: saldo ? "pendiente" : "pagada", total: 50, fecha_venta: fecha },
        { id_venta: "directa", id_persona: "parcial", estado: "pendiente", total: 10, fecha_venta: fecha },
        ...(primerAbono ? [{ id_venta: "primer-cobro", id_reserva_origen: "primer-abono", id_persona: "primer-abono", estado: "pagada", total: 10, fecha_venta: fecha }] : []),
      ];
      if (ruta === "vw_detalle_ventas") data = Array.from({ length: 5 }, (_, i) => ({
        id_detalle_venta: String(i + 1), numero: i + 1, id_venta: "cobro", estado_detalle: "activo",
      }));
      if (ruta === "vw_pagos_pendientes") data = [
        { id_venta: "directa", saldo: 10 }, ...(saldo ? [{ id_venta: "cobro", saldo }] : []),
      ];
      if (ruta === "vw_pagos_historicos") data = pagos.map((importe, i) => ({
        id_pago: i, id_venta: "cobro", importe, fecha_pago: fecha, medio_pago: "yape",
      }));
      if (ruta === "configuracion_transmision") data = [{ modalidad: "presencial" }];
      const comprobantes = [
        { id: "parcial", nombre: "Elena", numeros: [1, 2, 3, 4, 5], estado: saldo ? "pendiente" : "pagada" },
        ...(emitida && !liberada ? [{ id: "sin-abono", nombre: "Sol", numeros: [6], estado: "reservado" }] : []),
        { id: "anulado", nombre: "Boleto anulado", numeros: [7], estado: "pagada" },
        { id: "sin-emision", nombre: "Venta sin emisión", numeros: [8], estado: "pagada" },
        { id: "cancelada", nombre: "Operación cancelada", numeros: [], estado: "cancelada" },
      ];
      const historico = (participante: string, numero: number) => ({
        participante, numero, premio: "Canasta",
        plantilla: { titulo: "Boleto", tema: "elegante", mostrar_qr: true },
      });
      if (ruta === "vw_comprobantes_operacion") data = comprobantes.map((b) => ({
        id_persona: b.id, token_grupo: b.id, numeros: b.numeros,
        estado: b.estado === "cancelada" ? "anulado" : "emitido", estado_rifa: estado,
        estados_numeros: b.numeros.map((numero) => ({ numero, estado_numero: b.estado })),
        importes: b.id === "sin-abono" ? { total: 10, saldo: 10 } :
          b.id === "parcial" ? { total: 50, saldo } : null,
        datos_emision_historicos: historico(b.nombre, b.numeros[0] ?? 9),
      }));
      if (ruta === "vw_boletos_rifa") data = [
        ...(saldo ? [1] : [1, 2, 3, 4, 5]).map((n) => ({
          id_boleto: String(n), id_venta: "cobro", token_publico: `individual-${n}`, id_persona: "parcial", id_detalle_venta: String(n),
          estado: "emitido", fecha_emision: n === 1 ? fecha : "2026-11-30T15:00:00Z", datos_emision_historicos: historico("Elena", n),
        })),
        ...(emitida ? [{ id_boleto: "6", id_venta: null, id_reserva: "sin-abono", id_persona: "sin-abono", estado: liberada ? "anulado" : "emitido", fecha_emision: fecha, datos_emision_historicos: historico("Sol", 6) }] : []),
        { id_boleto: "7", id_venta: "venta-anulada", id_persona: "anulado", estado: "anulado", fecha_emision: fecha, datos_emision_historicos: historico("Boleto anulado", 7) },
      ];
      if (ruta === "confirmar_pago") {
        expect(args).toMatchObject({ p_venta: "cobro", p_importe: pagos.length === 1 ? 10 : 20 });
        expect(args.p_solicitud).toMatch(/^[0-9a-f-]{36}$/);
        pagos.push(args.p_importe);
      }
      if (ruta === "registrar_abono_reserva") {
        expect(args).toMatchObject({ p_reserva: "primer-abono", p_total: 10, p_importe: 10, p_medio: "yape" });
        expect(args.p_solicitud).toMatch(/^[0-9a-f-]{36}$/);
        primerAbono = args.p_importe;
        data = "primer-cobro";
      }
      if (ruta === "liberar_reserva") {
        expect(args).toEqual({ p_reserva: "sin-abono" });
        liberada = true;
      }
      if (ruta === "emitir_boletos_reserva") {
        expect(args).toEqual({ p_reserva: "sin-abono" });
        emitida = true;
      }
      if (ruta === "vw_historial_ganadores" && estado === "terminada") data = [
        { orden_sorteo: 1, premio: "Canasta", numero: 6, participante: "Sol" },
      ];
      await route.fulfill({ json: data });
    });

    await page.goto("/");
    await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
    await page.getByLabel("Contraseña").fill("solo-prueba");
    await page.getByRole("button", { name: "Ingresar" }).click();
    if (tema === "oscuro") await page.getByRole("button", { name: "Cambiar tema" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    await abrirRifa(page);
    await page.getByRole("button", { name: "Configuración", exact: true }).click();
    await page.getByRole("button", { name: /^Reglas del sorteo/ }).click();
    const interruptor = page.getByRole("switch", { name: opcion });
    await expect(interruptor).not.toBeChecked();
    await page.getByRole("button", { name: "Ayuda sobre Mantener reservas" }).click();
    await expect(page.getByRole("tooltip")).toContainText("fecha de vencimiento");
    await interruptor.check();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await page
      .getByRole("dialog", { name: "Guardado con éxito" })
      .getByRole("button", { name: "Aceptar" })
      .click();
    await expect.poll(() => mantener).toBe(true);
    await page.reload();
    await abrirRifa(page);
    await page.getByRole("button", { name: "Configuración", exact: true }).click();
    await page.getByRole("button", { name: /^Reglas del sorteo/ }).click();
    await expect(interruptor).toBeChecked();
    await expect(page.getByRole("switch", { name: "Incluir Números sin pagar" })).not.toBeChecked();
    await page.locator("section").filter({ has: page.getByRole("heading", { name: "Reservas y pagos" }) })
      .screenshot({ path: test.info().outputPath("configuracion-reservas.png") });

    // El backend se prueba por separado. Aquí se simula la rifa recién finalizada.
    estado = "terminada";
    await page.reload();
    await abrirRifa(page);
    const sorteo = page.getByRole("button", { name: "Sorteo", exact: true });
    await sorteo.click();
    const ganadora = page.getByText("Canasta · 006 · Sol", { exact: true }).last();
    await expect(ganadora).toBeVisible();
    await page.getByRole("button", { name: "Números y ventas" }).click();
    await expect(page.getByRole("heading", { name: "Asignar números" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Número 7, disponible" })).toBeDisabled();
    const reserva = page.locator(".operacion-historica").filter({ has: page.locator('summary[data-operacion="Reservas"]', { hasText: "Elena" }) });
    await reserva.locator("summary").click();
    await expect(reserva.locator(".resumen-financiero-operacion")).toContainText("30.00");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
    await reserva.screenshot({ path: test.info().outputPath("abono-reserva.png") });
    await expect(page.getByLabel("Importe del abono")).toBeHidden();
    await reserva.getByRole("button", { name: "Completar pago" }).click();
    await reserva.getByLabel("Importe del abono").fill("31");
    await expect(reserva.getByRole("button", { name: "Registrar abono" })).toBeDisabled();
    await reserva.getByLabel("Importe del abono").fill("10");
    await reserva.getByRole("button", { name: "Registrar abono" }).click();
    await expect(reserva.locator(".resumen-financiero-operacion")).toContainText("20.00");
    await expect(page.getByLabel("Importe del abono")).toBeHidden();
    const envios = await page.context().newPage();
    await envios.setViewportSize({ width: ancho, height: 844 });
    await envios.clock.install();
    await envios.goto("/");
    await abrirRifa(envios);
    await envios.getByRole("button", { name: "Boletos", exact: true }).click();
    await expect(envios.getByText("0 boletos disponibles para envío.")).toBeVisible();
    await expect(envios.getByText("Aún no hay boletos emitidos para enviar.")).toBeVisible();
    await expect(envios.getByRole("button", { name: "Selecciona un boleto" })).toBeDisabled();
    const sol = page.locator(".operacion-historica").filter({ has: page.locator("summary", { hasText: "Sol" }) });
    await sol.locator(":scope > summary").click();
    await sol.getByRole("button", { name: "Más acciones" }).click();
    await sol.getByRole("button", { name: "Emitir boleto", exact: true }).click();
    await expect.poll(() => emitida).toBe(true);
    await envios.bringToFront();
    await envios.clock.fastForward(10_000);
    await expect(envios.getByText("1 boleto disponible para envío.")).toBeVisible();
    const lista = envios.getByRole("list", { name: "Boletos disponibles para envío" });
    const boletoSol = lista.getByRole("button", { name: /Sol/ });
    await expect(boletoSol).toContainText("Reservado");
    await expect(boletoSol).toContainText("006");
    const colorReserva = await page.getByRole("button", { name: "Número 6, reservado" })
      .evaluate((celda) => ({
        fondo: getComputedStyle(celda).backgroundColor,
        tinta: getComputedStyle(celda).color,
      }));
    const estadoReserva = boletoSol.getByText("Reservado", { exact: true });
    await expect(estadoReserva).toHaveCSS("background-color", colorReserva.fondo);
    await expect(estadoReserva).toHaveCSS("color", colorReserva.tinta);
    await expect(estadoReserva.locator("svg")).toHaveCSS("color", colorReserva.tinta);
    await expect(boletoSol.getByText("006", { exact: true })).toHaveCSS("background-color", colorReserva.fondo);
    await boletoSol.click();
    await envios.getByText("Compartir por WhatsApp", { exact: true }).click();
    await expect(envios.getByRole("link", { name: "Abrir WhatsApp" })).toHaveAttribute("href", /phone=51991654321/);
    await boletoSol.click();
    await page.bringToFront();
    await reserva.locator(":scope > summary").click();
    await reserva.getByRole("button", { name: "Completar pago" }).click();
    await reserva.getByRole("button", { name: "Pagar saldo completo" }).click();
    await reserva.getByRole("button", { name: "Registrar abono" }).click();
    const vendida = page.locator(".operacion-historica").filter({ has: page.locator('summary[data-operacion="Ventas"]', { hasText: "Elena" }).filter({ hasText: "Pagado" }) });
    await expect(vendida.locator(".resumen-financiero-operacion")).toContainText("50.00");
    await expect(vendida.getByRole("button", { name: "Historial de pagos (3)" })).toBeVisible();
    await vendida.getByRole("button", { name: "Detalles", exact: true }).click();
    await expect(vendida.getByText(/Boleto vigente/)).toBeVisible();
    await expect(vendida.getByRole("link", { name: "Ver boleto" })).toHaveAttribute("href", /\/boleto\/individual-/);
    await expect(page.getByRole("button", { name: "Número 1, vendido" })).toBeDisabled();
    await envios.bringToFront();
    await envios.clock.fastForward(10_000);
    await expect(envios.getByText("2 boletos disponibles para envío.")).toBeVisible();
    const boletoElena = lista.getByRole("button", { name: /Elena/ });
    await expect(lista.getByRole("button").first()).toContainText("Elena");
    await expect(boletoElena.locator(".envio-numeros b")).toHaveText(["001", "002", "003", "004", "005"]);
    await expect(boletoElena).toContainText("Pagado");
    await envios.getByRole("region", { name: "Enviar boleto" }).screenshot({ path: test.info().outputPath("selector-envio.png") });
    await boletoElena.click();
    await envios.getByText("Compartir por WhatsApp", { exact: true }).click();
    const whatsapp = envios.getByRole("link", { name: "Abrir WhatsApp" });
    await expect(whatsapp).toHaveAttribute("href", /^https:\/\/web\.whatsapp\.com\/send\?phone=51987654321&text=/);
    const mensaje = new URL((await whatsapp.getAttribute("href"))!).searchParams.get("text");
    expect(mensaje).toContain("/boleto/parcial");
    expect(mensaje).toContain("001 · 002 · 003 · 004 · 005");
    expect(await envios.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);

    await page.bringToFront();
    const sinPago = page.locator(".operacion-historica").filter({ has: page.locator("summary", { hasText: "Luz" }) });
    await sinPago.locator(":scope > summary").click();
    await sinPago.getByRole("button", { name: "Registrar abono", exact: true }).click();
    await sinPago.getByRole("button", { name: "Pagar saldo completo" }).click();
    await sinPago.getByRole("button", { name: "Registrar abono" }).click();
    await expect(page.locator('summary[data-operacion="Ventas"]', { hasText: "Luz" })).toContainText("Pagado");
    await expect(page.getByRole("button", { name: "Número 8, vendido" })).toBeDisabled();

    await sol.locator(":scope > summary").click();
    await sol.getByRole("button", { name: "Detalles", exact: true }).click();
    await expect(sol.getByText("Sin vencimiento automático", { exact: true })).toBeVisible();
    await sol.getByRole("button", { name: "Más acciones" }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await sol.getByRole("button", { name: "Cancelar reserva", exact: true }).click();
    await expect(page.getByRole("button", { name: "Número 6, disponible" })).toBeDisabled();
    await envios.bringToFront();
    await envios.clock.fastForward(10_000);
    await expect(boletoSol).toHaveCount(0);
    await envios.close();
    await expect(page.getByRole("button", { name: "Registrar abono" })).toHaveCount(0);
    await vendida.locator(":scope > summary").click();
    await vendida.getByRole("button", { name: "WhatsApp", exact: true }).click();
    await expect(page.getByRole("link", { name: "Abrir WhatsApp" })).toHaveAttribute("href", /phone=51987654321/);
    await sorteo.click();
    await expect(ganadora).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sorteo terminado" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sacar número" })).toHaveCount(0);
  });
}
