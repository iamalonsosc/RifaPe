import { expect, test, type Page } from "@playwright/test";

const ruta = "/admin/simulador-sorteo";
async function ingresar(page: Page, autorizado = true, inicio = ruta, pruebasTecnicas = true) {
  const id = "a16acdee-e0be-4550-9189-94d4563b4bb4";
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: id, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  const inesperadas: string[] = [];
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path === "/auth/v1/token" && req.method() === "POST")
      return route.fulfill({
        json: {
          access_token: token,
          refresh_token: "prueba",
          expires_in: 3600,
          user: { id },
        },
      });
    if (path === "/rest/v1/perfil" && req.method() === "GET")
      return route.fulfill({ json: autorizado ? [{ id_perfil: id }] : [] });
    if (
      inicio === "/" &&
      new URL(page.url()).pathname === "/" &&
      req.method() === "GET" &&
      [
        "/rest/v1/rifa",
        "/rest/v1/vw_resumen_rifa",
        "/rest/v1/vw_estados_rifa",
      ].includes(path)
    )
      return route.fulfill({ json: [] });
    inesperadas.push(req.method() + " " + path);
    return route.abort();
  });
  await page.goto(inicio);
  await expect(
    page.getByRole("heading", { name: "Iniciar sesión" }),
  ).toBeVisible();
  await page.getByLabel("Correo electrónico").fill("admin@example.invalid");
  await page.getByLabel("Contraseña").fill("solo-prueba");
  await page.getByRole("button", { name: "Ingresar" }).click();
  if (autorizado && inicio === ruta && pruebasTecnicas)
    await page.getByRole("button", { name: "Herramientas de diagnóstico" }).click();
  return inesperadas;
}
const lectura = (page: Page, nombre: string) =>
  page
    .locator(".diagnostico-lab dl > div")
    .filter({
      has: page.getByText(nombre, { exact: true }),
    })
    .locator("dd");

test("La esfera reproduce rebotes durante la mezcla y respeta pausa y silencio", async ({ page }) => {
  const red = await ingresar(page);
  const arranques = await page.evaluateHandle(() => {
    const marcas = { tipos: [] as OscillatorType[], maestros: [] as GainNode[], silencios: 0 };
    const conectar = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (...args: unknown[]) {
      if (this instanceof GainNode && args[0] instanceof AudioDestinationNode)
        marcas.maestros.push(this);
      return Reflect.apply(conectar, this, args);
    } as typeof conectar;
    const fijarGanancia = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (valor, tiempo) {
      if (valor === 0 && marcas.maestros.some((maestro) => maestro.gain === this))
        marcas.silencios++;
      return fijarGanancia.call(this, valor, tiempo);
    };
    const iniciar = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      marcas.tipos.push(this.type);
      return iniciar.apply(this, args);
    };
    return marcas;
  });
  const rebotes = () => arranques.evaluate((marcas) => marcas.tipos.filter((tipo) => tipo === "triangle").length);
  const volumen = page.getByRole("slider", { name: "Volumen del sorteo" });
  const ganancia = () => arranques.evaluate((marcas) => marcas.maestros[0]?.gain.value);
  const escena = page.locator(".escenario-lab");
  await escena.getByRole("button", { name: "Iniciar", exact: true }).click();
  expect(await rebotes()).toBe(0);
  await expect(volumen).toHaveValue("70");
  await expect.poll(ganancia).toBeCloseTo(2.8);
  await escena.getByRole("button", { name: "Extraer pelota" }).click();
  await expect.poll(rebotes).toBeGreaterThan(2);
  await volumen.fill("30");
  await expect.poll(ganancia).toBeCloseTo(1.2);
  await escena.getByRole("button", { name: "Pausar" }).click();
  const enPausa = await rebotes();
  await page.waitForTimeout(300);
  expect(await rebotes()).toBe(enPausa);

  await escena.getByRole("button", { name: "Reanudar" }).click();
  await expect.poll(rebotes).toBeGreaterThan(enPausa);
  await volumen.press("Home");
  const enSilencio = await rebotes();
  await page.waitForTimeout(300);
  expect(await rebotes()).toBe(enSilencio);
  await expect(volumen).toHaveValue("0");
  expect(await arranques.evaluate((marcas) => marcas.silencios)).toBe(1);

  await volumen.press("End");
  await expect.poll(rebotes).toBeGreaterThan(enSilencio);
  await expect.poll(ganancia).toBeCloseTo(4);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const enSegundoPlano = await rebotes();
  await page.waitForTimeout(300);
  expect(await rebotes()).toBe(enSegundoPlano);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(rebotes).toBeGreaterThan(enSegundoPlano);
  await expect(escena.locator(".resultado-oficial[data-estado=ganador]")).toBeVisible({ timeout: 10000 });
  const alTerminar = await rebotes();
  await page.waitForTimeout(300);
  expect(await rebotes()).toBe(alTerminar);
  expect(await arranques.evaluate((marcas) => marcas.tipos.includes("sine"))).toBe(true);
  expect(await arranques.evaluate((marcas) => marcas.maestros.length)).toBe(1);
  await arranques.dispose();
  expect(red).toEqual([]);
});

test("La garra ocupa la altura disponible hasta la barra en pantalla completa de escritorio", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await ingresar(page);
  await elegirJuego(page, "Máquina de garra");
  const escena = page.locator(".escenario-lab");
  await escena.getByRole("button", { name: "Pantalla completa", exact: true }).click();
  await expect(escena).toHaveAttribute("data-presentacion", "true");

  for (const vista of [{ width: 2560, height: 1440 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(vista);
    const gabinete = await escena.locator(".maquina-garra").boundingBox();
    const escenario = await escena.locator(".juego-oficial").boundingBox();
    const barra = await escena.locator(".barra-sorteo").boundingBox();
    expect(gabinete!.height).toBeGreaterThan(vista.height * 0.72);
    expect(barra!.y - (escenario!.y + escenario!.height)).toBeGreaterThanOrEqual(0);
    expect(barra!.y - (gabinete!.y + gabinete!.height)).toBeLessThan(80);
    await page.screenshot({ path: test.info().outputPath(`garra-completa-${vista.width}.png`) });
  }
});

test("La garra revela en la salida y conserva la captura al pausar y redimensionar", async ({ page }) => {
  const red = await ingresar(page);
  await page.getByRole("combobox", { name: "Números", exact: true }).selectOption("150");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await elegirJuego(page, "Máquina de garra");
  const escena = page.locator(".escenario-lab");
  const canvas = escena.locator(".maquina-garra canvas");
  const panel = escena.locator(".resultado-oficial .numero-escenario");
  const dibujo = await canvas.evaluateHandle((lienzo: HTMLCanvasElement) => {
    const ctx = lienzo.getContext("2d")!;
    const originalTexto = ctx.fillText;
    const originalRelleno = ctx.fillRect;
    const marca = { xPelota: 0, yPelota: 0, xCable: 0 };
    ctx.fillText = function (texto, ...args) {
      if (texto === "094") {
        marca.xPelota = this.getTransform().e;
        marca.yPelota = this.getTransform().f;
      }
      return originalTexto.call(this, texto, ...args);
    };
    ctx.fillRect = function (x, y, ancho, alto) {
      if (x === -1.5 && y === 133 && ancho === 3) marca.xCable = this.getTransform().e;
      return originalRelleno.call(this, x, y, ancho, alto);
    };
    Math.random = () => 93.5 / 150;
    return marca;
  });
  await expect(canvas).toHaveAttribute("data-pelotas", "150");
  const radio = await canvas.getAttribute("data-radio");
  await escena.locator(".maquina-garra").screenshot({ path: test.info().outputPath("garra-150-escritorio.png") });
  const inicio = new Date("2026-12-10T20:00:00Z");
  await page.clock.install({ time: inicio });
  await page.clock.pauseAt(new Date(inicio.getTime() + 60000));
  const pulsar = (name: string) => escena.getByRole("button", { name, exact: true }).evaluate((b) => b.click());
  await pulsar("Iniciar");
  await pulsar("Iniciar extracción");

  const fases = [
    [400, "exploracion"], [950, "descenso"], [1250, "captura"], [640, "elevacion"],
    [900, "transporte"], [980, "conducto"],
  ] as const;
  for (const [ms, fase] of fases) {
    await page.clock.runFor(ms);
    await expect(canvas).toHaveAttribute("data-fase", fase);
    await pulsar("Pausar");
    const congelada = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await page.clock.runFor(250);
    expect(await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL())).toBe(congelada);
    await expect(panel).toHaveText("—");
    await expect(escena.locator(".celebracion-pelota")).toHaveCount(0);
    if (fase === "captura") await page.setViewportSize({ width: 390, height: 844 });
    if (fase === "elevacion" || fase === "transporte") {
      await expect(canvas).toHaveAttribute("data-numero", "094");
      const marca = await dibujo.evaluate((m) => m);
      expect(marca.xPelota).toBeCloseTo(marca.xCable);
      const opacidad = await canvas.evaluate((c: HTMLCanvasElement, { xPelota, yPelota }) => {
        if (xPelota < 0 || xPelota >= c.width || yPelota < 0 || yPelota >= c.height) return 0;
        return c.getContext("2d")!.getImageData(Math.floor(xPelota), Math.floor(yPelota), 1, 1).data[3];
      }, marca);
      expect(opacidad).toBeGreaterThan(0);
      if (fase === "transporte") await escena.locator(".maquina-garra").screenshot({ path: test.info().outputPath("garra-pelota-094-en-transporte.png") });
    }
    await pulsar("Reanudar");
  }
  const capturado = await canvas.getAttribute("data-numero");
  await page.clock.runFor(920);
  await expect(canvas).toHaveAttribute("data-fase", "salida");
  await expect(panel).toHaveText(capturado!);
  await expect(escena.locator(".celebracion-pelota")).toHaveCount(0);
  await page.clock.runFor(500);
  await expect(escena.locator(".celebracion-pelota")).toHaveCount(1);
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await expect(page.locator(".historial-lab li").first()).toHaveAttribute("data-juego", "claw-machine");
  await escena.locator(".maquina-garra").screenshot({ path: test.info().outputPath("garra-salida-movil.png") });
  await pulsar("Continuar con el mismo juego");
  await expect(canvas).toHaveAttribute("data-fase", "retorno");
  await page.clock.runFor(500);
  await expect(canvas).toHaveAttribute("data-fase", "reposo");
  await expect(canvas).toHaveAttribute("data-pelotas", "149");
  await expect(canvas).toHaveAttribute("data-radio", radio!);
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await dibujo.dispose();
  expect(red).toEqual([]);
});

