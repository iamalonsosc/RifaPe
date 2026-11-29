import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";

const id = "10000000-e0be-4550-9189-94d4563b4bb4";
const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const rifaConMovimientos =
  "Esta rifa ya tiene movimientos y debe conservar su historial";

test("Configuración conserva borradores, validación y guardados al cambiar de categoría", async ({
  page,
}, info) => {
  const user = { id: usuario, aud: "authenticated", role: "authenticated" };
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((parte) => Buffer.from(JSON.stringify(parte)).toString("base64url"))
      .join(".") + ".AA";
  const rifa = {
    id_rifa: id,
    nombre: "Gran Rifa Navideña",
    estado: "activa",
    precio_numero: 10,
    cantidad_numeros: 150,
    regla_ganador: "numero",
    fecha_sorteo: "2026-12-12T03:00:00Z",
    token_disponibilidad: id,
    permitir_ventas_sorteo: false,
    precio_en_vivo: null as number | null,
    incluir_numeros_sin_pagar: false,
    mantener_reservas_despues_sorteo: false,
    incorporacion_ventas_sorteo: "siguiente_premio",
  };
  let fallarReservas = true;
  let ofertasGuardadas: unknown = [];
  const pixel = new PNG({ width: 1, height: 1 });
  pixel.data.fill(255);
  const imagen = PNG.sync.write(pixel);
  const operaciones: { nombre: string; datos: Record<string, unknown> }[] = [];
  await page
    .context()
    .route("https://pruebas.supabase.co/**", async (route) => {
      const peticion = route.request();
      const ruta = new URL(peticion.url()).pathname;
      const nombre = ruta.split("/").at(-1)!;
      let datos: unknown = [];
      if (nombre === "token")
        datos = {
          access_token: token,
          refresh_token: "prueba",
          expires_in: 3600,
          user,
        };
      if (nombre === "user") datos = user;
      if (nombre === "perfil") datos = [{ id_perfil: usuario }];
      if (nombre === "rifa") datos = [rifa];
      if (nombre === "oferta_rifa") datos = ofertasGuardadas;
      if (nombre === "venta") datos = [{ id_venta: "movimiento-de-prueba" }];
      if (
        ruta.includes("/storage/v1/object/rifafacil-imagenes/") &&
        peticion.method() === "POST"
      ) {
        datos = { Key: ruta.split("/object/")[1] };
      }
      if (ruta.includes("/rpc/")) {
        const argumentos = peticion.postDataJSON();
        operaciones.push({ nombre, datos: argumentos });
        if (nombre === "configurar_participacion")
          rifa.incluir_numeros_sin_pagar = argumentos.p_incluir;
        if (nombre === "configurar_reservas_despues_sorteo" && fallarReservas) {
          fallarReservas = false;
          await route.fulfill({
            status: 400,
            json: { message: "Error al guardar reservas" },
          });
          return;
        }
        if (nombre === "configurar_reservas_despues_sorteo") {
          rifa.mantener_reservas_despues_sorteo = argumentos.p_mantener;
        }
        if (nombre === "configurar_incorporacion_ventas_sorteo") {
          rifa.incorporacion_ventas_sorteo = argumentos.p_modalidad;
        }
        if (nombre === "configurar_ventas_sorteo") {
          rifa.permitir_ventas_sorteo = argumentos.p_permitir;
          rifa.precio_en_vivo = argumentos.p_permitir
            ? argumentos.p_precio
            : null;
        }
        if (nombre === "eliminar_rifa_sin_movimientos") {
          await route.fulfill({
            status: 400,
            json: { message: rifaConMovimientos },
          });
          return;
        }
        if (nombre === "guardar_rifa_ofertas") {
          ofertasGuardadas = argumentos.p_ofertas;
          datos = id;
        }
        if (nombre === "resumen_anulacion")
          datos = { asignados: 3, personas: 1, cobrado: 20 };
      }
      await route.fulfill({ json: datos });
    });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.getByRole("button", { name: /Gran Rifa Navideña/ }).click();
  await page
    .getByRole("button", { name: "Configuración", exact: true })
    .click();
  const panel = page.locator(".configuracion-rifa");
  const menu = panel.getByRole("navigation", {
    name: "Categorías de configuración",
  });
  const general = menu.getByRole("button", { name: /^Datos generales/ });
  const difusion = menu.getByRole("button", { name: /^Enlace y difusión/ });
  const pagos = menu.getByRole("button", { name: /^Pagos y promociones/ });
  const reglas = menu.getByRole("button", { name: /^Reglas del sorteo/ });
  const peligro = menu.getByRole("button", { name: /^Zona de peligro/ });
  const guardar = panel.getByRole("button", { name: "Guardar cambios" });
  const guardado = panel.getByRole("dialog", { name: "Guardado con éxito" });
  const aceptar = guardado.getByRole("button", { name: "Aceptar" });
  const precio = panel.getByLabel("Precio por número (S/)", { exact: true });
  const cantidad = panel.locator('[name="cantidad"]');
  const nombre = panel.getByLabel("Nombre de la rifa", { exact: true });
  const foto = panel.getByLabel(/Imagen de la rifa/);
  await expect(menu.getByRole("button")).toHaveCount(5);
  await expect(general).toHaveAttribute("aria-pressed", "true");
  await expect(guardar).toBeEnabled();
  await panel.screenshot({ path: info.outputPath("escritorio-claro.png") });
  await nombre.fill("Rifa editada");
  await cantidad.fill("149");
  await guardar.click();
  await expect(cantidad).toBeFocused();
  expect(
    await cantidad.evaluate(
      (input: HTMLInputElement) => input.validity.rangeUnderflow,
    ),
  ).toBe(true);
  await cantidad.fill("150");
  await precio.fill("0");
  await panel.getByLabel("Fecha y hora de la rifa").fill("2026-12-20T20:30");
  await foto.setInputFiles({
    name: "rifa.png",
    mimeType: "image/png",
    buffer: imagen,
  });

  await pagos.click();
  await expect(nombre).toBeHidden();
  const metodo = panel.getByRole("switch", {
    name: "Habilitar método de pago",
  });
  await metodo.check();
  await expect(panel.getByRole("radio", { name: "Yape" })).toBeChecked();
  await panel.getByRole("radio", { name: "Plin" }).check();
  await expect(panel.getByRole("radio", { name: "Plin" })).toBeChecked();
  await metodo.uncheck();
  await expect(panel.getByRole("radio", { name: "Plin" })).toHaveCount(0);
  await metodo.check();
  await panel.getByRole("radio", { name: "Otros" }).check();
  await panel.getByLabel("Nombre del método").fill("Transferencia");
  await panel.getByLabel("Referencia de pago").fill("Cuenta de pruebas");
  await expect(panel.locator(".referencia-pago")).toHaveText(
    "Cuenta de pruebas",
  );
  await guardar.click();
  await expect(general).toHaveAttribute("aria-pressed", "true");
  await expect(precio).toBeFocused();
  await expect(nombre).toHaveValue("Rifa editada");
  await expect(foto).toHaveValue(/rifa.png$/);
  expect(operaciones).toEqual([]);
  await precio.fill("10");
  await pagos.click();
  await expect(panel.getByLabel("Referencia de pago")).toHaveValue(
    "Cuenta de pruebas",
  );
  await panel.getByRole("button", { name: "Agregar oferta" }).click();
  const oferta = panel.locator(".ofertas");
  await oferta.getByLabel("Cantidad de números").fill("3");
  await general.click();
  await guardar.click();
  await expect(pagos).toHaveAttribute("aria-pressed", "true");
  await expect(oferta.getByLabel("Precio de la oferta")).toBeFocused();
  await oferta.getByLabel("Precio de la oferta").fill("25");
  await oferta.getByLabel("Activa").uncheck();
  await oferta.getByLabel("Activa").check();
  await expect(oferta).toContainText(/Ahorro S\/\s*5\.00/);

  await reglas.click();
  await panel.getByLabel("Regla de ganadores").selectOption("persona");
  const habilitarVentas = panel.getByRole("switch", {
    name: "Permitir ventas durante el sorteo",
  });
  const precioEnVivo = panel.getByLabel(
    "Precio por número durante el sorteo (S/)",
  );
  await expect(precioEnVivo).toBeDisabled();
  await habilitarVentas.check();
  await precioEnVivo.fill("7.5");
  await expect(panel.getByText("Descuento del 25%.")).toBeVisible();
  await difusion.click();
  await expect(panel.getByLabel("Habilitar enlace público")).toBeVisible();
  await expect(guardar).toBeHidden();
  await reglas.click();
  await expect(precioEnVivo).toHaveValue("7.5");
  await pagos.click();
  await expect(oferta.getByLabel("Precio de la oferta")).toHaveValue("25");
  await guardar.click();
  await expect(guardado).toBeVisible();
  await expect(aceptar).toBeFocused();
  await page.screenshot({ path: info.outputPath("guardado-con-exito.png") });
  await aceptar.click();
  await expect(guardado).toBeHidden();
  expect(operaciones).toEqual([
    {
      nombre: "guardar_rifa_ofertas",
      datos: {
        p_rifa: id,
        p_nombre: "Rifa editada",
        p_descripcion: "",
        p_cantidad: 150,
        p_precio: 10,
        p_fecha: "2026-12-20T20:30:00-05:00",
        p_regla: "persona",
        p_imagen: expect.stringMatching(
          /\/storage\/v1\/object\/public\/rifafacil-imagenes\/.+\.png$/,
        ),
        p_metodo_pago: {
          tipo: "Otros",
          nombre: "Transferencia",
          referencia: "Cuenta de pruebas",
        },
        p_ofertas: [{ cantidad: 3, precio: 25, activa: true }],
      },
    },
  ]);
  await reglas.click();
  await panel
    .getByRole("switch", { name: "Incluir Números sin pagar" })
    .check();
  await panel
    .getByRole("switch", { name: "Mantener reservas después del sorteo" })
    .check();
  await panel
    .getByLabel("Participación de nuevas ventas durante el sorteo", {
      exact: true,
    })
    .selectOption("inmediata");
  await expect(panel.getByRole("button", { name: /^Guardar/ })).toHaveCount(1);
  await guardar.click();
  await expect(
    panel
      .getByRole("status")
      .filter({ hasText: "Se guardaron algunos cambios." }),
  ).toBeVisible();
  await expect(guardado).toBeHidden();
  await guardar.click();
  await expect(guardado).toBeVisible();
  await aceptar.click();
  expect(operaciones.slice(1).map(({ nombre }) => nombre)).toEqual([
    "configurar_participacion",
    "configurar_reservas_despues_sorteo",
    "configurar_reservas_despues_sorteo",
    "configurar_ventas_sorteo",
    "configurar_incorporacion_ventas_sorteo",
    "guardar_rifa_ofertas",
  ]);
  expect(operaciones.at(-3)).toEqual({
    nombre: "configurar_ventas_sorteo",
    datos: { p_rifa: id, p_permitir: true, p_precio: 7.5 },
  });
  await habilitarVentas.uncheck();
  await expect(precioEnVivo).toBeDisabled();
  await guardar.click();
  await expect(guardado).toBeVisible();
  await aceptar.click();
  expect(operaciones.at(-2)).toEqual({
    nombre: "configurar_ventas_sorteo",
    datos: { p_rifa: id, p_permitir: false, p_precio: 10 },
  });

  await peligro.click();
  const eliminar = panel.getByRole("button", {
    name: "Eliminar rifa sin movimientos",
  });
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toBe("¿Eliminar esta rifa y sus premios?");
    await dialog.dismiss();
  });
  await eliminar.click();
  expect(
    operaciones.some((op) => op.nombre === "eliminar_rifa_sin_movimientos"),
  ).toBe(false);
  page.once("dialog", (dialog) => dialog.accept());
  await eliminar.click();
  await expect(
    panel.getByText(rifaConMovimientos, { exact: true }),
  ).toBeVisible();
  expect(operaciones.at(-1)).toEqual({
    nombre: "eliminar_rifa_sin_movimientos",
    datos: { p_rifa: id },
  });
  await panel.getByRole("button", { name: "Anular rifa", exact: true }).click();
  const anulacion = panel.getByRole("dialog", { name: "Anular rifa" });
  await expect(anulacion.getByLabel("Motivo de anulación")).toBeVisible();
  await anulacion.getByRole("button", { name: "Volver" }).click();
  await expect(anulacion).toHaveCount(0);
  expect(operaciones.slice(-2).map((op) => op.nombre)).toEqual([
    "eliminar_rifa_sin_movimientos",
    "resumen_anulacion",
  ]);

  // La revisión visual usa el contenido guardado en la simulación.
  ofertasGuardadas = operaciones[0].datos.p_ofertas;
  Object.assign(rifa, {
    nombre: "Rifa editada",
    regla_ganador: "persona",
    tipo_metodo_pago: "Otros",
    nombre_metodo_pago: "Transferencia",
    referencia_pago: "Cuenta de pruebas",
    disponibilidad_habilitada: true,
  });
  await page.reload();
  await page.getByRole("button", { name: /Rifa editada/ }).click();
  await page
    .getByRole("button", { name: "Configuración", exact: true })
    .click();
  await pagos.click();
  await expect(oferta.getByLabel("Precio de la oferta")).toHaveValue("25");
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
  for (const [ancho, dispositivo] of [
    [1280, "escritorio"],
    [820, "tablet"],
    [635, "compacto"],
    [390, "movil"],
    [320, "movil-estrecho"],
  ] as const) {
    await page.setViewportSize({ width: ancho, height: 900 });
    for (const [categoria, archivo] of [
      [general, "general"],
      [difusion, "difusion"],
      [pagos, "pagos"],
      [reglas, "reglas"],
      [peligro, "peligro"],
    ] as const) {
      await categoria.click();
      await expect(menu.getByRole("button", { pressed: true })).toHaveCount(1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(ancho);
      if (archivo === "pagos") {
        const opciones = panel.locator(".opcion-pago");
        await expect(opciones).toHaveCount(3);
        for (const opcion of await opciones.all()) {
          const tarjeta = (await opcion.boundingBox())!;
          expect(tarjeta.width).toBeGreaterThanOrEqual(tarjeta.height * 2);
        }
      }
      if (archivo === "difusion") {
        const mensaje = (await panel
          .getByRole("heading", { name: "Mensaje para compartir" })
          .boundingBox())!;
        const vistaPrevia = (await panel
          .getByRole("link", { name: "Vista previa" })
          .boundingBox())!;
        const informacion = (await panel
          .getByRole("heading", { name: "Información visible" })
          .boundingBox())!;
        const regenerar = (await panel
          .getByRole("button", { name: "Regenerar enlace" })
          .boundingBox())!;
        expect(
          mensaje.y - (vistaPrevia.y + vistaPrevia.height),
        ).toBeGreaterThanOrEqual(16);
        expect(regenerar.y).toBeGreaterThan(informacion.y + informacion.height);
      }
      if (
        dispositivo !== "movil-estrecho" &&
        (["general", "pagos", "difusion"].includes(archivo) ||
          dispositivo === "movil")
      ) {
        await panel.screenshot({
          path: info.outputPath(`${dispositivo}-oscuro-${archivo}.png`),
        });
      }
    }
  }
});
