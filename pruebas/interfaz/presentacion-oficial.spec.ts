import { expect, test, type Page } from "@playwright/test";

const rifa = "10000000-e0be-4550-9189-94d4563b4bb4";
const usuario = "a16acdee-e0be-4550-9189-94d4563b4bb4";
const nombre = "Rifa de presentación de prueba";
const lista = [1, 4, 9, 18, 27, 30];
const premios = [
  {
    id_premio_rifa: "canasta",
    nombre: "Canasta",
    orden_sorteo: 1,
    numero_extraccion_ganadora: 1,
  },
  {
    id_premio_rifa: "cafetera",
    nombre: "Cafetera",
    orden_sorteo: 2,
    numero_extraccion_ganadora: 1,
  },
];

async function abrir(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) <= 960)
    await page.getByRole("button", { name: "Abrir menú" }).click();
  await page
    .getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Rifas", exact: true })
    .click();
  await page
    .getByRole("article", { name: nombre })
    .getByRole("button", {
      name: /Gestionar rifa|Continuar sorteo|Ver detalles/,
    })
    .click();
  await page.getByRole("button", { name: "Sorteo", exact: true }).click();
}

for (const [nombreJuego, idJuego, selectorEscena] of [
  ["Ruleta de la suerte", "wheel", ".ruleta canvas"],
  ["Cajas misteriosas", "mystery-boxes", ".cajas-misteriosas svg"],
  ["Máquina de garra", "claw-machine", ".maquina-garra canvas"],
] as const)
test(`Presentación oficial con ${nombreJuego}: prepara, pausa, recupera y cambia de juego desde pantalla completa`, async ({
  page,
}) => {
  test.setTimeout(85000);
  await page.setViewportSize({ width: 1360, height: 900 });
  const usuarioFicticio = {
    id: usuario,
    aud: "authenticated",
    role: "authenticated",
  };
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      {
        sub: usuario,
        role: "authenticated",
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  let estado = "activa",
    juego = "balls";
  let perderRespuesta = true;
  let universo: number | undefined = 30;
  let premioExtenso = false;
  const nombreExtenso = "Cafetera con espumador, molino, jarra térmica y un juego completo de accesorios para preparar café";
  const extracciones: {
    id_extraccion: string;
    id_premio_rifa: string;
    juego_sorteo: string;
    presentada_en: string | null;
    numero: number;
    id_solicitud: string;
    orden_extraccion: number;
    es_ganadora: boolean;
    numeros_elegibles: number[];
    participantes_elegibles?: number;
  }[] = [];
  const peticiones: string[] = [];
  const consolas: string[] = [];
  page.on("pageerror", (e) => consolas.push(e.message));
  await page
    .context()
    .route("https://pruebas.supabase.co/**", async (route) => {
      const ruta = new URL(route.request().url()).pathname.split("/").at(-1);
      const datos = route.request().postDataJSON();
      let json: unknown = [];
      if (ruta === "token")
        json = {
          access_token: token,
          refresh_token: "prueba",
          expires_in: 3600,
          user: usuarioFicticio,
        };
      if (ruta === "perfil") json = [{ id_perfil: usuario }];
      if (ruta === "rifa")
        json = [
          {
            id_rifa: rifa,
            nombre,
            estado,
            juego_sorteo: juego,
            precio_numero: 10,
            cantidad_numeros: universo,
            fecha_sorteo: "2027-01-01T15:00:00Z",
            regla_ganador: "numero",
          },
        ];
      if (ruta === "vw_premios_rifa")
        json = premios.map((p) => ({
          ...p,
          ...(premioExtenso && p.orden_sorteo === 2
            ? { nombre: nombreExtenso, numero_extraccion_ganadora: 25 }
            : {}),
          estado: extracciones.some(
            (e) => e.id_premio_rifa === p.id_premio_rifa,
          )
            ? "sorteado"
            : "pendiente",
        }));
      if (ruta === "iniciar_sorteo") estado = "en_sorteo";
      if (ruta === "finalizar_sorteo") {
        expect(extracciones.every((e) => e.presentada_en)).toBe(true);
        estado = "terminada";
      }
      if (ruta === "configurar_juego_sorteo") {
        expect(extracciones.every((e) => e.presentada_en)).toBe(true);
        expect(datos.p_premio).toBe(
          premios[extracciones.length].id_premio_rifa,
        );
        juego = datos.p_juego;
      }
      if (ruta === "resumen_presentacion_sorteo") {
        const muestra = lista.filter(
          (n) => !extracciones.some((e) => e.numero === n),
        );
        json = {
          estado_rifa: estado,
          extracciones: extracciones.length,
          juego_sorteo: juego,
          ultimo_premio: extracciones.at(-1)?.id_premio_rifa,
          vendidos: lista.length,
          participantes: Math.max(0, muestra.length - 2),
          numeros: muestra.length,
          muestra,
          abiertas: false,
          participantes_bloqueados: false,
        };
      }
      if (ruta === "extraer_presentacion_sorteo") {
        peticiones.push(datos.p_solicitud);
        let dato = extracciones.find(
          (e) => e.id_solicitud === datos.p_solicitud,
        );
        if (!dato) {
          expect(datos.p_juego).toBe(juego);
          expect(datos.p_premio).toBe(
            premios[extracciones.length].id_premio_rifa,
          );
          expect(datos).not.toHaveProperty("p_numero");
          dato = {
            id_extraccion: String(extracciones.length + 1),
            id_premio_rifa: datos.p_premio,
            id_solicitud: datos.p_solicitud,
            numero: extracciones.length ? 18 : 27,
            orden_extraccion: 1,
            es_ganadora: true,
            presentada_en: null,
            juego_sorteo: juego,
            numeros_elegibles: lista.filter(
              (n) => !extracciones.some((e) => e.numero === n),
            ),
            participantes_elegibles: lista.length - extracciones.length - 2,
          };
          extracciones.push(dato);
        }
        if (perderRespuesta) {
          perderRespuesta = false;
          return route.abort();
        }
        json = dato;
      }
      if (ruta === "consultar_extraccion_presentacion")
        json =
          extracciones.find((e) => e.id_premio_rifa === datos.p_premio) ?? null;
      if (ruta === "confirmar_presentacion_sorteo") {
        const dato = extracciones.find(
          (e) => e.id_extraccion === datos.p_extraccion,
        );
        expect(dato).toBeDefined();
        dato!.presentada_en = "2026-12-10T13:00:00Z";
      }
      if (ruta === "vw_selecciones_rifa") json = extracciones.map((e, i) =>
        estado === "terminada" && i === 0 ? { ...e, numeros_elegibles: null } : e,
      );
      if (ruta === "vw_historial_ganadores")
        json = extracciones.map((e, i) => ({
          premio: premios[i].nombre,
          orden_sorteo: i + 1,
          numero: e.numero,
          participante: "Organizadora de prueba",
          juego_sorteo: e.juego_sorteo,
        }));
      await route.fulfill({ json });
    });

  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await abrir(page);
  const principal = page.locator(".sorteo-oficial");
  await expect(page.locator(".cristal canvas")).toBeVisible();
  const resumen = principal.getByRole("region", { name: "Resumen del sorteo" });
  await expect(resumen.getByText("Números vendidos").locator("..").locator("dd")).toHaveText("6");
  await expect(resumen.getByText("Números en juego").locator("..").locator("dd")).toHaveText("6");
  await expect(resumen.getByText("Participantes").locator("..").locator("dd")).toHaveText("4");
  await principal.screenshot({
    path: test.info().outputPath("oficial-esfera.png"),
  });
  await page
    .getByRole("button", { name: "Pantalla completa", exact: true })
    .click();
  const escenario = page.locator(".escenario-oficial");
  await expect(escenario).toHaveAttribute("data-presentacion", "true");
  await page.mouse.move(10, 100);
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const barra = escenario.locator(".barra-sorteo");
  await expect(barra).toHaveCSS("opacity", "0", { timeout: 5000 });
  await escenario.dispatchEvent("pointerdown", { pointerType: "touch" });
  await expect(barra).toHaveCSS("opacity", "1");
  await expect(barra).toHaveCSS("opacity", "0", { timeout: 5000 });
  await escenario.getByRole("button", { name: "Mostrar controles" }).focus();
  await page.keyboard.press("Enter");
  await expect(barra).toHaveCSS("opacity", "1");
  await escenario.getByRole("button", { name: "Cambiar juego" }).focus();
  await page.waitForTimeout(3200);
  await expect(barra).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "Cambiar juego" }).click();
  let modal = escenario.getByRole("dialog", { name: "Cambiar juego" });
  await expect(modal).toBeVisible();
  await modal.screenshot({
    path: test.info().outputPath("selector-oficial.png"),
  });
  await modal.getByRole("button", { name: "Cancelar" }).click();
  await expect(escenario.locator(".cristal canvas")).toBeVisible();
  await page.getByRole("button", { name: "Cambiar juego" }).click();
  modal = escenario.getByRole("dialog", { name: "Cambiar juego" });
  await modal.getByRole("radio", { name: nombreJuego }).check();
  await modal.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(escenario.locator(selectorEscena)).toBeVisible();
  expect(extracciones).toHaveLength(0);
  await escenario
    .getByRole("button", { name: "Iniciar sorteo oficial" })
    .click();
  const confirmarInicio = escenario.getByRole("dialog", { name: "¿Iniciar el sorteo oficial?" });
  await expect(confirmarInicio).toBeVisible();
  await confirmarInicio.getByRole("button", { name: "Confirmar inicio" }).click();
  const iniciar = escenario.getByRole("button", { name: "Iniciar extracción" });
  await expect(iniciar).toBeEnabled();
  await page.screenshot({
    path: test.info().outputPath("oficial-pantalla-completa.png"),
  });
  await iniciar.click();
  await expect(
    escenario.getByText("Resultado pendiente de verificación", { exact: true }),
  ).toBeVisible();
  await escenario
    .getByRole("button", { name: "Reintentar la misma operación" })
    .click();
  await escenario.getByRole("button", { name: "Pausar", exact: true }).click();
  const lienzo = await escenario.locator(selectorEscena).elementHandle();
  const posicion = () => lienzo!.evaluate((e) => e instanceof SVGElement ? e.innerHTML
    : e instanceof HTMLCanvasElement ? e.toDataURL() : e.style.transform);
  const angulo = await posicion();
  await expect(escenario.getByText("Extracción pausada")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await posicion()).toBe(angulo);
  expect(peticiones[0]).toBe(peticiones[1]);
  expect(extracciones).toHaveLength(1);
  await escenario
    .getByRole("button", { name: "Reanudar", exact: true })
    .click();
  await escenario.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(escenario.getByText("Extracción pausada")).toBeVisible();
  await expect(escenario.getByRole("button", { name: "Cambiar juego" })).toHaveCount(0);
  await escenario.getByRole("button", { name: "Reanudar", exact: true }).click();
  await expect(
    escenario.getByRole("button", { name: "Continuar con el mismo juego" }),
  ).toBeEnabled({ timeout: 12000 });
  expect(await lienzo!.evaluate((e) => e.isConnected)).toBe(true);
  await expect(escenario.locator(".numero-escenario")).toHaveText("027");
  if (idJuego === "mystery-boxes") {
    await expect(escenario.locator("[data-caja]")).toHaveCount(9);
    await expect(escenario.locator(".numero-caja")).toHaveText("027");
  }
  if (idJuego === "claw-machine")
    await expect(escenario.locator(selectorEscena)).toHaveAttribute("data-numero", "027");
  await expect(resumen.getByText("Participantes", { exact: true }).locator("..").locator("dd")).toHaveText("4");
  await expect(resumen.getByText("Lista de participantes cerrada")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("oficial-ganador.png"),
  });

  await escenario
    .getByRole("button", { name: "Salir de pantalla completa" })
    .click();
  await page.getByRole("button", { name: "Pantalla completa", exact: true }).click();
  await expect(escenario.locator(".numero-escenario")).toHaveText("027");
  expect(await lienzo!.evaluate((e) => e.isConnected)).toBe(true);
  await escenario.getByRole("button", { name: "Salir de pantalla completa" }).click();
  await principal.screenshot({
    path: test.info().outputPath(`oficial-${idJuego}.png`),
  });
  await page.reload();
  await abrir(page);
  await expect(
    escenario.getByText(/Tienes un sorteo en progreso/),
  ).toBeVisible();
  await expect(escenario.locator(".cristal canvas")).toHaveCount(0);
  await expect(escenario.locator(".numero-escenario")).toHaveText("027");
  if (idJuego === "mystery-boxes")
    await expect(escenario.locator(".numero-caja")).toHaveText("027");
  if (idJuego === "claw-machine")
    await expect(escenario.locator(selectorEscena)).toHaveAttribute("data-numero", "027");
  await escenario.screenshot({
    path: test.info().outputPath("oficial-recuperacion.png"),
  });
  await escenario.getByRole("button", { name: "Continuar sorteo" }).click();
  await expect(escenario.locator(".numero-escenario")).toHaveText("027");
  await escenario.getByRole("button", { name: "Cambiar juego" }).click();
  modal = escenario.getByRole("dialog", { name: "Cambiar juego" });
  const actual = modal.getByRole("radio", { name: nombreJuego });
  await expect(actual).toBeChecked();
  await expect(actual).toBeFocused();
  await expect(modal.locator(".tarjeta-juego:focus-within")).toHaveCount(1);
  await expect(modal.getByRole("radio", { name: "Esfera de pelotas" })).not.toBeFocused();
  await modal.getByRole("radio", { name: "Esfera de pelotas" }).check();
  await modal.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(
    escenario.getByRole("heading", { name: "Cafetera" }),
  ).toBeVisible();
  expect(extracciones).toHaveLength(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  perderRespuesta = true;
  await escenario.getByRole("button", { name: "Iniciar extracción" }).click();
  await expect(
    escenario.getByText("Resultado pendiente de verificación", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await escenario.getByRole("button", { name: "Continuar sorteo" }).click();
  await escenario.getByRole("button", { name: "Consultar estado" }).click();
  await expect(
    escenario.getByRole("button", { name: "Finalizar sorteo" }),
  ).toBeEnabled();
  expect(peticiones).toHaveLength(3);
  await page.evaluate(() => {
    Element.prototype.requestFullscreen = () =>
      Promise.reject(new Error("No disponible en el ensayo"));
  });
  await page
    .getByRole("button", { name: "Pantalla completa", exact: true })
    .click();
  await expect(escenario).toHaveAttribute("data-ampliada", "true");
  const esferaMovil = await escenario.locator(".cristal").boundingBox();
  expect(esferaMovil!.x).toBeGreaterThanOrEqual(0);
  expect(esferaMovil!.x + esferaMovil!.width).toBeLessThanOrEqual(390);
  const resultadoMovil = await escenario.locator(".resultado-oficial[data-estado=ganador]").boundingBox();
  const barraMovil = await escenario.locator(".barra-sorteo").boundingBox();
  expect(resultadoMovil!.y + resultadoMovil!.height).toBeLessThan(barraMovil!.y);
  await escenario.getByRole("button", { name: "Finalizar sorteo" }).click();
  await escenario
    .getByRole("button", { name: "Salir de pantalla completa" })
    .click();
  await expect(
    principal.getByText("Sorteo terminado", { exact: true }),
  ).toBeVisible();
  expect(extracciones.map((e) => e.juego_sorteo)).toEqual([idJuego, "balls"]);
  const historial = principal.locator(".historial-sorteo");
  await expect(historial.locator(".historial-cuerpo")).toHaveCount(0);
  await principal.getByRole("link", { name: "Ver historial completo" }).click();
  const registros = historial.locator(".historial-premio");
  await expect(registros).toHaveCount(2);
  await expect(registros.first()).toContainText("Cafetera");
  await registros.first().getByRole("button", { name: /Ver detalle/ }).click();
  await historial.getByText("Historial de números elegibles", { exact: true }).click();
  await expect(historial.getByRole("group", { name: "Seleccionar ronda" })).toHaveCount(0);
  await expect(historial.locator(".historial-cuadricula li")).toHaveCount(30);
  await expect(historial.locator(".historial-cuadricula [data-numero-estado=ganador]")).toHaveText("018 · Ganador");
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await page.setViewportSize({ width: 768, height: 960 });
  expect(await historial.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await registros.nth(1).getByRole("button", { name: /Ver detalle/ }).click();
  await historial.getByText("Historial de números elegibles", { exact: true }).click();
  await expect(historial.getByText("No se dispone del registro histórico de números elegibles para esta ronda.")).toBeVisible();
  await expect(historial.locator(".historial-cuadricula-contenido .historial-cifras")).toContainText("027");
  await expect(historial.locator(".historial-cuadricula")).toHaveCount(0);

  const abrirCuadriculaCafetera = async () => {
    await page.reload();
    await abrir(page);
    await principal.getByRole("link", { name: "Ver historial completo" }).click();
    await historial.getByRole("button", { name: "Ver detalle de Cafetera" }).click();
    await historial.getByText("Historial de números elegibles", { exact: true }).click();
  };
  // Las rifas de prueba se alteran solo en la respuesta simulada del historial.
  universo = undefined;
  extracciones[1].numero = 1209;
  extracciones[1].numeros_elegibles = Array.from({ length: 106 }, (_, i) => 1001 + i * 2);
  await abrirCuadriculaCafetera();
  await expect(historial.getByText("Mostrando 101–106 de 106 números")).toBeVisible();
  await expect(historial.locator(".historial-cuadricula [data-numero-estado=ganador]")).toHaveText("1209 · Ganador");
  await expect(historial.locator(".historial-cuadricula [data-numero-estado=excluido]")).toHaveCount(0);
  universo = 130;
  extracciones[1].numero = 125;
  extracciones[1].numeros_elegibles = Array.from({ length: 100 }, (_, i) => i + 1);
  await abrirCuadriculaCafetera();
  await expect(historial.getByText("El número extraído 125 no figura entre los elegibles registrados para esta ronda.")).toBeVisible();
  await expect(historial.locator(".historial-cuadricula [data-numero-estado=excluido]").filter({ hasText: /^125/ })).toHaveText("125 · No elegible");
  await expect(historial.locator(".historial-cuadricula [data-numero-estado=ganador]")).toHaveCount(0);
  premioExtenso = true;
  universo = 1000;
  extracciones[1].orden_extraccion = 25;
  extracciones[1].numero = 1000;
  extracciones[1].numeros_elegibles = Array.from({ length: universo }, (_, i) => i + 1);
  extracciones[1].participantes_elegibles = 820;
  await page.reload();
  await page.setViewportSize({ width: 320, height: 760 });
  await abrir(page);
  await expect(escenario.getByRole("heading", { name: nombreExtenso })).toBeVisible();
  await expect(escenario.getByRole("progressbar", { name: "Progreso de rondas" })).toHaveAttribute("max", "25");
  await expect(escenario.locator(".numero-escenario")).toHaveText("1000");
  await expect(resumen.getByText("Números en juego").locator("..").locator("dd")).toHaveText("1000");
  for (const viewport of [{ width: 320, height: 760 }, { width: 700, height: 390 }]) {
    await page.setViewportSize(viewport);
    expect(await escenario.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await escenario.screenshot({ path: test.info().outputPath("oficial-movil-premio-extenso.png") });
  expect(peticiones).toHaveLength(3);
  expect(consolas).toEqual([]);
});
