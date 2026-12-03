import { useState, useEffect } from "react";
import { rpc, soles, numero, type Fila } from "./datos";
import { Formulario, Campo } from "./controles";
export interface Oferta {
  id_oferta?: string;
  cantidad: number;
  precio: number;
  activa: boolean;
}
export interface Cotizacion {
  total: number;
  ofertas: { cantidad: number; precio: number; veces: number }[];
}
export function EditorOfertas({
  lista,
  cambiar,
  base,
}: {
  lista: Oferta[];
  cambiar: (v: Oferta[]) => void;
  base: number;
}) {
  function editar(i: number, v: Partial<Oferta>) {
    cambiar(lista.map((o, j) => (j === i ? { ...o, ...v } : o)));
  }
  return (
    <fieldset className="ofertas">
      <legend>Ofertas y promociones</legend>
      {lista.map((o, i) => (
        <div key={o.id_oferta ?? i}>
          <Campo titulo="Cantidad de números">
            <input
              type="number"
              min={2}
              step={1}
              required
              value={o.cantidad || ""}
              onChange={(e) => editar(i, { cantidad: Number(e.target.value) })}
            />
          </Campo>
          <Campo titulo="Precio de la oferta">
            <input
              type="number"
              min=".01"
              step=".01"
              max={
                o.activa
                  ? (Math.round(base * o.cantidad * 100) - 1) / 100
                  : undefined
              }
              required
              value={o.precio || ""}
              onChange={(e) => editar(i, { precio: Number(e.target.value) })}
            />
          </Campo>
          <label>
            <input
              type="checkbox"
              checked={o.activa}
              onChange={(e) => editar(i, { activa: e.target.checked })}
            />
            Activa
          </label>
          <span>
            Normal {soles(base * o.cantidad)} · Ahorro{" "}
            {soles(base * o.cantidad - o.precio)}
          </span>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          cambiar([...lista, { cantidad: 2, precio: 0, activa: true }])
        }
      >
        Agregar oferta
      </button>
    </fieldset>
  );
}
export function ResumenCompra({
  base,
  cantidad,
  ofertas,
  cotizacion,
  errorCotizacion,
}: {
  base: number;
  cantidad: number;
  ofertas: Oferta[];
  cotizacion?: Cotizacion;
  errorCotizacion?: string;
}) {
  const subtotal = Math.round(base * 100) * cantidad;
  const ahorro = cotizacion ? subtotal - Math.round(cotizacion.total * 100) : 0;
  const unidades = cotizacion
    ? cantidad -
      cotizacion.ofertas.reduce(
        (n, oferta) => n + oferta.cantidad * oferta.veces,
        0,
      )
    : 0;
  return (
    <div className="cotizacion">
      {ofertas.length > 0 && (
        <details className="ofertas-disponibles">
          <summary>Ofertas disponibles</summary>
          {ofertas.map((o) => (
            <p key={o.cantidad}>
              {o.cantidad} números por {soles(o.precio)} · Normal{" "}
              {soles(base * o.cantidad)} · Ahorro{" "}
              {soles(base * o.cantidad - o.precio)}
            </p>
          ))}
        </details>
      )}
      {cantidad > 0 && (
        <>
          <dl className="desglose-operacion" aria-live="polite">
            <div>
              <dt>Precio individual</dt>
              <dd>{soles(base)}</dd>
            </div>
            <div>
              <dt>Subtotal sin ofertas</dt>
              <dd>{soles(subtotal / 100)}</dd>
            </div>
            {cotizacion && (
              <>
                {cotizacion.ofertas.map((o) => (
                  <div key={o.cantidad}>
                    <dt>
                      {o.veces} × paquete de {o.cantidad}
                    </dt>
                    <dd>{soles(o.precio)} por paquete</dd>
                  </div>
                ))}
                <div>
                  <dt>Números a precio individual</dt>
                  <dd>{unidades}</dd>
                </div>
                {ahorro > 0 && (
                  <div>
                    <dt>Descuento total</dt>
                    <dd>{soles(ahorro / 100)}</dd>
                  </div>
                )}
                <div className="total-operacion">
                  <dt>Total a pagar</dt>
                  <dd>{soles(cotizacion.total)}</dd>
                </div>
              </>
            )}
          </dl>
          {!cotizacion &&
            (errorCotizacion ? (
              <p role="alert">No se pudo cotizar. {errorCotizacion}</p>
            ) : (
              <p role="status">Consultando precio…</p>
            ))}
        </>
      )}
    </div>
  );
}
export function CancelarNumeros({
  lineas,
  venta,
  recargar,
  confirmarBaja,
}: {
  lineas: Fila[];
  venta: string;
  recargar: () => void;
  confirmarBaja?: (motivo: string, detalles: string[]) => void;
}) {
  const [ids, elegir] = useState<string[]>([]);
  if (lineas.length < 2) return null;
  return (
    <details>
      <summary>Cancelar números de esta venta</summary>
      <Formulario
        accion="Revisar cancelación"
        peligro
        deshabilitado={!ids.length}
        guardar={async (f) => {
          const args = { p_venta: venta, p_detalles: ids };
          const c = await rpc<{
            total: number;
            cobrado: number;
            saldo: number;
            devolver: number;
          }>("ajustar_numeros_venta", args);
          if (c.total === 0 && confirmarBaja) {
            confirmarBaja(String(f.get("motivo")), ids);
            return;
          }
          if (
            !confirm(
              "Nuevo total " +
                soles(c.total) +
                " · Saldo " +
                soles(c.saldo) +
                " · Por devolver " +
                soles(c.devolver) +
                ". ¿Confirmar cancelación?",
            )
          )
            throw Error("Operación cancelada.");
          await rpc("ajustar_numeros_venta", {
            ...args,
            p_confirmar: true,
            p_motivo: f.get("motivo"),
            p_total_esperado: c.total,
            p_cobrado_esperado: c.cobrado,
          });
          elegir([]);
          recargar();
        }}
      >
        {lineas.map((l) => (
          <label key={String(l.id_detalle_venta)}>
            <input
              type="checkbox"
              checked={ids.includes(String(l.id_detalle_venta))}
              onChange={(e) =>
                elegir(
                  e.target.checked
                    ? [...ids, String(l.id_detalle_venta)]
                    : ids.filter((id) => id !== l.id_detalle_venta),
                )
              }
            />
            {numero(Number(l.numero))}
          </label>
        ))}
        <Campo titulo="Motivo">
          <input required name="motivo" />
        </Campo>
      </Formulario>
    </details>
  );
}
export function AnularRifa({
  id,
  nombre,
  enSorteo,
  recargar,
}: {
  id: string;
  nombre: string;
  enSorteo: boolean;
  recargar: () => void;
}) {
  const [abierto, abrir] = useState(false),
    [resumen, guardar] = useState<{
      asignados: number;
      personas: number;
      cobrado: number;
    }>(),
    [error, avisar] = useState("");
  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    rpc<{ asignados: number; personas: number; cobrado: number }>(
      "resumen_anulacion",
      { p_rifa: id },
    )
      .then((v) => {
        if (vivo) guardar(v);
      })
      .catch((e) => {
        if (vivo) avisar(e.message);
      });
    return () => {
      vivo = false;
    };
  }, [abierto, id]);
  return abierto ? (
    <section role="dialog" aria-label="Anular rifa">
      <h3>Anular {nombre}</h3>
      {error && <p role="alert">{error}</p>}
      {resumen && (
        <>
          <p>
            {resumen.asignados} números asignados · {resumen.personas}{" "}
            participantes · Recaudado {soles(resumen.cobrado)}
          </p>
          <p>
            Se cerrarán las operaciones y los pagos quedarán pendientes de
            devolución.
          </p>
          <Formulario
            accion="Confirmar anulación"
            peligro
            guardar={async (f) => {
              await rpc("anular_rifa", {
                p_rifa: id,
                p_motivo: f.get("motivo"),
                p_confirmacion: f.get("confirmacion"),
              });
              recargar();
            }}
          >
            <Campo titulo="Motivo de anulación">
              <input required name="motivo" />
            </Campo>
            {enSorteo && (
              <Campo titulo="Confirma escribiendo el nombre exacto de la rifa">
                <input required name="confirmacion" />
              </Campo>
            )}
          </Formulario>
        </>
      )}
      <button onClick={() => abrir(false)}>Volver</button>
    </section>
  ) : (
    <button className="peligro" onClick={() => abrir(true)}>
      Anular rifa
    </button>
  );
}
