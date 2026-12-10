import { numero } from "./datos";

import type { Calidad, Metricas } from "./juegos-sorteo";
type Efectiva = Exclude<Calidad, "automatica">;
const colores = [
  "#d44256",
  "#4375cd",
  "#9844c4",
  "#ae740d",
  "#168265",
  "#bf4a89",
  "#127bab",
  "#c16832",
];
const escala = { baja: 1, media: 1.5, alta: 2 };
const anguloAureo = Math.PI * (3 - Math.sqrt(5));
interface Pelota {
  n: number;
  sprite: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class MotorTombola {
  private ctx: CanvasRenderingContext2D | null;
  private bolas = new Map<number, Pelota>();
  private orden: Pelota[] = [];
  private atlas = document.createElement("canvas");
  private textura = this.atlas.getContext("2d");
  private columnas = 1;
  private muestra?: readonly number[];
  private salida?: number;
  private pausada = false;
  private mezcla = false;
  private calidad: Calidad = "automatica";
  private efectiva: Efectiva = "alta";
  private radio = 55;
  private ladoSprite = 0;
  private frame: number | null = null;
  private ultimo = 0;
  private proximo = 0;
  private intervalos = new Float64Array(120);
  private muestras = 0;
  private duracion = 0;
  private total = 0;
  private ventanaMs = 0;
  private ventanaCuadros = 0;
  private errores = 0;
  private perdido = false;
  private observador: ResizeObserver;
  private movimiento = matchMedia("(prefers-reduced-motion: reduce)");
  constructor(
    private canvas: HTMLCanvasElement,
    private contar?: (n: number) => void,
    private alError?: () => void,
  ) {
    this.ctx = canvas.getContext("2d");
    if (!this.ctx || !this.textura) this.errores++;
    this.observador = new ResizeObserver(this.redimensionar);
    this.observador.observe(canvas);
    document.addEventListener("visibilitychange", this.reanudar);
    this.movimiento.addEventListener("change", this.reanudar);
    canvas.addEventListener("contextlost", this.perder);
    canvas.addEventListener("contextrestored", this.restaurar);
    if (this.errores) this.alError?.();
  }

  actualizar(
    muestra: readonly number[] | undefined,
    mezcla: boolean,
    salida: number | undefined,
    calidad: Calidad,
    pausada = false,
  ) {
    // Una consulta pendiente conserva el último conjunto. Una lista vacía sí lo sustituye.
    const cambio = muestra !== undefined && muestra !== this.muestra;
    if (cambio) {
      const vigentes = new Set(muestra);
      for (const n of this.bolas.keys())
        if (!vigentes.has(n)) this.bolas.delete(n);
      this.radio = Math.min(55, 320 / Math.sqrt(Math.max(1, muestra.length)));
      muestra.forEach((n, i) => {
        if (this.bolas.has(n)) return;
        const a = i * anguloAureo;
        const d = (390 - this.radio) * Math.sqrt((i + 0.5) / muestra.length);
        this.ladoSprite = 0;
        this.bolas.set(n, {
          n,
          sprite: 0,
          x: d * Math.cos(a),
          y: d * Math.sin(a),
          vx: 170 * Math.cos(a * 0.7),
          vy: 170 * Math.sin(a * 0.7),
        });
      });
      this.muestra = muestra;
      this.orden = Array.from(this.bolas.values());
    }
    if (this.salida !== salida && salida !== undefined) {
      const elegida = this.bolas.get(salida);
      if (elegida) {
        const maquina = this.canvas.closest<HTMLElement>(".maquina");
        maquina?.style.setProperty("--origen-x", 50 + elegida.x / 8 + "%");
        maquina?.style.setProperty("--origen-y", 50 + elegida.y / 8 + "%");
      }
    }
    this.salida = salida;
    if (calidad !== this.calidad) {
      this.calidad = calidad;
      this.efectiva = calidad === "automatica" ? "alta" : calidad;
      this.ventanaCuadros = this.ventanaMs = 0;
    }
    if (pausada !== this.pausada) {
      this.pausada = pausada;
      this.detener();
    }
    if (mezcla !== this.mezcla) {
      this.detener();
      this.mezcla = mezcla;
      if (mezcla) this.muestras = 0;
    }
    this.redimensionar();
    this.canvas.setAttribute(
      "aria-label",
      this.activas + " pelotas en la esfera",
    );
    this.contar?.(this.ctx && this.textura && !this.perdido ? this.activas : 0);
  }
  private get activas() {
    return (
      this.bolas.size -
      Number(this.salida !== undefined && this.bolas.has(this.salida))
    );
  }
  private redimensionar = () => {
    const ancho = this.canvas.clientWidth;
    if (!ancho || document.hidden || this.perdido) return;
    const lado = Math.max(
      1,
      Math.min(
        1024,
        Math.round(ancho * Math.min(devicePixelRatio, escala[this.efectiva])),
      ),
    );
    if (this.canvas.width !== lado || this.canvas.height !== lado) {
      this.canvas.width = this.canvas.height = lado;
    }
    const sprite = Math.max(
      16,
      Math.ceil((this.radio * 2 * lado) / 800 / 8) * 8,
    );
    if (sprite !== this.ladoSprite) {
      this.ladoSprite = sprite;
      this.prepararTextura();
    }
    this.pintar(0);
    this.programar();
  };
  private prepararTextura() {
    const lado = this.ladoSprite;
    this.columnas = Math.max(1, Math.ceil(Math.sqrt(this.orden.length)));
    this.atlas.width = lado * this.columnas;
    this.atlas.height =
      lado * Math.max(1, Math.ceil(this.orden.length / this.columnas));
    const ctx = this.textura;
    if (!ctx) return;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold " + lado * 0.43 + "px system-ui";
    this.orden.forEach((b, i) => {
      b.sprite = i;
      const x = lado * ((i % this.columnas) + 0.5);
      const y = lado * (Math.floor(i / this.columnas) + 0.5);
      ctx.fillStyle = colores[Math.abs(b.n) % colores.length];
      ctx.beginPath();
      ctx.arc(x, y, lado / 2, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "white";
      ctx.fillText(numero(b.n), x, y, lado * 0.91);
    });
  }
  private pintar(dt: number) {
    const ctx = this.ctx;
    if (!ctx || this.perdido) return;
    const factor = this.canvas.width / 800,
      r = this.radio,
      limite = 390 - r;
    ctx.setTransform(factor, 0, 0, factor, 0, 0);
    ctx.clearRect(0, 0, 800, 800);
    const lado = this.ladoSprite;
    for (const b of this.orden) {
      if (b.n === this.salida) continue;
      if (dt) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const d2 = b.x * b.x + b.y * b.y;
        if (d2 > limite * limite) {
          const d = Math.sqrt(d2),
            nx = b.x / d,
            ny = b.y / d;
          const impulso = 2 * Math.max(0, b.vx * nx + b.vy * ny);
          b.x = nx * limite;
          b.y = ny * limite;
          b.vx -= impulso * nx;
          b.vy -= impulso * ny;
        }
      }
      ctx.drawImage(
        this.atlas,
        (b.sprite % this.columnas) * lado,
        Math.floor(b.sprite / this.columnas) * lado,
        lado,
        lado,
        400 + b.x - r,
        400 + b.y - r,
        2 * r,
        2 * r,
      );
    }
  }
  private programar() {
    if (
      this.frame === null &&
      this.ctx &&
      this.textura &&
      !this.perdido &&
      this.mezcla &&
      !this.pausada &&
      this.activas &&
      !document.hidden &&
      !this.movimiento.matches
    )
      this.frame = requestAnimationFrame(this.animar);
  }
  private animar = (t: number) => {
    this.frame = null;
    if (t + 1 >= this.proximo) {
      const dt = this.ultimo ? t - this.ultimo : 0;
      const paso = 1000 / (this.efectiva === "baja" ? 30 : 60);
      if (!this.proximo || t - this.proximo >= paso) this.proximo = t;
      this.proximo += paso;
      this.ultimo = t;
      this.pintar(Math.min(dt, 50) / 1000);
      if (dt > 0) {
        this.intervalos[this.muestras++ % this.intervalos.length] = dt;
        this.duracion += dt;
        this.total++;
        this.ventanaMs += dt;
        this.ventanaCuadros++;
        if (this.ventanaMs >= 1200) {
          if (
            this.calidad === "automatica" &&
            this.efectiva !== "baja" &&
            this.ventanaMs / this.ventanaCuadros > 22
          ) {
            this.efectiva = this.efectiva === "alta" ? "media" : "baja";
            this.redimensionar();
          }
          this.ventanaMs = this.ventanaCuadros = 0;
        }
      }
    }
    this.programar();
  };
  private detener() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.ultimo = this.proximo = 0;
  }
  private reanudar = () => {
    this.detener();
    this.redimensionar();
  };
  private perder = (evento: Event) => {
    evento.preventDefault();
    this.errores++;
    this.perdido = true;
    this.detener();
    this.contar?.(0);
    this.alError?.();
  };
  private restaurar = () => {
    this.perdido = false;
    this.redimensionar();
    this.contar?.(this.activas);
  };
  diagnostico(): Metricas {
    const datos = this.intervalos
      .slice(0, Math.min(this.muestras, this.intervalos.length))
      .sort();
    const ms = datos.length
      ? datos.reduce((a, b) => a + b, 0) / datos.length
      : null;
    const bytes = (
      performance as Performance & { memory?: { usedJSHeapSize: number } }
    ).memory?.usedJSHeapSize;
    return {
      fps: this.frame !== null && ms ? 1000 / ms : null,
      promedio: this.duracion ? (1000 * this.total) / this.duracion : null,
      ms,
      p95: ms ? datos[Math.ceil(datos.length * 0.95) - 1] : null,
      activas: this.activas,
      calidad: this.efectiva,
      ciclos: Number(this.frame !== null),
      errores: this.errores,
      memoria:
        typeof bytes === "number" && Number.isFinite(bytes)
          ? bytes / 1048576
          : null,
    };
  }
  liberar() {
    this.detener();
    this.observador.disconnect();
    document.removeEventListener("visibilitychange", this.reanudar);
    this.movimiento.removeEventListener("change", this.reanudar);
    this.canvas.removeEventListener("contextlost", this.perder);
    this.canvas.removeEventListener("contextrestored", this.restaurar);
    this.bolas.clear();
    this.orden = [];
    this.atlas.width = this.atlas.height = 0;
  }
}
