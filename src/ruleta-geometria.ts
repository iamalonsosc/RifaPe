export const vuelta = Math.PI * 2;
export const fraccionGiro = 6 / 6.5;

export function normalizar(angulo: number) {
  const resto = angulo % vuelta;
  return resto < 0 ? resto + vuelta : resto || 0;
}

export function segmentos(elegibles: readonly number[]) {
  return [...elegibles].sort((a, b) => a - b);
}

export function segmentoBajoFlecha(angulo: number, cantidad: number) {
  return cantidad
    ? Math.round((normalizar(-angulo) * cantidad) / vuelta) % cantidad
    : -1;
}

export function trayectoria(inicio: number, indice: number, cantidad: number) {
  const desde = normalizar(inicio);
  const destino = normalizar((-indice * vuelta) / cantidad);
  return { desde, destino, giro: 5 * vuelta + normalizar(destino - desde) };
}

const aceleracion = 1.5 / 6;
const frenado = 3.5 / 6;
const area = (aceleracion + 1 - frenado) / 2 + frenado - aceleracion;

// Integral de una rampa de velocidad cosenoidal, un tramo uniforme y un frenado cosenoidal.
export function progresoGiro(fraccion: number) {
  if (fraccion <= 0) return 0;
  if (fraccion >= 1) return 1;
  if (fraccion < aceleracion) {
    const t = fraccion / aceleracion;
    return (aceleracion * (t - Math.sin(Math.PI * t) / Math.PI)) / (2 * area);
  }
  if (fraccion <= frenado)
    return (aceleracion / 2 + fraccion - aceleracion) / area;
  const t = (fraccion - frenado) / (1 - frenado);
  const frenando = ((1 - frenado) * (t + Math.sin(Math.PI * t) / Math.PI)) / 2;
  return (aceleracion / 2 + frenado - aceleracion + frenando) / area;
}

export function anguloEn(
  plan: ReturnType<typeof trayectoria>,
  ms: number,
  duracionGiro: number,
) {
  return (
    plan.desde +
    plan.giro * progresoGiro(duracionGiro > 0 ? ms / duracionGiro : 1)
  );
}
