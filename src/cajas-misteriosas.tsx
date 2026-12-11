import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { CelebracionSorteo } from "./celebracion-sorteo";
import {
  altoCajas,
  anchoCajas,
  centroCaja,
  finMezclaCajas,
  finSuspensoCajas,
  focoCaja,
  fraccionAperturaCajas,
  idCajas,
  limitar,
  planCajas,
  posicionesCajas,
  suavizar,
} from "./cajas-geometria";
import { numero } from "./datos";
import type { EscenaJuego } from "./juegos-sorteo";
import "./cajas-misteriosas.css";

const paleta = [
  ["#bf3d5a", "#f67990"],
  ["#15815e", "#44bc91"],
  ["#3473c1", "#75aaef"],
  ["#bf801b", "#f3b854"],
  ["#8050b0", "#bd90e6"],
  ["#147c83", "#60c4cb"],
  ["#bf3d5a", "#f67990"],
  ["#15815e", "#44bc91"],
  ["#3473c1", "#75aaef"],
];

type Caja = {
  grupo: SVGGElement;
  tapa: SVGGElement;
  pregunta: SVGTextElement;
  halo: SVGCircleElement;
};
const cierreMs = 340;
const aperturaInicial = 0.08;

function ajustarAtributo(elemento: SVGElement, atributo: string, valor: string) {
  if (elemento.getAttribute(atributo) !== valor)
    elemento.setAttribute(atributo, valor);
}

