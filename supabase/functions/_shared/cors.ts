const origenesPermitidos = new Set([
  "https://rifapes.netlify.app",
  "https://rifape.pages.dev",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

export async function atenderConsultaHttp(
  req: Request,
  origenAdicional: string | undefined,
  consultar: (
    responder: (valor: unknown, status: number) => Response,
  ) => Promise<Response>,
) {
  const origen = req.headers.get("Origin");
  const autorizado =
    origen !== null &&
    (origenesPermitidos.has(origen) ||
      (origen === origenAdicional &&
        /^https?:\/\//.test(origen) &&
        URL.canParse(origen) &&
        new URL(origen).origin === origen));
  const headers = new Headers({
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (autorizado) {
    headers.set("Access-Control-Allow-Origin", origen);
    headers.set(
      "Access-Control-Allow-Headers",
      "content-type, apikey, authorization, x-client-info",
    );
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }

  if (req.method === "OPTIONS")
    return new Response(null, {
      status: origen !== null && !autorizado ? 403 : 204,
      headers,
    });

  headers.set("Content-Type", "application/json");
  const responder = (valor: unknown, status: number) =>
    new Response(JSON.stringify(valor), { status, headers });
  if (req.method !== "POST") return responder(null, 405);
  try {
    return await consultar(responder);
  } catch (error) {
    console.error("Error en consulta pública", error);
    return responder(null, 503);
  }
}
