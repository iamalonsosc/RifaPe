import { test, expect, type Page } from "@playwright/test";

const rifa = "10000000-e0be-4550-9189-94d4563b4bb4";
const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const nombre = "Rifa con incorporación en vivo";
const etiqueta = "Participación de nuevas ventas durante el sorteo";
const inicial = Array.from({ length: 60 }, (_, i) => i + 1);
const premios = [
  {
    id_premio_rifa: "canasta",
    nombre: "Canasta",
    orden_sorteo: 1,
    numero_extraccion_ganadora: 3,
    estado: "pendiente",
  },
  {
    id_premio_rifa: "cafetera",
    nombre: "Cafetera",
    orden_sorteo: 2,
    numero_extraccion_ganadora: 1,
    estado: "pendiente",
  },
];

for (const inmediata of [true, false]) {
  test(`Ventas en vivo con incorporación ${inmediata ? "inmediata" : "desde el siguiente premio"}`, async ({
    page,
  }) => {
    test.setTimeout(65_000);
    await page.setViewportSize({ width: inmediata ? 390 : 1280, height: 844 });
    const user = { id: usuario, aud: "authenticated", role: "authenticated" };
    const token =
      [
        { alg: "HS256", typ: "JWT" },
        {
          sub: usuario,
          role: "authenticated",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
      ]
        .map((parte) =>
          Buffer.from(JSON.stringify(parte)).toString("base64url"),
        )
        .join(".") + ".AA";
    let modalidad = "siguiente_premio";
    let iniciada = false;
    let abiertas = false;
    let segundoAbierto = false;
    let congelados: number[] = [];
    const ventas: number[] = [];
    const extracciones: Array<{
      id_extraccion: string;
      id_premio_rifa: string;
      numero: number;
      orden_extraccion: number;
      es_ganadora: boolean;
      numeros_elegibles: number[];
    }> = [];
    const inventario = () => [...inicial, ...ventas];
    const muestra = (premio: string) =>
      (premio === "cafetera" || !iniciada
        ? inventario()
        : congelados.length
          ? congelados
          : modalidad === "inmediata"
            ? inventario()
            : inicial
      ).filter(
        (n) =>
          !extracciones.some(
            (e) =>
              e.numero === n && (e.id_premio_rifa === premio || e.es_ganadora),
          ),
      );
    const motivo = "No quedan premios disponibles para nuevas ventas.";
    await page
      .context()
      .route("https://pruebas.supabase.co/**", async (route) => {
        const url = new URL(route.request().url());
        const ruta = url.pathname.split("/").at(-1);
        const args = route.request().postDataJSON();
        const ganador = extracciones.find((e) => e.es_ganadora);
        if (ruta === "resumen_candidatos" && args.p_premio === "cafetera") {
          expect(ganador).toBeDefined();
          segundoAbierto = true;
        }
        const puedeVender = !segundoAbierto || modalidad === "inmediata";
        let data: unknown = [];
        if (ruta === "token")
          data = {
            access_token: token,
            refresh_token: "prueba",
            expires_in: 3600,
            user,
          };
        if (ruta === "perfil") data = [{ id_perfil: usuario }];
        if (ruta === "rifa")
          data = [
            {
              id_rifa: rifa,
              nombre,
              estado: iniciada ? "en_sorteo" : "activa",
              incorporacion_ventas_sorteo: modalidad,
              incluir_numeros_sin_pagar: true,
              permitir_ventas_sorteo: true,
              ventas_abiertas: abiertas,
              precio_en_vivo: 5,
              precio_numero: 10,
              cantidad_numeros: 65,
              fecha_sorteo: "2027-01-01T15:00:00Z",
              regla_ganador: "numero",
            },
          ];
        if (ruta === "configurar_incorporacion_ventas_sorteo") {
          expect(args).toEqual({ p_rifa: rifa, p_modalidad: "inmediata" });
          expect(iniciada).toBe(false);
          modalidad = args.p_modalidad;
        }
        if (ruta === "vw_premios_rifa")
          data = premios.map((p) => ({
            ...p,
            estado:
              p.id_premio_rifa === ganador?.id_premio_rifa
                ? "sorteado"
                : p.estado,
          }));
        if (ruta === "iniciar_sorteo") {
          iniciada = true;
          abiertas = true;
        }
        if (ruta === "cambiar_apertura_ventas") abiertas = args.p_abrir;
        if (ruta === "resumen_candidatos") {
          const candidatos = muestra(
            args.p_premio ?? (ganador ? "cafetera" : "canasta"),
          );
          data = {
            estado_rifa: iniciada ? "en_sorteo" : "activa",
            extracciones: extracciones.length,
            ultimo_premio: extracciones.at(-1)?.id_premio_rifa ?? null,
            inscritos: inventario().length,
            vendidos: inventario().length,
            numeros: candidatos.length,
            participantes: 4,
            muestra: candidatos,
            abiertas,
            puede_vender: puedeVender,
            motivo_venta: puedeVender ? null : motivo,
            participantes_bloqueados:
              args.p_premio === "canasta" && congelados.length > 0,
          };
        }
        if (ruta === "extraer_numero_sorteo") {
          const orden = extracciones.length + 1;
          expect(args).toMatchObject({
            p_rifa: rifa,
            p_premio: "canasta",
            p_orden: orden,
            p_elegibles: null,
          });
          const candidatos = muestra("canasta");
          if (orden === 1) congelados = [...candidatos];
          const extraccion = {
            id_extraccion: String(orden),
            id_premio_rifa: "canasta",
            numero: candidatos[0],
            orden_extraccion: orden,
            es_ganadora: orden === 3,
            numeros_elegibles: candidatos,
          };
          extracciones.push(extraccion);
          data = {
            ...extraccion,
            id_numero_rifa: String(extraccion.numero),
            numeros_elegibles: candidatos,
            participantes_elegibles: 4,
          };
        }
        if (ruta === "vw_selecciones_rifa") data = extracciones;
        if (ruta === "vw_historial_ganadores" && ganador)
          data = [
            {
              orden_sorteo: 1,
              premio: "Canasta",
              numero: ganador.numero,
              participante: "Elena",
            },
          ];
        if (ruta === "persona")
          data = [{ id_persona: "elena", nombres: "Elena" }];
        if (ruta === "numero_rifa") {
          const filtro = url.searchParams.get("id_numero_rifa");
          const lista = filtro
            ? [Number(filtro.split(".").at(-1))]
            : Array.from({ length: 65 }, (_, i) => i + 1);
          data = lista.map((n) => ({
            id_numero_rifa: String(n),
            numero: n,
            estado: inventario().includes(n) ? "vendido" : "disponible",
          }));
        }
        if (ruta === "cotizar_compra")
          data = { total: 5 * args.p_cantidad, ofertas: [] };
        if (ruta === "registrar_venta_en_vivo_cotizada") {
          const n = Number(args.p_numeros[0]);
          expect(args).toMatchObject({
            p_rifa: rifa,
            p_persona: "elena",
            p_total: 5,
          });
          expect(puedeVender).toBe(true);
          ventas.push(n);
          data = [
            {
              numero: n,
              participacion:
                modalidad === "inmediata" && !congelados.length
                  ? "actual"
                  : "siguiente",
            },
          ];
        }
        await route.fulfill({ json: data });
      });

    const abrir = async (p: Page, tab: string) => {
      if ((p.viewportSize()?.width ?? 1280) <= 960)
        await p.getByRole("button", { name: "Abrir menú" }).click();
      await p
        .getByRole("navigation", { name: "Módulos" })
        .getByRole("button", { name: "Rifas", exact: true })
        .click();
      await p
        .getByRole("article", { name: nombre })
        .getByRole("button", {
          name: /^(Gestionar rifa|Continuar sorteo|Ver detalles)$/,
        })
        .click();
      await p.getByRole("button", { name: tab, exact: true }).click();
    };
    const vender = async (p: Page, n: number) => {
      await p.getByRole("button", { name: `Número ${n}, disponible` }).click();
      await p.getByLabel("Buscar participante").fill("Elena");
      await p.getByRole("button", { name: /Elena/ }).click();
      await p
        .getByRole("button", { name: "Registrar venta", exact: true })
        .click();
    };
    const cuenta = (total: number, p = page) =>
      expect(
        p
          .getByText("Números en juego", { exact: true })
          .locator("..").locator("dd"),
      ).toHaveText(String(total));
    await page.goto("/");
    await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
    await page.getByLabel("Contraseña").fill("solo-prueba");
    await page.getByRole("button", { name: "Ingresar" }).click();
    if (inmediata) {
      await page.getByRole("button", { name: "Cambiar tema" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
    }
    await abrir(page, "Configuración");
    await page.getByRole("button", { name: /^Reglas del sorteo/ }).click();
    const modo = page.getByLabel(etiqueta, { exact: true });
    await expect(modo).toHaveValue("siguiente_premio");
    await page
      .getByRole("button", {
        name: /Ayuda sobre.*incorporaci|Ayuda sobre.*nuevas ventas/i,
      })
      .click();
    await expect(page.getByRole("tooltip")).toContainText(
      /primera extracción/i,
    );
    await page.keyboard.press("Escape");
    if (inmediata) {
      await modo.selectOption("inmediata");
      await page.getByRole("button", { name: "Guardar cambios" }).click();
      await page
        .getByRole("dialog", { name: "Guardado con éxito" })
        .getByRole("button", { name: "Aceptar" })
        .click();
      await expect.poll(() => modalidad).toBe("inmediata");
    }
    await page.reload();
    await abrir(page, "Configuración");
    await page.getByRole("button", { name: /^Reglas del sorteo/ }).click();
    await expect(modo).toHaveValue(
      inmediata ? "inmediata" : "siguiente_premio",
    );
    await page.getByRole("button", { name: "Sorteo", exact: true }).click();
    await page.getByRole("button", { name: "Iniciar sorteo oficial" }).click();
    await page.getByRole("dialog", { name: "¿Iniciar el sorteo oficial?" })
      .getByRole("button", { name: "Confirmar inicio" }).click();
    await expect(
      page.getByText("Lista de participantes abierta", { exact: true }),
    ).toBeVisible();
    await cuenta(60);

    const operaciones = await page.context().newPage();
    await operaciones.goto("/");
    await abrir(operaciones, "Números y ventas");
    await expect(
      operaciones.getByRole("button", { name: "Gestionar ventas" }),
    ).toBeVisible();
    await vender(operaciones, 61);
    await expect(
      operaciones.getByText(
        `El número 061 participará desde el ${inmediata ? "premio actual" : "siguiente premio"}.`,
        { exact: true },
      ),
    ).toBeVisible();
    await cuenta(inmediata ? 61 : 60);
    await page.reload();
    await abrir(page, "Sorteo");
    await expect(
      page.getByText("Lista de participantes abierta", { exact: true }),
    ).toBeVisible();
    await cuenta(inmediata ? 61 : 60);

    const sortear = page.getByRole("button", { name: "Sortear", exact: true });
    await expect(sortear).toBeEnabled();
    await sortear.click({ clickCount: 2 });
    await expect(
      page.getByText("Extracción en curso", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Lista de participantes cerrada", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Pausar", exact: true }).click();
    try {
      await vender(operaciones, 62);
      await expect(
        operaciones.getByText(
          "El número 062 participará desde el siguiente premio.",
          { exact: true },
        ),
      ).toBeVisible();
      await cuenta(inmediata ? 61 : 60);
    } finally {
      await page.getByRole("button", { name: "Reanudar", exact: true }).click();
    }
    await expect(
      page.getByRole("button", { name: "Sacar siguiente número" }),
    ).toBeEnabled();
    expect(extracciones).toHaveLength(1);
    expect(congelados).not.toContain(62);
    await page.reload();
    await abrir(page, "Sorteo");
    await expect(
      page.getByText("Lista de participantes cerrada", { exact: true }),
    ).toBeVisible();
    await cuenta(inmediata ? 60 : 59);
    const historialPremios = page.locator("#historial-sorteo-oficial");
    await historialPremios.getByText("Historial del sorteo (0)").click();
    await historialPremios.getByRole("button", { name: "Extracciones", exact: true }).click();
    await historialPremios.getByRole("button", { name: "Ver detalle de Canasta" }).click();
    const candidatosHistoricos = page.getByText(
      "Historial de números elegibles",
      { exact: true },
    );
    await candidatosHistoricos.click();
    const listaHistorica = page
      .locator(".historial-elegibles")
      .filter({ has: candidatosHistoricos })
      .locator(".historial-cuadricula");
    await expect(listaHistorica.getByText("059 · Elegible", { exact: true })).toBeVisible();
    await expect(listaHistorica.getByText(`061 · ${inmediata ? "Elegible" : "No elegible"}`, { exact: true })).toBeVisible();
    await expect(listaHistorica.getByText("062 · No elegible", { exact: true })).toBeVisible();

    const contexto = page.context();
    await page.close();
    const nueva = await contexto.newPage();
    await nueva.emulateMedia({ reducedMotion: "reduce" });
    await nueva.goto("/");
    await abrir(nueva, "Sorteo");
    await expect(
      nueva.getByText("Lista de participantes cerrada", { exact: true }),
    ).toBeVisible();
    await cuenta(inmediata ? 60 : 59, nueva);
    await nueva.getByRole("button", { name: "Sacar siguiente número" }).click();
    await expect(nueva.getByText("Ronda ganadora")).toBeVisible();
    await vender(operaciones, 63);
    await expect(
      operaciones.getByText(
        "El número 063 participará desde el siguiente premio.",
        { exact: true },
      ),
    ).toBeVisible();
    const lienzo = await nueva.locator("canvas").elementHandle();
    const esferaPintada = () =>
      lienzo!.evaluate(
        (c) =>
          c.isConnected &&
          c
            .getContext("2d")!
            .getImageData(0, 0, c.width, c.height)
            .data.some((a, i) => i % 4 === 3 && a > 0),
      );
    const historial = Promise.withResolvers<void>();
    await nueva.route("**/rest/v1/vw_historial_ganadores?**", async (ruta) => {
      await historial.promise;
      await ruta.fallback();
    });
    const consultando = nueva.waitForRequest(
      "**/rest/v1/vw_historial_ganadores?**",
    );
    await nueva.getByRole("button", { name: "Sacar siguiente número" }).click();
    await consultando;
    try {
      await expect(nueva.locator(".cristal canvas")).toBeVisible({
        timeout: 1000,
      });
      expect(await esferaPintada()).toBe(true);
    } finally {
      historial.resolve();
    }
    await expect(
      nueva.getByText("¡Ganador!", { exact: true }),
    ).toBeVisible();
    expect(await esferaPintada()).toBe(true);
    await vender(operaciones, 64);
    await expect(
      operaciones.getByText(
        "El número 064 participará desde el siguiente premio.",
        { exact: true },
      ),
    ).toBeVisible();
    await nueva.getByRole("button", { name: "Siguiente premio" }).click();
    await expect(
      nueva.getByRole("heading", { name: "Cafetera" }),
    ).toBeVisible();
    await expect(
      nueva.getByText("Lista de participantes abierta", { exact: true }),
    ).toBeVisible();
    await cuenta(63, nueva);
    if (!inmediata) {
      nueva.once("dialog", (dialog) => dialog.accept());
      await nueva.getByRole("button", { name: "Cerrar cobros" }).click();
      await expect.poll(() => abiertas).toBe(false);
      nueva.once("dialog", (dialog) => dialog.accept());
      await nueva.getByRole("button", { name: "Reabrir cobros" }).click();
      await expect.poll(() => abiertas).toBe(true);
    }
    await nueva
      .getByRole("button", { name: "Configuración", exact: true })
      .click();
    await nueva.getByRole("button", { name: /^Reglas del sorteo/ }).click();
    await expect(
      nueva.getByRole("button", { name: "Guardar cambios" }),
    ).toHaveCount(0);
    if (!inmediata) {
      await operaciones.reload();
      await abrir(operaciones, "Números y ventas");
      await expect(
        operaciones.getByText(motivo, { exact: true }),
      ).toBeVisible();
      await expect(
        operaciones.getByRole("button", { name: "Número 65, disponible" }),
      ).toBeDisabled();
    }
  });
}
