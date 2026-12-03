import { expect, test, type Page } from "@playwright/test";
import type { Rifa } from "../../src/datos";

const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const ahora = new Date("2026-07-01T03:00:00Z"); // 30 de junio en Lima
const base = {
  estado: "activa",
  fecha_sorteo: "2026-05-20T20:00:00Z",
  fecha_creacion: "2026-05-01T20:00:00Z",
  cantidad_numeros: 150,
  precio_numero: 5,
  imagen_premio_url: null,
};
type RifaPrueba = Pick<Rifa, keyof typeof base | "id_rifa" | "nombre"> &
  Partial<Pick<Rifa, "token_disponibilidad" | "disponibilidad_habilitada">>;
const alfa: RifaPrueba = {
  ...base,
  id_rifa: "alfa",
  nombre: "Feria Alfa",
  fecha_sorteo: "2026-07-01T02:00:00Z",
  fecha_creacion: "2026-06-29T15:00:00Z",
  imagen_premio_url: "/plin.png",
  token_disponibilidad: "publica-alfa",
  disponibilidad_habilitada: true,
};
const beta: RifaPrueba = {
  ...base,
  id_rifa: "beta",
  nombre: "Feria Beta",
  fecha_sorteo: "2026-07-01T05:00:00Z",
  fecha_creacion: "2026-06-15T15:00:00Z",
  token_disponibilidad: "publica-beta",
  disponibilidad_habilitada: false,
};
const enSorteo = {
  ...base,
  id_rifa: "vivo",
  nombre: "Feria en vivo",
  estado: "en_sorteo",
};
const terminada = {
  ...base,
  id_rifa: "fin",
  nombre: "Feria terminada",
  estado: "terminada",
};
const anulada = {
  ...base,
  id_rifa: "anulada",
  nombre: "Feria anulada",
  estado: "anulada",
};

async function iniciar(
  page: Page,
  rifas: RifaPrueba[],
  {
    retenerConsulta = false,
    resumen = [{ id_rifa: "alfa", vendidos: 60, reservados: 15, disponibles: 75 }] as object[],
  } = {},
) {
  await page.clock.setFixedTime(ahora);
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      {
        sub: usuario,
        exp: Math.floor(Math.max(Date.now(), ahora.getTime()) / 1000) + 3600,
      },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  let responder!: (error: boolean) => void;
  const primeraConsulta = new Promise<boolean>((resolver) => {
    responder = resolver;
  });
  let primera = true;
  const creaciones: object[] = [];
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const ruta = new URL(route.request().url()).pathname;
    switch (ruta.split("/").at(-1)) {
      case "token":
        return route.fulfill({
          json: {
            access_token: token,
            refresh_token: "prueba",
            expires_in: 3600,
            token_type: "bearer",
            user: { id: usuario, email: "admin@example.invalid" },
          },
        });
      case "perfil":
        return route.fulfill({ json: [{ id_perfil: usuario }] });
      case "rifa":
        if (primera && retenerConsulta) {
          primera = false;
          if (await primeraConsulta)
            return route.fulfill({
              status: 400,
              json: { message: "Consulta temporalmente indisponible" },
            });
        }
        return route.fulfill({ json: rifas });
      case "vw_resumen_rifa":
        return route.fulfill({ json: resumen });
      case "guardar_rifa_ofertas": {
        const payload = route.request().postDataJSON();
        creaciones.push(payload);
        rifas.push({
          ...base,
          id_rifa: "nueva",
          nombre: payload.p_nombre,
          precio_numero: payload.p_precio,
          fecha_sorteo: payload.p_fecha,
        });
        return route.fulfill({ json: "nueva" });
      }
      default:
        return route.fulfill({ json: [] });
    }
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await abrirBiblioteca(page);
  return { responder, creaciones };
}

async function abrirBiblioteca(page: Page) {
  await page
    .getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Rifas", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Mis rifas" })).toBeVisible();
}

