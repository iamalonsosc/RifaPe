import { numero } from "./datos";
import {
  altoGarra, anchoGarra, centroInicial, coloresGarra, disponerPelotas,
  entradaConducto, interpolarGarra, llegadaGarra, limitarGarra, radioGarra,
  suavizarGarra, trayectoriaGarra,
} from "./garra-geometria";
import type { PelotaGarra } from "./garra-geometria";
import type { EscenaJuego, EventoSonidoJuego } from "./juegos-sorteo";

const retornoMs = 420;
const sonidos: readonly [number, EventoSonidoJuego][] = [
  [0, "garra-motor"], [1.2, "garra-cable"], [2.4, "garra-cierre"],
  [2.9, "garra-cable"], [3.9, "garra-motor"], [4.9, "garra-cierre"],
  [5.52, "garra-rampa"], [6, "garra-salida"],
];

function contexto(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D no disponible");
  return ctx;
}

function spritePelota(color: string) {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 64;
  const ctx = contexto(lienzo);
  const volumen = ctx.createRadialGradient(22, 18, 2, 32, 33, 31);
  volumen.addColorStop(0, "#fffff2");
  volumen.addColorStop(0.36, color);
  volumen.addColorStop(0.72, color);
  volumen.addColorStop(1, "#102e37");
  ctx.fillStyle = volumen;
  ctx.beginPath();
  ctx.arc(32, 32, 31, 0, 2 * Math.PI);
  ctx.fill();
  return lienzo;
}

