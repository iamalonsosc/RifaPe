export const idCajas = "mystery-boxes";
export const anchoCajas = 360;
export const altoCajas = 370;
export const finMezclaCajas = 1.8 / 6.5;
export const finSuspensoCajas = 4.3 / 6.5;
export const fraccionAperturaCajas = 5.3 / 6.5;

const anillos = [
  [0, 1, 2, 5, 8, 7, 6, 3],
  [1, 2, 5, 4],
  [3, 4, 7, 6],
];

export const posicionesCajas = Array.from({ length: 9 }, (_, i) => i);

const centros = posicionesCajas.map((i) => ({
  x: 60 + (i % 3) * 120,
  y: 78 + Math.floor(i / 3) * 115,
}));
export const centroCaja = (i: number) => centros[i];

export const limitar = (n: number) => Math.max(0, Math.min(1, n));
export const suavizar = (n: number) => n * n * (3 - 2 * n);

export function planCajas(desde: readonly number[]) {
  const pasos = [desde];
  for (const anillo of anillos) {
    pasos.push(
      pasos.at(-1)!.map((posicion) => {
        const indice = anillo.indexOf(posicion);
        return indice < 0 ? posicion : anillo[(indice + 1) % anillo.length];
      }),
    );
  }
  return pasos;
}

const recorrido = [2, 5, 8, 7, 4, 1, 0, 3, 6, 4];
const pausas = [0, 0.07, 0.15, 0.235, 0.325, 0.425, 0.535, 0.66, 0.8, 0.95];

export function focoCaja(progreso: number, destino: number) {
  if (progreso < finMezclaCajas) return -1;
  const avance =
    (progreso - finMezclaCajas) / (finSuspensoCajas - finMezclaCajas);
  let paso = pausas.length - 1;
  while (avance < pausas[paso]) paso--;
  return (recorrido[paso] + destino - recorrido[recorrido.length - 1] + 9) % 9;
}
