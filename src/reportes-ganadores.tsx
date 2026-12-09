import { useState } from "react";
import { Gift, Medal, Timer, Trophy } from "lucide-react";
import { compararCronologia } from "./cronologia-reportes";
import { Campo } from "./controles";
import {
  DetalleReporte,
  FiltrosConteo,
  IndicadorReporte,
  PieReporte,
  TablaReporte,
  usePaginacionReporte,
} from "./controles-reportes";
import { fecha, numero, type Premio } from "./datos";
import { normalizar, type DestinoRifa } from "./datos-participantes";
import { FotoPremio, SeleccionGanadora } from "./editor-premio";
import {
  agrupar,
  type FuentesReportes,
  type ReporteFinanciero,
} from "./finanzas";
import { fechaHora, porcentaje, textoCelda } from "./tablas-reportes";

export type FichaPremioReporte = Pick<
  Premio,
  "id_premio_rifa" | "imagen_url" | "es_sorpresa" | "numero_extraccion_ganadora"
>;
export const filtrosGanadoresIniciales = {
  busqueda: "",
  estado: "",
  orden: "reciente",
  vista: "tarjetas",
};
type Filtros = typeof filtrosGanadoresIniciales;

export function filasGanadores(
  reporte: ReporteFinanciero,
  fichas: Map<string, FichaPremioReporte>,
  filtros: Filtros,
) {
  const ganadores = reporte.resultados.filter((r) => r.ganador);
  const ganadorPorPremio = new Map(ganadores.map((r) => [r.id_premio_rifa, r]));
  const sorteadosAlCorte = new Set(
    reporte.resultadosAlCorte
      .filter((r) => r.ganador)
      .map((r) => r.id_premio_rifa),
  );
  const todas = reporte.premios.map((p) => {
    const ficha = fichas.get(p.id_premio_rifa);
    return {
      p,
      ficha,
      ganador: ganadorPorPremio.get(p.id_premio_rifa),
      sorteado:
        p.estado === "sorteado" || sorteadosAlCorte.has(p.id_premio_rifa),
      principal: p.es_principal === true,
    };
  });
  const q = normalizar(filtros.busqueda.trim());
  const base = todas.filter(
    ({ p, ganador, sorteado }) =>
      (!sorteado || ganador || !sorteadosAlCorte.has(p.id_premio_rifa)) &&
      (!q ||
        normalizar(p.nombre).includes(q) ||
        (ganador &&
          [
            reporte.nombrePersona(ganador.id_persona),
            reporte.telefono(ganador.id_persona),
            numero(ganador.numero),
          ].some((valor) => normalizar(valor).includes(q)))),
  );
  const estados = [
    { valor: "", titulo: "Todos", incluye: () => true },
    {
      valor: "sorteado",
      titulo: "Sorteados",
      incluye: (f: (typeof base)[number]) => f.sorteado,
    },
    {
      valor: "pendiente",
      titulo: "Pendientes",
      incluye: (f: (typeof base)[number]) => !f.sorteado,
    },
    {
      valor: "principal",
      titulo: "Principales",
      incluye: (f: (typeof base)[number]) => f.principal,
    },
    {
      valor: "sorpresa",
      titulo: "Sorpresa",
      incluye: (f: (typeof base)[number]) => !!f.ficha?.es_sorpresa,
    },
  ];
  const filas = base.filter(
    estados.find((f) => f.valor === filtros.estado)?.incluye ??
      estados[0].incluye,
  );
  filas.sort((a, b) => {
    const nombre = a.p.nombre.localeCompare(b.p.nombre, "es-PE");
    if (filtros.orden === "nombre") return nombre;
    if (filtros.orden === "principal")
      return Number(b.principal) - Number(a.principal) || nombre;
    return compararCronologia(
      a.ganador?.fecha,
      b.ganador?.fecha,
      a.p.id_premio_rifa,
      b.p.id_premio_rifa,
      filtros.orden === "antiguo",
    );
  });
  return {
    filas,
    todas,
    ganadores,
    opciones: estados.map(({ valor, titulo, incluye }) => ({
      valor,
      titulo,
      cantidad: base.filter(incluye).length,
    })),
  };
}

