import { expect, test, type Page } from "@playwright/test";

const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const dia = 86400000;
const fechaSorteo = (dias: number) =>
  new Date(Date.now() + dias * dia).toISOString();
const terminada = {
  id_rifa: "terminada",
  nombre: "Rifa de aniversario",
  estado: "terminada",
  fecha_sorteo: fechaSorteo(-3),
  cantidad_numeros: 100,
  precio_numero: 5,
};

async function abrirResumen(
  page: Page,
  rifas: object[],
  indicadores: object[] = [],
) {
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: usuario, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  const tablas: Record<string, object[]> = {
    perfil: [{ id_perfil: usuario }],
    rifa: rifas,
    vw_resumen_rifa: indicadores,
    vw_estados_rifa: [
      {
        id_rifa: "anulada",
        motivo: "Evento reprogramado",
        por_devolver: 15,
        devuelto: 10,
      },
    ],
  };
  const solicitudes: string[] = [];
  await page
    .context()
    .route("https://pruebas.supabase.co/**", async (route) => {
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
        return;
      }
      const tabla = ruta.split("/").at(-1)!;
      solicitudes.push(tabla);
      await route.fulfill({ json: tablas[tabla] ?? [] });
    });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(
    page.getByRole("heading", { name: "Resumen general" }),
  ).toBeVisible();
  return solicitudes;
}

