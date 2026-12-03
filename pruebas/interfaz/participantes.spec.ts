import { expect, test, type Page } from "@playwright/test";

const uid = "16da23a0-623e-4fd2-ba1d-ed85cb36b346";
const fecha = "2026-11-30T15:00:00Z";
const rifa = {
  id_rifa: "r1",
  nombre: "Rifa de noviembre",
  estado: "activa",
  fecha_sorteo: fecha,
  precio_numero: 1,
  cantidad_numeros: 100,
  tipo_metodo_pago: "Yape",
  nombre_metodo_pago: "Caja de prueba",
  referencia_pago: "900111222",
};
const rifas = [
  rifa,
  ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({
    ...rifa,
    id_rifa: "r" + i,
    nombre: "Rifa " + i,
    estado: i === 7 ? "anulada" : "activa",
  })),
];
const cliente = {
  id_persona: "p1",
  nombres: "María",
  apellidos: "García",
  telefono: "+51 987-654-321",
  fecha_creacion: fecha,
};
const reserva = {
  id_reserva: "reserva-101",
  id_venta: null,
  id_persona: cliente.id_persona,
  id_rifa: rifa.id_rifa,
  fecha_creacion: fecha,
  fecha_vencimiento: null,
  vencimiento_suspendido: false,
  estado: "activa",
  tarifa_heredada: false,
  total: 50,
  abonado: 0,
  saldo: 50,
  numeros: [91, 92, 93],
};

function venta(
  id: string,
  idRifa: string,
  idPersona: string,
  estado = "pagada",
) {
  return {
    id_venta: id,
    id_rifa: idRifa,
    id_persona: idPersona,
    estado,
    fecha_venta: fecha,
    fecha_cancelacion: estado === "cancelada" ? fecha : null,
    estado_antes_anulacion: estado === "cancelada" ? "pagada" : null,
    id_reserva_origen: null,
    total: id === "v1" ? 50 : 1,
  };
}