function crearEscena(svg: SVGSVGElement) {
  const cajas: Caja[] = Array.from(
    svg.querySelectorAll<SVGGElement>("[data-caja]"),
    (grupo) => ({
      grupo,
      tapa: grupo.querySelector<SVGGElement>(".tapa-caja")!,
      pregunta: grupo.querySelector<SVGTextElement>(".pregunta-caja")!,
      halo: grupo.querySelector<SVGCircleElement>(".halo-caja")!,
    }),
  );
  const revelado = svg.querySelector<SVGTextElement>(".numero-caja")!;
  const escenario = svg.parentElement!;
  let plan = planCajas(posicionesCajas);
  let posiciones: readonly number[] = posicionesCajas;
  let reloj: EscenaJuego["transcurrido"];
  let anterior: EscenaJuego["fotograma"]["fase"] = "reposo";
  let destino = 4;
  let turno = 0;
  let faseSonora = "";
  let cierre: number | undefined;
  let destinoAnterior = destino;
  let cierreEnMezcla = 0;
  let cuadro = 0;
  let previo: number | undefined;
  let reportado = -Infinity;
  let ciclosReportados = -1;
  const intervalos: number[] = [];

  function actualizar(escena: EscenaJuego) {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    previo = undefined;
    const {
      activo,
      fotograma,
      duracionMs,
      transcurrido,
      pausada,
      observacion,
    } = escena;
    const animando =
      activo && (fotograma.fase === "mezcla" || fotograma.fase === "salida");
    const reducida =
      matchMedia("(prefers-reduced-motion: reduce)").matches || !duracionMs;
    if (animando && (reloj !== transcurrido || anterior === "reposo")) {
      reloj = transcurrido;
      plan = planCajas(posiciones);
      destinoAnterior = destino;
      cierreEnMezcla =
        anterior === "resultado" && !reducida
          ? Math.min(cierreMs / duracionMs, finMezclaCajas / 3)
          : 0;
      destino = (4 + turno++ * 5) % 9;
      faseSonora = "";
      cierre = undefined;
      intervalos.length = 0;
    }
    const reposo = fotograma.fase === "reposo";
    if (reposo && anterior === "resultado" && !reducida)
      cierre = performance.now();
    anterior = fotograma.fase;
    const calidad =
      escena.calidad === "automatica"
        ? reducida || navigator.hardwareConcurrency <= 4
          ? "baja"
          : "alta"
        : escena.calidad;
    svg.toggleAttribute("data-pausada", !!pausada);
    const intervalo = 1000 / (calidad === "baja" ? 30 : 60);
    const fuerzaHalo = { baja: 0.65, media: 0.85, alta: 1 }[calidad];
    let proximo = performance.now() + intervalo;

    function pintar(ahora: number) {
      const progreso = animando
        ? limitar((transcurrido?.() ?? 0) / duracionMs || 0)
        : 1;
      const cerrandoRonda = animando && progreso < cierreEnMezcla;
      const mezclando = animando && !reducida && progreso < finMezclaCajas;
      const mezcla = mezclando
        ? limitar(
            (progreso - cierreEnMezcla) / (finMezclaCajas - cierreEnMezcla),
          ) *
          (plan.length - 1)
        : plan.length - 1;
      const paso = Math.floor(mezcla);
      const fraccion = suavizar(mezcla - paso);
      const escalaMezcla = 1 - Math.sin(fraccion * Math.PI) * 0.12;
      if (animando && !mezclando && !reducida) posiciones = plan[paso];
      const seleccionada =
        animando && !reducida && progreso >= finSuspensoCajas;
      const visible =
        fotograma.fase === "salida" || fotograma.fase === "resultado";
      const cerrando = cerrandoRonda
        ? limitar(progreso / cierreEnMezcla)
        : reposo && cierre !== undefined
          ? limitar((ahora - cierre) / cierreMs)
          : 1;
      const avanzando = reposo || cerrandoRonda;
      const avanceApertura = limitar(
        (progreso - fraccionAperturaCajas) / (1 - fraccionAperturaCajas),
      );
      const apertura =
        fotograma.fase === "salida" && !reducida
          ? aperturaInicial +
            (1 - aperturaInicial) * (1 - (1 - avanceApertura) ** 2)
          : visible
            ? 1
            : 1 - suavizar(cerrando);
      const tenue = visible
        ? 0.67
        : seleccionada
          ? 0.67 * suavizar(limitar((progreso - finSuspensoCajas) * 20))
          : 0.67 * (1 - suavizar(cerrando));
      const foco = cerrandoRonda
        ? destinoAnterior
        : visible || cerrando < 1
          ? destino
          : animando && !reducida
            ? focoCaja(progreso, destino)
            : -1;
      const sonido = visible
        ? "cajas-apertura"
        : seleccionada
          ? "cajas-seleccion"
          : foco >= 0
            ? "cajas-paso"
            : "cajas-mezcla";
      const marcaSonido = sonido === "cajas-paso" ? sonido + foco : sonido;
      if (
        animando &&
        !cerrandoRonda &&
        !pausada &&
        !document.hidden &&
        marcaSonido !== faseSonora
      ) {
        escena.sonar?.(sonido);
        faseSonora = marcaSonido;
      }

      cajas.forEach(({ grupo, tapa, pregunta, halo }, i) => {
        const a = centroCaja(mezclando ? plan[paso][i] : posiciones[i]);
        const b = centroCaja(mezclando ? plan[paso + 1][i] : posiciones[i]);
        const x = a.x + (b.x - a.x) * fraccion;
        const y = a.y + (b.y - a.y) * fraccion;
        const escala = a === b ? 1 : escalaMezcla;
        const elegida = posiciones[i] === foco;
        const abierta = elegida ? apertura : 0;
        ajustarAtributo(
          grupo,
          "transform",
          `translate(${x} ${y}) scale(${escala})`,
        );
        ajustarAtributo(grupo, "opacity", String(elegida ? 1 : 1 - tenue));
        const intensidadHalo = elegida
          ? String(fuerzaHalo * (avanzando ? 1 - suavizar(cerrando) : 1))
          : "0";
        if (halo.style.opacity !== intensidadHalo) halo.style.opacity = intensidadHalo;
        ajustarAtributo(
          tapa,
          "transform",
          `translate(0 ${-34 * abierta}) rotate(${-8 * abierta})`,
        );
        ajustarAtributo(pregunta, "opacity", String(1 - abierta));
      });

      const centro = centroCaja(cerrandoRonda ? destinoAnterior : destino);
      if (visible) {
        if (revelado.textContent !== numero(fotograma.numero))
          revelado.textContent = numero(fotograma.numero);
        ajustarAtributo(revelado, "data-ganador", String(fotograma.ganador));
        if (fotograma.fase === "resultado" && fotograma.ganador) {
          escenario.style.setProperty(
            "--caja-x",
            `${(centro.x / anchoCajas) * 100}%`,
          );
          escenario.style.setProperty(
            "--caja-y",
            `${((centro.y - 6) / altoCajas) * 100}%`,
          );
        }
      }
      ajustarAtributo(revelado, "x", String(centro.x));
      ajustarAtributo(revelado, "y", String(centro.y + 17 - 23 * apertura));
      ajustarAtributo(revelado, "opacity", String(Math.min(1, apertura * 2)));
      if (!visible && cerrando === 1 && revelado.textContent) revelado.textContent = "";
      const faseVisual =
        cerrando < 1
          ? "cierre"
          : reposo
            ? "reposo"
            : visible
              ? fotograma.fase
              : seleccionada
                ? "seleccion"
                : mezclando
                  ? "mezcla"
                  : "suspenso";
      ajustarAtributo(svg, "data-fase", faseVisual);
      ajustarAtributo(svg, "data-foco", String(foco));
      return reposo && cerrando < 1;
    }

    function esperarCuadro(tiempo: number) {
      if (tiempo + 1 < proximo) {
        cuadro = requestAnimationFrame(esperarCuadro);
        return;
      }
      if (tiempo - proximo >= intervalo) proximo = tiempo;
      proximo += intervalo;
      ciclo(tiempo);
    }

    function ciclo(ahora: number) {
      cuadro = 0;
      if (previo !== undefined) {
        if (intervalos.length === 120) intervalos.shift();
        intervalos.push(ahora - previo);
      }
      previo = ahora;
      let cerrando: boolean;
      try {
        cerrando = pintar(ahora);
      } catch {
        escena.alFallar();
        return;
      }
      if (
        ((animando && !pausada && !document.hidden) || cerrando) &&
        (!animando || (transcurrido?.() ?? 0) < duracionMs)
      ) {
        cuadro = requestAnimationFrame(esperarCuadro);
      }
      const ciclos = Number(!!cuadro);
      if (
        observacion &&
        (ciclos !== ciclosReportados || (cuadro && ahora - reportado >= 1000))
      ) {
        reportado = ahora;
        ciclosReportados = ciclos;
        const promedio = intervalos.length
          ? intervalos.reduce((suma, ms) => suma + ms, 0) / intervalos.length
          : null;
        const ordenados = [...intervalos].sort((a, b) => a - b);
        const memoria = (
          performance as Performance & { memory?: { usedJSHeapSize: number } }
        ).memory;
        observacion.informar({
          fps: cuadro && promedio ? 1000 / promedio : null,
          promedio: promedio ? 1000 / promedio : null,
          ms: promedio,
          p95: ordenados[Math.ceil(ordenados.length * 0.95) - 1] ?? null,
          activas: 9,
          calidad,
          ciclos,
          errores: 0,
          memoria: memoria ? memoria.usedJSHeapSize / 1024 ** 2 : null,
        });
      }
    }

    ciclo(performance.now());
    return () => cancelAnimationFrame(cuadro);
  }
  return actualizar;
}