test("Los cuatro juegos intercambian la garra en reposo y conservan el escenario ante un fallo de preparación", async ({ page }) => {
  const red = await ingresar(page);
  const cambiar = page.getByRole("button", { name: "Cambiar juego" });
  const dialogo = page.getByRole("dialog", { name: "Cambiar juego" });
  const rutaGabinete = "**/juegos/claw-cabinet.svg";
  await page.route(rutaGabinete, (ruta) => ruta.abort());
  await cambiar.click();
  await dialogo.getByRole("radio", { name: "Máquina de garra" }).check();
  await dialogo.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(page.getByRole("alert")).toContainText("Se conserva el escenario anterior");
  await expect(page.getByLabel("100 pelotas en la esfera")).toBeVisible();
  await expect(page.locator(".capa-juego.entrante")).toHaveCount(0);
  await page.unroute(rutaGabinete);

  for (const otro of ["Ruleta de la suerte", "Cajas misteriosas", "Esfera de pelotas"] as const) {
    await elegirJuego(page, "Máquina de garra");
    await expect(page.locator(".maquina-garra canvas")).toHaveAttribute("data-pelotas", "100");
    await expect(page.locator(".maquina-garra canvas")).toHaveAttribute("data-fase", "reposo");
    await elegirJuego(page, otro);
    await expect(page.locator(".maquina-garra")).toHaveCount(0);
  }
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await expect(page.locator(".historial-lab li")).toHaveCount(0);
  expect(red).toEqual([]);
});

test("La garra distingue descartes y ganador y conserva el resultado ante pérdida del lienzo", async ({ page }) => {
  await ingresar(page);
  await page.getByLabel("Regla de extracción").selectOption("3");
  await page.getByLabel("Duración de extracción (s)").fill("0.7");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await elegirJuego(page, "Máquina de garra");
  const escena = page.locator(".escenario-lab");
  const canvas = escena.locator(".maquina-garra canvas");
  const indicador = escena.locator(".resultado-oficial");
  const historia = page.locator(".historial-lab li");
  const frecuencias = await page.evaluateHandle(() => {
    const tonos: number[] = [];
    const iniciar = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      tonos.push(this.frequency.value);
      return iniciar.apply(this, args);
    };
    Math.random = () => 0;
    return tonos;
  });
  await escena.getByRole("button", { name: "Iniciar", exact: true }).click();
  await escena.getByRole("button", { name: "Pantalla completa", exact: true }).click();
  await expect(escena.getByRole("button", { name: "Salir de pantalla completa" })).toBeVisible();
  const numeros: string[] = [];
  for (const ronda of [1, 2, 3]) {
    await escena.getByRole("button", { name: "Iniciar extracción" }).click();
    await expect(historia).toHaveCount(ronda);
    const numero = String(ronda).padStart(3, "0");
    numeros.push(numero);
    await expect(canvas).toHaveAttribute("data-numero", numero);
    await expect(indicador).toHaveAttribute("data-estado", ronda < 3 ? "extraido" : "ganador");
    await expect(indicador.locator(".numero-escenario")).toHaveText(numero);
    await expect(escena.locator(".celebracion-pelota")).toHaveCount(ronda < 3 ? 0 : 1);
    if (ronda < 3) await expect(escena.getByRole("button", { name: "Cambiar juego" })).toHaveCount(0);
    if (ronda === 1) {
      await escena.locator(".maquina-garra").screenshot({ path: test.info().outputPath("garra-descarte-vertical.png") });
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(canvas).toHaveAttribute("data-numero", numero);
    }
  }
  await expect.poll(() => frecuencias.evaluate((tonos) => tonos.filter((f) => f === 784).length)).toBe(1);
  expect(await frecuencias.evaluate((tonos) => tonos.includes(740))).toBe(true);
  for (const vista of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(vista);
    await page.screenshot({ path: test.info().outputPath(`garra-horizontal-${vista.width}.png`) });
    const gabinete = await escena.locator(".maquina-garra").boundingBox();
    const resultado = await escena.locator(".marcadores-sorteo").boundingBox();
    const controles = await escena.locator(".barra-sorteo").boundingBox();
    expect(gabinete!.y + gabinete!.height).toBeLessThan(controles!.y);
    expect(resultado!.y + resultado!.height).toBeLessThan(controles!.y);
  }
  await canvas.dispatchEvent("contextlost");
  await expect(escena.getByRole("alert")).toContainText("La animación no está disponible");
  await expect(indicador.locator(".numero-escenario")).toHaveText("003");
  await expect(historia).toHaveCount(numeros.length);
  for (const [i, numero] of numeros.entries()) await expect(historia.nth(2 - i)).toContainText(numero);
  await frecuencias.dispose();
});

test("Cajas misteriosas eleva la tapa y el número desde el inicio de la revelación", async ({ page }) => {
  await ingresar(page);
  await page.getByLabel("Calidad gráfica").selectOption("alta");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await elegirJuego(page, "Cajas misteriosas");
  const escena = page.locator(".escenario-lab");
  const inicio = new Date("2026-12-10T20:00:00Z");
  await page.clock.install({ time: inicio });
  await page.clock.pauseAt(new Date(inicio.getTime() + 60000));
  await escena.getByRole("button", { name: "Iniciar", exact: true }).evaluate((boton) => boton.click());
  await escena.getByRole("button", { name: "Iniciar extracción" }).evaluate((boton) => boton.click());
  await page.clock.runFor(5320);

  const svg = escena.locator(".cajas-misteriosas svg");
  await expect(svg).toHaveAttribute("data-fase", "salida");
  const numero = svg.locator(".numero-caja");
  const tapa = svg.locator('[data-caja][opacity="1"] .tapa-caja');
  const alturaTapa = () => tapa.evaluate((grupo: SVGGElement) => grupo.transform.baseVal.getItem(0).matrix.f);
  await expect(escena.locator(".numero-escenario")).toHaveText((await numero.textContent())!);
  const alturaInicial = await alturaTapa();
  const numeroInicial = Number(await numero.getAttribute("y"));
  const cambios = await svg.evaluateHandle((elemento) => {
    const cajasModificadas = new Set<Element>();
    const registrar = (registros: MutationRecord[]) => {
      for (const registro of registros) {
        const caja = (registro.target as Element).closest("[data-caja]");
        if (caja) cajasModificadas.add(caja);
      }
    };
    const observador = new MutationObserver(registrar);
    observador.observe(elemento, { attributes: true, subtree: true });
    return () => {
      registrar(observador.takeRecords());
      observador.disconnect();
      return cajasModificadas.size;
    };
  });

  await page.clock.runFor(80);
  expect(await alturaTapa()).toBeLessThan(alturaInicial - 2);
  expect(Number(await numero.getAttribute("y"))).toBeLessThan(numeroInicial - 1.5);
  expect(await cambios.evaluate((terminar) => terminar())).toBe(1);
  await cambios.dispose();
  await expect(escena.locator(".numero-escenario")).toHaveText((await numero.textContent())!);
});

test("Cajas misteriosas mezcla, pausa, abre y cierra con el reloj del laboratorio", async ({ page }) => {
  test.setTimeout(45000);
  const red = await ingresar(page);
  const errores: string[] = [];
  page.on("pageerror", (error) => errores.push(error.message));
  const escena = page.locator(".escenario-lab");
  await escena.getByRole("button", { name: "Cambiar juego" }).click();
  await page.getByRole("radio", { name: "Cajas misteriosas" }).check();
  await page.getByRole("button", { name: "Confirmar juego" }).click();
  const svg = escena.locator('[data-juego-visual="mystery-boxes"] svg');
  const cajas = svg.locator("[data-caja]");
  const posiciones = () => cajas.evaluateAll((nodos) => nodos.map((n) => n.getAttribute("transform")));
  await expect(cajas).toHaveCount(9);
  await expect(svg).toHaveAttribute("data-fase", "reposo");
  await expect(lectura(page, "Números en escena")).toHaveText("9");
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  const inicial = await posiciones();
  const colores = await cajas.evaluateAll((nodos) => nodos.map((n) => n.querySelector("rect")?.getAttribute("fill")));
  await escena.getByRole("button", { name: "Iniciar", exact: true }).click();
  await escena.getByRole("button", { name: "Iniciar extracción" }).click();
  const monitor = svg.locator(".numero-caja");
  for (const fase of ["mezcla", "suspenso", "seleccion", "salida"]) {
    await expect(svg).toHaveAttribute("data-fase", fase);
    await escena.getByRole("button", { name: "Pausar" }).click();
    const congelada = await svg.innerHTML();
    await page.waitForTimeout(180);
    expect(await svg.innerHTML()).toBe(congelada);
    if (fase === "suspenso") {
      expect(await posiciones()).not.toEqual(inicial);
      expect(new Set(await posiciones())).toEqual(new Set(inicial));
      expect(await cajas.evaluateAll((nodos) => nodos.map((n) => n.querySelector("rect")?.getAttribute("fill")))).toEqual(colores);
      await expect(escena.locator(".numero-escenario")).toHaveText("—");
    }
    if (fase === "seleccion") {
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await svg.innerHTML()).toBe(congelada);
      await expect(monitor).toBeEmpty();
      await escena.getByRole("button", { name: "Pantalla completa" }).click();
      await expect(escena).toHaveAttribute("data-presentacion", "true");
      await page.setViewportSize({ width: 780, height: 400 });
      expect(await svg.innerHTML()).toBe(congelada);
      expect(await escena.evaluate((elemento) => elemento.scrollWidth - elemento.clientWidth))
        .toBeLessThanOrEqual(1);
      await escena.getByRole("button", { name: "Salir de pantalla completa" }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: "Cambiar tema" }).click();
    }
    if (fase === "salida")
      await expect(escena.locator(".numero-escenario")).toHaveText(await monitor.textContent() ?? "");
    await escena.getByRole("button", { name: "Reanudar" }).click();
  }
  await expect(svg).toHaveAttribute("data-fase", "resultado");
  await expect(monitor).toHaveAttribute("data-ganador", "true");
  await expect(monitor).toHaveText(/^\d{3}$/);
  await expect(escena.locator(".numero-escenario")).toHaveText(await monitor.textContent() ?? "");
  await escena.locator(".juego-oficial").screenshot({ path: test.info().outputPath("cajas-movil-ganadora.png") });
  await escena.getByRole("button", { name: "Continuar con el mismo juego" }).click();
  await expect(svg).toHaveAttribute("data-fase", "reposo");
  await expect(monitor).toBeEmpty();
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  expect(red).toEqual([]);
  expect(errores).toEqual([]);
});

