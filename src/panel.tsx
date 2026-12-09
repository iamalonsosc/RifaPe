import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChartColumn,
  FlaskConical,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Ticket,
  UserRound,
  Users,
  X,
} from "lucide-react";

const modulos = [
  { nombre: "Resumen", Icono: LayoutDashboard },
  { nombre: "Rifas", Icono: Layers },
  { nombre: "Participantes", Icono: Users },
  { nombre: "Reportes", Icono: ChartColumn },
  { nombre: "Laboratorio de sorteos", Icono: FlaskConical },
] as const;

export type Modulo = (typeof modulos)[number]["nombre"];

function MarcaPanel() {
  return (
    <div className="panel-marca">
      <span className="panel-sello">
        <Ticket size={22} aria-hidden="true" />
      </span>
      <span className="panel-nombre">
        <strong>RifaPes</strong>
        <small>Industrias Sanchez</small>
      </span>
    </div>
  );
}

function Modulos({
  seccion,
  navegar,
}: {
  seccion: Modulo;
  navegar: (s: Modulo) => void;
}) {
  return (
    <nav className="panel-modulos" aria-label="Módulos">
      {modulos.map(({ nombre, Icono }) => (
        <button
          key={nombre}
          type="button"
          aria-label={nombre}
          aria-current={seccion === nombre ? "page" : undefined}
          onClick={() => navegar(nombre)}
        >
          <Icono size={21} aria-hidden="true" />
          <span className="panel-modulo-nombre" aria-hidden="true">
            {nombre}
          </span>
        </button>
      ))}
    </nav>
  );
}

function Cuenta({ cerrarSesion }: { cerrarSesion: () => void }) {
  const [abierta, mostrar] = useState(false);
  const cuenta = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierta) return;
    function cerrarFuera(evento: PointerEvent) {
      if (!cuenta.current?.contains(evento.target as Node)) mostrar(false);
    }
    document.addEventListener("pointerdown", cerrarFuera);
    return () => document.removeEventListener("pointerdown", cerrarFuera);
  }, [abierta]);

  return (
    <div
      ref={cuenta}
      className="panel-cuenta"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          mostrar(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && abierta) {
          mostrar(false);
          boton.current?.focus();
        }
      }}
    >
      <button
        ref={boton}
        className="panel-boton panel-avatar"
        type="button"
        aria-label="Menú de usuario"
        aria-expanded={abierta}
        aria-controls="panel-cuenta-opciones"
        onClick={() => mostrar(!abierta)}
      >
        <span>
          <UserRound size={18} aria-hidden="true" />
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <div
        className="panel-cuenta-opciones"
        id="panel-cuenta-opciones"
        hidden={!abierta}
      >
        <strong>Administración</strong>
        <small>Industrias Sanchez</small>
        <button
          className="peligro"
          type="button"
          onClick={() => {
            mostrar(false);
            boton.current?.focus();
            cerrarSesion();
          }}
        >
          <LogOut size={17} aria-hidden="true" /> Cerrar sesión
        </button>
      </div>
    </div>
  );
}

export function Panel({
  seccion,
  detalle,
  oscuro,
  cambiarTema,
  navegar,
  cerrarSesion,
  children,
}: {
  seccion: Modulo;
  detalle?: string;
  oscuro: boolean;
  cambiarTema: () => void;
  navegar: (s: Modulo) => void;
  cerrarSesion: () => void;
  children: ReactNode;
}) {
  const [expandido, expandir] = useState(true);
  const [movilAbierto, indicarMovil] = useState(false);
  const cajon = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const escritorio = matchMedia("(width > 960px) and (height > 330px)");
    function cerrarAlAmpliar() {
      if (escritorio.matches) cajon.current?.close();
    }
    escritorio.addEventListener("change", cerrarAlAmpliar);
    return () => escritorio.removeEventListener("change", cerrarAlAmpliar);
  }, []);

  return (
    <div className="app" data-contraido={!expandido}>
      <aside
        className="panel-lateral"
        id="panel-lateral"
        aria-label="RifaPes · Industrias Sanchez"
      >
        <MarcaPanel />
        <Modulos seccion={seccion} navegar={navegar} />
      </aside>
      <div className="panel-principal">
        <header className="panel-encabezado">
          <div className="panel-ubicacion">
            <button
              className="panel-boton panel-control-escritorio"
              type="button"
              aria-label={expandido ? "Contraer menú" : "Expandir menú"}
              aria-expanded={expandido}
              aria-controls="panel-lateral"
              onClick={() => expandir(!expandido)}
            >
              {expandido ? (
                <PanelLeftClose size={21} aria-hidden="true" />
              ) : (
                <PanelLeftOpen size={21} aria-hidden="true" />
              )}
            </button>
            <button
              className="panel-boton panel-control-movil"
              type="button"
              aria-label="Abrir menú"
              aria-haspopup="dialog"
              aria-expanded={movilAbierto}
              aria-controls="panel-cajon"
              onClick={() => {
                cajon.current?.showModal();
                indicarMovil(true);
              }}
            >
              <Menu size={22} aria-hidden="true" />
            </button>
            <nav className="panel-ruta" aria-label="Ruta de navegación">
              <span className="panel-ruta-raiz">Administración</span>
              <ChevronRight
                className="panel-ruta-raiz"
                size={14}
                aria-hidden="true"
              />
              <span aria-current={detalle ? undefined : "page"}>{seccion}</span>
              {detalle && (
                <>
                  <ChevronRight size={14} aria-hidden="true" />
                  <span aria-current="page" title={detalle}>
                    {detalle}
                  </span>
                </>
              )}
            </nav>
          </div>
          <div className="panel-herramientas">
            <button
              className="panel-boton"
              type="button"
              aria-label="Cambiar tema"
              aria-pressed={oscuro}
              title={oscuro ? "Activar tema claro" : "Activar tema oscuro"}
              onClick={cambiarTema}
            >
              {oscuro ? (
                <Sun size={20} aria-hidden="true" />
              ) : (
                <Moon size={20} aria-hidden="true" />
              )}
            </button>
            <Cuenta cerrarSesion={cerrarSesion} />
          </div>
        </header>
        <main className="panel-contenido">{children}</main>
      </div>
      <dialog
        ref={cajon}
        className="panel-cajon"
        id="panel-cajon"
        aria-label="Menú de navegación"
        onClose={() => indicarMovil(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="panel-cajon-interior">
          <div className="panel-cajon-cabecera">
            <MarcaPanel />
            <button
              className="panel-boton"
              type="button"
              aria-label="Cerrar menú"
              onClick={() => cajon.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <Modulos
            seccion={seccion}
            navegar={(s) => {
              cajon.current?.close();
              navegar(s);
            }}
          />
        </div>
      </dialog>
    </div>
  );
}
