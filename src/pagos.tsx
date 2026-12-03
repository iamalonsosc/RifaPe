import {
  Clock,
  CheckCircle2,
  CircleDollarSign,
  Coins,
  History,
  Ticket,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Campo, Formulario } from "./controles";
import { fecha, soles, type Fila } from "./datos";
const medios: Record<string, string> = {
  yape: "Yape",
  plin: "Plin",
  efectivo: "Efectivo",
  otro: "Otro",
};

export function ResumenFinanciero({
  total,
  cobrado,
  saldo,
  vigente,
}: {
  total: number;
  cobrado: number;
  saldo: number;
  vigente: boolean;
}) {
  const porcentaje =
    total > 0 ? Math.max(0, Math.min(100, (100 * (total - saldo)) / total)) : 0;
  return (
    <>
      <dl className="resumen-financiero-operacion">
        <div>
          <dt>
            <Ticket size={16} aria-hidden /> Precio total
          </dt>
          <dd>{soles(total)}</dd>
        </div>
        <div data-tono="pagada">
          <dt>
            <Coins size={16} aria-hidden /> Total abonado
          </dt>
          <dd>{soles(cobrado)}</dd>
        </div>
        <div data-tono={saldo > 0 && vigente ? "pendiente" : undefined}>
          <dt>
            <Wallet size={16} aria-hidden /> Saldo pendiente
          </dt>
          <dd>{soles(vigente ? saldo : 0)}</dd>
        </div>
      </dl>
      {vigente && total > 0 && (
        <div className="progreso-financiero-operacion">
          <progress
            aria-label="Progreso de pago"
            max={100}
            value={porcentaje}
          />
          <strong>
            {porcentaje.toLocaleString("es-PE", { maximumFractionDigits: 2 })} %
            pagado
          </strong>
        </div>
      )}
    </>
  );
}