test("Biblioteca combina filtros, orden y paginación con indicadores globales y vista persistente", async ({
  page,
}) => {
  const adicionales = Array.from({ length: 21 }, (_, i) => ({
    ...base,
    id_rifa: "adicional-" + i,
    nombre: "Rifa de prueba " + String(i + 1).padStart(2, "0"),
  }));
  await iniciar(page, [
    beta,
    alfa,
    enSorteo,
    terminada,
    anulada,
    ...adicionales,
  ]);
  const fichas = page.getByRole("article");
  const indicadores = page.getByRole("group", {
    name: "Indicadores de estados",
  });
  const activas = indicadores.getByRole("button", { name: "Activas 23" });
  const estado = page.getByLabel("Estado", { exact: true });
  const buscar = page.getByRole("textbox", { name: "Buscar por nombre" });
  const fechas = page.getByLabel("Fecha del sorteo", { exact: true });
  const ordenar = page.getByLabel("Ordenar por");
  const lista = page.getByRole("button", { name: "Lista", exact: true });
  await expect(
    indicadores.getByRole("button", { name: "Todas las rifas 26" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(fichas).toHaveCount(12);
  await expect(fichas.first()).toHaveAccessibleName(alfa.nombre);
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(page.getByText("Página 2 de 3")).toBeVisible();
  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(page.getByText("Página 1 de 3")).toBeVisible();
  await lista.click();
  await expect(fichas).toHaveCount(20);
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(fichas).toHaveCount(6);
  await activas.click();
  await expect(estado).toHaveValue("activa");
  await expect(page.getByText("Página 1 de 2")).toBeVisible();
  await buscar.fill("fERIA");
  await expect(fichas).toHaveCount(2);
  await expect(activas).toHaveAttribute("aria-pressed", "true");
  await fechas.selectOption("mes");
  await expect(fichas).toHaveCount(1);
  await expect(fichas.first()).toHaveAccessibleName(alfa.nombre);
  await fechas.selectOption("anterior");
  await expect(
    page.getByRole("heading", { name: "Ningún resultado encontrado" }),
  ).toBeVisible();
  await fechas.selectOption("anio");
  await expect(fichas).toHaveCount(2);
  await ordenar.selectOption("antiguas");
  await expect(fichas.first()).toHaveAccessibleName(beta.nombre);
  await ordenar.selectOption("nombreAsc");
  await expect(fichas.first()).toHaveAccessibleName(alfa.nombre);
  await ordenar.selectOption("nombreDesc");
  await expect(fichas.first()).toHaveAccessibleName(beta.nombre);
  await ordenar.selectOption("proximos");
  await expect(fichas.first()).toHaveAccessibleName(beta.nombre);
  await fechas.selectOption("rango");
  await page.getByLabel("Desde", { exact: true }).fill("2026-06-30");
  await page.getByLabel("Hasta", { exact: true }).fill("2026-06-30");
  await expect(fichas).toHaveCount(1);
  await expect(fichas.first()).toHaveAccessibleName(alfa.nombre);
  await page.getByLabel("Hasta", { exact: true }).fill("2026-06-29");
  await expect(page.getByRole("alert")).toContainText("La fecha final");
  await page.getByLabel("Hasta", { exact: true }).fill("2026-06-30");
  await page.getByRole("button", { name: "Tarjetas", exact: true }).click();
  await expect(buscar).toHaveValue("fERIA");
  await expect(fechas).toHaveValue("rango");
  await expect(ordenar).toHaveValue("proximos");
  await expect(estado).toHaveValue("activa");
  await expect(fichas).toHaveCount(1);
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(buscar).toBeFocused();
  await expect(buscar).toHaveValue("");
  await estado.selectOption("terminada");
  await expect(
    indicadores.getByRole("button", { name: "Terminadas 1" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Limpiar filtros" }).click();
  await expect(estado).toHaveValue("");
  await lista.click();
  await page.reload();
  await abrirBiblioteca(page);
  await expect(lista).toHaveAttribute("aria-pressed", "true");
  await expect(fichas).toHaveCount(20);
});

test("Biblioteca usa los accesos por estado y se adapta en ambos temas", async ({
  page,
}, info) => {
  await iniciar(page, [alfa, beta, enSorteo, terminada, anulada]);
  const ficha = (nombre: string) => page.getByRole("article", { name: nombre });
  const activa = ficha(alfa.nombre);
  await expect(activa).toContainText("Fecha vencida");
  await expect(activa).toContainText("60 de 150 números vendidos");
  await expect(activa).toContainText("40% vendido");
  await expect(activa).toContainText("15 reservados");
  await expect(activa).toContainText("75 disponibles");
  await expect(activa.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "60",
  );
  await expect(
    activa.getByRole("link", { name: "Página pública" }),
  ).toHaveAttribute("href", new URL("/disponibilidad/publica-alfa", page.url()).href);
  const imagen = activa.locator("img");
  await expect
    .poll(() => imagen.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const opacidadEsquina = await imagen.evaluate((img: HTMLImageElement) => {
    const lienzo = document.createElement("canvas");
    const contexto = lienzo.getContext("2d")!;
    contexto.drawImage(img, 0, 0);
    return contexto.getImageData(0, 0, 1, 1).data[3];
  });
  expect(opacidadEsquina).toBe(0);
  await expect(imagen).toHaveCSS("object-fit", "contain");
  await expect(
    ficha(beta.nombre).locator(".biblioteca-ilustracion"),
  ).toBeVisible();
  await expect(ficha(beta.nombre).getByRole("link")).toHaveCount(0);
  await expect(ficha(anulada.nombre).getByRole("button")).toHaveCount(1);
  await activa.getByRole("button", { name: "Gestionar rifa" }).click();
  const premios = page.getByRole("button", { name: "Premios", exact: true });
  const sorteo = page.getByRole("button", { name: "Sorteo", exact: true });
  const volver = page.getByRole("button", { name: "Volver a rifas" });
  const ventas = page.getByRole("button", { name: "Gestionar ventas" });
  await expect(ventas).toBeVisible();
  await expect(premios).toHaveAttribute("aria-pressed", "true");
  await volver.click();
  await ficha(beta.nombre).getByRole("button", { name: "Gestionar rifa" }).click();
  await expect(page.getByRole("link", { name: "Página pública" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copiar enlace" })).toHaveCount(0);
  await volver.click();
  await ficha(enSorteo.nombre)
    .getByRole("button", { name: "Consultar detalles" })
    .click();
  await expect(premios).toHaveAttribute("aria-pressed", "true");
  const cabeceraVivo = page.getByRole("region", { name: enSorteo.nombre });
  await expect(cabeceraVivo.getByText("En sorteo", { exact: true })).toBeVisible();
  await expect(cabeceraVivo.locator(".biblioteca-ilustracion")).toBeVisible();
  await expect(cabeceraVivo.getByText("Desglose de números incompleto.")).toBeVisible();
  await expect(ventas).toHaveCount(0);
  await volver.click();
  await ficha(enSorteo.nombre)
    .getByRole("button", { name: "Continuar sorteo" })
    .click();
  await expect(sorteo).toHaveAttribute("aria-pressed", "true");
  await volver.click();
  await ficha(terminada.nombre)
    .getByRole("button", { name: "Consultar resultados" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Ganadores", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: terminada.nombre }).getByText("Terminada", { exact: true })).toBeVisible();
  await expect(ventas).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Iniciar sorteo oficial" }),
  ).toHaveCount(0);
  await volver.click();
  await ficha(anulada.nombre)
    .getByRole("button", { name: "Ver detalles" })
    .click();
  await expect(premios).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: anulada.nombre }).getByText("Anulada", { exact: true })).toBeVisible();
  await expect(ventas).toHaveCount(0);
  await volver.click();
  for (const tema of ["claro", "oscuro"]) {
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    for (const vista of ["Tarjetas", "Lista"]) {
      await page.getByRole("button", { name: vista, exact: true }).click();
      for (const ancho of [320, 390, 768, 1280, 1600]) {
        await page.setViewportSize({ width: ancho, height: 900 });
        const registro = page.locator(".biblioteca-registro");
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(ancho);
        const columnas =
          vista === "Lista"
            ? 1
            : { 320: 1, 390: 1, 768: 2, 1280: 3, 1600: 4 }[ancho];
        await expect
          .poll(() =>
            registro.evaluate(
              (el) =>
                getComputedStyle(el).gridTemplateColumns.split(" ").length,
            ),
          )
          .toBe(columnas);
        if (
          (tema === "claro" && vista === "Tarjetas" && ancho === 1600) ||
          (tema === "oscuro" && vista === "Lista" && ancho === 390)
        ) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({
            path: info.outputPath(`biblioteca-${tema}.png`),
            fullPage: true,
          });
        }
      }
    }
    if (tema === "claro")
      await page.getByRole("button", { name: "Cambiar tema" }).click();
  }
});

test("Biblioteca distingue carga, error recuperable, cuenta vacía y creación", async ({
  page,
}) => {
  const { responder, creaciones } = await iniciar(page, [], {
    retenerConsulta: true,
  });
  await expect(page.getByRole("status")).toContainText("Cargando rifas");
  await expect(page.getByText("Aún no tienes rifas")).toHaveCount(0);
  responder(true);
  await expect(page.getByRole("alert")).toContainText(
    "No se pudieron consultar las rifas",
  );
  await expect(page.getByText("Aún no tienes rifas")).toHaveCount(0);
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(
    page.getByRole("heading", { name: "Aún no tienes rifas" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Nueva rifa", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nueva rifa" })).toBeVisible();
  await page.getByRole("button", { name: "← Volver", exact: true }).click();
  await page.getByRole("button", { name: "Crear mi primera rifa" }).click();
  await page
    .getByLabel("Nombre", { exact: true })
    .fill("Nueva rifa de la biblioteca");
  await page.getByLabel("Precio por número (S/)").fill("5");
  await page.getByLabel("Fecha y hora de la rifa").fill("2026-07-02T19:30");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Nueva rifa de la biblioteca" }),
  ).toBeVisible();
  expect(creaciones).toEqual([
    expect.objectContaining({
      p_rifa: null,
      p_nombre: "Nueva rifa de la biblioteca",
      p_fecha: "2026-07-02T19:30:00-05:00",
    }),
  ]);
  await page.getByRole("button", { name: "Volver a rifas" }).click();
  await page.getByRole("button", { name: "Anuladas 0" }).click();
  await expect(
    page.getByRole("heading", { name: "No hay rifas en este estado" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Limpiar filtros" }).click();
  await expect(
    page.getByRole("article", { name: "Nueva rifa de la biblioteca" }),
  ).toBeVisible();
});

test("La ficha conserva el trabajo al plegar y el contexto al volver", async ({
  page,
  context,
}, info) => {
  const rifa = {
    ...alfa,
    nombre: "Feria Alfa " + "SorteoComunitariodeFinDeAño".repeat(3),
    cantidad_numeros: 100_000,
    token_consulta: "ficha-publica-alfa",
    token_disponibilidad: "31f29e51-292a-41a2-8695-a9cd43bc2a9e",
  };
  const otras = Array.from({ length: 21 }, (_, i) => ({
    ...beta,
    id_rifa: "feria-" + i,
    nombre: "Feria " + i,
  }));
  await iniciar(page, [rifa, ...otras, enSorteo, terminada, anulada], {
    resumen: [{ id_rifa: rifa.id_rifa, vendidos: "40000", reservados: 15000, disponibles: 45000 }],
  });
  let consultasPremios = 0;
  await page.route("**/rest/v1/vw_premios_rifa?**", (route) => {
    consultasPremios++;
    return route.fulfill({ json: [] });
  });
  await page.route("**/rest/v1/numero_rifa?**", (route) =>
    route.fulfill({
      json: [{ id_numero_rifa: "uno", id_rifa: rifa.id_rifa, numero: 1, estado: "disponible" }],
    }),
  );
  await page.route("**/rest/v1/rpc/cotizar_compra", (route) =>
    route.fulfill({ json: { total: 5, ofertas: [] } }),
  );
  await context.route("**/functions/v1/consultar-disponibilidad", (route) => {
    expect(route.request().postDataJSON()).toEqual({ token: rifa.token_disponibilidad });
    return route.fulfill({
      json: { nombre: rifa.nombre, estado: rifa.estado, fecha: rifa.fecha_sorteo, precio: 5, numeros: [1, -2, 3], ofertas: [] },
    });
  });
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await page.getByRole("textbox", { name: "Buscar por nombre" }).fill("Feria");
  await page.getByLabel("Estado", { exact: true }).selectOption("activa");
  await page.getByLabel("Ordenar por").selectOption("nombreAsc");
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("article", { name: rifa.nombre }).getByRole("button", { name: "Gestionar rifa" }).click();
  const cabecera = page.getByRole("region", { name: rifa.nombre });
  const pestanas = page.getByRole("navigation", { name: "Módulos de la rifa" });
  const contraer = cabecera.getByRole("button", { name: "Contraer cabecera" });
  const expandir = cabecera.getByRole("button", { name: "Expandir cabecera" });
  await expect(cabecera.getByRole("heading", { level: 1 })).toHaveText(rifa.nombre);
  await expect(cabecera.getByText("Activa", { exact: true })).toBeVisible();
  await expect(cabecera.getByText("Fecha vencida")).toBeVisible();
  await expect(cabecera.getByRole("img")).toHaveCSS("object-fit", "contain");
  await expect(cabecera.getByText("Premios registrados").locator("..")).toContainText("0");
  await expect(cabecera.getByText("40% vendido")).toBeVisible();
  await expect(cabecera.getByText("Desglose de números incompleto.")).toHaveCount(0);
  await expect(cabecera.locator('.rifa-progreso-barra [data-tipo="reservados"]')).toHaveAttribute("style", "width: 15%;");

  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const tema of ["claro", "oscuro"]) {
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 320 || (tema === "claro" && width === 1440)) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: info.outputPath(`ficha-${tema}-${width}.png`) });
      }
    }
    if (tema === "claro") await page.getByRole("button", { name: "Cambiar tema" }).click();
  }

  await page.setViewportSize({ width: 320, height: 700 });
  const copiar = cabecera.getByRole("button", { name: "Copiar enlace" });
  await copiar.scrollIntoViewIfNeeded();
  const posicion = () => cabecera.evaluate((el) => ({
    alto: el.getBoundingClientRect().height,
    desplazamiento: window.scrollY,
  }));
  const antesDeCopiar = await posicion();
  const url = new URL("/disponibilidad/" + rifa.token_disponibilidad, page.url()).href;
  await page.evaluate(() => Object.defineProperty(navigator.clipboard, "writeText", {
    configurable: true,
    value: () => Promise.reject(Error("Prueba de permiso denegado")),
  }));
  await copiar.click();
  const copiaManual = page.getByRole("dialog", { name: "Copiar enlace de disponibilidad" });
  const campoEnlace = copiaManual.getByRole("textbox", { name: "Enlace de disponibilidad" });
  await expect(campoEnlace).toHaveValue(url);
  await expect(campoEnlace).toBeFocused();
  await expect(campoEnlace).toHaveJSProperty("selectionEnd", url.length);
  await copiaManual.getByRole("button", { name: "Cerrar" }).click();
  await expect(copiaManual).toBeHidden();
  expect(await posicion()).toEqual(antesDeCopiar);
  await expect(cabecera.getByRole("status")).toBeEmpty();

  await page.evaluate(() => Object.defineProperty(navigator.clipboard, "writeText", {
    configurable: true,
    value: () => new Promise<void>(() => {}),
  }));
  await copiar.click();
  await expect(cabecera.getByRole("button", { name: "Copiando…" })).toBeDisabled();
  await expect(cabecera.getByRole("status")).toHaveText("Copiando…");
  expect(await posicion()).toEqual(antesDeCopiar);
  await expect(campoEnlace).toHaveValue(url);
  await expect(campoEnlace).toHaveJSProperty("selectionEnd", url.length);
  await copiaManual.getByRole("button", { name: "Cerrar" }).click();
  await expect(copiaManual).toBeHidden();

  await page.evaluate(() => Reflect.deleteProperty(navigator.clipboard, "writeText"));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await copiar.click();
  await expect(cabecera.getByRole("status")).toHaveText("Enlace copiado.");
  const copiado = cabecera.getByRole("button", { name: "Copiado", exact: true });
  await expect(copiado).toBeVisible();
  expect(await posicion()).toEqual(antesDeCopiar);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  const [publica] = await Promise.all([
    page.waitForEvent("popup"),
    cabecera.getByRole("link", { name: "Página pública" }).click(),
  ]);
  await expect(publica).toHaveURL(url);
  await expect(publica.getByRole("heading", { name: rifa.nombre })).toBeVisible();
  await expect(publica.getByRole("heading", { name: "Consulta de números" })).toBeVisible();
  await publica.close();
  await page.setViewportSize({ width: 1440, height: 900 });

  await cabecera.getByRole("button", { name: "Gestionar ventas" }).click();
  const numero = page.getByRole("button", { name: "Número 1, disponible", exact: true });
  await numero.click();
  const antesDePlegar = consultasPremios;
  const altoExpandida = (await cabecera.boundingBox())!.height;
  await contraer.click();
  await expect(expandir).toHaveAttribute("aria-expanded", "false");
  await expect(copiado).toHaveCount(0);
  expect((await cabecera.boundingBox())!.height).toBeLessThan(altoExpandida / 2);
  await page.screenshot({ path: info.outputPath("ficha-oscuro-contraida.png") });
  await expect(numero).toHaveAttribute("aria-pressed", "true");
  await expect(pestanas.getByRole("button", { name: "Números y ventas" })).toHaveAttribute("aria-pressed", "true");
  await expandir.click();
  await expect(numero).toHaveAttribute("aria-pressed", "true");
  expect(consultasPremios).toBe(antesDePlegar);

  for (const nombre of ["Boletos", "Sorteo", "Configuración", "Premios"]) {
    const tab = pestanas.getByRole("button", { name: nombre, exact: true });
    await tab.focus();
    await page.keyboard.press("Enter");
    await expect(tab).toHaveAttribute("aria-pressed", "true");
    if (nombre === "Configuración") {
      const input = page.getByLabel("Nombre de la rifa", { exact: true });
      await input.fill("Borrador de la configuración");
      await contraer.click();
      await expandir.click();
      await expect(input).toHaveValue("Borrador de la configuración");
    }
  }
  await page.getByRole("button", { name: "Volver a rifas" }).click();
  await expect(page.getByRole("textbox", { name: "Buscar por nombre" })).toHaveValue("Feria");
  await expect(page.getByLabel("Estado", { exact: true })).toHaveValue("activa");
  await expect(page.getByLabel("Ordenar por")).toHaveValue("nombreAsc");
  await expect(page.getByText("Página 2 de 2")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lista", exact: true })).toHaveAttribute("aria-pressed", "true");
});
