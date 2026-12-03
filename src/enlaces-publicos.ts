const basePublica =
  import.meta.env.VITE_PUBLIC_BASE_URL?.trim() ||
  (import.meta.env.DEV ? location.origin : "https://rifape.pages.dev");

export function urlPublica(ruta: string) {
  return new URL(ruta, basePublica).href;
}

export function enlaceBoleto(codigo: string) {
  return urlPublica("/boleto/" + encodeURIComponent(codigo));
}