export default function CajasMisteriosas(escena: EscenaJuego) {
  const svg = useRef<SVGSVGElement>(null);
  const actualizar = useRef<ReturnType<typeof crearEscena> | null>(null);
  const {
    activo, alFallar, alPreparar, calidad, confeti, duracionMs,
    fotograma, observacion, pausada, sonar, transcurrido,
  } = escena;
  const fase = fotograma.fase;
  const extraido = "numero" in fotograma ? fotograma.numero : undefined;
  const ganador = "ganador" in fotograma ? fotograma.ganador : undefined;
  const pintar = useEffectEvent(() => actualizar.current!(escena));
  useLayoutEffect(() => {
    actualizar.current = crearEscena(svg.current!);
    alPreparar();
    return () => {
      actualizar.current = null;
    };
  }, [alPreparar]);
  useLayoutEffect(() => {
    if (observacion) observacion.montajes++;
  }, [observacion]);
  useLayoutEffect(() => {
    let cancelar = pintar();
    function visibilidad() {
      cancelar();
      cancelar = pintar();
    }
    document.addEventListener("visibilitychange", visibilidad);
    return () => {
      document.removeEventListener("visibilitychange", visibilidad);
      cancelar();
    };
  }, [
    activo, alFallar, alPreparar, calidad, duracionMs, fase, extraido,
    ganador, observacion, pausada, sonar, transcurrido,
  ]);

  const resultado = fotograma.fase === "resultado";
  return (
    <div className="cajas-misteriosas" data-juego-visual={idCajas}>
      <svg
        ref={svg}
        viewBox={`0 0 ${anchoCajas} ${altoCajas}`}
        aria-hidden="true"
        focusable="false"
      >
        {paleta.map(([cuerpo, tapa], i) => (
          <g key={i} data-caja={i}>
            <circle className="halo-caja" cy="16" r="48" />
            <ellipse cy="51" rx="45" ry="6" fill="#0b2025" opacity=".28" />
            <rect x="-36" y="4" width="72" height="44" rx="6" fill={cuerpo} />
            <path
              d="M23 5h13v37a6 6 0 0 1-6 6h-7z"
              fill="#162238"
              opacity=".17"
            />
            <path d="M-8 4H8V48H-8z" fill="#eab84e" />
            <text className="pregunta-caja" y="35">
              ?
            </text>
            <g className="tapa-caja">
              <path
                d="M0-9C-36-13-27-42 0-12C27-42 36-13 0-9Z"
                fill="none"
                stroke="#ffdc7e"
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <rect x="-42" y="-11" width="84" height="18" rx="5" fill={tapa} />
              <path d="M-8-11H8V7H-8z" fill="#ffdc7e" />
              <circle cy="-11" r="5" fill="#ffe8a5" />
            </g>
          </g>
        ))}
        <text className="numero-caja" />
      </svg>
      {resultado && fotograma.ganador && confeti && (
        <CelebracionSorteo confeti />
      )}
    </div>
  );
}
