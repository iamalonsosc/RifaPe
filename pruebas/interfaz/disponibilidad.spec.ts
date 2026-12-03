import { test, expect } from "@playwright/test";

test("El enlace heredado de rifa consulta el mismo token sin iniciar sesión", async ({ page }) => {
  const token = "31f29e51-292a-41a2-8695-a9cd43bc2a9e";
  await page.route("**/functions/v1/consultar-boleto", async (route) => {
    expect(new URL(route.request().url()).origin).toBe(new URL(page.url()).origin);
    expect(route.request().postDataJSON()).toEqual({ token });
    await route.fulfill({ json: {
      tipo: "rifa", nombre: "Sorteo de diciembre", estado: "terminada",
      fecha: "2026-12-01T15:00:00Z", precio: 10, ofertas: [],
    } });
  });

  await page.goto("/rifa/" + token);
  await expect(page.getByRole("heading", { name: "Sorteo de diciembre" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rifa terminada" })).toBeVisible();
});

test("Precios, ofertas y premios pendientes en ambos temas y durante el sorteo", async ({ page }) => {
  const datos = {
    nombre: "Gran rifa navideña",
    estado: "activa",
    precio: 10 as number | undefined,
    precio_normal: 10 as number | undefined,
    precio_vigente: 10 as number | undefined,
    precio_en_vivo: undefined as number | undefined,
    descuento_en_vivo: undefined as number | undefined,
    ofertas: [
      { cantidad: 2, precio: 18, ahorro: 2, descuento: 10 },
      { cantidad: 3, precio: 25, ahorro: 5, descuento: 16.67 },
    ],
    admite_nuevas_ventas: true,
    premios_pendientes: undefined as number | undefined,
    numeros: [1, -2, 3, 4],
    premios: [{ orden: 1, nombre: "Canasta navideña" }, { orden: 2, nombre: "Premio sorpresa" }],
  };
  await page.route("**/functions/v1/consultar-disponibilidad", (route) =>
    route.fulfill({ json: datos }),
  );
  await page.addInitScript(() => localStorage.setItem("temaDisponibilidad", "claro"));
  await page.clock.install();
  await page.goto("/disponibilidad/31f29e51-292a-41a2-8695-a9cd43bc2a9e");
  const tarjeta = page.locator(".precio-publico").first();
  const importe = tarjeta.locator("strong");
  const ofertas = page.locator(".oferta-publica");
  const pendientes = page.locator(".premios-pendientes");
  const contacto = page.getByText(/Para adquirir un número/);
  await expect(importe).toHaveText(/S\/\s*10\.00/);
  await expect(tarjeta.getByText("1 oportunidad de ganar")).toBeVisible();
  await expect(ofertas.getByRole("heading", { name: "Ofertas especiales" })).toBeVisible();
  await expect(ofertas.getByRole("listitem")).toHaveCount(2);
  const paquete = ofertas.getByRole("listitem").filter({ hasText: "3 números" });
  await expect(paquete.locator("strong")).toHaveText(/S\/\s*25\.00/);
  await expect(paquete).toContainText(/Ahorras S\/\s*5\.00 \(16[,.]67\s*%\)/);

  for (const tema of ["claro", "oscuro"]) {
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    await expect(tarjeta).toHaveCSS("background-color", tema === "claro" ? "rgb(255, 253, 247)" : "rgb(28, 44, 35)");
    await expect(ofertas.locator("strong").first()).toHaveCSS("color", tema === "claro" ? "rgb(33, 89, 168)" : "rgb(140, 188, 255)");
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      const tamano = await importe.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(tamano).toBeGreaterThanOrEqual(width < 768 ? 24 : 26);
      expect(tamano).toBeLessThanOrEqual(28);
      expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
      const principal = (await tarjeta.boundingBox())!;
      const oferta = (await ofertas.boundingBox())!;
      expect(principal.width).toBeCloseTo(oferta.width, 1);
      if (width === 320) {
        expect(oferta.y).toBeGreaterThanOrEqual(principal.y + principal.height);
      } else {
        expect(oferta.y).toBe(principal.y);
        expect(oferta.height).toBe(principal.height);
      }
    }
    if (tema === "claro") await page.getByRole("button", { name: "Usar tema oscuro" }).click();
  }

  const ofertasActivas = datos.ofertas;
  datos.ofertas = [];
  await page.clock.fastForward(10100);
  await expect(ofertas).toHaveCount(0);
  expect((await tarjeta.boundingBox())!.width).toBe((await page.locator(".cifras-publicas").boundingBox())!.width);

  datos.precio = datos.precio_normal = datos.precio_vigente = undefined;
  await page.clock.fastForward(10100);
  await expect(tarjeta).toHaveCount(0);

  datos.estado = "en_sorteo";
  datos.precio = datos.precio_normal = datos.precio_vigente = 10;
  datos.admite_nuevas_ventas = false;
  datos.premios_pendientes = 2;
  datos.numeros = [-1, -2, -3, -4];
  await page.clock.fastForward(10100);
  await expect(page.getByText("Sorteo en vivo", { exact: true })).toBeVisible();
  await expect(importe).toHaveText(/S\/\s*10\.00/);
  await expect(contacto).toHaveCount(0);
  await expect(pendientes).toHaveText("2 premios por sortear");
  await expect(tarjeta.locator("del")).toHaveCount(0);

  datos.precio = datos.precio_vigente = datos.precio_en_vivo = 5;
  datos.descuento_en_vivo = 50;
  datos.admite_nuevas_ventas = true;
  datos.ofertas = ofertasActivas;
  datos.numeros[0] = 1;
  await page.clock.fastForward(10100);
  await expect(importe).toHaveText(/S\/\s*5\.00/);
  await expect(tarjeta.getByRole("heading", { name: "Precio en vivo" })).toBeVisible();
  await expect(tarjeta.getByText("Por número", { exact: true })).toBeVisible();
  await expect(importe).toHaveCSS("color", "rgb(165, 216, 171)");
  await expect(tarjeta.locator("del")).toHaveText(/S\/\s*10\.00/);
  await expect(tarjeta).toContainText(/50\s*% de descuento/);
  await expect(ofertas).toHaveCount(0);
  await expect(pendientes).toContainText("¡Todavía puedes participar!");
  await expect(contacto).toBeVisible();
  await expect(page.getByText("Canasta navideña")).toBeVisible();

  datos.premios_pendientes = 1;
  datos.admite_nuevas_ventas = false;
  await page.clock.fastForward(10100);
  await expect(pendientes).toHaveText("1 premio por sortear");
  await expect(contacto).toHaveCount(0);
  await expect(page.locator('.numeros-publicos [title="Disponible"]')).toHaveText("001");

  datos.estado = "terminada";
  datos.precio = 10;
  await page.clock.fastForward(10100);
  await expect(page.getByText(/Esta rifa ha finalizado/)).toBeVisible();
  await expect(tarjeta).toHaveCount(0);
  await expect(ofertas).toHaveCount(0);
  await expect(pendientes).toHaveCount(0);
  await expect(contacto).toHaveCount(0);
  await expect(page.getByText("Canasta navideña")).toBeVisible();
});

test("Consulta anónima, actualización, filtros y catálogo responsive", async ({
  page,
}) => {
  const token = "31f29e51-292a-41a2-8695-a9cd43bc2a9e";
  const premios = Array.from({ length: 50 }, (_, i) => ({
    orden: i + 1,
    nombre: i === 0 ? "Premio sorpresa" : "Premio " + (i + 1),
    sorpresa: i === 0,
  }));
  const datos = {
    metodo_pago: {tipo:"Yape",nombre:"Yape",referencia:"987654321"},
    nombre: "Rifa de noviembre",
    estado: "activa",
    numeros: Array.from({ length: 220 }, (_, i) => (i === 6 || i === 7 ? -(i+1) : i + 1)),
    reservados: [7],
    comprados_emitidos: [8],
    premios,
  };
  premios[1].nombre = "Dispensador de agua de vidrio con depósito de hielo y base metálica";
  let status = 200,
    consultas = 0;
  await page.route(
    "**/functions/v1/consultar-disponibilidad",
    async (route) => {
      consultas++;
      expect(new URL(route.request().url()).origin).toBe(new URL(page.url()).origin);
      expect(route.request().postDataJSON()).toEqual({ token });
      await route.fulfill({ status, json: status === 200 ? datos : null });
    },
  );
  await page.clock.install();
  await page.goto("/disponibilidad/" + token);
  await page.reload();
  await expect(page.getByRole("heading", { name: datos.nombre })).toBeVisible();
  await expect(page.locator("meta[name=robots]")).toHaveAttribute(
    "content",
    /noindex/,
  );
  await page.context().grantPermissions(["clipboard-read","clipboard-write"]);
  const copiarPago = page.getByRole("button", { name: "Copiar número de pago" });
  await expect(copiarPago).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(copiarPago).toHaveCSS("color", "rgb(89, 21, 114)");
  await copiarPago.hover();
  await expect(copiarPago).toHaveCSS("background-color", "rgb(244, 231, 250)");
  await copiarPago.click();
  await expect(page.getByRole("status")).toHaveText("Número de pago copiado correctamente");
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe("987654321");
  await page.clock.fastForward(3100);
  await expect(page.getByText("Número de pago copiado correctamente")).toHaveCount(0);
  const grid = page.locator(".numeros-publicos");
  const tema = page.getByRole("button",{name:/Usar tema/});
  const icono = page.locator(".marca svg");
  await expect(icono).toHaveCSS("color","rgb(213, 220, 149)");
  await expect(icono).toHaveCSS("background-color","rgb(54, 89, 62)");
  const siguiente = (await tema.innerText()).endsWith("oscuro") ? "oscuro" : "claro";
  await tema.click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-tema",siguiente);
  await expect(copiarPago).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(copiarPago).toHaveCSS("color", "rgb(89, 21, 114)");
  await expect(icono).toHaveCSS("color","rgb(213, 220, 149)");
  await expect(grid.locator('[title="Reservado"]')).toHaveText("007");
  await expect(grid.locator(".comprado")).toHaveText("008");
  await expect(grid.locator("span")).toHaveCount(150);
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(grid.getByText("220", { exact: true })).toBeVisible();
  const tarjetas = page.locator(".catalogo-premios article");
  for (const width of [320, 390, 412, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const primera = await tarjetas.nth(0).boundingBox();
    const segunda = await tarjetas.nth(1).boundingBox();
    if (width < 768) {
      expect(segunda!.y).toBeGreaterThanOrEqual(primera!.y + primera!.height);
    } else if (width === 1280) {
      expect(segunda!.y).toBe(primera!.y);
    }
    expect((await tarjetas.first().locator("img").boundingBox())!.width).toBeGreaterThanOrEqual(76);
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
  }
  const buscar = page.getByRole("searchbox");
  for (const n of ["007", "7"]) {
    await buscar.fill(n);
    await expect(grid.locator(".ocupado")).toHaveText("007");
  }
  await page.getByLabel("Mostrar solo números disponibles").check();
  await expect(page.getByText(/No encontramos números/)).toBeVisible();
  await page.getByRole("button", { name: "Ver los 50 premios" }).click();
  await expect(page.locator(".catalogo-premios article")).toHaveCount(50);
  await expect(page.locator(".catalogo-premios img")).toHaveAttribute(
    "src",
    "/regalo-sorpresa.svg",
  );
  datos.numeros[6] = 7;
  datos.reservados = [];
  await page.clock.fastForward(10100);
  await expect(grid.locator(".libre")).toHaveText("007");
  await expect(buscar).toHaveValue("7");
  await expect(page.locator(".catalogo-premios article")).toHaveCount(50);
  // La pestaña oculta suspende la consulta y volver al frente la reanuda.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const previas = consultas;
  await page.clock.fastForward(30000);
  expect(consultas).toBe(previas);
  status = 503;
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("alert")).toContainText("desactualizados");
  await expect(grid.locator(".libre")).toHaveText("007");
  datos.premios = [];
  datos.numeros = [-1, -2];
  status = 200;
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByText(/serán anunciados/)).toBeVisible();
  await expect(page.getByText(/Todos los números de esta rifa/)).toBeVisible();
  Reflect.deleteProperty(datos, "premios");
  datos.estado = "terminada";
  await page.clock.fastForward(10100);
  await expect(page.getByText(/Esta rifa ha finalizado/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Premios de la rifa" }),
  ).toHaveCount(0);
  datos.estado = "anulada";
  await page.clock.fastForward(10100);
  await expect(page.getByText(/Esta rifa ha sido cancelada/)).toBeVisible();
  status = 404;
  await page.clock.fastForward(10100);
  await expect(
    page.getByRole("heading", { name: /Este enlace ya no/ }),
  ).toBeVisible();
  await expect(page.getByText(datos.nombre)).toHaveCount(0);
});
