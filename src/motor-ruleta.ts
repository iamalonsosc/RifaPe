import type { Calidad, EscenaJuego, Metricas } from "./juegos-sorteo";
import {
  anguloEn,
  fraccionGiro,
  segmentoBajoFlecha,
  segmentos,
  trayectoria,
  vuelta,
} from "./ruleta-geometria";

const colores = [
  "#087f76",
  "#d4a11d",
  "#235dd8",
  "#bc3256",
  "#793ac6",
  "#178341",
];
const niveles = { baja: 1, media: 1.5, alta: 2 };
const centro = 500;
const radio = 473;
const eje = -Math.PI / 2;

export class MotorRuleta {
  private readonly canvas: HTMLCanvasElement;
  private readonly redimension: ResizeObserver;
  private readonly movimiento = matchMedia("(prefers-reduced-motion: reduce)");
  private escena?: EscenaJuego;
  private lista: readonly number[] = [];
  private numeros: number[] = [];
  private angulo: number;
  private vigente?: number;
  private plan?: ReturnType<typeof trayectoria>;
  private resaltado = -1;
  private calidad: Calidad = "automatica";
  private efectiva: keyof typeof niveles = "alta";
  private raf: number | null = null;
  private proximo = 0;
  private anterior = 0;
  private intervalos = new Float64Array(120);
  private cuadros = 0;
  private totalMs = 0;
  private ventanaMs = 0;
  private ventanaCuadros = 0;
  private preparado = false;
  private perdido = false;
  private redistribucion?: Animation;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly indicador: HTMLOutputElement,
    private readonly memoria: EscenaJuego["memoria"],
    private readonly alPreparar: () => void,
    private readonly alFallar: () => void,
  ) {
    this.canvas = ctx.canvas;
    this.angulo = memoria?.get("wheel") ?? 0;
    this.redimension = new ResizeObserver(() => this.componer());
    this.redimension.observe(this.canvas);
    this.canvas.addEventListener("contextlost", this.perder);
    document.addEventListener("visibilitychange", this.actualizarActividad);
    this.movimiento.addEventListener("change", this.actualizarActividad);
  }

  actualizar(escena: EscenaJuego) {
    if (this.perdido) return;
    const anterior = this.escena?.fotograma.fase;
    const { calidad, elegibles, fotograma } = escena;
    this.escena = escena;
    let recomponer = false;
    if (this.lista !== elegibles) {
      this.lista = elegibles;
      const ordenados = segmentos(elegibles);
      if (
        ordenados.length !== this.numeros.length ||
        ordenados.some((n, i) => this.numeros[i] !== n)
      ) {
        const redistribuir =
          this.preparado && escena.activo && !this.movimiento.matches;
        this.numeros = ordenados;
        recomponer = true;
        if (redistribuir) {
          this.redistribucion?.cancel();
          this.redistribucion = this.canvas.animate(
            [{ opacity: 0.72 }, { opacity: 1 }],
            160,
          );
        }
      }
    }
    if (calidad !== this.calidad) {
      this.calidad = calidad;
      this.efectiva = calidad === "automatica" ? "alta" : calidad;
      this.ventanaMs = this.ventanaCuadros = 0;
      recomponer = true;
    }

    if (escena.activo && fotograma.fase === "mezcla" && anterior !== "mezcla") {
      const indice = this.numeros.indexOf(fotograma.numero ?? NaN);
      if (indice < 0) return this.perder();
      this.plan = trayectoria(this.angulo, indice, this.numeros.length);
      this.cuadros = this.totalMs = this.ventanaMs = this.ventanaCuadros = 0;
      escena.sonar?.("inicio");
    }
    if (fotograma.fase === "salida" || fotograma.fase === "resultado") {
      const indice = this.numeros.indexOf(fotograma.numero);
      if (indice < 0) return this.perder();
      if (anterior !== "salida" && anterior !== "resultado") {
        const destino =
          this.plan ?? trayectoria(this.angulo, indice, this.numeros.length);
        this.angulo = destino.destino;
        this.memoria?.set("wheel", this.angulo);
        this.plan = undefined;
      }
    }
    const resaltado =
      fotograma.fase === "resultado" && fotograma.ganador
        ? this.numeros.indexOf(fotograma.numero)
        : -1;
    if (resaltado !== this.resaltado) {
      this.resaltado = resaltado;
      this.canvas.toggleAttribute("data-segmento-ganador", resaltado >= 0);
      recomponer = true;
    }
    if (recomponer || !this.preparado) this.componer();
    this.mostrarAngulo();
    if (escena.activo && fotograma.fase === "mezcla" && anterior !== "mezcla")
      escena.mostrarNumero?.(this.vigente);
    this.sincronizar();
  }

  private sector(
    ctx: CanvasRenderingContext2D,
    i: number,
    interior = 0,
    exterior = radio,
    margen = 0,
  ) {
    const paso = vuelta / this.numeros.length;
    const desde = eje + (i - 0.5) * paso + margen;
    const hasta = eje + (i + 0.5) * paso - margen;
    ctx.beginPath();
    ctx.arc(centro, centro, exterior, desde, hasta);
    if (interior) ctx.arc(centro, centro, interior, hasta, desde, true);
    else ctx.lineTo(centro, centro);
    ctx.closePath();
  }

  private componer() {
    const ancho = this.canvas.clientWidth;
    if (!ancho || this.perdido) return;
    const lado = Math.min(
      1024,
      Math.max(
        1,
        Math.round(ancho * Math.min(devicePixelRatio, niveles[this.efectiva])),
      ),
    );
    if (lado !== this.canvas.width || lado !== this.canvas.height) {
      this.canvas.width = this.canvas.height = lado;
    }
    const ctx = this.ctx;
    ctx.setTransform(lado / 1000, 0, 0, lado / 1000, 0, 0);
    ctx.clearRect(0, 0, 1000, 1000);
    const fondo = ctx.createLinearGradient(180, 30, 800, 940);
    fondo.addColorStop(0, "#ffe5a0");
    fondo.addColorStop(0.6, "#d5ac54");
    fondo.addColorStop(1, "#a5772f");
    ctx.fillStyle = fondo;
    ctx.beginPath();
    ctx.arc(centro, centro, 499, 0, vuelta);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(centro, centro, radio, 0, vuelta);
    ctx.fillStyle = "#173c31";
    ctx.fill();
    const tamano = Math.min(
      43,
      Math.floor(2020 / Math.max(1, this.numeros.length)),
    );
    ctx.font = "800 " + tamano + "px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.lineWidth = this.numeros.length > 75 ? 1 : 2;
    ctx.strokeStyle = "#193d36";
    this.numeros.forEach((n, i) => {
      ctx.fillStyle = colores[i % colores.length];
      this.sector(ctx, i);
      ctx.fill();
      if (this.numeros.length > 1) ctx.stroke();
      if ((tamano * ancho) / 1000 < 8) return;
      ctx.save();
      ctx.translate(centro, centro);
      ctx.rotate(eje + (i * vuelta) / this.numeros.length);
      ctx.fillStyle = i % colores.length === 1 ? "#203026" : "#ffffff";
      ctx.fillText(String(n).padStart(3, "0"), 389, 0);
      ctx.restore();
    });
    if (this.resaltado >= 0) {
      const margen = Math.min(0.006, 0.28 / this.numeros.length);
      this.sector(ctx, this.resaltado, 174, 462, margen);
      ctx.lineWidth = this.numeros.length > 75 ? 5 : 8;
      ctx.strokeStyle = "#ffe895";
      ctx.stroke();
    }
    if (!this.preparado) {
      this.preparado = true;
      this.alPreparar();
    }
  }

  private mostrarAngulo(sonar = false) {
    this.canvas.style.transform = "rotate(" + this.angulo + "rad)";
    const n =
      this.numeros[segmentoBajoFlecha(this.angulo, this.numeros.length)];
    if (n === this.vigente) return;
    if (sonar && this.vigente !== undefined) this.escena?.sonar?.("paso");
    this.vigente = n;
    this.indicador.value = n === undefined ? "" : String(n).padStart(3, "0");
    if (this.escena?.activo && this.escena.fotograma.fase === "mezcla")
      this.escena.mostrarNumero?.(n);
  }

  private parar() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.proximo = this.anterior = 0;
  }

  private sincronizar() {
    if (
      !this.escena?.activo ||
      this.escena.pausada ||
      !this.plan ||
      this.perdido ||
      document.hidden ||
      this.movimiento.matches
    ) {
      this.parar();
      return;
    }
    if (this.raf === null) this.raf = requestAnimationFrame(this.animar);
  }

  private actualizarActividad = () => {
    this.parar();
    this.sincronizar();
  };

  private animar = (ahora: number) => {
    this.raf = null;
    const escena = this.escena;
    if (!escena || !this.plan) return;
    if (ahora + 1 >= this.proximo) {
      const paso = 1000 / (this.efectiva === "baja" ? 30 : 60);
      if (!this.proximo || ahora - this.proximo >= paso) this.proximo = ahora;
      this.proximo += paso;
      const dt = this.anterior ? ahora - this.anterior : 0;
      this.anterior = ahora;
      this.angulo = anguloEn(
        this.plan,
        escena.transcurrido?.() ?? 0,
        escena.duracionMs * fraccionGiro,
      );
      this.mostrarAngulo(true);
      if (dt > 0) {
        this.intervalos[this.cuadros++ % this.intervalos.length] = dt;
        this.totalMs += dt;
        this.ventanaMs += dt;
        this.ventanaCuadros++;
        if (
          this.calidad === "automatica" &&
          this.efectiva !== "baja" &&
          this.ventanaMs >= 1200
        ) {
          if (this.ventanaMs / this.ventanaCuadros > 22) {
            this.efectiva = this.efectiva === "alta" ? "media" : "baja";
            this.componer();
          }
          this.ventanaMs = this.ventanaCuadros = 0;
        }
      }
    }
    this.sincronizar();
  };

  private perder = (evento?: Event) => {
    evento?.preventDefault();
    this.perdido = true;
    this.parar();
    this.alFallar();
  };

  metricas(): Metricas {
    const datos = this.intervalos
      .slice(0, Math.min(this.cuadros, this.intervalos.length))
      .sort();
    const ms = datos.length
      ? datos.reduce((a, b) => a + b, 0) / datos.length
      : null;
    const bytes = (
      performance as Performance & { memory?: { usedJSHeapSize: number } }
    ).memory?.usedJSHeapSize;
    return {
      fps: this.raf !== null && ms ? 1000 / ms : null,
      promedio: this.totalMs ? (1000 * this.cuadros) / this.totalMs : null,
      ms,
      p95: ms ? datos[Math.ceil(datos.length * 0.95) - 1] : null,
      activas: this.numeros.length,
      calidad: this.efectiva,
      ciclos: Number(this.raf !== null),
      errores: Number(this.perdido),
      memoria: bytes === undefined ? null : bytes / 1048576,
    };
  }

  liberar() {
    this.parar();
    this.redistribucion?.cancel();
    this.redimension.disconnect();
    this.canvas.removeEventListener("contextlost", this.perder);
    document.removeEventListener("visibilitychange", this.actualizarActividad);
    this.movimiento.removeEventListener("change", this.actualizarActividad);
    this.canvas.width = this.canvas.height = 0;
  }
}