test("Cajas misteriosas conserva nueve regalos con 10, 9, 3, 1 y 0 elegibles", async ({ page }) => {
  const red = await ingresar(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("combobox", { name: "Números", exact: true }).selectOption("10");
  await elegirJuego(page, "Cajas misteriosas");
  const escena = page.locator(".escenario-lab");
  await escena.getByRole("button", { name: "Iniciar", exact: true }).click();
  const ganadores = new Set<string>();
  for (let restantes = 10; restantes > 0; restantes--) {
    await expect(escena.getByText("Números en juego", { exact: true }).locator("..").locator("dd"))
      .toHaveText(String(restantes));
    await expect(escena.locator("[data-caja]")).toHaveCount(9);
    await escena.getByRole("button", { name: "Iniciar extracción" }).click();
    const resultado = escena.locator(".numero-caja");
    await expect(resultado).toHaveAttribute("data-ganador", "true");
    await expect(resultado).toHaveText(/^\d{3}$/);
    ganadores.add((await resultado.textContent())!);
    if (restantes > 1)
      await escena.getByRole("button", { name: "Continuar con el mismo juego" }).click();
  }
  await expect(escena.getByRole("button", { name: "Iniciar extracción" })).toBeDisabled();
  await expect(escena.getByText("Ensayo terminado", { exact: true })).toBeVisible();
  await expect(escena.locator("[data-caja]")).toHaveCount(9);
  expect(ganadores.size).toBe(10);
  expect(red).toEqual([]);
});

test("Cajas misteriosas identifica los descartes en el ensayo con la interfaz oficial", async ({ page }) => {
  const red = await ingresar(page, true, ruta, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByText("Preparar un nuevo ensayo", { exact: true }).click();
  await page.getByLabel("Números ficticios").fill("10");
  await page.getByLabel("Premios ficticios").fill("1");
  await page.getByLabel("Regla de extracción").selectOption("3");
  await page.getByRole("button", { name: "Reiniciar con estos datos" }).click();
  await elegirJuego(page, "Cajas misteriosas");
  const escena = page.locator(".escenario-oficial");
  await escena.getByRole("button", { name: "Iniciar sorteo de ensayo" }).click();
  await escena.getByRole("button", { name: "Confirmar inicio" }).click();
  const numeros = new Set<string>();
  const resultado = escena.locator(".numero-caja");
  for (let ronda = 1; ronda <= 3; ronda++) {
    await escena.getByRole("button", { name: ronda === 1 ? "Iniciar extracción" : "Sacar siguiente número" }).click();
    await expect(resultado).not.toHaveText([...numeros].at(-1) ?? "");
    await expect(resultado).toHaveAttribute("data-ganador", String(ronda === 3));
    await expect(resultado).toHaveText(/^\d{3}$/);
    await expect(escena.locator(".numero-escenario")).toHaveText((await resultado.textContent())!);
    numeros.add((await resultado.textContent())!);
    if (ronda < 3) {
      await expect(escena.getByText("Extraído sin premio", { exact: true })).toBeVisible();
      await expect(escena.locator(".celebracion-pelota")).toHaveCount(0);
      await expect(escena.getByRole("button", { name: "Cambiar juego" })).toHaveCount(0);
    }
  }
  await expect(escena.getByRole("button", { name: /Finalizar (sorteo|ensayo)/ })).toBeEnabled();
  expect(numeros.size).toBe(3);
  expect(red).toEqual([]);
});

test("Cajas misteriosas conserva el resultado si fallan el audio y el escenario", async ({ page }) => {
  const red = await ingresar(page);
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await elegirJuego(page, "Cajas misteriosas");
  await page.evaluate(() => {
    Math.random = () => 0.26;
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: class {
        constructor() { throw new Error("Audio deshabilitado por la prueba"); }
      },
    });
  });
  const escena = page.locator(".escenario-lab");
  await escena.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(escena.getByText("Sonido no disponible.")).toBeVisible();
  await page.evaluate(() => {
    const aplicar = SVGElement.prototype.setAttribute;
    SVGElement.prototype.setAttribute = function (nombre, valor) {
      if (nombre === "transform" && this.hasAttribute("data-caja")) {
        SVGElement.prototype.setAttribute = aplicar;
        throw new Error("Escenario deshabilitado por la prueba");
      }
      aplicar.call(this, nombre, valor);
    };
  });
  await escena.getByRole("button", { name: "Iniciar extracción" }).click();
  await expect(escena.getByText("La animación no está disponible.")).toBeVisible();
  await expect(escena.locator(".resultado-oficial[data-estado=ganador] .numero-escenario")).toHaveText("027");
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await expect(page.locator(".historial-lab li").first()).toContainText("027 · Cajas misteriosas");
  expect(red).toEqual([]);
});

