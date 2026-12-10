import { lazy, Suspense, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FlaskConical,
  SlidersHorizontal,
} from "lucide-react";
import { Campo } from "./controles";
import { crearEnsayoOficial } from "./datos-ensayo-oficial";
import { Sorteo } from "./sorteo";
import "./laboratorio-sorteo.css";

const PruebasTecnicas = lazy(() => import("./laboratorio-sorteo"));
const rondasMixtas = [1, 3, 5, 10];
const nombreMixto = "Rifa de prueba · 150 números y 25 premios";

function leerRondas(clave: string): number[] | undefined {
  try {
    const rondas = JSON.parse(localStorage.getItem(clave) ?? "null");
    if (
      Array.isArray(rondas) &&
      rondas.length === 25 &&
      rondas.every((r) => rondasMixtas.includes(r))
    )
      return rondas;
  } catch {
    // El laboratorio también se puede usar con el almacenamiento deshabilitado.
  }
}

function guardarRondas(clave: string, rondas?: number[]) {
  try {
    if (rondas) localStorage.setItem(clave, JSON.stringify(rondas));
    else localStorage.removeItem(clave);
  } catch {
    // El ensayo sigue disponible en memoria.
  }
}

export default function LaboratorioOficial({ cuenta }: { cuenta: string }) {
  const [numeros, indicarNumeros] = useState(100);
  const [premios, indicarPremios] = useState(25);
  const [regla, indicarRegla] = useState(1);
  const [version, actualizar] = useState(0);
  const [reinicios, incrementar] = useState(0);
  const [tecnica, mostrarTecnica] = useState(false);
  const clave = "ensayo-mixto-rifapes:" + cuenta;
  const [ensayo, preparar] = useState(() => {
    const guardadas = leerRondas(clave);
    return guardadas
      ? crearEnsayoOficial(150, guardadas, nombreMixto)
      : crearEnsayoOficial(100, Array(25).fill(1));
  });
  const maxPremios = numeros - regla + 1;
  const valido =
    numeros >= 10 && numeros <= 150 && premios >= 1 && premios <= maxPremios;

  function prepararMixto() {
    const rondas = Array.from(
      { length: 25 },
      (_, i) => rondasMixtas[i % rondasMixtas.length],
    );
    for (let i = rondas.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rondas[i], rondas[j]] = [rondas[j], rondas[i]];
    }
    guardarRondas(clave, rondas);
    preparar(crearEnsayoOficial(150, rondas, nombreMixto));
    incrementar((n) => n + 1);
  }

  if (tecnica)
    return (
      <>
        <button type="button" onClick={() => mostrarTecnica(false)}>
          Volver al ensayo del sorteo
        </button>
        <Suspense fallback={<p role="status">Abriendo pruebas técnicas…</p>}>
          <PruebasTecnicas />
        </Suspense>
      </>
    );

  return (
    <div className="laboratorio laboratorio-oficial">
      <h1>Laboratorio de sorteos</h1>
      <p>Ensayo local con números y premios ficticios.</p>
      {ensayo.rifa.nombre === nombreMixto && (
        <p>
          150 números asignados a participantes ficticios. Los premios se
          definen en la ronda 1, 3, 5 o 10.
        </p>
      )}
      <Sorteo
        key={reinicios}
        r={{ ...ensayo.rifa }}
        premios={ensayo.premios}
        version={version}
        recargar={() => actualizar((v) => v + 1)}
        datos={ensayo.datos}
        ficticio
      />
      <section
        className="herramientas-ensayo"
        aria-labelledby="titulo-herramientas-ensayo"
      >
        <h2 id="titulo-herramientas-ensayo">Herramientas del laboratorio</h2>
        <details className="opciones-ensayo">
          <summary className="historial-encabezado">
            <FlaskConical size={19} aria-hidden="true" />
            <span>
              <strong>Preparar un nuevo ensayo</strong>
              <small>Configura los números, premios y la regla.</small>
            </span>
            <ChevronDown
              size={17}
              className="historial-flecha"
              aria-hidden="true"
            />
          </summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!valido) return;
              guardarRondas(clave);
              preparar(crearEnsayoOficial(numeros, Array(premios).fill(regla)));
              incrementar((n) => n + 1);
              e.currentTarget.closest("details")!.open = false;
            }}
          >
            <Campo titulo="Números ficticios">
              <input
                type="number"
                min="10"
                max="150"
                value={numeros || ""}
                onChange={(e) => indicarNumeros(Number(e.target.value))}
                required
              />
            </Campo>
            <Campo titulo="Premios ficticios">
              <input
                type="number"
                min="1"
                max={maxPremios}
                value={premios || ""}
                onChange={(e) => indicarPremios(Number(e.target.value))}
                required
              />
            </Campo>
            <Campo titulo="Regla de extracción">
              <select
                value={regla}
                onChange={(e) => indicarRegla(Number(e.target.value))}
              >
                <option value="1">Primera extracción válida</option>
                <option value="3">A las tres es la vencida</option>
              </select>
            </Campo>
            <button type="submit" disabled={!valido}>
              Reiniciar con estos datos
            </button>
          </form>
        </details>
        <button
          className="historial-encabezado"
          type="button"
          onClick={prepararMixto}
          aria-label="Preparar rifa de prueba mixta"
        >
          <FlaskConical size={19} aria-hidden="true" />
          <span>
            <strong>Preparar rifa de prueba mixta</strong>
            <small>150 números y 25 premios con rondas 1, 3, 5 y 10.</small>
          </span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
        <button
          className="historial-encabezado"
          type="button"
          onClick={() => mostrarTecnica(true)}
          aria-label="Herramientas de diagnóstico"
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          <span>
            <strong>Herramientas de diagnóstico</strong>
            <small>Validaciones, rendimiento y pruebas técnicas.</small>
          </span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
