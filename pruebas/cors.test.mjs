import { test } from "node:test";
import assert from "node:assert/strict";
import { atenderConsultaHttp } from "../supabase/functions/_shared/cors.ts";

const destino =
  "https://proyecto.example/functions/v1/consultar-disponibilidad";
const adicional = "https://frontend-de-pruebas.example";
const cabecerasCliente = [
  "authorization",
  "apikey",
  "content-type",
  "x-client-info",
];

function solicitar(method, origin) {
  const headers = new Headers(origin === undefined ? {} : { Origin: origin });
  if (method === "OPTIONS") {
    headers.set("Access-Control-Request-Method", "POST");
    headers.set("Access-Control-Request-Headers", cabecerasCliente.join(","));
  }
  return new Request(destino, { method, headers });
}

const sinConsulta = () =>
  assert.fail("OPTIONS y GET no deben consultar la base");

for (const origen of [
  "https://rifape.pages.dev",
  "https://rifapes.netlify.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  adicional,
]) {
  test(`CORS y OPTIONS para ${origen}`, async () => {
    const origenAdicional = origen === adicional ? adicional : undefined;
    const preflight = await atenderConsultaHttp(
      solicitar("OPTIONS", origen),
      origenAdicional,
      sinConsulta,
    );
    assert.equal(preflight.status, 204);
    assert.equal(await preflight.text(), "");
    assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origen);
    assert.equal(preflight.headers.get("Vary"), "Origin");
    assert.equal(
      preflight.headers.get("Access-Control-Allow-Methods"),
      "POST, OPTIONS",
    );
    for (const nombre of cabecerasCliente)
      assert.ok(
        preflight.headers
          .get("Access-Control-Allow-Headers")
          .split(/,\s*/)
          .includes(nombre),
      );

    for (const status of [200, 400, 404, 429, 503]) {
      const respuesta = await atenderConsultaHttp(
        solicitar("POST", origen),
        origenAdicional,
        async (responder) =>
          responder(status === 200 ? { nombre: "Rifa" } : null, status),
      );
      assert.equal(respuesta.status, status);
      assert.equal(
        respuesta.headers.get("Access-Control-Allow-Origin"),
        origen,
      );
      assert.equal(respuesta.headers.get("Vary"), "Origin");
      assert.equal(respuesta.headers.get("Cache-Control"), "no-store");
      assert.deepEqual(
        await respuesta.json(),
        status === 200 ? { nombre: "Rifa" } : null,
      );
    }

    const metodo = await atenderConsultaHttp(
      solicitar("GET", origen),
      origenAdicional,
      sinConsulta,
    );
    assert.equal(metodo.status, 405);
    assert.equal(metodo.headers.get("Access-Control-Allow-Origin"), origen);
  });
}

test("Sin CORS para orígenes ajenos, previews, null o comodines", async () => {
  for (const origen of [
    "https://ajeno.example",
    "https://abc.rifape.pages.dev",
    "null",
    "*",
    "",
  ]) {
    const preflight = await atenderConsultaHttp(
      solicitar("OPTIONS", origen),
      "*",
      sinConsulta,
    );
    assert.equal(preflight.status, 403);
    for (const respuesta of [
      preflight,
      await atenderConsultaHttp(
        solicitar("POST", origen),
        "*",
        async (responder) => responder(null, 404),
      ),
    ]) {
      assert.equal(respuesta.headers.get("Access-Control-Allow-Origin"), null);
      assert.equal(respuesta.headers.get("Vary"), "Origin");
    }
  }
});

test("Las consultas sin Origin conservan el contrato HTTP", async () => {
  const respuesta = await atenderConsultaHttp(
    solicitar("POST"),
    undefined,
    async (responder) => responder({ nombre: "Rifa" }, 200),
  );
  assert.equal(respuesta.status, 200);
  assert.deepEqual(await respuesta.json(), { nombre: "Rifa" });
  assert.equal(respuesta.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(respuesta.headers.get("Vary"), "Origin");
});
