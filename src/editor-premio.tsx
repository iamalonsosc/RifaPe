import { useEffect, useId, useState } from "react";
import { Gift, ImageOff } from "lucide-react";
import { Ayuda } from "./ayuda";
import { Campo, Formulario } from "./controles";
import { campo, imagen, rpc, type Premio, type Rifa } from "./datos";

export function SeleccionGanadora({ numero }: { numero: number }) {
  const ordinal = ["primera", "segunda", "tercera"][numero - 1];
  return ordinal
    ? `Ganador en la ${ordinal} selección`
    : `Ganador en la selección ${numero}`;
}

export function FotoPremio({
  url,
  sorpresa,
}: {
  url?: string | null;
  sorpresa?: boolean;
}) {
  const [fallo, registrarFallo] = useState(false);
  return (
    <div className="premio-foto">
      {url && !fallo ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={() => registrarFallo(true)}
        />
      ) : sorpresa && !fallo ? (
        <img src="/regalo-sorpresa.svg" alt="" loading="lazy" />
      ) : (
        <span title={fallo ? "Imagen no disponible" : "Sin fotografía"}>
          {fallo ? (
            <ImageOff aria-label="Imagen no disponible" />
          ) : (
            <Gift aria-hidden="true" />
          )}
        </span>
      )}
    </div>
  );
}