type FilaPremio = ReturnType<typeof filasGanadores>["filas"][number];
const tipoPremio = (f: FilaPremio) =>
  f.ficha?.es_sorpresa
    ? "Premio sorpresa"
    : f.principal
      ? "Premio principal"
      : f.ficha
        ? "Premio"
        : "Tipo sin registro";
const estadoPremio = (f: FilaPremio) => (f.sorteado ? "Sorteado" : "Pendiente");

function Foto({ fila }: { fila: FilaPremio }) {
  return (
    <FotoPremio
      key={fila.ficha?.imagen_url}
      url={
        fila.ficha?.es_sorpresa && !fila.sorteado
          ? undefined
          : fila.ficha?.imagen_url
      }
      sorpresa={fila.ficha?.es_sorpresa}
    />
  );
}

export function ReporteGanadores({
  reporte,
  datos,
  fichas,
  errorFichas,
  rifa,
  filtros,
  cambiar,
  abrirRifa,
  abrirPerfil,
  recargar,
}: {
  reporte: ReporteFinanciero;
  datos: FuentesReportes;
  fichas: Map<string, FichaPremioReporte>;
  errorFichas?: boolean;
  rifa: string;
  filtros: Filtros;
  cambiar: (filtros: Filtros) => void;
  abrirRifa: (destino: DestinoRifa) => void;
  abrirPerfil: (id: string) => void;
  recargar: () => void;
}) {
  const [seleccion, elegir] = useState<string>();
  const { todas, filas, ganadores, opciones } = filasGanadores(
    reporte,
    fichas,
    filtros,
  );
  const detalle = filas.find((f) => f.p.id_premio_rifa === seleccion);
  const sorteados = todas.filter((f) => f.sorteado).length;
  const personas = agrupar(
    ganadores.filter((g) => g.id_persona),
    (g) => g.id_persona!,
  );
  const multiples = [...personas]
    .filter(([, premios]) => premios.length > 1)
    .sort(([, a], [, b]) => b.length - a.length);
  const filtro = JSON.stringify([
    filtros.busqueda,
    filtros.estado,
    filtros.orden,
  ]);
  const pagina = usePaginacionReporte(
    "Tarjetas de premios",
    filtro,
    filas.length,
  );
  const historiales = detalle
    ? reporte.resultadosAlCorte
        .filter((e) => e.id_premio_rifa === seleccion)
        .sort((a, b) =>
          compararCronologia(
            a.fecha_extraccion,
            b.fecha_extraccion,
            a.id_extraccion,
            b.id_extraccion,
          ),
        )
    : [];
  const resultado = detalle?.ganador;
  const operacion =
    resultado?.operacion && reporte.operacionesPorId.get(resultado.operacion);
  const boleto =
    !reporte.historico &&
    resultado &&
    operacion &&
    operacion.vigentes.includes(resultado.numero) &&
    datos.boletos.find(
      (b) =>
        b.numero === resultado.numero &&
        b.estado === "emitido" &&
        Date.parse(b.fecha_emision) <= Date.parse(resultado.fecha) &&
        (operacion.tipo === "Reserva"
          ? b.id_reserva === operacion.id
          : b.id_venta === operacion.id),
    );
  const accion = (f: FilaPremio) => (
    <button
      type="button"
      key={f.p.id_premio_rifa}
      onClick={() => elegir(f.p.id_premio_rifa)}
    >
      Ver detalle
    </button>
  );
  return (
    <section className="reporte-panel">
      <h2>Ganadores y extracciones</h2>
      <div className="reporte-indicadores reporte-indicadores-cuatro">
        <IndicadorReporte
          titulo="Premios registrados"
          valor={todas.length}
          nota="Al corte"
          icono={<Gift aria-hidden />}
        />
        <IndicadorReporte
          titulo="Premios sorteados"
          valor={sorteados}
          nota="Al corte"
          tono="fin-positivo"
          icono={<Trophy aria-hidden />}
        />
        <IndicadorReporte
          titulo="Premios pendientes"
          valor={todas.length - sorteados}
          nota="Al corte"
          tono="fin-pendiente"
          icono={<Timer aria-hidden />}
        />
        <IndicadorReporte
          titulo="Ganadores únicos"
          valor={personas.size}
          nota="Resultados del período"
          tono="fin-proyeccion"
          icono={<Medal aria-hidden />}
        />
      </div>
      {todas.length > 0 && (
        <div className="barra-reporte">
          <span>Progreso del sorteo</span>
          <progress
            aria-label="Progreso del sorteo"
            value={sorteados}
            max={todas.length}
          />
          <strong>{textoCelda(porcentaje(sorteados / todas.length))}</strong>
        </div>
      )}
      {errorFichas && (
        <p role="status">
          Las fichas de premios no están disponibles.{" "}
          <button type="button" onClick={recargar}>
            Reintentar fichas
          </button>
        </p>
      )}
      {!ganadores.length && (
        <div className="reporte-estado-vacio">
          <Trophy aria-hidden />
          <h3>Aún no hay ganadores</h3>
          <p>Los resultados aparecerán aquí cuando se realice el sorteo.</p>
        </div>
      )}
      <details className="reporte-acordeon" open={ganadores.length > 0}>
        <summary>Premios y resultados</summary>
        <FiltrosConteo
          etiqueta="Filtrar premios"
          activo={filtros.estado}
          cambiar={(estado) => cambiar({ ...filtros, estado })}
          opciones={opciones}
        />
        {filtros.estado === "principal" && !todas.some((f) => f.principal) && (
          <p>
            No hay una clasificación de premio principal registrada en este
            alcance.
          </p>
        )}
        <div className="reporte-filtros">
          <Campo titulo="Buscar premio o ganador">
            <input
              type="search"
              value={filtros.busqueda}
              onChange={(e) =>
                cambiar({ ...filtros, busqueda: e.target.value })
              }
              placeholder="Premio, participante, teléfono o número"
            />
          </Campo>
          <Campo titulo="Ordenar premios">
            <select
              value={filtros.orden}
              onChange={(e) => cambiar({ ...filtros, orden: e.target.value })}
            >
              <option value="reciente">Resultado más reciente</option>
              <option value="antiguo">Resultado más antiguo</option>
              <option value="principal">Premios principales</option>
              <option value="nombre">Nombre del premio</option>
            </select>
          </Campo>
          <Campo titulo="Vista de ganadores">
            <select
              value={filtros.vista}
              onChange={(e) => cambiar({ ...filtros, vista: e.target.value })}
            >
              <option value="tarjetas">Tarjetas</option>
              <option value="tabla">Tabla</option>
            </select>
          </Campo>
        </div>
        {filtros.vista === "tabla" ? (
          <TablaReporte
            etiqueta="Resultados de los sorteos"
            filtro={filtro}
            tabla={{
              columnas: [
                "Foto",
                "Premio",
                "Tipo",
                ...(rifa ? [] : ["Rifa"]),
                "Ganador",
                "Número",
                "Fecha y hora",
                "Estado",
              ],
              filas: filas.map((f) => [
                null,
                f.p.nombre,
                tipoPremio(f),
                ...(rifa ? [] : [reporte.nombreRifa(f.p.id_rifa)]),
                f.ganador && reporte.nombrePersona(f.ganador.id_persona),
                f.ganador && numero(f.ganador.numero),
                fechaHora(f.ganador?.fecha ?? null),
                estadoPremio(f),
              ]),
            }}
            contenido={(i, columna) =>
              columna === "Foto" ? (
                <div className="reporte-premio-mini">
                  <Foto fila={filas[i]} />
                </div>
              ) : undefined
            }
            acciones={filas.map(accion)}
          />
        ) : filas.length ? (
          <>
            <div className="reporte-premios">
              {filas
                .slice(pagina.desde, pagina.desde + pagina.tamano)
                .map((f) => (
                  <article
                    key={f.p.id_premio_rifa}
                    className="reporte-premio"
                    data-principal={f.principal || undefined}
                  >
                    <Foto fila={f} />
                    <div className="reporte-premio-cuerpo">
                      <h3 title={f.p.nombre}>{f.p.nombre}</h3>
                      {!rifa && <p>{reporte.nombreRifa(f.p.id_rifa)}</p>}
                      <p>
                        {tipoPremio(f)} · {estadoPremio(f)}
                      </p>
                      {f.ganador ? (
                        <>
                          <strong>
                            {numero(f.ganador.numero)} ·{" "}
                            {reporte.nombrePersona(f.ganador.id_persona)}
                          </strong>
                          <small>{fecha(f.ganador.fecha)}</small>
                        </>
                      ) : f.sorteado ? (
                        <small>Resultado histórico sin detalle</small>
                      ) : null}
                      {accion(f)}
                    </div>
                  </article>
                ))}
            </div>
            <PieReporte
              cantidad={filas.length}
              etiqueta="Tarjetas de premios"
              paginacion={pagina}
            />
          </>
        ) : (
          <p className="reporte-vacio">
            No hay premios para los filtros aplicados.
          </p>
        )}
      </details>
      <details className="reporte-acordeon">
        <summary>Ganadores múltiples</summary>
        <TablaReporte
          etiqueta="Ganadores de varios premios"
          tabla={{
            columnas: ["Participante", "Premios", "Resultados"],
            filas: multiples.map(([persona, premios]) => [
              reporte.nombrePersona(persona),
              premios.length,
              premios
                .map(
                  (p) =>
                    `${p.premio} · ${reporte.nombreRifa(p.id_rifa)} · ${numero(p.numero)}`,
                )
                .join("\n"),
            ]),
          }}
        />
      </details>
      {detalle && (
        <DetalleReporte
          titulo={detalle.p.nombre}
          cerrar={() => elegir(undefined)}
        >
          <div className="reporte-premio-ficha">
            <Foto fila={detalle} />
          </div>
          <p>
            {reporte.nombreRifa(detalle.p.id_rifa)} · {tipoPremio(detalle)} ·{" "}
            {estadoPremio(detalle)}
          </p>
          {resultado && (
            <p>
              {numero(resultado.numero)} ·{" "}
              {reporte.nombrePersona(resultado.id_persona)} ·{" "}
              {fecha(resultado.fecha)}
            </p>
          )}
          {!reporte.historico && detalle.ficha?.numero_extraccion_ganadora && (
            <p>
              <SeleccionGanadora
                numero={detalle.ficha.numero_extraccion_ganadora}
              />
            </p>
          )}
          <h3>Historial de extracciones</h3>
          {historiales.length ? (
            <TablaReporte
              etiqueta="Extracciones del premio"
              filtro={seleccion}
              tabla={{
                columnas: ["Extracción", "Número", "Fecha y hora", "Resultado"],
                filas: historiales.map((e) => [
                  e.orden_extraccion,
                  numero(e.numero),
                  fechaHora(e.fecha_extraccion),
                  e.ganador ? "Ganadora" : "Sin premio",
                ]),
              }}
            />
          ) : (
            <p>No hay extracciones almacenadas para este premio.</p>
          )}
          <div className="acciones">
            <button
              type="button"
              onClick={() => {
                elegir(undefined);
                abrirRifa({ id: detalle.p.id_rifa, pestana: "Sorteo" });
              }}
            >
              Abrir rifa
            </button>
            {resultado?.id_persona && (
              <button
                type="button"
                onClick={() => {
                  elegir(undefined);
                  abrirPerfil(resultado.id_persona!);
                }}
              >
                Abrir perfil del participante
              </button>
            )}
            {boleto && resultado.id_persona && (
              <button
                type="button"
                onClick={() => {
                  elegir(undefined);
                  abrirRifa({
                    id: detalle.p.id_rifa,
                    pestana: "Boletos",
                    compartir: {
                      persona: resultado.id_persona!,
                      numero: resultado.numero,
                    },
                  });
                }}
              >
                Consultar boleto
              </button>
            )}
          </div>
        </DetalleReporte>
      )}
    </section>
  );
}
