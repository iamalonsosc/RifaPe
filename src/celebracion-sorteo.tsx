import type { CSSProperties } from "react";

const coloresConfeti = [
  "#ffcd59",
  "#fa7da2",
  "#61e7be",
  "#bfa3ff",
  "#79d3ff",
  "#ff9865",
];
const piezasConfeti = Array.from({ length: 26 }, (_, i) => {
  const direccion = i % 2 === 0 ? -1 : 1;
  const alcance = 8 + ((i * 7) % 37);
  return {
    "--alcance": direccion * alcance + "cqw",
    "--altura": -(22 + ((i * 13) % 44)) + "cqw",
    "--caida": 4 + ((i * 5) % 15) + "cqw",
    "--giro": direccion * (250 + ((i * 43) % 440)) + "deg",
    "--duracion": 880 + ((i * 39) % 380) + "ms",
    "--demora": ((i * 17) % 92) + "ms",
    backgroundColor:
      coloresConfeti[(i + Math.floor(i / 6)) % coloresConfeti.length],
  } as CSSProperties;
});

export function CelebracionSorteo({ confeti }: { confeti: boolean }) {
  return (
    <span className="celebracion-pelota" aria-hidden="true">
      {confeti &&
        piezasConfeti.map((estilo, i) => <i key={i} style={estilo} />)}
    </span>
  );
}
