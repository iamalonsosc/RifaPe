import { Ayuda, type TemaAyuda } from "./ayuda";
import {
  useState,
  useRef,
  useId,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type FormEvent,
} from "react";
export function Formulario({
  children,
  guardar,
  accion = "Guardar",
  limpiar = false,
  deshabilitado = false,
  peligro = false,
  secundario = false,
  ayuda,
  clase,
  alCompletar,
  cancelar,
  textoCancelar = "Cancelar",
  alProcesar,
}: {
  children: ReactNode;
  guardar: (f: FormData) => Promise<unknown>;
  accion?: string;
  clase?: string;
  limpiar?: boolean;
  deshabilitado?: boolean;
  peligro?: boolean;
  secundario?: boolean;
  ayuda?: TemaAyuda;
  alCompletar?: () => void;
  cancelar?: () => void;
  textoCancelar?: string;
  alProcesar?: (ocupado: boolean) => void;
}) {
  const [ocupado, set] = useState(false),
    [aviso, msg] = useState("");
  const bloqueo = useRef(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (bloqueo.current) return;
    bloqueo.current = true;
    const form = e.currentTarget;
    set(true);
    alProcesar?.(true);
    msg("");
    try {
      await guardar(new FormData(form));
      if (limpiar) form.reset();
      if (alCompletar) alCompletar();
      else msg("Guardado.");
    } catch (err) {
      msg(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      set(false);
      bloqueo.current = false;
      alProcesar?.(false);
    }
  }
  return (
    <form className={clase} onSubmit={enviar}>
      <fieldset disabled={ocupado}>
        {children}
        <span className="accion-form">
          {cancelar && (
            <button type="button" onClick={cancelar}>
              {textoCancelar}
            </button>
          )}
          <button
            disabled={deshabilitado}
            className={
              peligro
                ? "principal peligro"
                : secundario
                  ? undefined
                  : "principal"
            }
            type="submit"
          >
            {ocupado ? "Procesando…" : accion}
          </button>
          {ayuda && <Ayuda tema={ayuda} />}
        </span>
      </fieldset>
      <span role="status">{aviso}</span>
    </form>
  );
}
export function Campo({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda?: TemaAyuda;
  children: ReactNode;
}) {
  const id = useId();
  if (ayuda && isValidElement(children))
    return (
      <div className="campo-ayuda">
        <span className="etiqueta">
          <label htmlFor={id}>{titulo}</label>
          <Ayuda tema={ayuda} />
        </span>
        {cloneElement(children as ReactElement<{ id: string }>, { id })}
      </div>
    );
  return (
    <label>
      <span className="etiqueta">{titulo}</span>
      {children}
    </label>
  );
}
export function Accion({
  texto,
  deshabilitado,
  peligro,
  ayuda,
  ejecutar,
}: {
  texto: string;
  deshabilitado?: boolean;
  peligro?: boolean;
  ayuda?: TemaAyuda;
  ejecutar: () => Promise<unknown>;
}) {
  return (
    <Formulario
      deshabilitado={deshabilitado}
      peligro={peligro}
      ayuda={ayuda}
      accion={texto}
      guardar={ejecutar}
    >
      {null}
    </Formulario>
  );
}