test("Abrir el laboratorio desde el menú", async ({ page }) => {
  const red = await ingresar(page, true, "/");
  await expect(
    page.getByRole("heading", { name: "Resumen general" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Laboratorio de sorteos" }).click();
  await expect(page).toHaveURL(new RegExp(ruta + "$"));
  await expect(
    page.getByRole("heading", { name: "Laboratorio de sorteos" }),
  ).toBeVisible();
  if (process.env.RIFAPES_REVISAR_LAB === "1") {
    test.setTimeout(0);
    await page.pause();
  }
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Resumen general" }),
  ).toBeVisible();
  expect(red).toEqual([]);
});

test("La ruta directa exige el perfil de administradora", async ({ page }) => {
  const red = await ingresar(page, false);
  await expect(
    page.getByText("Esta cuenta no tiene el perfil de administradora."),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Laboratorio de sorteos" }),
  ).toHaveCount(0);
  expect(red).toEqual([]);
});

test("El ensayo usa la pestaña Sorteo con datos ficticios y sin operaciones remotas", async ({ page }) => {
  await page.setViewportSize({ width: 2520, height: 1410 });
  const red = await ingresar(page, true, ruta, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const sorteo = page.locator(".sorteo-oficial");
  await expect(sorteo.getByText("Sorteo de ensayo", { exact: true })).toBeVisible();
  await expect(sorteo.getByText("Premio 1 de 25", { exact: true })).toBeVisible();
  await page.getByText("Preparar un nuevo ensayo", { exact: true }).click();
  await page.getByLabel("Números ficticios").fill("10");
  await page.getByLabel("Premios ficticios").fill("2");
  await page.getByLabel("Regla de extracción").selectOption("3");
  await page.getByRole("button", { name: "Reiniciar con estos datos" }).click();
  await expect(sorteo.getByText("Premio 1 de 2", { exact: true })).toBeVisible();
  await sorteo.getByRole("button", { name: "Pantalla completa" }).click();
  const escenario = sorteo.locator(".escenario-oficial");
  await expect(escenario.getByText("RifaPes")).toBeVisible();
  const esfera = await escenario.locator(".cristal").boundingBox();
  expect(esfera?.width).toBeGreaterThan(850);
  const iniciarEnsayo = escenario.getByRole("button", { name: "Iniciar sorteo de ensayo" });
  await iniciarEnsayo.click();
  const confirmacion = escenario.getByRole("dialog", { name: "¿Iniciar el ensayo?" });
  await expect(confirmacion).toBeVisible();
  await confirmacion.screenshot({ path: test.info().outputPath("confirmacion-sorteo.png") });
  await page.keyboard.press("Escape");
  await expect(confirmacion).toHaveCount(0);
  await expect(iniciarEnsayo).toBeFocused();
  const cambiarJuego = escenario.getByRole("button", { name: "Cambiar juego" });
  await expect(cambiarJuego).not.toHaveCSS("background-color", await iniciarEnsayo.evaluate((e) => getComputedStyle(e).backgroundColor));
  const volumen = escenario.getByRole("slider", { name: "Volumen del sorteo" });
  const controles = escenario.locator(".barra-sorteo > :last-child");
  await expect(controles.getByRole("slider")).toBeVisible();
  await expect(controles.getByRole("button", { name: "Salir de pantalla completa" })).toBeVisible();
  const porcentaje = controles.locator(".porcentaje-volumen-sorteo");
  await expect(porcentaje).toHaveText("70%");
  await volumen.click();
  await expect(porcentaje).toHaveText("50%");
  await volumen.press("Home");
  await volumen.press("ArrowRight");
  await expect(volumen).toHaveValue("5");
  await expect(volumen).toHaveAttribute("aria-valuetext", "5%");
  await expect(porcentaje).toHaveText("5%");
  await volumen.press("End");
  await expect(porcentaje).toHaveText("100%");
  await volumen.press("Home");
  await expect(volumen).toHaveAttribute("aria-valuetext", "Silencio");
  await expect(porcentaje).toHaveText("0%");
  const ajustes = escenario.getByRole("button", { name: "Ajustes visuales" });
  await ajustes.click();
  const visuales = escenario.getByRole("dialog", { name: "Ajustes visuales" });
  await visuales.screenshot({ path: test.info().outputPath("ajustes-sorteo.png") });
  await visuales.getByLabel("Calidad gráfica").selectOption("media");
  await visuales.getByLabel("Duración en segundos").fill("3");
  await visuales.getByLabel("Confeti").uncheck();
  await visuales.getByRole("button", { name: "Listo" }).click();
  await ajustes.click();
  await expect(visuales.getByLabel("Calidad gráfica")).toHaveValue("media");
  await expect(visuales.getByLabel("Duración en segundos")).toHaveValue("3");
  await expect(visuales.getByLabel("Confeti")).not.toBeChecked();
  await visuales.getByRole("button", { name: "Listo" }).click();
  await iniciarEnsayo.click();
  await confirmacion.getByRole("button", { name: "Confirmar inicio" }).click();

  for (const juego of ["Esfera de pelotas", "Ruleta de la suerte"]) {
    await expect(volumen).toHaveValue("0");
    await escenario.getByRole("button", { name: "Iniciar extracción" }).click();
    await expect(escenario.getByText("Extraído sin premio", { exact: true })).toBeVisible();
    const continuar = escenario.getByRole("button", { name: "Sacar siguiente número" });
    await continuar.click();
    await expect(escenario.getByText("Ronda ganadora")).toBeVisible();
    await continuar.click();
    await expect(escenario.getByText("¡Ganador!", { exact: true }).first()).toBeVisible();
    if (juego === "Esfera de pelotas") {
      const resultado = escenario.locator(".resultado-oficial[data-estado=ganador]");
      await expect(resultado).toContainText("Participante ficticio");
      const tarjeta = await resultado.boundingBox();
      const cristal = await escenario.locator(".cristal").boundingBox();
      const controles = await escenario.locator(".barra-sorteo").boundingBox();
      expect(tarjeta!.x).toBeGreaterThan(cristal!.x + cristal!.width);
      expect(tarjeta!.y + tarjeta!.height).toBeLessThan(controles!.y);
      expect(await escenario.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
      await elegirJuego(page, "Ruleta de la suerte");
      await expect(escenario.getByRole("heading", { name: "Premio ficticio 2" })).toBeVisible();
    }
  }
  const rueda = await escenario.locator(".ruleta-disco").boundingBox();
  const barra = await escenario.locator(".barra-sorteo").boundingBox();
  expect(rueda?.width).toBeGreaterThan(850);
  expect(rueda!.y + rueda!.height).toBeLessThan(barra!.y);
  const letra = await escenario.locator(".numero-escenario").evaluate((n) =>
    Number.parseFloat(getComputedStyle(n).fontSize),
  );
  expect(letra).toBeGreaterThan(50);
  await escenario.getByRole("button", { name: "Finalizar sorteo" }).click();
  await escenario.getByRole("button", { name: "Salir de pantalla completa" }).click();
  await expect(sorteo.getByText("Sorteo terminado", { exact: true })).toBeVisible();
  await sorteo.getByRole("link", { name: "Ver historial completo" }).click();
  const registros = sorteo.locator(".historial-premio");
  await expect(registros).toHaveCount(2);
  await expect(registros.nth(0)).toContainText("Ruleta de la suerte");
  await expect(registros.nth(1)).toContainText("Esfera de pelotas");
  await registros.nth(0).getByRole("button", { name: /Ver detalle/ }).click();
  await expect(registros.nth(0).getByText("A las tres es la vencida")).toBeVisible();
  await expect(registros.nth(0).getByRole("group", { name: "Rondas realizadas" }).getByRole("button")).toHaveCount(3);
  await expect(sorteo.locator(".historial-cuadricula")).toHaveCount(0);
  await registros.nth(0).getByText("Historial de números elegibles", { exact: true }).click();
  await expect(registros.nth(0).getByText("9 números considerados de 10")).toBeVisible();
  await expect(sorteo.locator(".historial-cuadricula li")).toHaveCount(10);
  await expect(sorteo.locator(".historial-cuadricula [data-numero-estado=excluido]")).toHaveCount(1);
  await expect(sorteo.locator(".historial-cuadricula [data-numero-estado=extraido]")).toHaveCount(1);
  await expect(sorteo.locator(".historial-cuadricula [data-numero-estado=ganador]")).toHaveCount(0);
  await registros.nth(1).getByRole("button", { name: /Ver detalle/ }).click();
  await expect(sorteo.locator(".historial-detalle")).toHaveCount(1);
  await expect(sorteo.locator(".historial-cuadricula")).toHaveCount(0);
  await sorteo.getByRole("button", { name: "Extracciones", exact: true }).click();
  await expect(sorteo.locator(".historial-sorteo").getByText("Ronda ganadora", { exact: true })).toHaveCount(2);
  await sorteo.getByRole("link", { name: "Ver historial completo" }).click();
  await expect(sorteo.getByRole("button", { name: "Ganadores", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(red).toEqual([]);
});

test("El historial muestra 138, 042 y 053 en sus propias rondas y abre la página del extraído", async ({ page }) => {
  const red = await ingresar(page, true, ruta, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const sorteo = page.locator(".sorteo-oficial");
  const historial = sorteo.locator(".historial-sorteo");
  await page.getByText("Preparar un nuevo ensayo", { exact: true }).click();
  await page.getByLabel("Números ficticios").fill("150");
  await page.getByLabel("Premios ficticios").fill("1");
  await page.getByLabel("Regla de extracción").selectOption("3");
  await page.getByRole("button", { name: "Reiniciar con estos datos" }).click();
  await sorteo.getByRole("button", { name: "Iniciar sorteo de ensayo" }).click();
  await sorteo.getByRole("button", { name: "Confirmar inicio" }).click();

  await page.evaluate(() => { Math.random = () => 137.5 / 150; });
  await sorteo.getByRole("button", { name: "Iniciar extracción" }).click();
  await expect(sorteo.getByRole("button", { name: "Sacar siguiente número" })).toBeEnabled();
  await historial.locator("summary").first().click();
  await historial.getByRole("button", { name: "Extracciones", exact: true }).click();
  const tarjetas = historial.getByRole("group", { name: "Rondas realizadas" });
  await tarjetas.getByRole("button", { name: /Ronda 1.*138/ }).click();
  await expect(historial.getByText("Esta extracción no otorga el premio.")).toBeVisible();
  await expect(historial.getByRole("group", { name: "Seleccionar ronda" })).toHaveCount(0);
  await expect(historial.getByText("Ronda ganadora", { exact: true })).toHaveCount(0);

  await page.evaluate(() => { Math.random = () => 41.5 / 149; });
  await sorteo.getByRole("button", { name: "Sacar siguiente número" }).click();
  await expect(tarjetas.getByRole("button", { name: /Ronda 2.*042/ })).toBeVisible();
  await page.evaluate(() => { Math.random = () => 51.5 / 148; });
  await sorteo.getByRole("button", { name: "Sacar siguiente número" }).click();
  await expect(tarjetas.getByRole("button", { name: /Ronda ganadora.*053/ })).toBeVisible();
  const selector = historial.getByRole("group", { name: "Seleccionar ronda" });
  const cuadricula = historial.locator(".historial-cuadricula");
  const numero = (n: string) => cuadricula.locator("li").filter({ hasText: new RegExp("^" + n) });
  await expect(historial.locator(".historial-elegibles")).toHaveCount(1);

  await expect(selector.getByRole("button", { name: "Ronda 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(historial.getByText("150 números considerados de 150")).toBeVisible();
  await expect(historial.getByText("Mostrando 101–150 de 150 números")).toBeVisible();
  await expect(numero("138")).toHaveAttribute("data-numero-estado", "extraido");
  await expect(numero("138")).toHaveCSS("background-color", "rgb(219, 234, 253)");
  await historial.getByRole("button", { name: "Anterior", exact: true }).click();
  await expect(numero("053")).toHaveAttribute("data-numero-estado", "elegible");
  await expect(cuadricula.locator("[data-numero-estado=ganador]")).toHaveCount(0);

  await selector.getByRole("button", { name: "Ronda 2", exact: true }).click();
  await expect(tarjetas.getByRole("button", { name: /Ronda 2.*042/ })).toHaveAttribute("aria-pressed", "true");
  await expect(historial.getByText("149 números considerados de 150")).toBeVisible();
  await expect(numero("042")).toHaveAttribute("data-numero-estado", "extraido");
  await expect(numero("053")).toHaveAttribute("data-numero-estado", "elegible");
  await expect(cuadricula.locator("[data-numero-estado=ganador]")).toHaveCount(0);
  await historial.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(numero("138")).toHaveAttribute("data-numero-estado", "excluido");

  await tarjetas.getByRole("button", { name: /Ronda ganadora.*053/ }).click();
  await expect(selector.getByRole("button", { name: "Ronda ganadora" })).toHaveAttribute("aria-pressed", "true");
  await expect(historial.getByText("148 números considerados de 150")).toBeVisible();
  await expect(numero("042")).toHaveAttribute("data-numero-estado", "excluido");
  await expect(numero("053")).toHaveAttribute("data-numero-estado", "ganador");
  await expect(historial.getByText("Esta extracción determina al ganador definitivo del premio.")).toBeVisible();
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
  await historial.locator(".historial-detalle").screenshot({ path: test.info().outputPath("historial-ronda-ganadora.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await tarjetas.getByRole("button", { name: /Ronda 1.*138/ }).click();
  await expect(numero("138")).toHaveCSS("background-color", "rgb(38, 85, 135)");
  await expect.poll(() => historial.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await expect(cuadricula).toHaveCount(1);
  await historial.locator(".historial-detalle").screenshot({ path: test.info().outputPath("historial-ronda-sin-premio-movil.png") });
  expect(red).toEqual([]);
});

test("El ensayo oficial completa 25 premios sin repetir ganadores", async ({ page }) => {
  test.setTimeout(70_000);
  const red = await ingresar(page, true, ruta, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const sorteo = page.locator(".sorteo-oficial");
  const historial = sorteo.locator(".historial-sorteo");
  await expect(historial).not.toHaveAttribute("open", "");
  await historial.locator("summary").click();
  await expect(historial.getByText("Todavía no se han sorteado premios.")).toBeVisible();
  await historial.locator("summary").click();
  await sorteo.getByRole("button", { name: "Iniciar sorteo de ensayo" }).click();
  await sorteo.getByRole("dialog", { name: "¿Iniciar el ensayo?" })
    .getByRole("button", { name: "Confirmar inicio" }).click();
  for (let i = 1; i <= 25; i++) {
    await sorteo.getByRole("button", { name: "Iniciar extracción" }).click();
    if (i === 7) {
      const lienzo = await sorteo.locator(".cristal canvas").elementHandle();
      await expect(historial.getByText("Historial del sorteo (7)")).toBeVisible();
      await sorteo.getByRole("link", { name: "Ver historial completo" }).click();
      await expect(historial.locator(".historial-premio")).toHaveCount(7);
      expect(await lienzo!.evaluate((canvas) => canvas.isConnected)).toBe(true);
    }
    if (i === 8) {
      await expect(historial.locator(".historial-premio")).toHaveCount(8);
      await expect(historial.locator(".historial-detalle")).toHaveCount(0);
      await historial.locator("summary").first().click();
    }
    if (i < 25) await sorteo.getByRole("button", { name: "Continuar con el mismo juego" }).click();
  }
  await sorteo.getByRole("button", { name: "Finalizar sorteo" }).click();
  await expect(sorteo.getByText("Sorteo terminado", { exact: true })).toBeVisible();
  await sorteo.getByRole("link", { name: "Ver historial completo" }).click();
  const ganadores: string[] = [];
  for (const total of [10, 10, 5]) {
    const filas = historial.locator(".historial-numero");
    await expect(filas).toHaveCount(total);
    ganadores.push(...await filas.allTextContents());
    if (total === 10) await historial.getByRole("button", { name: "Siguiente", exact: true }).click();
  }
  expect(ganadores).toHaveLength(25);
  expect(new Set(ganadores).size).toBe(25);
  await sorteo.getByRole("link", { name: "Ver historial completo" }).click();
  await expect(historial.locator(".historial-premio").first()).toContainText("Premio ficticio 25");
  const detalle = historial.getByRole("button", { name: "Ver detalle de Premio ficticio 25" });
  await detalle.click();
  await historial.getByText("Historial de números elegibles", { exact: true }).click();
  await expect(historial.locator(".historial-cuadricula li")).toHaveCount(100);
  const colorNumero = (estado: string) => historial.locator(`.historial-cuadricula [data-numero-estado="${estado}"]`).first();
  await expect(colorNumero("elegible")).toHaveCSS("background-color", "rgb(217, 239, 225)");
  await expect(colorNumero("excluido")).toHaveCSS("background-color", "rgb(248, 216, 219)");
  await expect(colorNumero("ganador")).toHaveCSS("background-color", "rgb(246, 206, 84)");
  await historial.locator(".historial-cuadricula").screenshot({ path: test.info().outputPath("historial-cuadricula-claro.png") });
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");
  await expect(colorNumero("elegible")).toHaveCSS("background-color", "rgb(40, 87, 66)");
  await expect(colorNumero("excluido")).toHaveCSS("background-color", "rgb(102, 48, 60)");
  await expect(colorNumero("ganador")).toHaveCSS("background-color", "rgb(246, 206, 84)");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => historial.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await historial.locator(".historial-cuadricula").screenshot({ path: test.info().outputPath("historial-cuadricula-oscuro-movil.png") });
  expect(red).toEqual([]);
});

test("La rifa mixta privada completa 150 números y 25 premios ficticios", async ({ page }) => {
  test.setTimeout(75_000);
  const red = await ingresar(page, true, ruta, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Preparar rifa de prueba mixta" }).click();
  expect(await page.getByText(/150 números asignados a participantes ficticios/).isVisible()).toBe(true);
  const rondas: number[] = await page.evaluate(() => JSON.parse(localStorage.getItem(
    "ensayo-mixto-rifapes:a16acdee-e0be-4550-9189-94d4563b4bb4",
  )!));
  expect(rondas).toHaveLength(25);
  expect([...new Set(rondas)].sort((a, b) => a - b)).toEqual([1, 3, 5, 10]);
  await page.reload();
  const sorteo = page.locator(".sorteo-oficial");
  await expect(page.getByText(/150 números asignados a participantes ficticios/)).toBeVisible();
  await sorteo.getByRole("button", { name: "Iniciar sorteo de ensayo" }).click();
  await sorteo.getByRole("button", { name: "Confirmar inicio" }).click();
  const escenario = sorteo.locator(".escenario-oficial");
  const resumen = escenario.getByRole("region", { name: "Resumen del sorteo" });
  await expect(resumen.getByText("Números vendidos").locator("..").locator("dd")).toHaveText("150");
  await expect(resumen.getByText("Números en juego").locator("..").locator("dd")).toHaveText("150");
  await expect(resumen.getByText("Participantes", { exact: true }).locator("..").locator("dd")).toHaveText("150");
  for (const [i, cantidad] of rondas.entries()) {
    if (i === 3) {
      await expect(escenario.getByText("Premio 4 de 25")).toBeVisible();
      await expect(escenario.getByRole("progressbar", { name: "Progreso de rondas" })).toHaveAttribute("aria-valuemax", String(cantidad));
      if ((await page.locator("html").getAttribute("data-tema")) !== "oscuro")
        await page.getByRole("button", { name: "Cambiar tema" }).click();
      await escenario.getByRole("button", { name: "Pantalla completa", exact: true }).click();
      await expect(escenario).toHaveAttribute("data-presentacion", "true");
      await page.screenshot({ path: test.info().outputPath("laboratorio-25-premios.png") });
      await escenario.getByRole("button", { name: "Salir de pantalla completa" }).click();
    }
    await sorteo.getByRole("button", { name: "Iniciar extracción" }).click();
    for (let ronda = 1; ronda < cantidad; ronda++) {
      await sorteo.getByRole("button", { name: "Sacar siguiente número" }).click();
    }
    if (i < 24) await sorteo.getByRole("button", { name: "Continuar con el mismo juego" }).click();
  }
  await sorteo.getByRole("button", { name: "Finalizar sorteo" }).click();
  await sorteo.getByRole("link", { name: "Ver historial completo" }).click();
  const historial = sorteo.locator(".historial-sorteo");
  await expect(historial.getByText("Historial del sorteo (25)")).toBeVisible();
  await expect(historial.locator(".historial-cifras").getByText("115", { exact: true })).toBeVisible();
  expect(red).toEqual([]);
});

test("Cantidades, controles y reinicio durante la extracción", async ({
  page,
}) => {
  const red = await ingresar(page);
  await expect(
    page.getByRole("combobox", { name: "Números", exact: true }),
  ).toHaveValue("100");
  await expect(page.getByLabel("Premios", { exact: true })).toHaveValue("25");
  await expect(page.getByLabel("Duración de extracción (s)")).toHaveValue(
    "6.5",
  );
  await expect(page.getByLabel("Regla de extracción")).toHaveValue("1");
  await expect(page.getByLabel("Calidad gráfica")).toHaveValue("automatica");
  await expect(page.getByRole("slider", { name: "Volumen del sorteo" })).toHaveValue("70");
  await expect(page.getByLabel("Confeti")).toBeChecked();
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  for (const cantidad of [10, 25, 50, 75, 100, 125, 150]) {
    await page
      .getByRole("combobox", { name: "Números", exact: true })
      .selectOption(String(cantidad));
    await expect(
      page.getByLabel(cantidad + " pelotas en la esfera"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Iniciar", exact: true }).click();
    await page
      .getByRole("button", { name: "Extraer pelota" })
      .dblclick({ force: true });
    await expect(
      page.getByRole("button", { name: "Extraer pelota" }),
    ).toBeDisabled();
    await expect(page.locator(".historial-lab li")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Continuar con el mismo juego" })
      .click();
    await page.getByRole("button", { name: "Extraer pelota" }).click();
    await page.getByRole("button", { name: "Reiniciar" }).click();
  }
  await expect(lectura(page, "Remontajes gráficos")).toHaveText("7");
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await expect(page.locator(".historial-lab")).toHaveCount(0);
  expect(red).toEqual([]);
});

for (const regla of [1, 3]) {
  test(
    "25 premios ficticios completos con regla " + regla,
    async ({ page }) => {
      const red = await ingresar(page);
      await expect(
        page.getByRole("heading", { name: "Laboratorio de sorteos" }),
      ).toBeVisible();
      await page.clock.install();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.getByLabel("Regla de extracción").selectOption(String(regla));
      await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
      await page.getByRole("button", { name: "Iniciar", exact: true }).click();
      await page
        .getByRole("button", { name: "Extracciones automáticas" })
        .click();
      await expect
        .poll(
          async () => {
            await page.clock.runFor(2000);
            return page.locator(".historial-lab li").count();
          },
          { timeout: 24000, intervals: [0] },
        )
        .toBe(25 * regla);
      await expect(
        page.getByText("Ensayo terminado", { exact: true }),
      ).toBeVisible();
      const filas = await page.locator(".historial-lab li").allTextContents();
      expect(filas.length).toBe(25 * regla);
      const elegidos = filas
        .filter((f) => f.endsWith("· Ganador"))
        .map((f) => f.split(" · ")[2]);
      expect(new Set(elegidos).size).toBe(25);
      for (let p = 1; p <= 25; p++) {
        const rondas = filas.filter((f) => f.startsWith("Premio " + p + " · "));
        expect(new Set(rondas.map((f) => f.split(" · ")[2])).size).toBe(regla);
      }
      await expect(lectura(page, "Ciclos de animación activos")).toHaveText(
        "0",
      );
      await expect(lectura(page, "Remontajes gráficos")).toHaveText("0");
      expect(red).toEqual([]);
    },
  );
}

test("El confeti brota de la ganadora y el halo respeta el movimiento reducido", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await page.getByLabel("Regla de extracción").selectOption("3");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const extraer = page.getByRole("button", { name: "Extraer pelota" });
  const halo = page.locator(".salida-oficial .celebracion-pelota");
  for (const cantidad of [1, 2]) {
    await extraer.click();
    await expect(page.locator(".historial-lab li")).toHaveCount(cantidad);
    await expect(halo).toHaveCount(0);
  }
  await extraer.click();
  await expect(page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario")).toBeVisible();
  await expect(halo.locator("i")).toHaveCount(26);
  const trayectorias = await halo.evaluate((el) => {
    const piezas = [...el.querySelectorAll("i")];
    const animaciones = piezas.map((pieza) => pieza.getAnimations()[0]);
    const centro = el.getBoundingClientRect();
    function avanzar(fraccion: number) {
      animaciones.forEach((a) => {
        a.pause();
        const tiempos = a.effect!.getTiming();
        a.currentTime = tiempos.delay + Number(tiempos.duration) * fraccion;
      });
      return piezas.map((pieza) => {
        const r = pieza.getBoundingClientRect();
        return {
          x: r.x + r.width / 2 - centro.x - centro.width / 2,
          y: r.y + r.height / 2 - centro.y - centro.height / 2,
        };
      });
    }
    return { inicio: avanzar(0), brote: avanzar(0.44) };
  });
  expect(trayectorias.inicio.every(({ x, y }) => Math.hypot(x, y) < 2)).toBe(
    true,
  );
  expect(trayectorias.brote.some(({ x, y }) => x < -30 && y < -35)).toBe(true);
  expect(trayectorias.brote.some(({ x, y }) => x > 30 && y < -35)).toBe(true);
  await page.locator(".escenario-lab").screenshot({
    path: test.info().outputPath("confeti-desde-la-pelota.png"),
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(halo.locator("i").first()).toHaveCSS("animation-name", "none");
  await expect(halo).not.toHaveCSS("box-shadow", "none");
  await page.getByLabel("Confeti").uncheck();
  await expect(halo.locator("i")).toHaveCount(0);
  await expect(halo).not.toHaveCSS("box-shadow", "none");
  expect(red).toEqual([]);
});

test("150 pelotas, redimensión, pantalla completa, visibilidad y calidad", async ({
  page,
  context,
}) => {
  const red = await ingresar(page);
  await page
    .getByRole("combobox", { name: "Números", exact: true })
    .selectOption("150");
  await page.getByLabel("Calidad gráfica").selectOption("media");
  await expect(lectura(page, "Calidad efectiva")).toHaveText("media");
  await page.getByLabel("Calidad gráfica").selectOption("alta");
  await expect(lectura(page, "Calidad efectiva")).toHaveText("alta");
  await page.getByLabel("Calidad gráfica").selectOption("baja");
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const lienzo = await page.locator("canvas").elementHandle();
  await page.getByRole("button", { name: "Extraer pelota" }).click();
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("1");
  const fps = Number(await lectura(page, "FPS actuales").textContent());
  expect(fps).toBeGreaterThan(0);
  expect(fps).toBeLessThan(33);
  await page.getByRole("button", { name: "Pantalla completa" }).click();
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await expect(
    page.getByRole("button", { name: "Cambiar juego" }),
  ).toBeHidden();
  await page
    .getByRole("button", { name: "Salir de pantalla completa" })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const otra = await context.newPage();
  await otra.bringToFront();
  await page.bringToFront();
  await otra.close();
  // Headless puede mantener ambas páginas visibles. Ejercitar también la señal del navegador.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario")).toBeVisible({
    timeout: 10000,
  });
  expect(await lienzo!.evaluate((c) => c.isConnected)).toBe(true);
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await expect(lectura(page, "Errores detectados")).toHaveText("0");
  await page.locator(".escenario-lab").screenshot({
    path: test.info().outputPath("ganador-laboratorio-movil.png"),
  });
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  expect(red).toEqual([]);
});

for (const [juego, boton] of [
  ["Esfera de pelotas", "Extraer pelota"],
  ["Ruleta de la suerte", "Girar ruleta"],
  ["Cajas misteriosas", "Iniciar extracción"],
  ["Máquina de garra", "Iniciar extracción"],
] as const) {
  test(
    "Muestra local de rendimiento con 150 números · " + juego,
    async ({ page }) => {
      test.skip(
        process.env.RIFAPES_MEDIR_LAB !== "1",
        "Medición local optativa",
      );
      await page.setViewportSize({ width: 1280, height: 720 });
      await ingresar(page);
      await page
        .getByRole("combobox", { name: "Números", exact: true })
        .selectOption("150");
      await page.getByLabel("Duración de extracción (s)").fill("15");
      await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
      if (juego !== "Esfera de pelotas") await elegirJuego(page, juego);
      if (process.env.RIFAPES_CALIDAD_LAB)
        await page
          .getByLabel("Calidad gráfica")
          .selectOption(process.env.RIFAPES_CALIDAD_LAB);
      await page.getByRole("button", { name: "Iniciar", exact: true }).click();
      await page
        .getByRole("button", { name: boton })
        .click();
      await expect(lectura(page, "Ciclos de animación activos")).toHaveText(
        "1",
      );
      await page.waitForTimeout(3500);
      await expect(lectura(page, "FPS actuales")).toHaveText(/^\d+\.\d+$/);
      await expect(lectura(page, "Intervalo p95")).toHaveText(/^\d+\.\d+ ms$/);
      const valores = await Promise.all(
        [
          "FPS actuales",
          "Tiempo por fotograma",
          "Intervalo p95",
          "Calidad efectiva",
          "Preparación del juego",
          "Memoria JS de la página",
        ].map(async (nombre) => [
          nombre,
          await lectura(page, nombre).textContent(),
        ]),
      );
      console.log(JSON.stringify({ juego, ...Object.fromEntries(valores) }));
    },
  );
}

test("Selector entre premios, teclado e inicio manual", async ({ page }) => {
  const red = await ingresar(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const cambiar = page.getByRole("button", { name: "Cambiar juego" });
  const dialogo = page.getByRole("dialog", { name: "Cambiar juego" });
  const historia = page.locator(".historial-lab li");
  const extraer = page.getByRole("button", { name: "Extraer pelota" });
  const continuar = page.getByRole("button", {
    name: "Continuar con el mismo juego",
  });
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await cambiar.focus();
  await cambiar.press("Enter");
  await expect(dialogo).toBeVisible();
  await expect(
    dialogo.getByRole("radio", { name: "Ruleta de la suerte" }),
  ).toBeEnabled();
  await expect(
    dialogo.getByRole("radio", { name: "Esfera de pelotas" }),
  ).toBeChecked();
  await expect(dialogo.getByText("Juego actual")).toBeVisible();
  await expect(dialogo.getByText("Disponible", { exact: true })).toHaveCount(4);
  await expect.poll(() =>
    dialogo
      .locator("img")
      .evaluateAll((imagenes) =>
        imagenes.every(
          (img) =>
            img instanceof HTMLImageElement &&
            img.complete &&
            img.naturalWidth > 0,
        ),
      ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("selector-claro-movil.png"),
  });
  await page.keyboard.press("Escape");
  await expect(dialogo).toBeHidden();
  await expect(cambiar).toBeFocused();
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await cambiar.click();
  await page.screenshot({
    path: test.info().outputPath("selector-oscuro-movil.png"),
  });
  await dialogo.getByRole("button", { name: "Confirmar juego" }).click();
  const canvas = await page.locator("canvas").elementHandle();
  await expect(historia).toHaveCount(0);

  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await extraer.click();
  await expect(cambiar).toBeDisabled();
  await expect(historia).toHaveCount(1);
  await expect(historia.first()).toHaveAttribute("data-juego", "balls");
  await expect(continuar).toBeEnabled();
  const ganador = await page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario").textContent();

  await cambiar.click();
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario")).toHaveText(ganador!);
  await expect(
    page.getByText("Premio 1 de 25", { exact: true }),
  ).toBeVisible();
  await continuar.dblclick({ force: true });
  await expect(
    page.getByText("Premio 2 de 25", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Números en juego").locator("..").locator("dd"),
  ).toHaveText("99");
  await expect(extraer).toBeEnabled();
  await expect(historia).toHaveCount(1);

  await extraer.click();
  await expect(historia).toHaveCount(2);
  await cambiar.click();
  await dialogo.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(
    page.getByText("Premio 3 de 25", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Números en juego").locator("..").locator("dd"),
  ).toHaveText("98");
  await expect(extraer).toBeEnabled();
  await expect(historia).toHaveCount(2);
  expect(await canvas!.evaluate((elemento) => elemento.isConnected)).toBe(true);

  const historial = page.getByText("Extracciones del ensayo");
  await historial.click();
  await expect(historia.first()).toBeHidden();
  await historial.click();
  await expect(historia.first()).toBeVisible();
  expect(red).toEqual([]);
});

test("Bloqueo durante tres rondas y recuperación del resultado sin Canvas", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await page.getByLabel("Regla de extracción").selectOption("3");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const cambiar = page.getByRole("button", { name: "Cambiar juego" });
  const extraer = page.getByRole("button", { name: "Extraer pelota" });
  const historia = page.locator(".historial-lab li");
  for (const ronda of [1, 2, 3]) {
    await extraer.click();
    await expect(cambiar).toBeDisabled();
    if (ronda === 3) await page.locator("canvas").dispatchEvent("contextlost");
    await expect(historia).toHaveCount(ronda);
    if (ronda < 3) await expect(cambiar).toBeDisabled();
  }
  await expect(page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario")).toBeVisible();
  await expect(
    page.getByText("El resultado se conserva."),
  ).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(cambiar).toBeEnabled();
  await expect(historia.first()).toHaveText(/Premio 1 · Ronda 3.*· Ganador$/);
  expect(red).toEqual([]);
});

async function abrirControlador(page: Page) {
  await page.route("**/controlador-prueba", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><body></body>",
    }),
  );
  await page.goto("/controlador-prueba");
  const estado = await page.evaluateHandle(async () => {
    const ruta = "/pruebas/interfaz/fixture-controlador-juegos.tsx";
    const { montarControlador } = await import(ruta);
    return montarControlador();
  });
  return estado;
}

test("Controlador conserva escena, bloquea duplicados y libera al activar", async ({
  page,
}) => {
  const estado = await abrirControlador(page);
  await expect(page.getByTestId("escena-inicial")).toHaveText("reposo");
  await page.getByRole("button", { name: "Alternar mezcla" }).click();
  await page.getByRole("button", { name: "Doble cambio" }).click();
  expect(await estado.evaluate((x) => x.eventos)).toEqual(["montar inicial"]);
  await expect(page.getByTestId("escena-inicial")).toHaveText("mezcla");
  await page.getByRole("button", { name: "Alternar mezcla" }).click();
  await page.clock.install();
  await page.getByRole("button", { name: "Doble cambio" }).click();
  const entrante = page.locator(".entrante.visible");
  await expect(entrante).toHaveCount(1);
  expect(
    await entrante.evaluate((capa) =>
      capa.getAnimations().some((a) => a.effect?.getTiming().duration === 300),
    ),
  ).toBe(true);
  await expect(page.getByTestId("escena-inicial")).toHaveText("reposo");
  await expect(page.getByTestId("escena-nueva")).toHaveText("reposo");
  await expect(page.locator('[data-motor-activo="true"]')).toHaveAttribute(
    "data-testid",
    "escena-inicial",
  );
  await page.getByRole("button", { name: "Alternar mezcla" }).click();
  await page.clock.runFor(350);
  await expect(page.getByTestId("activo")).toHaveText("nueva");
  await expect(page.getByTestId("escena-nueva")).toHaveAttribute(
    "data-elegibles",
    "7,8",
  );
  await expect(page.getByTestId("escena-inicial")).toHaveCount(0);
  await expect(page.getByTestId("escena-nueva")).toHaveText("reposo");
  expect(await estado.evaluate((x) => x.eventos)).toEqual([
    "montar inicial",
    "cargar nueva",
    "montar nueva",
    "liberar inicial",
  ]);
  await expect(page.locator('[data-motor-activo="true"]')).toHaveAttribute(
    "data-testid",
    "escena-nueva",
  );
  await page.getByRole("button", { name: "Volver al inicial" }).click();
  await expect(page.locator(".entrante.visible")).toHaveCount(1);
  await page.clock.runFor(350);
  await expect(page.getByTestId("activo")).toHaveText("inicial");
  await expect(page.getByTestId("escena-nueva")).toHaveCount(0);
  await expect(page.locator('[data-motor-activo="true"]')).toHaveAttribute(
    "data-testid",
    "escena-inicial",
  );
});

test("Controlador recupera la escena ante errores, cancelación y desmontaje", async ({
  page,
}) => {
  const estado = await abrirControlador(page);
  for (const nombre of ["Fallo de carga", "Fallo gráfico"]) {
    await page.getByRole("button", { name: nombre }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Se conserva el escenario anterior",
    );
    await expect(page.getByTestId("escena-inicial")).toHaveText("reposo");
  }
  await expect(page.getByTestId("escena-grafico")).toHaveCount(0);
  const cargar = page.getByRole("button", { name: "Carga lenta" });
  await cargar.click();
  await expect(page.locator(".visor-juegos")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await page.getByRole("button", { name: "Cancelar carga" }).click();
  await expect(page.locator(".visor-juegos")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
  await cargar.click();
  await expect(page.locator(".visor-juegos")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await estado.evaluate((x) => x.desmontar());
  expect(await estado.evaluate((x) => x.eventos)).toEqual([
    "montar inicial",
    "montar grafico",
    "liberar grafico",
    "cargar lenta",
    "abortar lenta",
    "cargar lenta",
    "abortar lenta",
    "liberar inicial",
  ]);
});

test("Controlador cancela el relevo si cambia el permiso", async ({ page }) => {
  await page.clock.install();
  const estado = await abrirControlador(page);
  await page.getByRole("button", { name: "Doble cambio" }).click();
  await expect(page.locator(".entrante.visible")).toHaveCount(1);
  await page.getByRole("button", { name: "Retirar permiso" }).click();
  await page.clock.runFor(400);
  await expect(page.getByTestId("activo")).toHaveText("inicial");
  await expect(page.getByTestId("escena-nueva")).toHaveCount(0);
  await expect(page.locator(".visor-juegos")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  expect(await estado.evaluate((x) => x.eventos)).toEqual([
    "montar inicial",
    "cargar nueva",
    "montar nueva",
    "abortar nueva",
    "liberar nueva",
  ]);
});

test("Controlador muestra el respaldo si el motor falla en el efecto de activación", async ({
  page,
}) => {
  await abrirControlador(page);
  await page.getByRole("button", { name: "Fallo al activar" }).click();
  await expect(page.getByTestId("activo")).toHaveText("activacion");
  await expect(
    page.getByText("El resultado se conserva."),
  ).toBeVisible();
  await expect(page.getByTestId("escena-activacion")).toHaveCount(0);
});

test("La esfera conserva un lienzo pintado durante la mezcla y la revelación", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page
    .getByRole("combobox", { name: "Números", exact: true })
    .selectOption("150");
  await page.getByLabel("Duración de extracción (s)").fill("1.5");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const lienzo = await page.locator("canvas").elementHandle();
  await page.getByRole("button", { name: "Extraer pelota" }).click();
  const muestras = await lienzo!.evaluate(async (canvas) => {
    const ctx = canvas.getContext("2d")!;
    const estado = document.querySelector(".resultado-oficial")!;
    const fin = performance.now() + 4000;
    const fases = { mezcla: 0, salida: 0, resultado: 0, vacias: 0 };
    while (performance.now() < fin && fases.resultado < 3) {
      await new Promise((resolver) => setTimeout(resolver, 45));
      if (estado.getAttribute("data-estado") === "ganador") fases.resultado++;
      else if (document.querySelector(".salida-oficial")) fases.salida++;
      else fases.mezcla++;
      const lado = Math.floor(canvas.width / 4);
      const pixels = ctx.getImageData(lado, lado, lado * 2, lado * 2).data;
      if (!canvas.isConnected || !pixels.some((v, i) => i % 4 === 3 && v > 0))
        fases.vacias++;
    }
    return fases;
  });
  expect(muestras.mezcla).toBeGreaterThan(3);
  expect(muestras.salida).toBeGreaterThan(3);
  expect(muestras.resultado).toBe(3);
  expect(muestras.vacias).toBe(0);
  expect(red).toEqual([]);
});

async function elegirJuego(
  page: Page,
  juego: "Esfera de pelotas" | "Ruleta de la suerte" | "Cajas misteriosas" | "Máquina de garra",
) {
  await page.getByRole("button", { name: "Cambiar juego" }).click();
  const selector = page.getByRole("dialog", { name: "Cambiar juego" });
  await selector.getByRole("radio", { name: juego }).check();
  await selector.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(page.locator(".visor-juegos")).toHaveAttribute(
    "aria-busy",
    "false",
  );
}

const disco = (page: Page) => page.locator(".ruleta canvas");
const numeroRuleta = (page: Page) => page.locator(".numero-escenario");
const leerAngulo = (page: Page) =>
  disco(page).evaluate((canvas) =>
    Number((canvas as HTMLCanvasElement).style.transform.slice(7, -4)),
  );

test("Ruleta alinea el indicador y conserva el ángulo con 10 a 150 números", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await elegirJuego(page, "Ruleta de la suerte");
  await page.evaluate(() => {
    Math.random = () => 0.5;
  });
  for (const cantidad of [10, 25, 50, 75, 100, 125, 150]) {
    const esperado = Math.floor(cantidad / 2) + 1;
    await page
      .getByRole("combobox", { name: "Números", exact: true })
      .selectOption(String(cantidad));
    await expect(disco(page)).toHaveAttribute(
      "aria-label",
      cantidad + " segmentos elegibles",
    );
    await page.getByRole("button", { name: "Iniciar", exact: true }).click();
    await page
      .getByRole("button", { name: "Girar ruleta" })
      .dblclick({ force: true });
    await expect(page.locator(".historial-lab li")).toHaveCount(1);
    await expect(numeroRuleta(page)).toHaveText(
      String(esperado).padStart(3, "0"),
    );
    await expect(disco(page)).toHaveAttribute("data-segmento-ganador", "");
    const angulo = await leerAngulo(page);
    const indice =
      ((Math.round((-angulo / (2 * Math.PI)) * cantidad) % cantidad) +
        cantidad) %
      cantidad;
    expect(indice + 1).toBe(esperado);
    if (cantidad === 50) {
      await page
        .getByRole("button", { name: "Pantalla completa", exact: true })
        .click();
      await page
        .locator(".escenario-lab")
        .screenshot({ path: test.info().outputPath("ruleta-50-numeros.png") });
      await page
        .getByRole("button", { name: "Salir de pantalla completa" })
        .click();
    }
    await page
      .getByRole("button", { name: "Continuar con el mismo juego" })
      .click();
    await expect(disco(page)).toHaveAttribute(
      "aria-label",
      cantidad - 1 + " segmentos elegibles",
    );
    expect(await leerAngulo(page)).toBe(angulo);
    await expect(page.locator(".historial-lab li")).toHaveCount(1);
    await page.getByRole("button", { name: "Reiniciar" }).click();
    await expect(page.locator(".historial-lab li")).toHaveCount(0);
  }
  expect(red).toEqual([]);
});

test("Relevo visible esfera a ruleta y vuelta conserva premio, exclusiones e historial", async ({
  page,
}) => {
  const red = await ingresar(page);
  const errores: string[] = [];
  page.on("pageerror", (error) => errores.push(error.message));
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.getByRole("button", { name: "Extraer pelota" }).click();
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await page.getByRole("button", { name: "Cambiar juego" }).click();
  const selector = page.getByRole("dialog", { name: "Cambiar juego" });
  await selector.getByRole("radio", { name: "Ruleta de la suerte" }).check();
  await selector.screenshot({
    path: test.info().outputPath("selector-dos-juegos.png"),
  });
  await selector.getByRole("button", { name: "Cancelar" }).click();
  await expect(
    page.getByText("Premio 1 de 25", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Cambiar juego" }).click();
  await selector.getByRole("radio", { name: "Ruleta de la suerte" }).check();
  await selector.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(page.locator(".visor-juegos")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "Continuar con el mismo juego" }),
  ).toBeDisabled();
  const capas = await page.locator(".visor-juegos").evaluate(async (visor) => {
    let muestras = 0,
      vacias = 0,
      dobles = 0;
    while (visor.getAttribute("aria-busy") === "true" && muestras < 50) {
      await new Promise((r) => setTimeout(r, 15));
      const activas = visor.querySelectorAll(
        ".capa-juego:not(.entrante) canvas",
      );
      muestras++;
      if (!activas.length) vacias++;
      if (activas.length > 1) dobles++;
    }
    return { muestras, vacias, dobles };
  });
  expect(capas.muestras).toBeGreaterThan(3);
  expect(capas.vacias + capas.dobles).toBe(0);
  await expect(
    page.getByText("Premio 2 de 25", { exact: true }),
  ).toBeVisible();
  await expect(disco(page)).toHaveAttribute(
    "aria-label",
    "99 segmentos elegibles",
  );
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await page.getByRole("button", { name: "Girar ruleta" }).click();
  await expect(page.locator(".historial-lab li")).toHaveCount(2);
  const final = await leerAngulo(page);
  const canvas = await disco(page).elementHandle();
  await elegirJuego(page, "Ruleta de la suerte");
  expect(await canvas!.evaluate((e) => e.isConnected)).toBe(true);
  expect(await leerAngulo(page)).toBe(final);
  await page.getByRole("button", { name: "Girar ruleta" }).click();
  await expect(page.locator(".historial-lab li")).toHaveCount(3);
  const guardado = await leerAngulo(page);
  await elegirJuego(page, "Esfera de pelotas");
  await expect(page.getByLabel("97 pelotas en la esfera")).toBeVisible();
  await elegirJuego(page, "Ruleta de la suerte");
  await expect(disco(page)).toHaveAttribute(
    "aria-label",
    "97 segmentos elegibles",
  );
  expect(await leerAngulo(page)).toBe(guardado);
  await expect(page.locator(".historial-lab li")).toHaveCount(3);
  await expect(page.locator(".historial-lab li[data-juego=wheel]")).toHaveCount(
    2,
  );
  expect(errores).toEqual([]);
  expect(red).toEqual([]);
});

test("Ruleta de tres rondas comparte celebración y sonidos y conserva el escenario en pantalla completa", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Duración de extracción (s)").fill("1");
  await page.getByLabel("Regla de extracción").selectOption("3");
  await elegirJuego(page, "Ruleta de la suerte");
  const tonos = await page.evaluateHandle(() => {
    const frecuencias: number[] = [];
    const iniciar = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      frecuencias.push(this.frequency.value);
      return iniciar.apply(this, args);
    };
    return frecuencias;
  });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const cambiar = page.getByRole("button", { name: "Cambiar juego" });
  const girar = page.getByRole("button", { name: "Girar ruleta" });
  for (const ronda of [1, 2, 3]) {
    await girar.click();
    await expect(cambiar).toBeDisabled();
    await expect(page.locator(".historial-lab li")).toHaveCount(ronda);
    if (ronda < 3) {
      await expect(
        page.getByText("Extraído sin premio", { exact: true }),
      ).toBeVisible();
      await expect(cambiar).toBeDisabled();
      await expect(page.locator(".ruleta .celebracion-pelota")).toHaveCount(0);
    }
  }
  await expect(cambiar).toBeEnabled();
  await expect(page.locator(".ruleta .celebracion-pelota i")).toHaveCount(26);
  await page.locator(".escenario-lab").screenshot({
    path: test.info().outputPath("ruleta-celebracion-movil.png"),
  });
  expect(
    await tonos.evaluate(
      (f) =>
        f.includes(390) &&
        f.includes(560) &&
        f.includes(440) &&
        f.includes(784),
    ),
  ).toBe(true);
  await page.getByLabel("Confeti").uncheck();
  await expect(page.locator(".ruleta .celebracion-pelota i")).toHaveCount(0);
  const canvas = await disco(page).elementHandle();
  const angulo = await leerAngulo(page);
  await page
    .getByRole("button", { name: "Pantalla completa", exact: true })
    .click();
  await cambiar.click();
  const selectorCompleto = page
    .locator(".escenario-lab:fullscreen")
    .getByRole("dialog", { name: "Cambiar juego" });
  await expect(selectorCompleto).toBeVisible();
  await selectorCompleto.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("ruleta-pantalla-completa.png"),
  });
  await page
    .getByRole("button", { name: "Salir de pantalla completa" })
    .click();
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  expect(await canvas!.evaluate((c) => c.isConnected)).toBe(true);
  expect(await leerAngulo(page)).toBe(angulo);
  const desbordamiento = await page.evaluate(() => ({
    exceso: document.documentElement.scrollWidth - innerWidth,
    elementos: [...document.querySelectorAll("main *")]
      .filter((elemento) => elemento.getBoundingClientRect().right > innerWidth + 1)
      .map((elemento) => elemento.getAttribute("class") || elemento.tagName)
      .slice(0, 10),
  }));
  expect(desbordamiento.exceso, desbordamiento.elementos.join(", ")).toBeLessThanOrEqual(1);
  expect(red).toEqual([]);
});

for (const [cantidad, juego, alternar, regla] of [
  [100, "Esfera de pelotas", false, 1],
  [100, "Ruleta de la suerte", false, 1],
  [150, "Ruleta de la suerte", false, 1],
  [25, "Cajas misteriosas", false, 1],
  [50, "Cajas misteriosas", false, 1],
  [100, "Cajas misteriosas", false, 1],
  [150, "Cajas misteriosas", false, 1],
  [100, "Máquina de garra", false, 1],
  [150, "Máquina de garra", false, 1],
  [150, "Máquina de garra", false, 3],
  [150, "Esfera de pelotas", true, 1],
  [150, "Esfera de pelotas", true, 3],
] as const) {
  test(
    `Estrés con ${cantidad} números, ${juego}, alternancia ${alternar} y regla ${regla}`,
    async ({ page }) => {
      const red = await ingresar(page);
      const errores: string[] = [];
      page.on("pageerror", (error) => errores.push(error.message));
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
      await page
        .getByRole("combobox", { name: "Números", exact: true })
        .selectOption(String(cantidad));
      await page.getByLabel("Regla de extracción").selectOption(String(regla));
      if (alternar)
        await page
          .getByLabel("Alternar juegos entre premios en modo automático")
          .check();
      else if (juego !== "Esfera de pelotas") await elegirJuego(page, juego);
      await page.clock.install();
      await page.getByRole("button", { name: "Iniciar", exact: true }).click();
      await page
        .getByRole("button", { name: "Extracciones automáticas" })
        .click();
      const filas = page.locator(".historial-lab li");
      await expect
        .poll(
          async () => {
            await page.clock.runFor(2000);
            return filas.count();
          },
          { timeout: 26000, intervals: [0] },
        )
        .toBe(25 * regla);
      const historico = (await filas.allTextContents()).reverse();
      expect(
        new Set(
          historico
            .filter((x) => x.endsWith("· Ganador"))
            .map((x) => x.split(" · ")[2]),
        ).size,
      ).toBe(25);
      for (let i = 0; i < 25; i++) {
        const rondas = historico.slice(i * regla, (i + 1) * regla);
        expect(new Set(rondas.map((x) => x.split(" · ")[2])).size).toBe(regla);
        for (const fila of rondas) {
          expect(fila).toContain("Premio " + (i + 1) + " ·");
          const catalogo = ["Esfera de pelotas", "Ruleta de la suerte", "Cajas misteriosas", "Máquina de garra"];
          expect(fila).toContain(alternar ? catalogo[i % catalogo.length] : juego);
        }
        expect(rondas.at(-1)).toMatch(/· Ganador$/);
      }
      await expect(
        page.getByText("Ensayo terminado", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Cambiar juego" }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: /Girar ruleta|Extraer pelota|Iniciar extracción/ }),
      ).toBeDisabled();
      await expect(lectura(page, "Ciclos de animación activos")).toHaveText(
        "0",
      );
      expect(errores).toEqual([]);
      expect(red).toEqual([]);
    },
  );
}

test("Cambios repetidos sin extraer y recuperación si falla la carga de la ruleta", async ({
  page,
}) => {
  const red = await ingresar(page);
  const importar = "**/src/ruleta.tsx";
  await page.route(importar, (ruta) => ruta.abort());
  await page.getByRole("button", { name: "Cambiar juego" }).click();
  await page.getByRole("radio", { name: "Ruleta de la suerte" }).check();
  await page.getByRole("button", { name: "Confirmar juego" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Se conserva el escenario anterior",
  );
  await expect(page.getByLabel("100 pelotas en la esfera")).toBeVisible();
  await page.unroute(importar);
  await page.reload();
  await page.getByRole("button", { name: "Herramientas de diagnóstico" }).click();
  for (let i = 0; i < 3; i++) {
    await elegirJuego(page, "Cajas misteriosas");
    await expect(page.locator(".visor-juegos [data-caja]")).toHaveCount(9);
    await elegirJuego(page, "Ruleta de la suerte");
    await expect(page.locator(".visor-juegos canvas")).toHaveCount(1);
    await elegirJuego(page, "Cajas misteriosas");
    await expect(page.locator(".visor-juegos [data-caja]")).toHaveCount(9);
    await elegirJuego(page, "Esfera de pelotas");
    await expect(page.locator(".visor-juegos canvas")).toHaveCount(1);
  }
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await expect(lectura(page, "Remontajes gráficos")).toHaveText("12");
  await expect(page.locator(".historial-lab li")).toHaveCount(0);
  expect(red).toEqual([]);
});

test("Ruleta pausa el reloj al ocultarse y conserva el resultado ante un fallo gráfico", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page
    .getByRole("combobox", { name: "Números", exact: true })
    .selectOption("150");
  await page.getByLabel("Calidad gráfica").selectOption("baja");
  await page.getByLabel("Duración de extracción (s)").fill("4");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await elegirJuego(page, "Ruleta de la suerte");
  await page.evaluate(() => {
    Math.random = () => 0.2;
  });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.getByRole("button", { name: "Girar ruleta" }).click();
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("1");
  const fps = Number(await lectura(page, "FPS actuales").textContent());
  expect(fps).toBeGreaterThan(0);
  expect(fps).toBeLessThan(33);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const detenido = await leerAngulo(page);
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  expect(await leerAngulo(page)).toBe(detenido);
  await expect(page.locator(".historial-lab li")).toHaveCount(0);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await disco(page).dispatchEvent("contextlost");
  await expect(
    page.getByText("El resultado se conserva."),
  ).toBeVisible();
  await expect(
    page.locator(".resultado-oficial[data-estado=ganador] .numero-escenario").filter({ hasText: /^031$/ }),
  ).toBeVisible({ timeout: 7500 });
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await elegirJuego(page, "Esfera de pelotas");
  await expect(page.getByLabel("149 pelotas en la esfera")).toBeVisible();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "La animación no está disponible" }),
  ).toHaveCount(0);
  await expect(lectura(page, "Errores detectados")).toHaveText("1");
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  expect(red).toEqual([]);
});

for (const [cantidad, alternar] of [[150, true], [100, false], [150, false]] as const)
test(`Estrés de 25 premios, ${cantidad} números y ${alternar ? "cuatro juegos" : "Máquina de garra"} con animación y reloj reales`, async ({
  page,
  context,
}) => {
  test.skip(
    process.env.RIFAPES_ESTRES_LAB !== "1",
    "Ensayo prolongado optativo con reloj real",
  );
  test.setTimeout(100000);
  const red = await ingresar(page);
  const errores: string[] = [];
  page.on("pageerror", (error) => errores.push(error.message));
  await page
    .getByRole("combobox", { name: "Números", exact: true })
    .selectOption(String(cantidad));
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  if (alternar) await page.getByLabel("Alternar juegos entre premios en modo automático").check();
  else await elegirJuego(page, "Máquina de garra");
  const cdp = await context.newCDPSession(page);
  await cdp.send("HeapProfiler.collectGarbage");
  const memoriaInicial = await cdp.send("Runtime.getHeapUsage");
  const transiciones = await page
    .locator(".visor-juegos")
    .evaluateHandle((visor) => {
      const datos = { muestrasConUnaEscena: 0, vacias: 0, maxEscenas: 0 };
      const observador = new MutationObserver(() => {
        const total = visor.querySelectorAll("canvas, .cajas-misteriosas svg").length;
        datos.maxEscenas = Math.max(datos.maxEscenas, total);
        if (total === 0) datos.vacias++;
        if (total === 1) datos.muestrasConUnaEscena++;
      });
      observador.observe(visor, { childList: true, subtree: true });
      return { datos, terminar: () => observador.disconnect() };
    });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.getByRole("button", { name: "Extracciones automáticas" }).click();
  await expect(page.getByText("Ensayo terminado")).toBeVisible({
    timeout: 90000,
  });
  await expect(page.locator(".historial-lab li")).toHaveCount(25);
  await expect(lectura(page, "Ciclos de animación activos")).toHaveText("0");
  await expect(lectura(page, "Remontajes gráficos")).toHaveText(alternar ? "24" : "1");
  const datos = await transiciones.evaluate((m) => {
    m.terminar();
    return m.datos;
  });
  expect(datos.vacias).toBe(0);
  if (alternar) {
    expect(datos.muestrasConUnaEscena).toBeGreaterThanOrEqual(24);
    expect(datos.maxEscenas).toBe(2);
  } else expect(datos.maxEscenas).toBeLessThanOrEqual(1);
  await cdp.send("HeapProfiler.collectGarbage");
  const memoriaFinal = await cdp.send("Runtime.getHeapUsage");
  console.log(
    JSON.stringify({
      ...datos,
      cantidad,
      alternar,
      antesMiB: (memoriaInicial.usedSize / 1048576).toFixed(2),
      despuesMiB: (memoriaFinal.usedSize / 1048576).toFixed(2),
    }),
  );
  await cdp.detach();
  expect(errores).toEqual([]);
  expect(red).toEqual([]);
});

test("El plazo de salida no revela el resultado antes de recibir la señal de visibilidad", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page.getByLabel("Duración de extracción (s)").fill("0.5");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await elegirJuego(page, "Ruleta de la suerte");
  await page.evaluate(() => {
    Math.random = () => 0.45;
  });
  await page.clock.install();
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.getByRole("button", { name: "Girar ruleta" }).click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
  });
  await page.clock.runFor(1500);
  await expect(page.locator(".historial-lab li")).toHaveCount(0);
  await expect(numeroRuleta(page)).not.toHaveText("046");
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(800);
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await expect(numeroRuleta(page)).toHaveText("046");
  expect(red).toEqual([]);
});

test("La flecha y el indicador coinciden en fotogramas reales con candidatos no consecutivos", async ({
  page,
}) => {
  const red = await ingresar(page);
  await page
    .getByRole("combobox", { name: "Números", exact: true })
    .selectOption("50");
  await page.getByLabel("Duración de extracción (s)").fill("2");
  await page.getByRole("slider", { name: "Volumen del sorteo" }).press("Home");
  await elegirJuego(page, "Ruleta de la suerte");
  await page.evaluate(() => {
    Math.random = () => 0.5;
  });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const girar = page.getByRole("button", { name: "Girar ruleta" });
  await girar.click();
  await expect(numeroRuleta(page)).toHaveText("026");
  await expect(page.locator(".historial-lab li")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Continuar con el mismo juego" })
    .click();
  await expect(disco(page)).toHaveAttribute(
    "aria-label",
    "49 segmentos elegibles",
  );
  await page.evaluate(() => {
    Math.random = () => 0.62;
  });
  await girar.click();
  const datos = await disco(page).evaluate(async (elemento) => {
    const canvas = elemento as HTMLCanvasElement;
    const salida = canvas.closest(".tablero-sorteo")!.querySelector(".numero-escenario")!;
    const elegibles = Array.from({ length: 50 }, (_, i) => i + 1).filter(
      (n) => n !== 26,
    );
    const vistos = new Set<number>();
    let diferencias = 0;
    const inicio = performance.now();
    for (let i = 0; i < 30 || performance.now() - inicio < 1000; i++) {
      await new Promise(requestAnimationFrame);
      const matriz = new DOMMatrix(getComputedStyle(canvas).transform);
      const punto = matriz.inverse().transformPoint(new DOMPoint(0, -1));
      const vueltas =
        (Math.atan2(punto.y, punto.x) + Math.PI / 2) / (2 * Math.PI);
      const indice =
        (Math.round(vueltas * elegibles.length) + elegibles.length) %
        elegibles.length;
      const esperado = elegibles[indice];
      vistos.add(esperado);
      if (Number(salida.textContent) !== esperado) diferencias++;
    }
    return { distintos: vistos.size, diferencias };
  });
  expect(datos.distintos).toBeGreaterThan(4);
  expect(datos.diferencias).toBe(0);
  await expect(page.locator(".historial-lab li")).toHaveCount(2);
  await expect(numeroRuleta(page)).toHaveText("032");
  const bordeBajoFlecha = await disco(page).evaluate((elemento) => {
    const canvas = elemento as HTMLCanvasElement;
    const matriz = new DOMMatrix(getComputedStyle(canvas).transform);
    const punto = matriz
      .inverse()
      .transformPoint(new DOMPoint(0, -0.462 * canvas.width));
    const x = Math.round(punto.x + canvas.width / 2);
    const y = Math.round(punto.y + canvas.height / 2);
    const pixeles = canvas
      .getContext("2d")!
      .getImageData(x - 1, y - 1, 3, 3).data;
    for (let i = 0; i < pixeles.length; i += 4) {
      if (
        pixeles[i] >= 248 &&
        pixeles[i + 1] >= 220 &&
        pixeles[i + 2] >= 135 &&
        pixeles[i + 2] <= 165
      )
        return true;
    }
    return false;
  });
  expect(bordeBajoFlecha).toBe(true);
  expect(red).toEqual([]);
});
