export function telefonoWhatsApp(valor?: string | null) {
  const texto = valor?.trim() ?? "";
  if (!/^\+?[\d().\s-]+$/.test(texto)) return "";
  const digitos = texto.replace(/\D/g, "");
  if (/^9\d{8}$/.test(digitos) && !texto.startsWith("+")) return "51" + digitos;
  if (/^519\d{8}$/.test(digitos)) return digitos;
  if (texto.startsWith("+") && !digitos.startsWith("51") && /^[1-9]\d{7,14}$/.test(digitos)) return digitos;
  if (/^00[1-9]\d{7,14}$/.test(digitos)) return telefonoWhatsApp("+" + digitos.slice(2));
  return "";
}

export function enlaceWhatsApp(texto: string, telefono = "") {
  const movil =
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const url = movil
    ? new URL("https://wa.me/" + telefono)
    : new URL("https://web.whatsapp.com/send");
  if (!movil && telefono) url.searchParams.set("phone", telefono);
  url.searchParams.set("text", texto);
  return url.href;
}

export function copiarTexto(texto: string) {
  return navigator.clipboard.writeText(texto);
}

export async function copiarMensaje(
  texto: string,
  avisar: (mensaje: string) => void,
) {
  try {
    await copiarTexto(texto);
    avisar("Mensaje copiado. Puedes pegarlo en WhatsApp.");
  } catch {
    avisar(
      "El navegador no permitió copiar el mensaje. Revisa el permiso del portapapeles.",
    );
  }
}
