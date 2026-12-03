import { expect, test, type Page } from "@playwright/test";
import type { Premio } from "../../src/datos";

const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const foto =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=";
const largo =
  "Álbum con un nombre muy largo para comprobar el alto de la tarjeta incluso cuando se presenta en una pantalla pequeña";
const datos = (cantidad: number): Premio[] =>
  Array.from({ length: cantidad }, (_, i) => ({
    id_premio_rifa: String(i + 1),
    orden_sorteo: 1 + i * 2,
    nombre: i === 0 ? largo : `Premio ${i + 1}`,
    descripcion: null,
    imagen_url:
      i === 0 ? foto : i === 1 ? "/premio-foto-inexistente.png" : null,
    estado: "pendiente",
    numero_extraccion_ganadora: i < 4 ? i + 1 : 1,
    es_sorpresa: i === 0 || i === 2,
    prioridad: i === 0 ? 1 : null,
  }));

async function abrir(
  page: Page,
  iniciales: Premio[],
  opciones: { estado?: string; errorConsulta?: boolean } = {},
) {
  let premios = iniciales;
  let fallar = opciones.errorConsulta;
  let errorGuardar = false;
  const llamadas: string[] = [];
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const recurso = new URL(route.request().url()).pathname.split("/").at(-1)!;
    switch (recurso) {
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
      case "user":
        return route.fulfill({
          json: { id: usuario, email: "admin@example.invalid" },
        });
      case "perfil":
        return route.fulfill({ json: [{ id_perfil: usuario }] });
      case "rifa":
        return route.fulfill({
          json: [
            {
              id_rifa: "rifa",
              nombre: "Rifa de premios",
              estado: opciones.estado ?? "activa",
              fecha_sorteo: "2030-12-02T20:00:00Z",
              fecha_creacion: "2026-12-01T20:00:00Z",
              cantidad_numeros: 150,
              precio_numero: 5,
            },
          ],
        });
      case "vw_resumen_rifa":
        return route.fulfill({
          json: [
            { id_rifa: "rifa", vendidos: 0, reservados: 0, disponibles: 150 },
          ],
        });
      case "vw_premios_rifa":
        if (fallar) {
          fallar = false;
          return route.fulfill({
            status: 400,
            json: { message: "Consulta fuera de servicio" },
          });
        }
        return route.fulfill({ json: premios });
      case "guardar_premio":
      case "guardar_premio_con_prioridad": {
        llamadas.push(recurso);
        if (errorGuardar) {
          errorGuardar = false;
          return route.fulfill({
            status: 400,
            json: { message: "No se pudo guardar el premio" },
          });
        }
        const f = route.request().postDataJSON();
        const original = premios.find((p) => p.id_premio_rifa === f.p_premio);
        const desde = original?.orden_sorteo ?? Infinity;
        const hasta = f.p_orden;
        premios = premios
          .filter((p) => p !== original)
          .map((p) => ({
            ...p,
            orden_sorteo:
              p.orden_sorteo >= Math.min(desde, hasta) &&
              p.orden_sorteo <= Math.max(desde, hasta)
                ? p.orden_sorteo + (desde > hasta ? 1 : -1)
                : p.orden_sorteo,
          }));
        premios.push({
          id_premio_rifa: f.p_premio ?? "alta",
          orden_sorteo: hasta,
          nombre: f.p_nombre,
          es_sorpresa: f.p_sorpresa,
          descripcion: f.p_descripcion,
          imagen_url: f.p_imagen,
          numero_extraccion_ganadora: f.p_extraccion,
          estado: "pendiente",
          prioridad: f.p_prioridad ?? original?.prioridad ?? null,
        });
        premios.sort((a, b) => a.orden_sorteo - b.orden_sorteo);
        return route.fulfill({ json: null });
      }
      case "eliminar_premio":
        llamadas.push(recurso);
        premios = premios.filter(
          (p) => p.id_premio_rifa !== route.request().postDataJSON().p_premio,
        );
        return route.fulfill({ json: null });
      default:
        if (route.request().url().includes("/storage/v1/object/")) {
          if (route.request().method() === "POST")
            return route.fulfill({ json: { Key: recurso } });
          return route.fulfill({
            contentType: "image/png",
            body: Buffer.from(foto.split(",")[1], "base64"),
          });
        }
        return route.fulfill({ json: [] });
    }
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page
    .getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Rifas", exact: true })
    .click();
  await page
    .getByRole("article", { name: "Rifa de premios", exact: true })
    .getByRole("button", { name: /^(Gestionar rifa|Ver detalles)$/ })
    .click();
  await page.getByRole("button", { name: "Premios", exact: true }).click();
  return {
    llamadas,
    fallarGuardado: () => {
      errorGuardar = true;
    },
  };
}

