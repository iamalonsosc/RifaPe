import { useEffect, useRef, useState, type ReactNode } from "react";
import { Campo, Formulario } from "./controles";
import { compararCronologia } from "./cronologia-reportes";
import { campo, fecha, localPeru, rpc, soles } from "./datos";
import {
  calcularReporte,
  centimos,
  type CuentaDevolucion,
  type FuentesReportes,
} from "./finanzas";
import {
  estadoDevolucion,
  modalidadDevolucion,
  modalidades,
} from "./tablas-reportes";

export function Ventana({
  titulo,
  cerrar,
  children,
  clase,
  encabezado,
  cerrarFuera = false,
}: {
  cerrarFuera?: boolean;
  titulo: string;
  cerrar: () => void;
  children: ReactNode;
  clase?: string;
  encabezado?: ReactNode;
}) {
  const ventana = useRef<HTMLDialogElement>(null);
  const inicioFuera = useRef(false);
  function fuera(e: React.MouseEvent<HTMLDialogElement>) {
    if (!cerrarFuera || e.target !== e.currentTarget) return false;
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom;
  }
  useEffect(() => {
    const dialogo = ventana.current;
    const origen = document.activeElement;
    dialogo?.showModal();
    return () => {
      dialogo?.close();
      if (origen instanceof HTMLElement && origen.isConnected &&
          (document.activeElement === document.body || dialogo?.contains(document.activeElement))) {
        origen.focus({ preventScroll: true });
      }
    };
  }, []);
  return (
    <dialog
      ref={ventana}
      className={clase ? "ventana-financiera " + clase : "ventana-financiera"}
      aria-label={titulo}
      onPointerDown={e => { inicioFuera.current = fuera(e); }}
      onClick={e => { if (inicioFuera.current && fuera(e)) cerrar(); }}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      {encabezado ?? (
        <div className="titulo">
          <h2>{titulo}</h2>
          <button type="button" onClick={cerrar}>
            Cerrar
          </button>
        </div>
      )}
      {children}
    </dialog>
  );
}

function CamposDesembolso() {
  const iso = new Date().toISOString();
  const ahora = localPeru(iso);
  return (
    <>
      <Campo titulo="Fecha y hora efectiva (Perú)">
        <input
          required
          name="fecha"
          type="datetime-local"
          step="1"
          defaultValue={ahora + ":" + iso.slice(17, 19)}
        />
      </Campo>
      <Campo titulo="Método de devolución">
        <select name="metodo">
          <option value="">Sin especificar</option>
          <option value="yape">Yape</option>
          <option value="plin">Plin</option>
          <option value="efectivo">Efectivo</option>
          <option value="transferencia">Transferencia</option>
          <option value="otro">Otros</option>
        </select>
      </Campo>
      <Campo titulo="Referencia">
        <input name="referencia" />
      </Campo>
      <Campo titulo="Observaciones">
        <input name="observaciones" />
      </Campo>
      <label className="check-financiero">
        <input required type="checkbox" />
        Confirmo que ya efectué la devolución.
      </label>
    </>
  );
}
function desembolso(f: FormData) {
  return {
    fecha: new Date(campo(f, "fecha") + "-05:00").toISOString(),
    p_metodo: campo(f, "metodo") || null,
    p_referencia: campo(f, "referencia") || null,
    p_observaciones: campo(f, "observaciones") || null,
  };
}