test("Resumen con rifa destacada, indicadores, estados y accesos en ambos temas", async ({
  page,
}, info) => {
  const destacada = {
    id_rifa: "destacada",
    nombre: "Gran rifa de verano",
    estado: "activa",
    fecha_sorteo: fechaSorteo(1),
    cantidad_numeros: 100,
    precio_numero: 10,
    token_consulta: "pagina-verano",
    disponibilidad_habilitada: true,
    token_disponibilidad: "31f29e51-292a-41a2-8695-a9cd43bc2a9e",
  };
  const solicitudes = await abrirResumen(
    page,
    [
      {
        ...destacada,
        id_rifa: "vencida",
        nombre: "Rifa con fecha vencida",
        fecha_sorteo: fechaSorteo(-1),
        disponibilidad_habilitada: false,
      },
      {
        ...destacada,
        id_rifa: "posterior",
        nombre: "Rifa sin números libres",
        fecha_sorteo: fechaSorteo(4),
        token_disponibilidad: "",
      },
      destacada,
      {
        ...terminada,
        id_rifa: "en-vivo",
        nombre: "Rifa transmitida",
        estado: "en_sorteo",
        disponibilidad_habilitada: true,
        token_disponibilidad: "publica-en-vivo",
      },
      terminada,
      {
        ...terminada,
        id_rifa: "anulada",
        nombre: "Rifa reprogramada",
        estado: "anulada",
      },
    ],
    [
      {
        id_rifa: "destacada",
        disponibles: 50,
        reservados: 8,
        vendidos: 42,
        recaudacion: 420,
      },
      {
        id_rifa: "terminada",
        disponibles: 0,
        reservados: 0,
        vendidos: 100,
        recaudacion: 500,
      },
    ],
  );
  const hero = page.getByRole("region", { name: destacada.nombre });
  const kpis = page.locator(".resumen-indicadores");
  const registro = page.getByRole("region", { name: "Rifas registradas" });
  const tarjeta = registro.getByRole("article", { name: destacada.nombre });
  const filtro = page.getByLabel("Estadísticas de");
  await expect(hero.getByText("Activa", { exact: true })).toBeVisible();
  await expect(hero.locator("time")).toHaveAttribute(
    "datetime",
    destacada.fecha_sorteo,
  );
  await expect(hero).toContainText("10.00");
  await expect(hero).toContainText("42 de 100 vendidos");
  await expect(hero.getByRole("progressbar")).toHaveAttribute("value", "42");
  await expect(
    hero.getByRole("link", { name: "Página pública" }),
  ).toHaveAttribute(
    "href",
    new URL("/disponibilidad/" + destacada.token_disponibilidad, page.url()).href,
  );
  await expect(
    tarjeta.getByRole("link", { name: "Página pública" }),
  ).toHaveAttribute(
    "href",
    new URL("/disponibilidad/" + destacada.token_disponibilidad, page.url()).href,
  );
  await expect(kpis).toContainText("920.00");
  await expect(
    registro.getByRole("article", { name: "Rifa con fecha vencida" }),
  ).toContainText("Fecha vencida");
  for (const nombre of ["Rifa con fecha vencida", "Rifa sin números libres"]) {
    const rifa = registro.getByRole("article", { name: nombre });
    await expect(
      rifa.getByRole("button", { name: "Página pública" }),
    ).toBeDisabled();
    await expect(
      rifa.getByRole("link", { name: "Página pública" }),
    ).toHaveCount(0);
  }
  await expect(
    registro
      .getByRole("article", { name: "Rifa sin números libres" })
      .getByRole("button", { name: "Vender" }),
  ).toHaveCount(0);
  await expect(
    registro
      .getByRole("article", { name: "Rifa transmitida" })
      .getByRole("link", { name: "Página pública" }),
  ).toHaveAttribute("href", new URL("/disponibilidad/publica-en-vivo", page.url()).href);
  await registro.getByText("Terminadas", { exact: true }).click();
  await expect(
    registro.getByRole("article", { name: terminada.nombre }),
  ).toContainText("100 de 100 vendidos");
  await registro.getByText("Anuladas", { exact: true }).click();
  const anulada = registro.getByRole("article", { name: "Rifa reprogramada" });
  await expect(anulada).toContainText("Evento reprogramado");
  await expect(anulada).toContainText(
    /Por devolver S\/\s*15\.00.*Devuelto S\/\s*10\.00/,
  );
  await filtro.selectOption("terminada");
  await expect(
    kpis.getByRole("heading", { name: "Resumen de Rifa de aniversario" }),
  ).toBeVisible();
  await expect(kpis).toContainText("500.00");
  await expect(kpis).toContainText("terminada");
  await expect(hero).toBeVisible();
  await filtro.selectOption("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("resumen-claro.png") });

  for (const tema of ["claro", "oscuro"]) {
    await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
    for (const ancho of [320, 390, 768, 961, 1280]) {
      await page.setViewportSize({ width: ancho, height: 820 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(ancho);
    }
    if (tema === "claro")
      await page.getByRole("button", { name: "Cambiar tema" }).click();
  }
  expect(solicitudes.toSorted()).toEqual([
    "perfil",
    "rifa",
    "vw_estados_rifa",
    "vw_resumen_rifa",
  ]);
  await page.setViewportSize({ width: 390, height: 820 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("resumen-oscuro-movil.png") });
  await page.setViewportSize({ width: 1280, height: 820 });
  const origen = new URL(page.url()).origin;
  await page
    .context()
    .route(origen + "/functions/v1/consultar-disponibilidad", async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        token: destacada.token_disponibilidad,
      });
      await route.fulfill({
        json: {
          nombre: destacada.nombre,
          estado: destacada.estado,
          fecha: destacada.fecha_sorteo,
          precio: destacada.precio_numero,
          numeros: [1, -2, 3],
          ofertas: [],
        },
      });
    });
  const [publica] = await Promise.all([
    page.waitForEvent("popup"),
    hero.getByRole("link", { name: "Página pública" }).click(),
  ]);
  await expect(publica).toHaveURL(
    origen + "/disponibilidad/" + destacada.token_disponibilidad,
  );
  await expect(
    publica.getByRole("heading", { name: destacada.nombre }),
  ).toBeVisible();
  await publica.close();

  await hero.getByRole("button", { name: "Continuar gestión" }).click();
  await expect(
    page.getByRole("button", { name: "Premios", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const modulos = page.getByRole("navigation", { name: "Módulos" });
  await page.getByRole("button", { name: "Volver al resumen" }).click();
  await tarjeta.getByRole("button", { name: "Vender" }).click();
  await expect(
    page.getByRole("button", { name: "Números y ventas" }),
  ).toHaveAttribute("aria-pressed", "true");
  await modulos.getByRole("button", { name: "Resumen" }).click();
  await page.getByRole("button", { name: "Ir a Rifas" }).click();
  await expect(page.getByRole("heading", { name: "Mis rifas" })).toBeVisible();
  destacada.disponibilidad_habilitada = false;
  await page.reload();
  await expect(
    hero.getByRole("button", { name: "Página pública" }),
  ).toBeDisabled();
  await expect(hero.getByRole("link", { name: "Página pública" })).toHaveCount(
    0,
  );
});

for (const rifas of [[], [terminada]]) {
  test(
    rifas.length
      ? "Estado vacío conserva el historial con rifas terminadas"
      : "Estado vacío de una cuenta sin rifas",
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 740 });
      await abrirResumen(page, rifas);
      const hero = page.getByRole("region", { name: "No hay rifas activas" });
      await expect(hero).toBeVisible();
      await expect(
        hero.getByRole("link", { name: "Página pública" }),
      ).toHaveCount(0);
      if (rifas.length) {
        await page.getByText("Terminadas", { exact: true }).click();
        await expect(
          page.getByRole("article", { name: terminada.nombre }),
        ).toBeVisible();
      }
      await hero.getByRole("button", { name: "Nueva rifa" }).click();
      await expect(
        page.getByRole("heading", { name: "Nueva rifa" }),
      ).toBeVisible();
    },
  );
}
