import { useEffect, useMemo, useState } from "react";
import { Campo } from "./controles";
import { nombre, type Persona } from "./datos";
import { coincidePersona, normalizar } from "./datos-participantes";
import { FormularioPersona } from "./formulario-persona";
import { VistaPreviaParticipante } from "./participantes";
export { normalizar } from "./datos-participantes";

export function SeleccionPersona({
  personas,
  seleccion,
  elegir,
}: {
  personas: Persona[];
  seleccion: Persona | null;
  elegir: (p: Persona | null) => void;
}) {
  const [texto, buscar] = useState(""),
    [termino, filtrar] = useState(""),
    [alta, registrar] = useState(false),
    [perfil, abrirPerfil] = useState<Persona>();
  useEffect(() => {
    const timer = setTimeout(() => filtrar(normalizar(texto)), 250);
    return () => clearTimeout(timer);
  }, [texto]);
  const resultados = useMemo(
    () =>
      termino.length >= 3
        ? personas
            .filter((p) => coincidePersona(p, termino))
            .slice(0, 12)
        : [],
    [termino, personas],
  );
  function seleccionar(p: Persona) {
    elegir(p);
    registrar(false);
    buscar("");
  }
  if (seleccion)
    return (
      <div className="persona-fila">
        <div>
          <strong>{nombre(seleccion)}</strong>
          <small>{seleccion.telefono}</small>
        </div>
        <button onClick={() => elegir(null)}>Cambiar participante</button>
      </div>
    );
  return (
    <div className="selector-persona">
      <Campo titulo="Buscar participante">
        <input
          type="search"
          placeholder="Escribe al menos 3 letras"
          value={texto}
          onChange={(e) => buscar(e.target.value)}
        />
      </Campo>
      {termino === normalizar(texto) && termino.length >= 3 && (
        <div>
          {resultados.length ? (
            resultados.map((p) => (
              <button
                className="persona-fila"
                key={p.id_persona}
                onClick={() => seleccionar(p)}
              >
                <strong>{nombre(p)}</strong>
                <small>{p.telefono}</small>
              </button>
            ))
          ) : (
            <p>Sin coincidencias.</p>
          )}
        </div>
      )}
      <button onClick={() => registrar(!alta)}>
        {alta ? "Cerrar registro" : "+ Registrar nuevo participante"}
      </button>
      {alta && <FormularioPersona ventas nombreInicial={texto.trim()}
        alGuardar={seleccionar} cancelar={() => registrar(false)} consultar={abrirPerfil} />}
      {perfil && <VistaPreviaParticipante persona={perfil} cerrar={() => abrirPerfil(undefined)} />}
    </div>
  );
}