export function DecisionDevolucion({
  cuenta,
  cancelar,
  alGuardar,
  motivoInicial,
  detalles,
}: {
  cuenta: CuentaDevolucion;
  cancelar: boolean;
  alGuardar: () => void;
  motivoInicial?: string;
  detalles?: string[];
}) {
  const solicitud = useRef<string | null>(null);
  const [modalidad, elegir] = useState("");
  const [importe, indicar] = useState("");
  const [momento, definir] = useState("");
  const acordado =
    modalidad === "completa"
      ? cuenta.disponible
      : modalidad === "parcial"
        ? centimos(Number(importe))
        : 0;
  const devuelve = modalidad === "completa" || modalidad === "parcial";
  return (
    <Formulario
      accion={
        cancelar ? "Confirmar cancelación o anulación" : "Guardar nuevo acuerdo"
      }
      peligro={cancelar}
      alCompletar={alGuardar}
      deshabilitado={!modalidad || (devuelve && cancelar && !momento)}
      guardar={async (f) => {
        solicitud.current ??= crypto.randomUUID();
        const salida = devuelve && momento === "ahora" ? desembolso(f) : null;
        await rpc("gestionar_compromiso_devolucion", {
          p_venta: cuenta.id,
          p_solicitud: solicitud.current,
          p_motivo: campo(f, "motivo"),
          p_modalidad: modalidad,
          p_importe: modalidad === "parcial" ? Number(importe) : null,
          p_cancelar: cancelar,
          p_fecha_efectiva: salida?.fecha ?? null,
          p_metodo: salida?.p_metodo ?? null,
          p_referencia: salida?.p_referencia ?? null,
          p_observaciones: salida?.p_observaciones ?? null,
          p_detalles: detalles ?? null,
          p_disponible: cuenta.disponible / 100,
        });
      }}
    >
      <p>
        Disponible para acordar {soles(cuenta.disponible / 100)} · Acordado
        anteriormente {soles(cuenta.comprometido / 100)}
      </p>
      <Campo
        titulo={
          cancelar
            ? "¿Qué deseas hacer con el dinero recibido?"
            : "Nueva modalidad"
        }
      >
        <select
          required
          value={modalidad}
          onChange={(e) => elegir(e.target.value)}
        >
          <option value="">Selecciona una modalidad</option>
          {Object.entries(modalidades)
            .filter(([k]) => cancelar || k !== "sin_devolucion")
            .map(([k, texto]) => (
              <option key={k} value={k}>
                {texto}
              </option>
            ))}
        </select>
      </Campo>
      {modalidad === "parcial" && (
        <Campo titulo="Importe total acordado (S/)">
          <input
            required
            type="number"
            min={Math.max(1, centimos(cuenta.acuerdo?.importe ?? 0) + 1) / 100}
            max={(cuenta.disponible - 1) / 100}
            step="0.01"
            value={importe}
            onChange={(e) => indicar(e.target.value)}
          />
        </Campo>
      )}
      {cancelar && devuelve && (
        <Campo titulo="Momento de devolución">
          <select
            required
            value={momento}
            onChange={(e) => definir(e.target.value)}
          >
            <option value="">Selecciona una opción</option>
            <option value="ahora">Registrar una devolución ya efectuada</option>
            <option value="pendiente">Dejar devolución pendiente</option>
          </select>
        </Campo>
      )}
      {cancelar && devuelve && momento === "ahora" && <CamposDesembolso />}
      <Campo
        titulo={
          cancelar
            ? "Motivo de cancelación o anulación"
            : "Motivo del cambio de acuerdo"
        }
      >
        <input required name="motivo" defaultValue={motivoInicial} />
      </Campo>
      {modalidad && (
        <p>
          Importe acordado{" "}
          {soles(
            (acordado + cuenta.anteriorDevuelto + cuenta.anteriorPendiente) /
              100,
          )}
          {" · "}Importe sin compromiso{" "}
          {soles(Math.max(0, cuenta.disponible - acordado) / 100)}
          {" · "}Saldo por devolver{" "}
          {soles(
            (cuenta.anteriorPendiente +
              Math.max(
                0,
                momento === "ahora" && devuelve
                  ? 0
                  : acordado - (cuenta.devuelto - cuenta.anteriorDevuelto),
              )) /
              100,
          )}
        </p>
      )}
    </Formulario>
  );
}

