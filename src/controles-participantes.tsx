import { useEffect, useState, type ReactNode } from "react";
import { Campo } from "./controles";
import { numero, type Rifa } from "./datos";
import { Paginacion } from "./paginacion";
import { Inbox, type LucideIcon } from "lucide-react";

export function VacioCentro({
  titulo,
  descripcion,
}: {
  titulo: string;
  descripcion: string;
}) {
  return (
    <div className="centro-vacio">
      <Inbox size={20} aria-hidden />
      <div>
        <strong>{titulo}</strong>
        <p>{descripcion}</p>
      </div>
    </div>
  );
}

export function useConsulta<T>(
  consultar: () => Promise<T>,
  clave: string | number,
  conservar = false,
): { datos?: T; error?: string; cargando: boolean } | undefined {
  const [estado, guardar] = useState<{
    clave: string | number;
    datos?: T;
    error?: string;
  }>();
  useEffect(() => {
    let vigente = true;
    consultar()
      .then((datos) => {
        if (vigente) guardar({ clave, datos });
      })
      .catch((error: unknown) => {
        if (vigente)
          guardar((anterior) => ({
            clave,
            datos: conservar ? anterior?.datos : undefined,
            error: error instanceof Error ? error.message : String(error),
          }));
      });
    return () => {
      vigente = false;
    };
    // La clave identifica todos los parámetros de la consulta.
  }, [clave]);
  if (estado?.clave === clave) return { ...estado, cargando: false };
  return conservar && estado?.datos
    ? { datos: estado.datos, cargando: true }
    : undefined;
}

export function EstadoConsulta({
  estado,
  reintentar,
}: {
  estado?: { error?: string; cargando?: boolean };
  reintentar: () => void;
}) {
  return estado?.error ? (
    <div className="aviso-operaciones">
      <p role="alert">No se pudo consultar la información. {estado.error}</p>
      <button onClick={reintentar}>Reintentar consulta</button>
    </div>
  ) : (
    <p role="status">Cargando información…</p>
  );
}

export function Indicadores({
  items,
}: {
  items: {
    titulo: string;
    valor: ReactNode;
    activar?: () => void;
    activo?: boolean;
    icono?: LucideIcon;
    tono?: string;
  }[];
}) {
  return (
    <div className="centro-indicadores">
      {items.map(({ titulo, valor, activar, activo, icono: Icono, tono }) => {
        const contenido = (
          <>
            {Icono && (
              <Icono size={17} aria-hidden className="centro-icono-indicador" />
            )}
            <strong>{valor}</strong>
            <small>{titulo}</small>
          </>
        );
        return activar ? (
          <button
            key={titulo}
            type="button"
            onClick={activar}
            aria-pressed={activo}
            data-tono={tono}
          >
            {contenido}
          </button>
        ) : (
          <div key={titulo} data-tono={tono}>
            {contenido}
          </div>
        );
      })}
    </div>
  );
}

export function PestanasCentro<T extends string>({
  opciones,
  activa,
  cambiar,
  etiqueta,
}: {
  opciones: readonly T[];
  activa: T;
  cambiar: (t: T) => void;
  etiqueta: string;
}) {
  return (
    <nav className="rifa-pestanas centro-pestanas" aria-label={etiqueta}>
      <div>
        {opciones.map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={t === activa}
            onClick={() => cambiar(t)}
          >
            {t}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function OpcionesRifa({ rifas }: { rifas: Map<string, Rifa> }) {
  return (
    <>
      <option value="">Todas las rifas</option>
      {[...rifas.values()]
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
        .map((r) => (
          <option key={r.id_rifa} value={r.id_rifa}>
            {r.nombre}
          </option>
        ))}
    </>
  );
}

export function usePagina(clave: string) {
  const [pagina, cambiar] = useState(1);
  const [tamano, guardar] = useState(() => {
    const n = Number(localStorage.getItem("participantes:" + clave));
    return [10, 20, 50].includes(n) ? n : 10;
  });
  return {
    pagina,
    tamano,
    cambiar,
    guardar: (n: number) => {
      guardar(n);
      cambiar(1);
      localStorage.setItem("participantes:" + clave, String(n));
    },
    visibles: <T,>(lista: T[]) => {
      const actual = Math.min(
        pagina,
        Math.max(1, Math.ceil(lista.length / tamano)),
      );
      return lista.slice((actual - 1) * tamano, actual * tamano);
    },
  };
}
export type DatosPagina = ReturnType<typeof usePagina>;

export function TamanoPagina({ pag }: { pag: DatosPagina }) {
  return (
    <Campo titulo="Registros por página">
      <select
        value={pag.tamano}
        onChange={(e) => pag.guardar(Number(e.target.value))}
      >
        <option>10</option>
        <option>20</option>
        <option>50</option>
      </select>
    </Campo>
  );
}
export function PieCentro({
  pag,
  cantidad,
  singular,
  plural,
}: {
  pag: DatosPagina;
  cantidad: number;
  singular: string;
  plural: string;
}) {
  return (
    <Paginacion
      cantidad={cantidad}
      pagina={pag.pagina}
      tamano={pag.tamano}
      cambiar={pag.cambiar}
      singular={singular}
      plural={plural}
      etiqueta={`Páginas de ${plural}`}
    />
  );
}

export function NumerosOperacion({ numeros }: { numeros: number[] }) {
  if (!numeros.length) return <span>Sin números registrados</span>;
  const fichas = (lista: number[]) =>
    lista.map((n) => <span key={n}>{numero(n)}</span>);
  if (numeros.length <= 8)
    return <div className="centro-fichas">{fichas(numeros)}</div>;
  return (
    <div className="centro-fichas-con-detalle">
      <div className="centro-fichas centro-fichas-previas">
        {fichas(numeros.slice(0, 8))}
      </div>
      <details className="centro-numeros">
        <summary>Ver los {numeros.length} números</summary>
        <div className="centro-fichas">{fichas(numeros)}</div>
      </details>
    </div>
  );
}
