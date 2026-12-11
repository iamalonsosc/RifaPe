export const idGarra = "claw-machine";
export const anchoGarra = 760;
export const altoGarra = 500;
export const llegadaGarra = 6;
export const fraccionEntregaGarra = llegadaGarra / 6.5;
export const centroInicial = 376;
export const entradaConducto = 638;
export const salidaGarra = { x: 687, y: 393 };
export const coloresGarra = ["#dc355c", "#21ae77", "#3c89df", "#f5bd2c", "#ed7a29", "#9a5bd0", "#17aeb9"];

export type PelotaGarra = {
  numero: number;
  x: number;
  y: number;
  giro: number;
  etiqueta: number;
  color: number;
};

const izquierda = 34;
const derecha = 607;
const piso = 427;
const techo = 261;

function filas(radio: number) {
  const paso = radio * 1.88;
  const columnas = Math.floor((derecha - izquierda - 3.2 * radio) / paso) + 1;
  const niveles = Math.floor((piso - techo - 2.5 * radio) / (paso * 0.88)) + 1;
  return { paso, columnas, niveles };
}

export function radioGarra(capacidad: number) {
  let menor = 0;
  let mayor = 16;
  for (let i = 0; i < 20; i++) {
    const radio = (menor + mayor) / 2;
    const { columnas, niveles } = filas(radio);
    if (columnas * niveles >= capacidad) menor = radio;
    else mayor = radio;
  }
  return menor;
}

function azar(valor: number) {
  valor = Math.imul(valor ^ (valor >>> 16), 0x45d9f3b);
  valor = Math.imul(valor ^ (valor >>> 16), 0x45d9f3b);
  return ((valor ^ (valor >>> 16)) >>> 0) / 4294967296;
}

export function disponerPelotas(numeros: readonly number[], radio: number): PelotaGarra[] {
  const { paso, columnas } = filas(radio);
  const margen = (derecha - izquierda - (columnas - 1) * paso) / 2;
  return [...new Set(numeros)].sort((a, b) => a - b).map((numero, i) => {
    const nivel = Math.floor(i / columnas);
    return {
      numero,
      x: izquierda + margen + (i % columnas) * paso +
        ((nivel % 2 ? 0.35 : -0.35) + (azar(numero + 19) - 0.5) * 0.24) * radio,
      y: piso - radio * (1.06 + azar(numero + 31) * (nivel === 0 ? 0.15 : 0.38)) - nivel * paso * 0.88,
      giro: (azar(numero + 7) - 0.5) * 2 * Math.PI,
      etiqueta: 0.54 + azar(numero + 47) * 0.45,
      color: Math.floor(azar(numero) * coloresGarra.length),
    };
  });
}

export const limitarGarra = (valor: number) => Math.max(0, Math.min(1, valor));
export const interpolarGarra = (a: number, b: number, t: number) => a + (b - a) * t;
export function suavizarGarra(t: number) {
  const p = limitarGarra(t);
  return p * p * (3 - 2 * p);
}

export function trayectoriaGarra(t: number, pelota: PelotaGarra, radio: number, origen = centroInicial) {
  const elevar = suavizarGarra((t - 2.9) / 1);
  const cerrar = suavizarGarra((t - 2.4) / 0.5);
  const soltar = suavizarGarra((t - 4.9) / 0.16);
  const explorar = pelota.x < centroInicial ? centroInicial + 80 : centroInicial - 93;
  const x = t < 0.37
    ? interpolarGarra(origen, explorar, suavizarGarra(t / 0.37))
    : t < 1.2
      ? interpolarGarra(explorar, pelota.x, suavizarGarra((t - 0.37) / 0.83))
      : interpolarGarra(pelota.x, entradaConducto, suavizarGarra((t - 3.9) / 1));
  const ampliado = Math.max(23, radio);
  const radioVisual = interpolarGarra(radio, ampliado, elevar);
  const capturaY = pelota.y - 22 - radio;
  const y = t < 2.9
    ? interpolarGarra(171, capturaY, suavizarGarra((t - 1.2) / 1.2))
    : interpolarGarra(capturaY, 166, elevar);
  const vuelco = limitarGarra((t - 5.06) / 0.46);
  const rampa = suavizarGarra((t - 5.52) / 0.48);
  const sobreRampa = vuelco >= 1;
  const rebote = sobreRampa ? Math.sin(rampa * Math.PI) * 8 : 0;
  const pelotaX = t <= 5.06 ? x : interpolarGarra(entradaConducto, salidaGarra.x, rampa);
  const pelotaY = t <= 5.06
    ? y + 22 + radioVisual
    : interpolarGarra(166 + 22 + ampliado, 324, vuelco ** 2) + (salidaGarra.y - 324) * rampa - rebote;
  return {
    x, y, apertura: 1 - cerrar + soltar, pelotaX, pelotaY,
    radio: interpolarGarra(radioVisual, 28, rampa),
    giro: pelota.giro * (1 - elevar) + Math.sin(rampa * Math.PI) * 0.65,
    etiqueta: interpolarGarra(pelota.etiqueta, 1, elevar),
    contacto: suavizarGarra((t - 1.6) / 0.8) * (1 - suavizarGarra((t - 3.05) / 0.85)),
    sostenida: t >= 2.4,
  };
}