export function DetalleDevolucion({
  cuenta,
  recargar,
  responsable = (id) => id,
  recientePrimero = false,
}: {
  cuenta: CuentaDevolucion;
  recargar: () => void;
  responsable?: (id: string) => string;
  recientePrimero?: boolean;
}) {
  const [accion, elegir] = useState<"ampliar" | "registrar">();
  const solicitud = useRef<string | null>(null);
  const saldoNuevo = cuenta.pendiente - cuenta.anteriorPendiente;
  const historial = recientePrimero ? [...cuenta.historial].sort((a, b) => compararCronologia(a.fecha_registro, b.fecha_registro, String(a.id_revision), String(b.id_revision))) : cuenta.historial;
  const desembolsos = recientePrimero ? [...cuenta.desembolsos].sort((a, b) => compararCronologia(a.fecha_efectiva, b.fecha_efectiva, a.id_movimiento, b.id_movimiento)) : cuenta.desembolsos;
  return (
    <>
      <p>
        {modalidadDevolucion(cuenta)} · {estadoDevolucion(cuenta)}
      </p>
      <p>
        Recibido {soles(cuenta.bruto / 100)} · Acordado{" "}
        {soles(cuenta.comprometido / 100)}
        {" · "}Devuelto {soles(cuenta.devuelto / 100)} · Pendiente{" "}
        {soles(cuenta.pendiente / 100)}
      </p>
      {cuenta.historial.length > 0 && (
        <details>
          <summary>Historial de acuerdos</summary>
          <ul>
            {historial.map((c) => (
              <li key={c.id_revision}>
                {fecha(c.fecha_registro)} · {modalidades[c.modalidad]} ·{" "}
                {soles(c.importe)} · {c.motivo} · {responsable(c.id_perfil)}
              </li>
            ))}
          </ul>
        </details>
      )}
      {cuenta.desembolsos.length > 0 && (
        <details>
          <summary>Desembolsos realizados</summary>
          <ul>
            {desembolsos.map((d) => (
              <li key={d.id_movimiento}>
                {fecha(d.fecha_efectiva)} · {soles(d.importe)} ·{" "}
                {[d.metodo, d.referencia, d.observaciones, responsable(d.id_perfil)]
                  .filter(Boolean)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </details>
      )}
      {saldoNuevo > 0 && (
        <button type="button" onClick={() => elegir("registrar")}>
          Registrar devolución realizada
        </button>
      )}
      {cuenta.disponible > centimos(cuenta.acuerdo?.importe ?? 0) && (
        <button type="button" onClick={() => elegir("ampliar")}>
          {cuenta.acuerdo ? "Ampliar acuerdo" : "Acordar devolución"}
        </button>
      )}
      {accion === "ampliar" && (
        <DecisionDevolucion
          cuenta={cuenta}
          cancelar={false}
          alGuardar={() => {
            elegir(undefined);
            recargar();
          }}
        />
      )}
      {accion === "registrar" && (
        <Formulario
          accion="Guardar devolución realizada"
          alCompletar={() => {
            elegir(undefined);
            solicitud.current = null;
            recargar();
          }}
          guardar={async (f) => {
            solicitud.current ??= crypto.randomUUID();
            const { fecha, ...salida } = desembolso(f);
            await rpc("registrar_devolucion_operacion", {
              p_venta: cuenta.id,
              p_solicitud: solicitud.current,
              p_importe: Number(campo(f, "importe")),
              p_fecha: fecha,
              ...salida,
            });
          }}
        >
          <Campo titulo="Importe devuelto (S/)">
            <input
              required
              type="number"
              min="0.01"
              max={saldoNuevo / 100}
              step="0.01"
              name="importe"
            />
          </Campo>
          <CamposDesembolso />
        </Formulario>
      )}
    </>
  );
}

export function ConsultarDevolucion({
  id,
  rifa,
  version,
  recargar,
}: {
  id: string;
  rifa: string;
  version: number;
  recargar: () => void;
}) {
  const [cuenta, cargar] = useState<CuentaDevolucion>();
  const [error, avisar] = useState("");
  useEffect(() => {
    let vigente = true;
    rpc<FuentesReportes>("fuentes_reportes", { p_rifa: rifa, p_estado: null })
      .then((datos) => {
        if (vigente) {
          cargar(
            calcularReporte(datos, { desde: "", hasta: "" }).cuentas.get(id),
          );
          avisar("");
        }
      })
      .catch((e: Error) => {
        if (vigente) avisar(e.message);
      });
    return () => {
      vigente = false;
    };
  }, [id, rifa, version]);
  return error ? (
    <p role="alert">{error}</p>
  ) : cuenta ? (
    <DetalleDevolucion cuenta={cuenta} recargar={recargar} />
  ) : (
    <p role="status">Consultando…</p>
  );
}