test("Catálogo de 55 premios conserva búsqueda, filtro y vista, con ambos temas y tres tamaños", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1640, height: 950 });
  await abrir(page, datos(55));
  const catalogo = page.locator(".premios-catalogo");
  const filas = catalogo.getByRole("listitem");
  await expect(filas).toHaveCount(55);
  await expect(filas.first().getByRole("heading")).toHaveAttribute(
    "title",
    largo,
  );
  await expect(filas.first().locator(".premio-foto img")).toHaveCSS(
    "object-fit",
    "contain",
  );
  await expect(filas.first().locator(".premio-foto img")).toHaveJSProperty(
    "naturalWidth",
    1,
  );
  await expect(filas.nth(1).getByLabel("Imagen no disponible")).toBeVisible();
  await expect(filas.nth(2).locator(".premio-foto img")).toHaveAttribute(
    "src",
    "/regalo-sorpresa.svg",
  );
  for (const seleccion of [
    "primera selección",
    "segunda selección",
    "tercera selección",
    "selección 4",
  ]) {
    await expect(
      catalogo.getByText(new RegExp(seleccion)).first(),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Contraer cabecera" }).click();
  await page.screenshot({
    path: test.info().outputPath("premios-tarjetas-claro.png"),
    animations: "disabled",
  });
  for (const [ancho, columnas] of [
    [1640, 4],
    [1080, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width: ancho, height: 950 });
    const reticula = await catalogo.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
    );
    expect(reticula).toBe(columnas);
    if (ancho === 390) {
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(ancho);
    }
  }
  await page.setViewportSize({ width: 1280, height: 950 });
  const buscador = page.getByRole("searchbox", {
    name: "Buscar premios por nombre",
  });
  const filtro = page.getByLabel("Filtrar premios");
  await buscador.fill("album");
  await filtro.selectOption("sorpresa");
  await expect(filas).toHaveCount(1);
  await page.getByRole("button", { name: "Vista de lista" }).click();
  await expect(filas).toHaveCount(1);
  await expect(buscador).toHaveValue("album");
  await expect(filtro).toHaveValue("sorpresa");
  await filtro.selectOption("sorteado");
  await expect(page.getByText("No hay premios que coincidan")).toBeVisible();
  await page
    .getByRole("button", { name: "Limpiar búsqueda y filtros" })
    .click();
  await expect(filas).toHaveCount(55);
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
  await expect(filas.first()).toHaveCSS("background-color", "rgb(27, 44, 35)");
  await page.reload();
  await page
    .getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Rifas", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Gestionar rifa", exact: true })
    .click();
  await page.getByRole("button", { name: "Premios", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Vista de lista" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await filas.first().evaluate((fila) => fila.scrollIntoView({ block: "center" }));
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: test.info().outputPath("premios-lista-oscuro-movil.png"),
  });
});