export function EditorPremio({
  r,
  p,
  siguiente,
  premios,
  recargar,
  costo,
  soloCosto: editarSoloCosto = false,
  panel,
}: {
  r: Rifa;
  p?: Premio;
  siguiente: number;
  premios: Premio[];
  recargar: () => void;
  soloCosto?: boolean;
  costo?: { costo: number | null; fecha_adquisicion: string | null };
  panel?: {
    cancelar: () => void;
    alProcesar: (ocupado: boolean) => void;
    enfocarPosicion: boolean;
  };
}) {
  const sorpresaId = useId();
  const reglaId = useId();
  const [destacar, cambiar] = useState(p?.prioridad != null);
  const [extraccion, cambiarExtraccion] = useState(
    p?.numero_extraccion_ganadora ?? 1,
  );
  const [vistaPrevia, mostrarFoto] = useState<string>();
  useEffect(
    () => () => {
      if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
    },
    [vistaPrevia],
  );
  const ocupados = premios.filter(
    (x) => x.prioridad != null && x.id_premio_rifa !== p?.id_premio_rifa,
  );
  const prioridades = Array.from(
    new Set([
      ...Array.from(
        { length: Math.max(3, premios.length + 1) },
        (_, i) => i + 1,
      ),
      ...premios.flatMap((x) => (x.prioridad ? [x.prioridad] : [])),
    ]),
  ).sort((a, b) => a - b);
  const soloCosto = editarSoloCosto || r.estado !== "activa";
  const camposCosto = (
    <>
      <Campo titulo="Costo del premio (S/)">
        <input
          type="number"
          min="0"
          max="9999999999.99"
          step="0.01"
          name="costo"
          defaultValue={costo?.costo ?? ""}
          data-foco-inicial={panel && soloCosto ? "" : undefined}
        />
      </Campo>
      <Campo titulo="Fecha de adquisición">
        <input
          type="date"
          name="fecha_adquisicion"
          defaultValue={costo?.fecha_adquisicion ?? ""}
        />
      </Campo>
    </>
  );
  if (soloCosto)
    return (
      <Formulario
        accion={panel && "Guardar cambios"}
        cancelar={panel?.cancelar}
        alProcesar={panel?.alProcesar}
        guardar={async (f) => {
          await rpc("guardar_costo_premio", {
            p_rifa: r.id_rifa,
            p_premio: p?.id_premio_rifa,
            p_costo:
              campo(f, "costo") === "" ? null : Number(campo(f, "costo")),
            p_fecha: campo(f, "fecha_adquisicion") || null,
          });
          recargar();
        }}
      >
        {camposCosto}
      </Formulario>
    );
  return (
    <Formulario
      limpiar={!p && !panel}
      accion={panel && (p ? "Guardar cambios" : "Guardar premio")}
      cancelar={panel?.cancelar}
      alProcesar={panel?.alProcesar}
      guardar={async (f) => {
        const p_costo =
          campo(f, "costo") === "" ? null : Number(campo(f, "costo"));
        const p_fecha = campo(f, "fecha_adquisicion") || null;
        const conCosto =
          p_costo !== null ||
          p_fecha !== null ||
          costo?.costo != null ||
          costo?.fecha_adquisicion != null;
        await rpc(
          conCosto
            ? "guardar_premio_con_costo"
            : "guardar_premio_con_prioridad",
          {
            p_rifa: r.id_rifa,
            p_premio: p?.id_premio_rifa ?? null,
            p_nombre: campo(f, "nombre"),
            p_descripcion: campo(f, "desc"),
            p_imagen: await imagen(f, "foto", p?.imagen_url),
            p_orden: Number(f.get("orden")),
            p_extraccion: Number(f.get("extraccion")),
            p_sorpresa: f.has("sorpresa"),
            p_prioridad: destacar ? Number(f.get("prioridad")) : null,
            ...(conCosto && { p_costo, p_fecha }),
          },
        );
        recargar();
      }}
    >
      <Campo titulo="Nombre del premio">
        <input
          name="nombre"
          required
          defaultValue={p?.nombre}
          data-foco-inicial={panel && !panel.enfocarPosicion ? "" : undefined}
        />
      </Campo>
      {camposCosto}
      <Campo titulo="Descripción">
        <input name="desc" defaultValue={p?.descripcion || ""} />
      </Campo>
      <Campo titulo="Posición">
        <input
          type="number"
          name="orden"
          min="1"
          required
          defaultValue={p?.orden_sorteo ?? siguiente}
          data-foco-inicial={panel?.enfocarPosicion ? "" : undefined}
        />
      </Campo>
      <Campo
        titulo={panel ? "Selección ganadora" : "Número ganador"}
        ayuda="Número ganador"
      >
        <input
          name="extraccion"
          type="number"
          min="1"
          required
          defaultValue={p?.numero_extraccion_ganadora ?? 1}
          aria-describedby={panel ? reglaId : undefined}
          onChange={(e) => cambiarExtraccion(e.currentTarget.valueAsNumber)}
        />
      </Campo>
      {panel && Number.isInteger(extraccion) && extraccion > 0 && (
        <ul id={reglaId} className="premio-regla">
          {extraccion > 1 && <li>Selección 1 · No determina al ganador.</li>}
          {extraccion === 3 && <li>Selección 2 · No determina al ganador.</li>}
          {extraccion > 3 && (
            <li>
              Selecciones 2 a {extraccion - 1} · No determinan al ganador.
            </li>
          )}
          <li>
            <strong>Selección {extraccion} · Ganador.</strong>
          </li>
        </ul>
      )}
      <div className="interruptor">
        <span className="etiqueta">
          <label htmlFor={sorpresaId}>
            {panel ? "Premio sorpresa" : "Sorpresa"}
          </label>
          <Ayuda tema="Sorpresa" />
        </span>
        <input
          role="switch"
          name="sorpresa"
          id={sorpresaId}
          type="checkbox"
          defaultChecked={p?.es_sorpresa}
        />
      </div>
      <label className="interruptor">
        Destacar en boleto
        <input
          role="switch"
          type="checkbox"
          checked={destacar}
          onChange={(e) => cambiar(e.target.checked)}
        />
      </label>
      {destacar && (
        <Campo titulo="Prioridad en el boleto" ayuda="Prioridad">
          <select
            name="prioridad"
            defaultValue={
              p?.prioridad ??
              prioridades.find((n) => !ocupados.some((x) => x.prioridad === n))
            }
          >
            {prioridades.map((n) => {
              const otro = ocupados.find((x) => x.prioridad === n);
              return (
                <option key={n} value={n} disabled={!!otro && !p?.prioridad}>
                  {n}
                  {otro
                    ? " · " +
                      otro.nombre +
                      (p?.prioridad ? " (intercambiar)" : "")
                    : ""}
                </option>
              );
            })}
          </select>
        </Campo>
      )}
      <Campo titulo="Foto del premio · 800 × 800 px recomendados">
        <input
          type="file"
          name="foto"
          accept="image/png,image/jpeg,image/webp"
          onChange={
            panel
              ? (e) => {
                  const foto = e.currentTarget.files?.[0];
                  mostrarFoto(foto ? URL.createObjectURL(foto) : undefined);
                }
              : undefined
          }
        />
      </Campo>
      {panel && (
        <FotoPremio
          key={vistaPrevia || p?.imagen_url}
          url={vistaPrevia || p?.imagen_url}
          sorpresa={p?.es_sorpresa}
        />
      )}
    </Formulario>
  );
}