export function HistorialPagosCompacto({
  movimientos,
  total,
}: {
  movimientos: Fila[];
  total: number;
}) {
  const historial = ordenarPagos(movimientos);
  if (!historial.length)
    return (
      <p className="historial-pagos-vacio">
        <History size={18} aria-hidden /> No hay pagos registrados.
      </p>
    );
  return (
    <div
      className="tabla-abonos-operacion"
      tabIndex={0}
      role="region"
      aria-label="Historial de pagos"
    >
      <table>
        <thead>
          <tr>
            <th scope="col">Fecha y hora</th>
            <th scope="col">Importe</th>
            <th scope="col">Método</th>
            <th scope="col">Referencia</th>
          </tr>
        </thead>
        <tbody>
          {historial.map(({ p, abonado }) => {
            const totalHistorico = Number(p.total_historico ?? total);
            const tipo =
              abonado < totalHistorico
                ? "Abono parcial"
                : Number(p.importe) === totalHistorico
                  ? "Pago completo"
                  : "Pago de saldo pendiente";
            return (
              <tr className="movimiento-abono" key={String(p.id_pago)}>
                <td>
                  {fecha(String(p.fecha_pago))}
                  <small>{tipo}</small>
                </td>
                <td>
                  <strong>{soles(Number(p.importe))}</strong>
                  <small>
                    Acumulado {soles(abonado)} · Saldo{" "}
                    {soles(Math.max(0, totalHistorico - abonado))}
                  </small>
                </td>
                <td>{medios[String(p.medio_pago)] ?? "Otro"}</td>
                <td>{p.referencia || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <small>
        {historial.length}{" "}
        {historial.length === 1
          ? "movimiento registrado"
          : "movimientos registrados"}
      </small>
    </div>
  );
}

function ordenarPagos(movimientos: Fila[]) {
  let acumulado = 0;
  return [...movimientos]
    .sort(
      (a, b) =>
        Date.parse(String(a.fecha_pago)) - Date.parse(String(b.fecha_pago)) ||
        String(a.id_pago).localeCompare(String(b.id_pago)),
    )
    .map((p) => {
      acumulado += Math.round(Number(p.importe) * 100);
      return { p, abonado: acumulado / 100 };
    })
    .reverse();
}
export type DatosResumen = {
  total: number;
  cobrado: number;
  cancelada: boolean;
  anulada?: boolean;
  reserva?: boolean;
  identidad: string;
  cantidad: number;
  movimientos: Fila[];
  mostrarProgreso?: boolean;
};
export function ResumenPagos({
  total,
  cobrado,
  cancelada,
  anulada,
  reserva,
  identidad,
  cantidad,
  movimientos,
  mostrarProgreso,
}: DatosResumen) {
  const porcentaje =
    total > 0 ? Math.max(0, Math.min(100, (100 * cobrado) / total)) : 0;
  const historial = ordenarPagos(movimientos);
  return (
    <section className="resumen-pagos">
      <h3>Resumen de pagos</h3>
      <p>{identidad}</p>
      <div className="indicadores-pago">
        {[
          [
            reserva
              ? "Total de la reserva"
              : cantidad > 1
                ? "Total de la venta"
                : "Precio del boleto",
            total,
          ],
          ["Total abonado", cobrado],
          ["Saldo pendiente", cancelada ? 0 : total - cobrado],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong
              className={
                k === "Saldo pendiente" && Number(v) > 0
                  ? "saldo-abierto"
                  : undefined
              }
            >
              {soles(Number(v))}
            </strong>
          </div>
        ))}
      </div>
      <span
        className={
          "financiero " +
          (cancelada
            ? ""
            : cobrado === total
              ? "pagado"
              : cobrado
                ? "parcial"
                : "")
        }
      >
        {cobrado === total && !cancelada ? (
          <CheckCircle2 size={15} />
        ) : cobrado ? (
          <CircleDollarSign size={15} />
        ) : (
          <Clock size={15} />
        )}{" "}
        {cancelada
          ? anulada
            ? "Venta anulada"
            : reserva
              ? "Reserva cancelada"
              : "Venta cancelada"
          : cobrado === total
            ? "Pagado completamente"
            : cobrado
              ? "Abonado parcialmente"
              : "Pendiente de pago"}
      </span>
      {mostrarProgreso && !cancelada && total > 0 && (
        <div className="progreso-abonos">
          <progress
            aria-label="Progreso de pago"
            max={100}
            value={porcentaje}
          />
          <strong>
            {new Intl.NumberFormat("es-PE", {
              maximumFractionDigits: 2,
            }).format(porcentaje)}{" "}
            % pagado
          </strong>
          {cobrado < total && (
            <small>Pendiente de cobrar {soles(total - cobrado)}.</small>
          )}
        </div>
      )}
      <h4>Historial de pagos</h4>
      {historial.map(({ p, abonado }) => {
        const totalHistorico = Number(p.total_historico ?? total);
        const metodo = medios[String(p.medio_pago)] ?? "Otro";
        return (
          <article className="movimiento" key={String(p.id_pago)}>
            <span className={"medio " + p.medio_pago}>
              {metodo === "Efectivo" ? "S/" : metodo}
            </span>
            <div>
              <strong>
                {abonado < totalHistorico
                  ? "Abono parcial"
                  : Number(p.importe) === totalHistorico
                    ? "Pago completo"
                    : "Pago de saldo pendiente"}
              </strong>
              <small>{fecha(String(p.fecha_pago))}</small>
              <small>Método de pago · {metodo}</small>
              {p.referencia && <small>{p.referencia}</small>}
            </div>
            <div className="importes">
              <strong>+ {soles(Number(p.importe))}</strong>
              <small>Acumulado {soles(abonado)}</small>
              <small>
                Saldo {soles(Math.max(0, totalHistorico - abonado))}
              </small>
            </div>
          </article>
        );
      })}
      <small>
        {historial.length}{" "}
        {historial.length === 1
          ? "movimiento registrado"
          : "movimientos registrados"}
      </small>
    </section>
  );
}
type CamposAbono = { valor: string; medio: string; referencia: string };
export type BorradorAbono = CamposAbono & {
  solicitud?: { datos: string; id: string };
};
const abonoInicial: CamposAbono = {
  valor: "0.00",
  medio: "yape",
  referencia: "",
};

export function FormularioAbono({
  saldo,
  clave,
  borradores,
  guardar,
  cerrar,
  alGuardar,
}: {
  saldo: number;
  clave: string;
  borradores: Map<string, BorradorAbono>;
  guardar: (
    importe: number,
    medio: string,
    referencia: string,
    solicitud: string,
  ) => Promise<void>;
  cerrar: () => void;
  alGuardar: () => void;
}) {
  const [campos, poner] = useState(() => borradores.get(clave) ?? abonoInicial);
  const [tocado, tocar] = useState(false);
  const { valor, medio, referencia } = campos;
  const importe = Number(valor);
  const valido =
    /^[0-9]+(?:[.][0-9]{1,2})?$/.test(valor) && importe > 0 && importe <= saldo;
  const restante = valido
    ? (Math.round(saldo * 100) - Math.round(importe * 100)) / 100
    : saldo;
  function actualizar(cambio: Partial<CamposAbono>) {
    const borrador = {
      ...borradores.get(clave),
      valor,
      medio,
      referencia,
      ...cambio,
    };
    poner(borrador);
    borradores.set(clave, borrador);
  }
  return (
    <Formulario
      clase="form-abono-compacto"
      accion="Registrar abono"
      deshabilitado={!valido}
      cancelar={cerrar}
      textoCancelar="Cerrar formulario"
      alCompletar={() => {
        cerrar();
        alGuardar();
      }}
      guardar={async () => {
        if (!valido) throw Error("Revisa el importe.");
        const ref = referencia.trim();
        const datos = JSON.stringify([importe, medio, ref]);
        const anterior = borradores.get(clave)?.solicitud;
        const solicitud =
          anterior?.datos === datos
            ? anterior
            : { datos, id: crypto.randomUUID() };
        borradores.set(clave, { ...campos, solicitud });
        await guardar(importe, medio, ref, solicitud.id);
        borradores.delete(clave);
        poner(abonoInicial);
        tocar(false);
      }}
    >
      <div className="campos-abono-operacion">
        <Campo titulo="Importe del abono" ayuda="Abonar">
          <input
            aria-invalid={tocado && !valido}
            type="number"
            inputMode="decimal"
            step=".01"
            min=".01"
            max={saldo}
            value={valor}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              actualizar({ valor: e.target.value });
              tocar(true);
            }}
            required
          />
        </Campo>
        <Campo titulo="Método de pago" ayuda="Método">
          <select
            value={medio}
            onChange={(e) => actualizar({ medio: e.target.value })}
          >
            {Object.entries(medios).map(([id, texto]) => (
              <option key={id} value={id}>
                {texto}
              </option>
            ))}
          </select>
        </Campo>
        <Campo titulo="Referencia (opcional)" ayuda="Referencia">
          <input
            value={referencia}
            onChange={(e) => actualizar({ referencia: e.target.value })}
            placeholder="Ej. Operación 00123456"
          />
        </Campo>
      </div>
      <button
        type="button"
        className="abonar-saldo"
        onClick={() => {
          actualizar({ valor: saldo.toFixed(2) });
          tocar(true);
        }}
      >
        Pagar saldo completo
      </button>
      {tocado && !valido && (
        <small role="alert">
          Ingresa un importe mayor que cero, con hasta dos decimales y dentro
          del saldo disponible.
        </small>
      )}
      <dl className="previa-pago" aria-live="polite">
        <div>
          <dt>Saldo actual</dt>
          <dd>{soles(saldo)}</dd>
        </div>
        <div>
          <dt>Nuevo abono</dt>
          <dd>{valido ? soles(importe) : "—"}</dd>
        </div>
        <div>
          <dt>Saldo final</dt>
          <dd data-liquida={valido && restante === 0}>
            {valido ? soles(restante) : "—"}
          </dd>
        </div>
      </dl>
    </Formulario>
  );
}
