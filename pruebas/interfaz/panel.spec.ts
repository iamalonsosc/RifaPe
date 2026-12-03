import { expect, test } from "@playwright/test";
import type { FuentesReportes } from "../../src/finanzas";

const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";

test.beforeEach(async ({ page }) => {
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const ruta = new URL(route.request().url()).pathname;
    if (ruta === "/auth/v1/token") {
      await route.fulfill({
        json: {
          access_token: token,
          refresh_token: "prueba",
          expires_in: 3600,
          token_type: "bearer",
          user: { id: usuario, email: "admin@example.invalid" },
        },
      });
    } else if (ruta === "/auth/v1/logout") {
      await route.fulfill({ status: 204 });
    } else if (ruta.endsWith("/perfil")) {
      await route.fulfill({ json: [{ id_perfil: usuario }] });
    } else if (ruta.endsWith("/rifa")) {
      await route.fulfill({
        json: Array.from({ length: 24 }, (_, i) => ({
          id_rifa: String(i),
          nombre: `Rifa comercial ${i + 1}`,
          estado: "activa",
          fecha_sorteo: new Date(Date.now() + 86400000).toISOString(),
          cantidad_numeros: 50,
        })),
      });
    } else if (ruta.endsWith("/fuentes_reportes")) {
      await route.fulfill({
        json: {
          generado: new Date().toISOString(),
          administradora: usuario,
          rifas: [],
          ventas: [],
          reservas: [],
          personas: [],
          lineas_venta: [],
          lineas_reserva: [],
          boletos: [],
          ajustes: [],
          pagos: [],
          devoluciones: [],
          compromisos: [],
          desembolsos: [],
          premios: [],
          costos: [],
          gastos: [],
          historial_gastos: [],
          extracciones: [],
          auditoria: [],
        } satisfies FuentesReportes,
      });
    } else {
      await route.fulfill({ json: [] });
    }
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(
    page.getByRole("heading", { name: "Resumen general" }),
  ).toBeVisible();
});

test("Panel de escritorio fijo, tooltips, ruta, tema persistido y cierre de sesión", async ({
  page,
}) => {
  const encabezado = page.getByRole("banner");
  const modulos = page.getByRole("navigation", { name: "Módulos" });
  const ruta = page.getByRole("navigation", { name: "Ruta de navegación" });
  const resumen = modulos.getByRole("button", { name: "Resumen", exact: true });
  const tema = encabezado.getByRole("button", { name: "Cambiar tema" });
  const cuenta = encabezado.getByRole("button", { name: "Menú de usuario" });
  await expect(resumen).toHaveAttribute("aria-current", "page");
  await expect(resumen.getByText("Resumen")).toBeVisible();
  await expect(page.locator(".panel-lateral")).toContainText(
    "Industrias Sanchez",
  );
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await expect(encabezado).toBeInViewport();
  await expect(resumen).toBeInViewport();

  await encabezado.getByRole("button", { name: "Contraer menú" }).click();
  await expect(resumen.getByText("Resumen")).toBeHidden();
  await resumen.hover();
  await expect(resumen.getByText("Resumen")).toBeVisible();
  await page.mouse.move(600, 110);
  await page.keyboard.press("Tab");
  await resumen.focus();
  await expect(resumen.getByText("Resumen")).toBeVisible();
  await encabezado.getByRole("button", { name: "Expandir menú" }).click();

  await modulos.getByRole("button", { name: "Rifas", exact: true }).click();
  await expect(ruta.locator("[aria-current]")).toHaveText("Rifas");
  await page.getByRole("button", { name: "Gestionar rifa" }).first().click();
  await expect(ruta.locator("[aria-current]")).toHaveText(/^Rifa comercial /);
  await modulos
    .getByRole("button", { name: "Participantes", exact: true })
    .click();
  await expect(ruta.locator("[aria-current]")).toHaveText("Participantes");
  await modulos.getByRole("button", { name: "Reportes", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Reportes", exact: true }),
  ).toBeVisible();
  await modulos.getByRole("button", { name: "Resumen", exact: true }).click();

  await expect(tema).toHaveAttribute("aria-pressed", "false");
  await tema.click();
  await expect(tema).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(tema).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".app")).toHaveCSS(
    "background-color",
    "rgb(16, 28, 23)",
  );
  await tema.click();
  await expect(page.locator(".app")).toHaveCSS(
    "background-color",
    "rgb(244, 247, 245)",
  );

  await cuenta.click();
  await expect(cuenta).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(cuenta).toBeFocused();
  await expect(cuenta).toHaveAttribute("aria-expanded", "false");
  await cuenta.click();
  const solicitud = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().includes("/auth/v1/logout"),
  );
  await encabezado.getByRole("button", { name: "Cerrar sesión" }).click();
  await solicitud;
  await expect(
    page.getByRole("heading", { name: "Iniciar sesión" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Iniciar sesión" }),
  ).toBeVisible();
});

test("Menú móvil accesible y ancho del panel en ambos temas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const encabezado = page.getByRole("banner");
  const abrir = encabezado.getByRole("button", { name: "Abrir menú" });
  const menu = page.getByRole("dialog", { name: "Menú de navegación" });
  await page.evaluate(() => window.scrollTo(0, 650));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await expect(encabezado).toBeInViewport();
  await abrir.click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("button", { name: "Cerrar menú" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(abrir).toBeFocused();
  await abrir.click();
  await menu
    .getByRole("button", { name: "Participantes", exact: true })
    .click();
  await expect(menu).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Participantes" }),
  ).toBeInViewport();
  await expect(
    page.getByRole("navigation", { name: "Ruta de navegación" }),
  ).toContainText("Participantes");
  await abrir.click();
  await expect(
    menu.getByRole("button", { name: "Participantes", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(menu).toBeHidden();
  await expect(
    encabezado.getByRole("button", { name: "Contraer menú" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Resumen" })
    .click();

  for (const tema of ["claro", "oscuro"]) {
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    for (const width of [320, 390, 768, 960, 961, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    if (tema === "claro")
      await encabezado.getByRole("button", { name: "Cambiar tema" }).click();
  }
});