test("Recupera la consulta, registra, conserva un borrador fallido y confirma la eliminación", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { llamadas, fallarGuardado } = await abrir(page, [], {
    errorConsulta: true,
  });
  await expect(page.getByRole("alert")).toContainText(
    "Consulta fuera de servicio",
  );
  await expect(page.getByText("Aún no hay premios registrados")).toHaveCount(0);
  await page.getByRole("button", { name: "Reintentar" }).click();
  const alta = page.getByRole("button", { name: "Agregar primer premio" });
  await alta.click();
  const panel = page.getByRole("dialog", { name: "Agregar premio" });
  const nombre = panel.getByLabel("Nombre del premio");
  await expect(nombre).toBeFocused();
  await nombre.fill("Canasta");
  await panel.getByLabel("Selección ganadora", { exact: true }).fill("3");
  await panel.getByLabel("Foto del premio", { exact: false }).setInputFiles({
    name: "premio-transparente.png",
    mimeType: "image/png",
    buffer: Buffer.from(foto.split(",")[1], "base64"),
  });
  await expect(panel.locator(".premio-foto img")).toHaveAttribute(
    "src",
    /^blob:/,
  );
  await expect(
    panel.getByText("Selección 2 · No determina al ganador."),
  ).toBeVisible();
  await expect(panel.getByText("Selección 3 · Ganador.")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("premios-panel-edicion.png"),
  });
  await page.keyboard.press("Escape");
  const descartar = page.getByRole("dialog", {
    name: "¿Descartar los cambios?",
  });
  await expect(
    descartar.getByRole("button", { name: "Seguir editando" }),
  ).toBeFocused();
  await descartar.getByRole("button", { name: "Seguir editando" }).click();
  await expect(nombre).toHaveValue("Canasta");
  fallarGuardado();
  await panel.getByRole("button", { name: "Guardar premio" }).click();
  await expect(panel.getByRole("status")).toHaveText(
    "No se pudo guardar el premio",
  );
  await expect(nombre).toHaveValue("Canasta");
  await panel.getByRole("button", { name: "Guardar premio" }).click();
  await expect(page.getByText("Premio agregado.")).toBeVisible();
  await expect(page.locator(".premio-item")).toHaveCount(1);
  const buscar = page.getByRole("searchbox");
  await buscar.fill("canasta");
  await page
    .getByRole("button", { name: "Cambiar posición", exact: true })
    .click();
  const edicion = page.getByRole("dialog", { name: "Editar premio" });
  await expect(edicion.getByLabel("Posición")).toBeFocused();
  await edicion.getByLabel("Nombre del premio").fill("Canasta editada");
  await edicion.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(
    page.getByRole("heading", { name: "Canasta editada" }),
  ).toBeVisible();
  await expect(buscar).toHaveValue("canasta");
  await page
    .getByRole("button", { name: "Agregar premio", exact: true })
    .click();
  await expect(nombre).toHaveValue("");
  await nombre.fill("Borrador");
  await panel.getByRole("button", { name: "Cancelar" }).click();
  await descartar.getByRole("button", { name: "Descartar cambios" }).click();
  await expect(panel).toHaveCount(0);
  const botonEliminar = page.getByRole("button", {
    name: "Eliminar premio",
    exact: true,
  });
  await botonEliminar.click();
  const eliminar = page.getByRole("dialog", { name: "Eliminar premio" });
  await expect(eliminar.getByText("Canasta editada")).toBeVisible();
  await eliminar.getByRole("button", { name: "Cancelar" }).click();
  await expect(botonEliminar).toBeFocused();
  await botonEliminar.click();
  await eliminar.getByRole("button", { name: "Eliminar premio" }).click();
  await expect(page.getByText("Premio eliminado.")).toBeVisible();
  await expect(page.getByText("Aún no hay premios registrados")).toBeVisible();
  expect(llamadas).toEqual([
    "guardar_premio_con_prioridad",
    "guardar_premio_con_prioridad",
    "guardar_premio_con_prioridad",
    "eliminar_premio",
  ]);
});

test("Organiza 25 premios desde la secuencia completa y guarda un solo movimiento", async ({
  page,
}) => {
  const { llamadas } = await abrir(page, datos(25));
  const buscar = page.getByRole("searchbox");
  await buscar.fill("Álbum");
  const boton = page.getByRole("button", {
    name: "Organizar orden",
    exact: true,
  });
  await boton.click();
  const orden = page.locator(".premios-orden-lista");
  const filas = orden.getByRole("listitem");
  await expect(filas).toHaveCount(25);
  await expect(buscar).toHaveCount(0);
  await page.getByRole("button", { name: `Bajar ${largo}` }).click();
  await expect(filas.nth(1)).toContainText(largo);
  await page.getByRole("button", { name: `Bajar ${largo}` }).click();
  await expect(filas.nth(2)).toContainText(largo);
  await page.getByRole("button", { name: `Subir ${largo}` }).click();
  await expect(filas.nth(1)).toContainText(largo);
  await page.getByRole("button", { name: "Cancelar cambios" }).click();
  expect(llamadas).toEqual([]);
  await expect(buscar).toHaveValue("Álbum");
  await boton.click();
  await expect(filas.first()).toContainText(largo);
  await filas.first().dragTo(filas.nth(2));
  await expect(filas.nth(2)).toContainText(largo);
  await page.getByRole("button", { name: "Guardar orden" }).click();
  await expect(page.getByText("Orden guardado.")).toBeVisible();
  await expect(buscar).toHaveValue("Álbum");
  await boton.click();
  await expect(filas.nth(2)).toContainText(largo);
  await expect(filas.nth(2).getByLabel("Posición 5")).toBeVisible();
  expect(llamadas).toEqual(["guardar_premio"]);
});

test("Una rifa sorteada conserva el premio y solo ofrece edición de costos", async ({
  page,
}) => {
  const { llamadas } = await abrir(
    page,
    [{ ...datos(1)[0], estado: "sorteado" }],
    { estado: "terminada" },
  );
  await expect(
    page.locator(".premio-item").getByText("Sorteado", { exact: true }),
  ).toBeVisible();
  for (const nombre of [
    "Organizar orden",
    "Cambiar posición",
    "Eliminar premio",
    "Agregar premio",
  ]) {
    await expect(
      page.getByRole("button", { name: nombre, exact: true }),
    ).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Editar costo del premio" }).click();
  await expect(page.getByLabel("Costo del premio (S/)")).toBeVisible();
  await expect(page.getByLabel("Nombre del premio")).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect(llamadas).toEqual([]);
});
