import { test, expect } from "@playwright/test";

const rifa = "10000000-e0be-4550-9189-94d4563b4bb4";
const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const fecha = "2026-11-29T15:00:00Z";
const opcion = "Mantener reservas después del sorteo";

for (const { ancho, tema } of [
  { ancho: 1280, tema: "claro" },
  { ancho: 390, tema: "oscuro" },
]) {
  test(`Gestionar reservas después del sorteo en ${tema} a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 844 });
    const user = { id: usuario, aud: "authenticated", role: "authenticated" };
    const token = [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 },
    ].map((parte) => Buffer.from(JSON.stringify(parte)).toString("base64url")).join(".") + ".AA";
    let mantener = false;
    let estado = "activa";
    let liberada = false;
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
        mantener_reservas_despues_sorteo: mantener,
        incluir_numeros_sin_pagar: false, precio_numero: 10,
        cantidad_numeros: 8, fecha_sorteo: fecha, regla_ganador: "numero",
      }];
      if (ruta === "configurar_reservas_despues_sorteo") {
        expect(args).toEqual({ p_rifa: rifa, p_mantener: true });
        mantener = args.p_mantener;
      }
      if (ruta === "persona") data = [
        { id_persona: "parcial", nombres: "Elena" },
        { id_persona: "sin-abono", nombres: "Sol" },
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
      if (ruta === "vw_boletos_rifa" && !saldo) data = [{ id_venta: "cobro", estado: "emitido" }];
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
    await page.getByRole("button", { name: /Rifa con reservas/ }).click();
    await page.getByRole("button", { name: "Configuración", exact: true }).click();
    const interruptor = page.getByRole("switch", { name: opcion });
    await expect(interruptor).not.toBeChecked();
    await page.getByRole("button", { name: "Ayuda sobre Mantener reservas" }).click();
    await expect(page.getByRole("tooltip")).toContainText("fecha de vencimiento");
    await interruptor.check();
    await page.getByRole("button", { name: "Guardar configuración de reservas" }).click();
    await expect.poll(() => mantener).toBe(true);
    await page.reload();
    await page.getByRole("button", { name: /Rifa con reservas/ }).click();
    await page.getByRole("button", { name: "Configuración", exact: true }).click();
    await expect(interruptor).toBeChecked();
    await expect(page.getByRole("switch", { name: "Incluir Números sin pagar" })).not.toBeChecked();
    await page.locator("section").filter({ has: page.getByRole("heading", { name: "Reservas y pagos" }) })
      .screenshot({ path: test.info().outputPath("configuracion-reservas.png") });

    // El backend se prueba por separado. Aquí se simula la rifa recién finalizada.
    estado = "terminada";
    await page.reload();
    await page.getByText("Terminadas (1)", { exact: true }).click();
    await page.getByRole("button", { name: /Rifa con reservas/ }).click();
    const sorteo = page.getByRole("button", { name: "Sorteo", exact: true });
    await sorteo.click();
    const ganadora = page.getByText("Canasta · 006 · Sol", { exact: true }).last();
    await expect(ganadora).toBeVisible();
    await page.getByRole("button", { name: "Números y ventas" }).click();
    await expect(page.getByRole("heading", { name: "Asignar números" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Número 7, disponible" })).toBeDisabled();
    const reserva = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Elena · Reservado" }) });
    await reserva.locator("summary").click();
    await expect(reserva.locator("summary")).toContainText("30.00");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
    await reserva.screenshot({ path: test.info().outputPath("abono-reserva.png") });
    await expect(page.getByRole("button", { name: "Registrar abono" })).toHaveCount(3);
    await reserva.getByLabel("Importe del abono").fill("31");
    await expect(reserva.getByRole("button", { name: "Registrar abono" })).toBeDisabled();
    await reserva.getByLabel("Importe del abono").fill("10");
    await reserva.getByRole("button", { name: "Registrar abono" }).click();
    await expect(reserva.locator("summary")).toContainText("20.00");
    await reserva.getByRole("button", { name: "Pagar saldo completo" }).click();
    await reserva.getByRole("button", { name: "Registrar abono" }).click();
    const vendida = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Elena · Vendido" }) });
    await expect(vendida.locator("summary")).toContainText("50.00");
    await expect(vendida).toContainText("3 movimientos registrados");
    await expect(vendida).toContainText("Boleto vigente");
    await expect(page.getByRole("button", { name: "Número 1, vendido" })).toBeDisabled();

    const sinPago = page.locator("section").filter({ has: page.getByRole("heading", { name: "Luz", exact: true }) });
    await sinPago.getByRole("button", { name: "Pagar saldo completo" }).click();
    await sinPago.getByRole("button", { name: "Registrar abono" }).click();
    await expect(page.getByText(/Luz · Vendido/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Número 8, vendido" })).toBeDisabled();

    await expect(page.getByText("Sin vencimiento automático", { exact: false })).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Cancelar reserva", exact: true }).click();
    await expect(page.getByRole("button", { name: "Número 6, disponible" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Registrar abono" })).toHaveCount(0);
    await sorteo.click();
    await expect(ganadora).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sorteo terminado" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sacar número" })).toHaveCount(0);
  });
}
