import { useState } from "react";
import { Campo, Formulario } from "./controles";
import { campo, filas, nombre, rpc, type Persona } from "./datos";
import { coincidenciasPersona } from "./datos-participantes";

export function FormularioPersona({
  actual,
  nombreInicial,
  ventas,
  alGuardar,
  cancelar,
  consultar,
  participaciones,
}: {
  actual?: Persona;
  nombreInicial?: string;
  ventas?: boolean;
  alGuardar: (p: Persona) => void;
  cancelar: () => void;
  consultar: (p: Persona) => void;
  participaciones?: Map<string, number>;
}) {
  const [confirmado, confirmar] = useState("");
  const [coincidencias, mostrar] = useState<
    ReturnType<typeof coincidenciasPersona>
  >([]);
  function cambia() {
    confirmar("");
    mostrar([]);
  }
  return (
    <>
      <Formulario
        accion={
          ventas
            ? "Guardar y seleccionar"
            : actual
              ? "Guardar cambios"
              : "Guardar participante"
        }
        cancelar={cancelar}
        guardar={async (f) => {
          const nombres = campo(f, "nombres"),
            apellidos = campo(f, "apellidos"),
            telefono = campo(f, "telefono");
          if (
            !nombres ||
            (ventas &&
              (!/^\+?[\d\s()-]+$/.test(telefono) ||
                telefono.replace(/\D/g, "").length < 6))
          )
            throw Error("Revisa el nombre y el teléfono.");
          let personas: Persona[];
          try {
            personas = await filas<Persona>(
              "persona",
              undefined,
              "id_persona",
              "id_persona,nombres,apellidos,telefono",
            );
          } catch {
            throw Error(
              "No se pudieron comprobar los posibles duplicados. Vuelve a intentar.",
            );
          }
          const posibles = coincidenciasPersona(
            personas,
            [nombres, apellidos].filter(Boolean).join(" "),
            telefono,
            actual?.id_persona,
          );
          const firma = posibles
            .map(({ persona, motivo }) => persona.id_persona + ":" + motivo)
            .join("|");
          if (firma && firma !== confirmado) {
            mostrar(posibles);
            throw Error("Revisa las coincidencias antes de guardar.");
          }
          const id = await rpc<string>("guardar_persona", {
            ...(actual ? { p_persona: actual.id_persona } : {}),
            p_nombres: nombres,
            p_apellidos: apellidos || null,
            p_telefono: telefono || null,
          });
          alGuardar({
            ...actual,
            id_persona: actual?.id_persona ?? id,
            nombres,
            apellidos: apellidos || null,
            telefono: telefono || null,
          });
        }}
      >
        <Campo titulo={ventas ? "Nombre completo" : "Nombres"}>
          <input
            name="nombres"
            required
            defaultValue={actual?.nombres ?? nombreInicial}
            onChange={cambia}
          />
        </Campo>
        {!ventas && (
          <Campo titulo="Apellidos">
            <input
              name="apellidos"
              defaultValue={actual?.apellidos ?? ""}
              onChange={cambia}
            />
          </Campo>
        )}
        <Campo titulo={ventas ? "Número de teléfono" : "Teléfono"}>
          <input
            name="telefono"
            type="tel"
            required={ventas}
            defaultValue={actual?.telefono ?? ""}
            onChange={cambia}
          />
        </Campo>
        {confirmado && (
          <p role="status">
            Confirmaste que es otra persona. Guarda para continuar.
          </p>
        )}
      </Formulario>
      {!!coincidencias.length && (
        <div
          className="aviso-operaciones participante-duplicados"
          role="region"
          aria-label="Posible participante duplicado"
        >
          <strong>Posible participante duplicado.</strong>
          <p>
            Encontramos personas registradas con información similar. Verifica
            si se trata de la misma persona.
          </p>
          <ul>
            {coincidencias.map(({ persona, motivo }) => (
              <li key={persona.id_persona}>
                <strong>{nombre(persona)}</strong> ·{" "}
                {persona.telefono || "Sin teléfono"} · {motivo}
                {participaciones?.has(persona.id_persona) && (
                  <small>
                    {participaciones.get(persona.id_persona)} rifas participadas
                  </small>
                )}
                <div className="acciones">
                  <button type="button" onClick={() => alGuardar(persona)}>
                    Utilizar participante existente
                  </button>
                  <button type="button" onClick={() => consultar(persona)}>
                    Consultar perfil existente
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="acciones">
            <button
              type="button"
              onClick={() => {
                confirmar(
                  coincidencias
                    .map(
                      ({ persona, motivo }) =>
                        persona.id_persona + ":" + motivo,
                    )
                    .join("|"),
                );
                mostrar([]);
              }}
            >
              Confirmar que se trata de otra persona
            </button>
            <button type="button" onClick={() => mostrar([])}>
              Cancelar revisión
            </button>
          </div>
        </div>
      )}
    </>
  );
}
