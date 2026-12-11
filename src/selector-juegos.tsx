import { useLayoutEffect, useRef, useState } from "react";
import type { Juego } from "./juegos-sorteo";

export function SelectorJuegos({
  catalogo,
  activo,
  alCerrar,
  alConfirmar,
}: {
  catalogo: readonly Juego[];
  activo: string;
  alCerrar: () => void;
  alConfirmar: (juego: Juego) => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const radioActivo = useRef<HTMLInputElement>(null);
  const [seleccion, seleccionar] = useState(activo);

  useLayoutEffect(() => {
    const elemento = dialogo.current!;
    elemento.showModal();
    radioActivo.current?.focus();
    return () => elemento.close();
  }, []);

  function cerrar() {
    dialogo.current?.close();
    alCerrar();
  }

  return (
    <dialog
      ref={dialogo}
      className="selector-juegos"
      aria-labelledby="titulo-selector-juego"
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <h2 id="titulo-selector-juego">Cambiar juego</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const juego = catalogo.find((ficha) => ficha.id === seleccion);
          if (!juego?.disponible) return;
          cerrar();
          alConfirmar(juego);
        }}
      >
        <fieldset className="tarjetas-juegos">
          <legend className="sr-only">Juegos del sorteo</legend>
          {catalogo.map((juego) => (
            <label key={juego.id} className="tarjeta-juego">
              <img src={juego.imagen} alt="" width="240" height="144" />
              <span className="ficha-juego">
                <input
                  ref={activo === juego.id ? radioActivo : undefined}
                  type="radio"
                  name="juego"
                  value={juego.id}
                  disabled={!juego.disponible}
                  checked={seleccion === juego.id}
                  onChange={() => seleccionar(juego.id)}
                  aria-label={juego.nombre}
                />
                <strong>{juego.nombre}</strong>
                <small>{juego.descripcion}</small>
                <small>
                  {juego.disponible ? "Disponible" : "Próximamente"}
                </small>
                {activo === juego.id && (
                  <small aria-current="true">Juego actual</small>
                )}
              </span>
            </label>
          ))}
        </fieldset>
        <footer className="acciones-selector-juegos">
          <button type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button className="principal" type="submit">
            Confirmar juego
          </button>
        </footer>
      </form>
    </dialog>
  );
}