async function escenario(page: Page, cantidad = 68, soloReserva = false) {
  const personas = Array.from({ length: cantidad }, (_, i) =>
    i === 0
      ? cliente
      : {
          id_persona: "p" + (i + 1),
          nombres:
            "Persona " +
            String(i + 1).padStart(4, "0") +
            (i === 1
              ? " de nombre compuesto extraordinariamente largo para comprobar que la tabla mantiene sus columnas"
              : ""),
          apellidos: "",
          telefono: "",
          fecha_creacion: "2026-11-01T15:00:00Z",
        },
  );
  const ventas = [
    ...["v1", "v2", "v3", "v4", "v5", "v6"].map((id, i) =>
      venta(id, i === 5 ? "r1" : "r" + (i + 1), "p1"),
    ),
    venta("invalida", "r7", "p1"),
    venta("baja", "r6", "p1", "cancelada"),
    ...[1, 2, 4, 10].flatMap((rifasCompradas, i) =>
      rifas
        .filter((r) => r.estado === "activa")
        .slice(0, rifasCompradas)
        .map((r) => venta(`v-${i}-${r.id_rifa}`, r.id_rifa, `p${i + 2}`)),
    ),
  ].filter((v) => !soloReserva && Number(v.id_persona.slice(1)) <= cantidad);
  const lineas = ventas.flatMap((v) =>
    Array.from({ length: v.id_venta === "v1" ? 50 : 1 }, (_, i) => ({
      ...v,
      id_detalle_venta: v.id_venta + "." + i,
      numero: i + 1,
      estado_detalle: v.estado === "cancelada" ? "cancelado" : "activo",
      total_original: v.total,
    })),
  );
  const estado = {
    cobro: cantidad ? reserva : (undefined as typeof reserva | undefined),
    reservaEmitida: false,
    grupoIncompleto: false,
    errorRecordatorio: false,
    errorPersonas: false,
    confirmaciones: 0,
    guardadosPersona: 0,
  };
  const recordatorios: Record<string, unknown>[] = [];
  const user = { id: uid, aud: "authenticated", role: "authenticated" };
  const token =
    [
      { alg: "HS256", typ: "JWT" },
      {
        sub: uid,
        role: "authenticated",
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".AA";
  await page
    .context()
    .route("https://web.whatsapp.com/**", (route) =>
      route.fulfill({ body: "WhatsApp de prueba" }),
    );
  await page.route("https://pruebas.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    const tabla = url.pathname.split("/").at(-1);
    const args = route.request().postDataJSON();
    let data: unknown = [];
    if (tabla === "token")
      data = {
        access_token: token,
        refresh_token: "prueba",
        expires_in: 3600,
        user,
      };
    if (tabla === "perfil") data = [{ id_perfil: uid }];
    if (tabla === "persona") {
      if (estado.errorPersonas)
        return route.fulfill({
          status: 500,
          json: { message: "Directorio no disponible" },
        });
      data = personas;
    }
    if (tabla === "rifa") data = rifas;
    if (tabla === "numero_rifa")
      data = Array.from({ length: 100 }, (_, i) => ({
        id_numero_rifa: "n" + (i + 1),
        numero: i + 1,
        estado: "disponible",
      }));
    if (tabla === "venta") data = ventas;
    if (tabla === "vw_pagos_historicos" && !soloReserva && cantidad)
      data = [
        {
          id_pago: "pago-prueba",
          id_venta: "v1",
          fecha_pago: fecha,
          importe: 50,
          total_historico: 50,
          medio_pago: "Yape",
          referencia: "Operación Yape",
        },
      ];
    if (tabla === "movimiento_devolucion" && cantidad)
      data = [
        {
          id_movimiento: "d1",
          importe: 5,
          fecha_efectiva: fecha,
          compromiso_devolucion: { id_venta: "v1" },
        },
      ];
    if (tabla === "cotizar_compra")
      data = { total: args.p_cantidad, ofertas: [] };
    if (tabla === "vw_historial_reservas" && cantidad) data = [reserva];
    if (tabla === "detalle_reserva" && cantidad)
      data = reserva.numeros.map((numero) => ({
        id_reserva: reserva.id_reserva,
        numero_rifa: { numero },
        id_numero_rifa: "n" + numero,
      }));
    if (tabla === "vw_detalle_ventas") data = lineas;
    if (tabla === "detalle_venta")
      data = lineas.filter((l) => l.estado_detalle === "activo");
    if (tabla === "vw_cobros_reserva" && estado.cobro) data = [estado.cobro];
    if (tabla === "vw_historial_ganadores" && cantidad)
      data = [
        { id_persona: "p1", id_rifa: "r1" },
        { id_persona: "p1", id_rifa: "r1" },
      ];
    if (tabla === "resultado_sorteo" && cantidad)
      data = [1, 2].map((i) => ({
        id_resultado: "resultado-" + i,
        fecha_resultado: fecha,
        sorteo: { id_rifa: "r1" },
        extraccion_sorteo: {
          id_persona: "p1",
          es_ganadora: true,
          numero_rifa: { numero: i },
        },
        premio_rifa: {
          nombre: "Premio " + i,
          imagen_url: null,
          es_sorpresa: i === 2,
        },
      }));
    if (tabla === "vw_comprobantes_operacion" && cantidad)
      data = [
        {
          id_rifa: "r1",
          id_persona: "p1",
          estado: "emitido",
          token_grupo: "boleto-prueba",
          numeros: [
            ...(!soloReserva ? [1] : []),
            ...(estado.reservaEmitida ? [91] : []),
            ...(!estado.reservaEmitida || estado.grupoIncompleto ? [92] : []),
          ],
          estados_numeros: [
            ...(!soloReserva ? [{ numero: 1, estado_numero: "pagada" }] : []),
            { numero: 92, estado_numero: "reservado" },
            ...(estado.reservaEmitida
              ? [{ numero: 91, estado_numero: "reservado" }]
              : []),
          ],
        },
      ];
    if (
      tabla === "vw_boletos_rifa" &&
      cantidad &&
      url.searchParams.has("id_persona")
    )
      data = [
        ...(!soloReserva
          ? [
              {
                id_boleto: "boleta-pagada",
                id_rifa: "r1",
                id_venta: "v1",
                id_reserva: null,
                numero: 1,
                estado: "emitido",
              },
            ]
          : []),
        ...(estado.reservaEmitida
          ? [
              {
                id_boleto: "043788bf-463d-49cd-9a62-45764471f4d0",
                id_rifa: "r1",
                id_venta: null,
                id_reserva: reserva.id_reserva,
                numero: 91,
                estado: "emitido",
              },
              {
                id_boleto: "boleta-anulada",
                id_rifa: "r1",
                id_venta: null,
                id_reserva: reserva.id_reserva,
                numero: 92,
                estado: "anulado",
              },
            ]
          : []),
      ];
    if (tabla === "recordatorio_pago") data = recordatorios;
    if (tabla === "guardar_persona") {
      estado.guardadosPersona++;
      const p = {
        id_persona: args.p_persona ?? "nueva",
        nombres: args.p_nombres,
        apellidos: args.p_apellidos,
        telefono: args.p_telefono,
        fecha_creacion: fecha,
      };
      const i = personas.findIndex((x) => x.id_persona === p.id_persona);
      if (i >= 0) personas[i] = p;
      else personas.push(p);
      data = p.id_persona;
    }
    if (tabla === "confirmar_recordatorio_pago") {
      estado.confirmaciones++;
      if (estado.errorRecordatorio)
        return route.fulfill({
          status: 500,
          json: { message: "Sin conexión" },
        });
      if (!recordatorios.some((r) => r.id_recordatorio === args.p_solicitud))
        recordatorios.push({
          id_recordatorio: args.p_solicitud,
          id_reserva: args.p_reserva,
          id_venta: null,
          id_perfil: uid,
          reserva: { id_persona: "p1", id_rifa: "r1" },
          perfil: { nombre: "Administradora de prueba" },
          saldo_recordado: args.p_saldo,
          mensaje: args.p_mensaje,
          canal: "WhatsApp",
          fecha_confirmacion: new Date().toISOString(),
        });
      data = args.p_solicitud;
    }
    if (Array.isArray(data)) {
      for (const campo of [
        "id_persona",
        "id_rifa",
        "id_reserva",
        "id_recordatorio",
        "estado_detalle",
      ]) {
        const valor = url.searchParams.get(campo);
        if (valor?.startsWith("eq."))
          data = (data as Record<string, unknown>[]).filter(
            (x) => !(campo in x) || x[campo] === valor.slice(3),
          );
      }
      const desde = Number(url.searchParams.get("offset") ?? 0);
      if (url.searchParams.has("limit"))
        data = (data as unknown[]).slice(
          desde,
          desde + Number(url.searchParams.get("limit")),
        );
    }
    return route.fulfill({ json: data });
  });
  return estado;
}

async function entrar(page: Page) {
  await page.goto("/");
  const correo = page.getByLabel("Correo electrónico");
  await expect(
    correo
      .or(page.getByRole("button", { name: "Abrir menú" }))
      .or(page.getByRole("navigation", { name: "Módulos" })),
  ).toBeVisible();
  if (await correo.isVisible()) {
    await correo.fill("admin@example.invalid");
    await page.getByLabel("Contraseña").fill("prueba");
    await page.getByRole("button", { name: "Ingresar" }).click();
  }
  if (page.viewportSize()!.width <= 960)
    await page.getByRole("button", { name: "Abrir menú" }).click();
  await page
    .getByRole("navigation", { name: "Módulos" })
    .getByRole("button", { name: "Participantes", exact: true })
    .click();
}

for (const cantidad of [0, 1, 10, 68, 100, 500, 1000, 5001]) {
  test(`El directorio pagina y busca globalmente entre ${cantidad} participantes`, async ({
    page,
  }) => {
    await escenario(page, cantidad);
    await entrar(page);
    await expect(page.locator(".centro-persona")).toHaveCount(
      Math.min(cantidad, 10),
    );
    const registrados = page
      .getByText("Participantes registrados", { exact: true })
      .locator("..");
    await expect(registrados).toContainText(String(cantidad));
    if (cantidad > 10) {
      await page.getByRole("button", { name: "Última página" }).click();
      await expect(
        page.getByText(
          `Página ${Math.ceil(cantidad / 10)} de ${Math.ceil(cantidad / 10)}.`,
        ),
      ).toBeVisible();
      await page.getByRole("searchbox").fill("  MARIA   garcia ");
      await expect(page.locator(".centro-persona")).toHaveCount(1);
      await expect(page.getByText("Página 1 de 1.")).toBeVisible();
      await page.getByRole("searchbox").fill("987 654 321");
      await expect(
        page.getByRole("button", { name: "Consultar a María García" }),
      ).toBeVisible();
    }
  });
}

test("Perfil conserva filtros y distingue compras, bajas, números, boletos y premios", async ({
  page,
}) => {
  await escenario(page);
  await entrar(page);
  await page.getByLabel("Clasificación").selectOption("Frecuente");
  await page.getByRole("button", { name: "Consultar a María García" }).click();
  await expect(
    page.getByRole("heading", { name: "María García" }),
  ).toBeVisible();
  await expect(
    page.getByText("Rifas participadas", { exact: true }).locator(".."),
  ).toContainText("5");
  await expect(
    page.getByText("Total pagado", { exact: true }).locator(".."),
  ).toContainText("50.00");
  await page
    .getByRole("button", { name: "Rifas y números", exact: true })
    .click();
  await page.getByText(/Ver los 50 números/).click();
  await expect(
    page
      .locator(".centro-operacion details[open] .centro-fichas")
      .getByText("050", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ver boleto emitido" }).first(),
  ).toHaveAttribute("href", /boleto\/boleto-prueba/);
  await page.getByLabel("Estado de la operación").selectOption("anulada");
  await expect(page.locator(".centro-operacion")).toHaveCount(1);
  await page.getByRole("button", { name: "Pagos", exact: true }).click();
  const pagos = page.getByRole("table", { name: "Historial de pagos" });
  await expect(pagos.getByText(/Yape/).first()).toBeVisible();
  await expect(pagos).not.toContainText("pago-prueba");
  await page
    .getByRole("button", { name: "Premios ganados", exact: true })
    .click();
  await expect(page.locator(".centro-premio")).toHaveCount(2);
  await expect(page.getByText(/Premio sorpresa/)).toBeVisible();
  await page.getByRole("button", { name: "Volver al directorio" }).click();
  await expect(page.getByLabel("Clasificación")).toHaveValue("Frecuente");
  await page.getByLabel("Registros por página").selectOption("20");
  await page.reload();
  await entrar(page);
  await expect(page.getByLabel("Registros por página")).toHaveValue("20");
});

test("La frecuencia distingue 0, 1, 2, 4, 5 y 10 rifas válidas", async ({
  page,
}) => {
  await escenario(page, 6);
  await entrar(page);
  for (const [nombres, clase, rifas] of [
    ["Persona 0006", "Sin participación", 0],
    ["Persona 0002", "Nuevo", 1],
    ["Persona 0003", "Recurrente", 2],
    ["Persona 0004", "Recurrente", 4],
    ["María García", "Frecuente", 5],
    ["Persona 0005", "Frecuente", 10],
  ] as const) {
    const fila = page.locator(".centro-persona").filter({ hasText: nombres });
    await expect(fila.getByText(clase, { exact: true })).toBeVisible();
    await expect(fila.getByRole("cell").nth(2)).toContainText(String(rifas));
  }
});

test("Alta y edición usan coincidencias autorizadas con confirmación invalidable", async ({
  page,
}) => {
  const estado = await escenario(page);
  await entrar(page);
  await page.getByRole("button", { name: "Nuevo participante" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Nombres").fill("MARIA");
  await dialogo.getByLabel("Apellidos").fill("Garcia");
  await dialogo.getByLabel("Teléfono").fill("987 654 321");
  await dialogo.getByRole("button", { name: "Guardar participante" }).click();
  await expect(
    dialogo.getByText("Posible participante duplicado."),
  ).toBeVisible();
  expect(estado.guardadosPersona).toBe(0);
  await dialogo
    .getByRole("button", { name: "Confirmar que se trata de otra persona" })
    .click();
  await dialogo.getByLabel("Nombres").fill("Ana");
  await dialogo.getByRole("button", { name: "Guardar participante" }).click();
  await expect(
    dialogo.getByText("Mismo teléfono", { exact: false }),
  ).toBeVisible();
  await dialogo
    .getByRole("button", { name: "Confirmar que se trata de otra persona" })
    .click();
  await dialogo.getByRole("button", { name: "Guardar participante" }).click();
  await expect(page.getByRole("heading", { name: "Ana Garcia" })).toBeVisible();
  await page.getByRole("button", { name: "Editar datos" }).click();
  await dialogo.getByLabel("Teléfono").fill("999 999 222");
  await dialogo.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialogo).not.toBeVisible();
  expect(estado.guardadosPersona).toBe(2);
});

test("Cobros abren la operación, revalidan saldo y registran únicamente un envío declarado", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const estado = await escenario(page);
  await entrar(page);
  await page
    .getByRole("button", { name: "Cobros pendientes", exact: true })
    .click();
  await page.getByRole("searchbox").fill("091");
  const fila = page.locator(".centro-cobro");
  await expect(fila).toHaveCount(1);
  await fila.getByRole("button", { name: "Ver operación" }).click();
  await expect(
    page.locator('[id="operacion-reserva:reserva-101"]'),
  ).toHaveAttribute("open", "");
  await page.getByRole("button", { name: "Volver a Participantes" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("091");
  await fila.getByRole("button", { name: "Recordar pago" }).click();
  let dialogo = page.getByRole("dialog");
  await dialogo.getByRole("radio", { name: "Formal" }).check();
  await dialogo.getByLabel("Incluir método de pago").check();
  await expect(dialogo.getByLabel("Editar mensaje")).toHaveValue(
    /Caja de prueba/,
  );
  const mensaje =
    (await dialogo.getByLabel("Editar mensaje").inputValue()) +
    "\nTexto revisado.";
  await dialogo.getByLabel("Editar mensaje").fill(mensaje);
  page.once("dialog", (d) => d.dismiss());
  await dialogo.getByRole("radio", { name: "Directo" }).click();
  await expect(dialogo.getByLabel("Editar mensaje")).toHaveValue(mensaje);
  await dialogo.getByRole("button", { name: "Copiar mensaje" }).click();
  await expect(dialogo.getByText("Mensaje copiado.")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"),
      ),
    )
    .toBe(mensaje);
  expect(estado.confirmaciones).toBe(0);
  estado.cobro = undefined;
  await dialogo.getByRole("button", { name: "Abrir WhatsApp" }).click();
  await expect(dialogo.getByRole("alert")).toContainText(
    "ya no tiene un saldo cobrable",
  );
  await dialogo.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(estado.confirmaciones).toBe(0);
  estado.cobro = reserva;
  await fila.getByRole("button", { name: "Recordar pago" }).click();
  const popup = page.waitForEvent("popup");
  await dialogo.getByRole("button", { name: "Abrir WhatsApp" }).click();
  await (await popup).close();
  dialogo = page.getByRole("dialog", {
    name: "¿Enviaste el recordatorio por WhatsApp?",
  });
  await expect(dialogo).toBeVisible();
  expect(estado.confirmaciones).toBe(0);
  estado.errorRecordatorio = true;
  await dialogo
    .getByRole("button", { name: "Sí, registrar recordatorio" })
    .click();
  await expect(dialogo.getByRole("status")).toHaveText("Sin conexión");
  await page.reload();
  await entrar(page);
  await expect(dialogo).toBeVisible();
  estado.errorRecordatorio = false;
  await dialogo
    .getByRole("button", { name: "Sí, registrar recordatorio" })
    .click();
  await expect(
    page.getByText("Recordatorio confirmado y registrado."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Recordatorios", exact: true })
    .click();
  await expect(
    page.getByText("Envío confirmado por administrador"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ver mensaje" }).click();
  await expect(
    page.getByRole("dialog").getByText(/Saldo pendiente/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page
    .getByRole("button", { name: "Cobros pendientes", exact: true })
    .click();
  await fila.getByRole("button", { name: "Recordar pago" }).click();
  await expect(
    page.getByText("Ya registraste un recordatorio hoy."),
  ).toBeVisible();
  expect(estado.confirmaciones).toBe(2);
});

for (const ancho of [360, 390, 768, 1024, 1440, 1920]) {
  for (const tema of ["claro", "oscuro"] as const) {
    test(`Participantes a ${ancho}px, tema ${tema} y navegación con teclado`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: ancho, height: 800 });
      await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
      await escenario(page);
      await entrar(page);
      await expect(page.locator("html")).toHaveAttribute("data-tema", tema);
      const perfil = page.getByRole("button", {
        name: "Consultar a María García",
      });
      await expect(
        page.getByRole("table", { name: "Directorio de participantes" }),
      ).toBeVisible();
      if (ancho === 1440) {
        const filas = page.locator(".centro-persona");
        const primera = await filas
          .nth(0)
          .getByRole("cell")
          .nth(1)
          .boundingBox();
        const segunda = await filas
          .nth(1)
          .getByRole("cell")
          .nth(1)
          .boundingBox();
        expect(segunda!.x).toBe(primera!.x);
        const nombreLargo = page
          .getByText(/^Persona 0002 de nombre compuesto/)
          .first();
        expect(
          await nombreLargo.evaluate(
            (elemento) => elemento.scrollWidth > elemento.clientWidth,
          ),
        ).toBe(true);
      }
      if ([360, 1440].includes(ancho))
        await page.screenshot({
          path: test.info().outputPath("directorio.png"),
        });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(ancho);
      await perfil.focus();
      await perfil.press("Enter");
      await expect(
        page.getByRole("heading", { name: "María García" }),
      ).toBeFocused();
      await expect(
        page.locator(".centro-foto .biblioteca-imagen").first(),
      ).toHaveCSS("height", "48px");
      if ([360, 768, 1440].includes(ancho))
        await page.screenshot({ path: test.info().outputPath("perfil.png") });
      await page.getByRole("button", { name: "Editar datos" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).not.toBeVisible();
      await page
        .locator(".centro-cabecera-perfil")
        .getByRole("button", { name: "Recordar pago" })
        .click();
      const modal = page.getByRole("dialog", { name: "Recordar pago" });
      await expect(modal.getByText("Vista previa de WhatsApp")).toBeVisible();
      const caja = await modal.boundingBox();
      expect(caja!.width).toBeLessThan(ancho);
      expect(caja!.height).toBeLessThan(800);
      await modal
        .getByRole("button", { name: "Cancelar", exact: true })
        .focus();
      await expect(
        modal.getByRole("button", { name: "Cancelar", exact: true }),
      ).toBeFocused();
      if ([360, 1440].includes(ancho))
        await page.screenshot({
          path: test.info().outputPath("recordatorio.png"),
        });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(ancho);
    });
  }
}

for (const modo of ["Venta", "Reserva"]) {
  test(`Comprobar coincidencias en ${modo.toLowerCase()} conserva el número seleccionado`, async ({
    page,
  }) => {
    const estado = await escenario(page, 68);
    await entrar(page);
    await page
      .getByRole("button", { name: "Consultar a María García" })
      .click();
    await page
      .getByRole("button", { name: "Rifas y números", exact: true })
      .click();
    await page
      .locator(".centro-operacion")
      .filter({ hasText: "Rifa de noviembre" })
      .getByRole("button", { name: "Ver operación", exact: true })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Número 94, disponible", exact: true })
      .click();
    const asignacion = page.getByRole("region", { name: "Asignar números" });
    if (modo === "Reserva") {
      await asignacion
        .getByRole("searchbox", { name: "Buscar participante" })
        .fill("maría");
      await asignacion.getByRole("button", { name: /María García/ }).click();
      await asignacion.getByLabel("Operación").selectOption("reserva");
      await asignacion
        .getByRole("button", { name: "Cambiar participante" })
        .click();
    }
    await asignacion
      .getByRole("button", { name: "Registrar nuevo participante" })
      .click();
    await asignacion.getByLabel("Nombre completo").fill("maria garcia");
    await asignacion.getByLabel("Número de teléfono").fill("51987654321");
    estado.errorPersonas = true;
    await asignacion
      .getByRole("button", { name: "Guardar y seleccionar" })
      .click();
    await expect(
      asignacion.getByText(/No se pudieron comprobar los posibles duplicados/),
    ).toBeVisible();
    estado.errorPersonas = false;
    await asignacion
      .getByRole("button", { name: "Guardar y seleccionar" })
      .click();
    await expect(
      asignacion.getByText("Posible participante duplicado."),
    ).toBeVisible();
    await asignacion
      .getByRole("button", { name: "Consultar perfil existente" })
      .click();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("heading", { name: "Rifas y números" }),
    ).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar", exact: true })
      .click();
    await asignacion
      .getByRole("button", { name: "Utilizar participante existente" })
      .click();
    await expect(asignacion.getByText("María García")).toBeVisible();
    await expect(
      asignacion.getByRole("button", { name: "Retirar número 094" }),
    ).toBeVisible();
    await expect(asignacion.getByLabel("Operación")).toHaveValue(
      modo.toLowerCase(),
    );
    expect(estado.guardadosPersona).toBe(0);
  });
}

test("Una reserva conserva su clasificación y solo ofrece su propio comprobante vigente", async ({
  page,
}) => {
  const estado = await escenario(page, 1, true);
  await entrar(page);
  await expect(
    page.locator(".centro-persona").getByText("Con reserva", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Consultar a María García" }).click();
  const tarjeta = page.locator(".centro-operacion").first();
  await expect(
    tarjeta.getByText("Reserva vigente", { exact: true }),
  ).toBeVisible();
  await expect(
    tarjeta.getByRole("link", { name: "Ver comprobante de reserva" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Volver al directorio" }).click();
  estado.reservaEmitida = true;
  await page.getByRole("button", { name: "Consultar a María García" }).click();
  await expect(
    tarjeta.getByRole("link", { name: "Ver comprobante de reserva" }),
  ).toHaveAttribute("href", /boleto-prueba/);
  await expect(
    tarjeta.getByRole("button", { name: "Compartir comprobante" }),
  ).toBeVisible();
  await expect(
    tarjeta.getByRole("link", { name: "Ver boleto emitido" }),
  ).toHaveCount(0);
  await tarjeta.getByText("Números del boleto (2)").click();
  await expect(tarjeta.getByText("N.º 091", { exact: true })).toBeVisible();
  await expect(tarjeta.getByText("Anulado", { exact: true })).toBeVisible();
  await expect(tarjeta).not.toContainText(
    "043788bf-463d-49cd-9a62-45764471f4d0",
  );
  await page.getByRole("button", { name: "Volver al directorio" }).click();
  estado.grupoIncompleto = true;
  await page.getByRole("button", { name: "Consultar a María García" }).click();
  await expect(
    tarjeta.getByRole("link", { name: "Ver comprobante de reserva" }),
  ).toBeVisible();
  await expect(
    tarjeta.getByRole("button", { name: "Compartir comprobante" }),
  ).toHaveCount(0);
});