function pintor(ctx: CanvasRenderingContext2D) {
  const sprites = coloresGarra.map(spritePelota);
  const metal = ctx.createLinearGradient(-22, 0, 22, 0);
  metal.addColorStop(0, "#49666e");
  metal.addColorStop(0.24, "#8eaeb5");
  metal.addColorStop(0.47, "#f4f9f4");
  metal.addColorStop(0.68, "#b8cdd0");
  metal.addColorStop(1, "#52747d");

  function pelota(
    lienzo: CanvasRenderingContext2D, p: PelotaGarra, x: number, y: number,
    r: number, giro = p.giro, etiqueta = p.etiqueta, tinta = "#122f35",
  ) {
    lienzo.drawImage(sprites[p.color], x - r, y - r, r * 2, r * 2);
    if (r < 3.5) return;
    lienzo.save();
    lienzo.translate(x, y);
    lienzo.rotate(giro);
    lienzo.scale(etiqueta, 1);
    lienzo.fillStyle = "#f8f9ef";
    lienzo.beginPath();
    lienzo.arc((1 - etiqueta) * r * 0.62, 0, r * 0.67, 0, Math.PI * 2);
    lienzo.fill();
    lienzo.fillStyle = tinta;
    lienzo.font = `850 ${r * 0.78}px system-ui, sans-serif`;
    lienzo.textAlign = "center";
    lienzo.textBaseline = "middle";
    lienzo.fillText(numero(p.numero), (1 - etiqueta) * r * 0.62, r * 0.04, r * 1.19);
    lienzo.restore();
  }

  function pieza(x: number, y: number, ancho: number, alto: number, borde: number) {
    ctx.beginPath();
    ctx.roundRect(x, y, ancho, alto, borde);
    ctx.strokeStyle = "#33535a";
    ctx.lineWidth = 2;
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.stroke();
  }

  function brazo(lado: number, apertura: number, radio: number) {
    const punta = radio + 4 + apertura * (29 - Math.min(radio, 18));
    const alto = 24 + radio * 1.34 - apertura * 4;
    ctx.beginPath();
    if (lado === 0) {
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(11 + apertura * 12, 15, -8, alto - 12, -4 - apertura * 7, alto);
    } else {
      ctx.moveTo(lado * 15, 8);
      ctx.bezierCurveTo(lado * (punta + 4), 17, lado * (punta + 5), alto - 7, lado * (punta - 5), alto);
    }
    ctx.lineCap = "round";
    ctx.strokeStyle = "#365960";
    ctx.lineWidth = lado === 0 ? 11 : 12;
    ctx.stroke();
    ctx.strokeStyle = lado < 0 ? "#b0c8cd" : lado === 0 ? "#789ba3" : "#c7dade";
    ctx.lineWidth -= 3;
    ctx.stroke();
    ctx.strokeStyle = "#f0faf4";
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function garra(x: number, y: number, apertura: number, radio: number, carga?: () => void) {
    ctx.save();
    ctx.translate(x, 0);
    pieza(-43, 108, 86, 25, 5);
    ctx.fillStyle = "#eef7f0";
    ctx.fillRect(-34, 113, 68, 1);
    ctx.fillStyle = "#aac5c6";
    ctx.fillRect(-1.5, 133, 3, y - 133);
    ctx.fillStyle = "#e2f3ef";
    ctx.fillRect(-1.5, 133, 1, y - 133);
    ctx.translate(0, y);
    pieza(-11, -16, 22, 25, 5);
    brazo(0, apertura, radio);
    if (carga) {
      // La trayectoria de la pelota está expresada en coordenadas del gabinete.
      ctx.restore();
      carga();
      ctx.save();
      ctx.translate(x, y);
    }
    brazo(-1, apertura, radio);
    brazo(1, apertura, radio);
    pieza(-20, 0, 40, 14, 7);
    for (const lado of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(lado * 15, 8, 4.5, 0, 2 * Math.PI);
      ctx.fillStyle = "#4a6a73";
      ctx.fill();
      ctx.strokeStyle = "#dce8e6";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }
  return { pelota, garra };
}

export function crearLienzoGarra(canvas: HTMLCanvasElement) {
  const ctx = contexto(canvas);
  const deposito = document.createElement("canvas");
  const fondo = contexto(deposito);
  const { pelota, garra } = pintor(ctx);
  const movimientoReducido = matchMedia("(prefers-reduced-motion: reduce)");
  let escena: EscenaJuego | undefined;
  let lista: readonly number[] = [];
  let pelotas: PelotaGarra[] = [];
  let objetivo: PelotaGarra | undefined;
  let vecinos: PelotaGarra[] = [];
  let radio = 0;
  let escalaX = 1;
  let escalaY = 1;
  let calidad: "alta" | "media" | "baja" = "alta";
  let cacheValida = false;
  let cuadro = 0;
  let ultimaFase: EscenaJuego["fotograma"]["fase"] = "reposo";
  let reloj: EscenaJuego["transcurrido"];
  let sonido = -1;
  let retorno: number | undefined;
  let retornoRestante = 0;
  let posicion = centroInicial;
  let origen = centroInicial;
  let ultimoCuadro: number | undefined;
  let ultimoInforme = -Infinity;
  let cicloInformado = -1;
  let proximoCuadro = 0;
  const intervalos: number[] = [];

  function redimensionar() {
    const maximo = calidad === "alta" ? 2 : calidad === "media" ? 1.5 : 1;
    const densidad = Math.min(devicePixelRatio || 1, maximo);
    const ancho = Math.max(1, Math.round((canvas.clientWidth || anchoGarra) * densidad));
    const alto = Math.max(1, Math.round(ancho * altoGarra / anchoGarra));
    if (ancho === canvas.width && alto === canvas.height &&
        ancho === deposito.width && alto === deposito.height) return;
    canvas.width = deposito.width = ancho;
    canvas.height = deposito.height = alto;
    escalaX = ancho / anchoGarra;
    escalaY = alto / altoGarra;
    ctx.setTransform(escalaX, 0, 0, escalaY, 0, 0);
    fondo.setTransform(escalaX, 0, 0, escalaY, 0, 0);
    cacheValida = false;
  }

  function cacheDeposito() {
    fondo.clearRect(0, 0, anchoGarra, altoGarra);
    const dinamicas = new Set([objetivo, ...vecinos]);
    for (const p of pelotas) {
      if (!dinamicas.has(p)) pelota(fondo, p, p.x, p.y, radio);
    }
    cacheValida = true;
  }

  function pintar(ahora: number) {
    if (!escena) return false;
    const { activo, fotograma, duracionMs, transcurrido, sonar } = escena;
    const fase = fotograma.fase;
    const visible = fase === "salida" || fase === "resultado";
    const reducida = movimientoReducido.matches || duracionMs <= 0;
    const animando = activo && !reducida && (fase === "mezcla" || fase === "salida");
    const t = visible ? llegadaGarra : limitarGarra((transcurrido?.() ?? 0) / duracionMs || 0) * 6.5;
    const recorrido = objetivo && (visible || animando) ? trayectoriaGarra(t, objetivo, radio, origen) : undefined;
    const entregada = visible && !!objetivo;
    const estado = visible && fotograma.ganador ? "#f7cc70" : "#77c7ff";
    const regresando = retorno !== undefined && fase === "reposo" && activo && !reducida;
    if (!cacheValida) cacheDeposito();
    ctx.clearRect(0, 0, anchoGarra, altoGarra);
    ctx.drawImage(deposito, 0, 0, anchoGarra, altoGarra);
    const contacto = recorrido?.contacto ?? 0;
    for (const p of vecinos) {
      const dx = p.x - (objetivo?.x ?? p.x);
      const fuerza = Math.max(0, 1 - Math.abs(dx) / (radio * 3 + 16));
      const x = Math.max(34 + radio, Math.min(607 - radio, p.x + Math.sign(dx || 1) * fuerza * contacto * (radio + 18)));
      pelota(ctx, p, x, p.y - fuerza * contacto * radio * 0.38, radio);
    }
    if (objetivo && !recorrido?.sostenida && !entregada)
      pelota(ctx, objetivo, objetivo.x, objetivo.y, radio);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(28, 103, 704, 328, 15);
    ctx.clip();
    if (entregada) {
      ctx.save();
      ctx.shadowColor = estado;
      ctx.shadowBlur = calidad === "baja" ? 0 : 12;
      ctx.strokeStyle = estado;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(655, 360, 63, 59, 9);
      ctx.stroke();
      ctx.restore();
    }
    const seleccionada = objetivo;
    const dibujarCarga = seleccionada && recorrido?.sostenida
      ? () => pelota(ctx, seleccionada, recorrido.pelotaX, recorrido.pelotaY,
          recorrido.radio, recorrido.giro, recorrido.etiqueta, entregada
            ? (fotograma.ganador ? "#68410c" : "#054b88") : undefined)
      : undefined;
    if (recorrido) {
      posicion = recorrido.x;
      garra(posicion, recorrido.y, recorrido.apertura, recorrido.radio, t <= 5.06 ? dibujarCarga : undefined);
      if (t > 5.06) dibujarCarga?.();
    } else {
      const avance = regresando ? suavizarGarra((ahora - retorno!) / retornoMs) : 1;
      posicion = interpolarGarra(entradaConducto, centroInicial, avance);
      garra(posicion, interpolarGarra(166, 171, avance), 1, Math.max(radio, 10));
      if (avance === 1) retorno = undefined;
    }
    ctx.restore();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = "750 14px system-ui, sans-serif";
    ctx.fillStyle = "#bde3d0";
    ctx.fillText(`${pelotas.length} ${pelotas.length === 1 ? "PELOTA" : "PELOTAS"} EN JUEGO`, 53, 457);
    const indice = sonidos.findIndex(([desde]) => t < desde) - 1;
    const marca = indice < 0 ? sonidos.length - 1 : indice;
    const faseMecanica = entregada ? "salida" : !animando ? (regresando && retorno !== undefined ? "retorno" : "reposo")
      : t < 1.2 ? "exploracion" : t < 2.4 ? "descenso" : t < 2.9 ? "captura"
        : t < 3.9 ? "elevacion" : t < 4.9 ? "transporte" : "conducto";
    if (canvas.dataset.fase !== faseMecanica) canvas.dataset.fase = faseMecanica;
    const muestraNumero = seleccionada && (entregada || (animando && t >= 3.15))
      ? numero(seleccionada.numero) : undefined;
    if (muestraNumero === undefined) {
      if (canvas.hasAttribute("data-numero")) canvas.removeAttribute("data-numero");
    } else if (canvas.dataset.numero !== muestraNumero) canvas.dataset.numero = muestraNumero;
    if (!escena.pausada && !document.hidden && activo && !reducida && marca > sonido &&
      (fase === "mezcla" || fase === "salida")) {
      sonido = marca;
      sonar?.(sonidos[marca][1]);
    }
    return !escena.pausada && !document.hidden &&
      ((animando && t < llegadaGarra) || (regresando && retorno !== undefined));
  }

  function informar(ahora: number, ciclos: number) {
    if (!escena?.observacion || !escena.activo || (cicloInformado === ciclos && ahora - ultimoInforme < 1000)) return;
    cicloInformado = ciclos;
    ultimoInforme = ahora;
    const promedio = intervalos.length ? intervalos.reduce((suma, ms) => suma + ms, 0) / intervalos.length : null;
    const ordenados = [...intervalos].sort((a, b) => a - b);
    const memoria = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    escena.observacion.informar({
      fps: promedio ? 1000 / promedio : null,
      promedio, ms: intervalos.at(-1) ?? null,
      p95: ordenados[Math.ceil(ordenados.length * 0.95) - 1] ?? null,
      activas: pelotas.length, calidad, ciclos, errores: 0,
      memoria: memoria ? memoria.usedJSHeapSize / 1024 ** 2 : null,
    });
  }

  function ciclo(ahora: number) {
    cuadro = 0;
    try {
      if (ahora + 2 < proximoCuadro && ultimoCuadro !== undefined) {
        cuadro = requestAnimationFrame(ciclo);
        return;
      }
      if (ultimoCuadro !== undefined) {
        if (intervalos.length === 120) intervalos.shift();
        intervalos.push(ahora - ultimoCuadro);
      }
      ultimoCuadro = ahora;
      const intervalo = 1000 / (calidad === "baja" ? 30 : 60);
      proximoCuadro = Math.max(proximoCuadro + intervalo, ahora + intervalo - 3);
      if (pintar(ahora)) cuadro = requestAnimationFrame(ciclo);
      informar(ahora, cuadro ? 1 : 0);
    } catch {
      escena?.alFallar();
    }
  }

  function repintar() {
    cancelAnimationFrame(cuadro);
    ultimoCuadro = undefined;
    proximoCuadro = 0;
    ciclo(performance.now());
  }

  function medir() {
    redimensionar();
    if (!cacheValida) repintar();
  }

  function visibilidad() {
    if (document.hidden && retorno !== undefined) {
      retornoRestante = performance.now() - retorno;
      retorno = undefined;
    } else if (!document.hidden && retornoRestante > 0) {
      retorno = performance.now() - retornoRestante;
      retornoRestante = 0;
    }
    repintar();
  }

  const tamano = new ResizeObserver(medir);
  tamano.observe(canvas);
  document.addEventListener("visibilitychange", visibilidad);
  movimientoReducido.addEventListener("change", repintar);
  const perderContexto = () => escena?.alFallar();
  canvas.addEventListener("contextlost", perderContexto);

  function actualizar(siguiente: EscenaJuego) {
    escena = siguiente;
    const { elegibles, capacidad, fotograma, transcurrido } = siguiente;
    const nuevaCalidad = siguiente.calidad === "automatica"
      ? (navigator.hardwareConcurrency <= 4 ? "baja" : "alta")
      : siguiente.calidad;
    const fase = fotograma.fase;
    const inicio = fase === "mezcla" && (reloj !== transcurrido || ultimaFase !== "mezcla");
    reloj = transcurrido;
    if (inicio) {
      origen = posicion;
      retorno = undefined;
      retornoRestante = 0;
      sonido = -1;
      intervalos.length = 0;
    } else if (fase === "reposo" && ultimaFase === "resultado") {
      retorno = performance.now();
    }
    ultimaFase = fase;
    const nuevoRadio = radioGarra(Math.max(capacidad ?? 150, elegibles.length));
    if (nuevoRadio !== radio || (lista !== elegibles &&
      (lista.length !== elegibles.length || lista.some((n, i) => n !== elegibles[i])))) {
      radio = nuevoRadio;
      pelotas = disponerPelotas(elegibles, radio);
      cacheValida = false;
    }
    lista = elegibles;
    canvas.dataset.pelotas = String(pelotas.length);
    canvas.dataset.radio = String(radio);
    const numeroObjetivo = fase === "reposo" ? undefined : fotograma.numero;
    const anterior = objetivo;
    objetivo = numeroObjetivo === anterior?.numero && cacheValida
      ? anterior : pelotas.find((p) => p.numero === numeroObjetivo);
    if (siguiente.activo && numeroObjetivo !== undefined && !objetivo) {
      siguiente.alFallar();
      return;
    }
    if (anterior !== objetivo || calidad !== nuevaCalidad || !cacheValida) {
      const p = objetivo;
      vecinos = p ? pelotas.filter((otra) => otra !== p && otra.y <= p.y + radio * 1.7 &&
          otra.y >= p.y - radio * 3.7 && Math.abs(otra.x - p.x) < radio * 3 + 16)
        .sort((a, b) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - Math.abs(b.y - p.y))
        .slice(0, nuevaCalidad === "baja" ? 9 : 18) : [];
      cacheValida = false;
    }
    calidad = nuevaCalidad;
    redimensionar();
    repintar();
    siguiente.alPreparar();
  }

  return {
    actualizar,
    soltar() {
      cancelAnimationFrame(cuadro);
      tamano.disconnect();
      document.removeEventListener("visibilitychange", visibilidad);
      movimientoReducido.removeEventListener("change", repintar);
      canvas.removeEventListener("contextlost", perderContexto);
      deposito.width = deposito.height = 0;
    },
  };
}
