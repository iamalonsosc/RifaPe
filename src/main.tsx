import { Disponibilidad } from "./disponibilidad";
import { createRoot } from "react-dom/client";
import { Activity, lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Ticket as Icono } from "lucide-react";
import { db, filas, type Rifa, type Fila } from "./datos";
import { Formulario, Campo } from "./controles";
import { EditarRifa, PanelRifa } from "./gestion";
import { Participantes } from "./participantes";
import type { DestinoRifa } from "./datos-participantes";
import { Publico } from "./boletos";
import { Panel, type Modulo } from "./panel";
import { ResumenGeneral } from "./resumen";
import { BibliotecaRifas } from "./biblioteca-rifas";
import "./estilo.css";
import "./panel.css";
import "./resumen.css";
import "./biblioteca-rifas.css";
import "./administracion-rifa.css";

const Reportes = lazy(() => import("./reportes"));
const Laboratorio = lazy(() => import("./laboratorio-oficial"));
const rutaLaboratorio = "/admin/simulador-sorteo";
const esRutaLaboratorio = () => location.pathname.replace(/\/$/, "") === rutaLaboratorio;

function Inicio() {
  const [sesion, setSesion] = useState<string | null | undefined>(undefined),
    [perfilCargado, setPerfilCargado] = useState<string | null>(null),
    [error, setError] = useState("");
  const [tema, setTema] = useState(localStorage.getItem("tema") || "claro"),
    [seccion, ir] = useState<Modulo>(() => esRutaLaboratorio() ? "Laboratorio de sorteos" : "Resumen"),
    [activa, abrir] = useState<DestinoRifa & { origen?: "Resumen" | "Participantes" | "Reportes"; desplazamiento?: number }>(),
    [nuevo, crear] = useState(false);
  const [datos, guardarDatos] = useState<{
    cuenta: string;
    version: number;
    rifas: Rifa[];
    resumen: Fila[];
    estados: Fila[];
  }>();
  const [fallo, guardarFallo] = useState<{
    cuenta: string;
    version: number;
    mensaje: string;
  }>();
  const [idEstadisticas, filtrarResumen] = useState(""),
    [version, actualizar] = useState(0);
  const [cuentaReportes, abrirReportes] = useState<string>();
  const enLaboratorio = seccion === "Laboratorio de sorteos";
  useEffect(() => {
    function volver(evento: PopStateEvent) {
      if (esRutaLaboratorio() === enLaboratorio) return;
      ir(esRutaLaboratorio() ? "Laboratorio de sorteos" : evento.state?.modulo ?? "Resumen");
      abrir(undefined);
      crear(false);
    }
    window.addEventListener("popstate", volver);
    return () => window.removeEventListener("popstate", volver);
  }, [enLaboratorio]);
  const [saltoDesdeReportes, abrirPerfilDesdeReportes] = useState<{ cuenta: string; id: string; desplazamiento: number }>();
  const perfilDesdeReportes = saltoDesdeReportes?.cuenta === sesion ? saltoDesdeReportes : undefined;
  const datosCuenta = datos?.cuenta === sesion ? datos : undefined;
  const { rifas = [], resumen = [], estados = [] } = datosCuenta ?? {};
  const rifasPorId = useMemo(() => new Map(datosCuenta?.rifas.map((r) => [r.id_rifa, r])), [datosCuenta]);
  const errorConsulta =
    fallo?.cuenta === sesion && fallo?.version === version ? fallo.mensaje : "";
  const cargandoRifas = !errorConsulta && datosCuenta?.version !== version;
  const rifaEstadisticas = rifas.find((r) => r.id_rifa === idEstadisticas);
  const [ahora, reloj] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => reloj(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const grupo = (r: Rifa) =>
    r.estado !== "activa" ? 2 : Date.parse(r.fecha_sorteo) < ahora ? 1 : 0;
  const fechasEstado = new Map(estados.map((e) => [e.id_rifa, e]));
  const tiempo = (r: Rifa) =>
    Date.parse(
      String(
        fechasEstado.get(r.id_rifa)?.[
          {
            en_sorteo: "fecha_inicio",
            terminada: "fecha_fin",
            anulada: "fecha_anulacion",
          }[r.estado] ?? ""
        ] ?? r.fecha_sorteo,
      ),
    );
  const ordenadas = [...rifas].sort(
    (a, b) =>
      grupo(a) - grupo(b) ||
      (grupo(a) === 0 ? 1 : -1) * (tiempo(a) - tiempo(b)) ||
      a.nombre.localeCompare(b.nombre),
  );
  const recargar = () => actualizar((v) => v + 1);
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    localStorage.setItem("tema", tema);
  }, [tema]);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_evento, s) => {
      setSesion(s?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let vigente = true;
    if (!sesion) {
      setPerfilCargado(null);
      guardarDatos(undefined);
      guardarFallo(undefined);
      return;
    }
    async function cargar() {
      try {
        const p = await filas("perfil", ["id_perfil", sesion!]);
        if (!p.length)
          throw Error("Esta cuenta no tiene el perfil de administradora.");
        if (vigente) {
          setPerfilCargado(sesion!);
          setError("");
        }
      } catch (e) {
        if (vigente) setError((e as Error).message);
      }
    }
    void cargar();
    return () => {
      vigente = false;
    };
  }, [sesion]);
  useEffect(() => {
    if (!sesion || perfilCargado !== sesion || enLaboratorio) return;
    const cuenta = sesion;
    let vigente = true;
    async function cargar() {
      try {
        const [r, s, e] = await Promise.all([
          filas<Rifa>("rifa", undefined, "id_rifa"),
          filas<Fila>("vw_resumen_rifa", undefined, "id_rifa"),
          filas<Fila>("vw_estados_rifa", undefined, "id_rifa"),
        ]);
        if (vigente) {
          guardarDatos({ cuenta, version, rifas: r, resumen: s, estados: e });
          guardarFallo(undefined);
        }
      } catch (e) {
        if (vigente)
          guardarFallo({ cuenta, version, mensaje: (e as Error).message });
      }
    }
    void cargar();
    return () => {
      vigente = false;
    };
  }, [sesion, perfilCargado, version, enLaboratorio]);
  if (!db || !sesion || perfilCargado !== sesion)
    return (
      <main className="acceso">
        <div className="marca">
          <Icono /> RifaPes
        </div>
        <section>
          <p className="ceja">ADMINISTRACIÓN DE RIFAS</p>
          <h1>Iniciar sesión</h1>
          {!db ? (
            <p>
              Configura VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY. En
              Netlify, guarda ambas variables en la configuración del proyecto y
              vuelve a desplegar. Para pruebas locales, guárdalas en .env.local
              y reinicia la aplicación.
            </p>
          ) : sesion === undefined ? (
            <p>Cargando sesión…</p>
          ) : sesion ? (
            <>
              <p>{error || "Comprobando acceso…"}</p>
              <button onClick={() => db!.auth.signOut()}>Cerrar sesión</button>
            </>
          ) : (
            <Formulario
              accion="Ingresar"
              guardar={async (f) => {
                const { error } = await db!.auth.signInWithPassword({
                  email: String(f.get("correo")),
                  password: String(f.get("clave")),
                });
                if (error) throw Error(error.message);
              }}
            >
              <Campo titulo="Correo electrónico">
                <input
                  name="correo"
                  type="email"
                  autoComplete="username"
                  required
                />
              </Campo>
              <Campo titulo="Contraseña">
                <input
                  name="clave"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Campo>
            </Formulario>
          )}
        </section>
      </main>
    );
  const elegida = rifas.find((r) => r.id_rifa === activa?.id);
  function navegar(s: Modulo) {
    if ((s === "Laboratorio de sorteos") !== enLaboratorio) {
      history.replaceState({ modulo: seccion }, "");
      history.pushState({ modulo: s }, "", enLaboratorio ? "/" : rutaLaboratorio);
    }
    if (s === "Reportes" && sesion) abrirReportes(sesion);
    abrirPerfilDesdeReportes(undefined);
    ir(s);
    abrir(undefined);
    crear(false);
    window.scrollTo(0, 0);
  }
  return (
    <Panel
      seccion={seccion}
      detalle={elegida?.nombre ?? (nuevo ? "Nueva rifa" : undefined)}
      oscuro={tema === "oscuro"}
      cambiarTema={() => setTema(tema === "claro" ? "oscuro" : "claro")}
      navegar={navegar}
      cerrarSesion={async () => {
        const { error } = await db!.auth.signOut();
        if (error) setError(error.message);
      }}
    >
      {error && <p role="alert">{error}</p>}
      {errorConsulta && !enLaboratorio && (seccion !== "Rifas" || elegida || nuevo) && (
        <p role="alert">{errorConsulta}</p>
      )}
      {cuentaReportes === sesion && !datosCuenta && cargandoRifas && seccion === "Reportes" && <p role="status">Consultando rifas…</p>}
      {cuentaReportes === sesion && datosCuenta && (
        <Activity mode={seccion === "Reportes" && !elegida ? "visible" : "hidden"}>
          <Suspense fallback={<p role="status">Abriendo Reportes…</p>}>
            <Reportes key={sesion} rifas={rifas} cuenta={sesion} version={version} recargar={recargar} abrirRifa={(destino) => {
              abrir({ ...destino, origen: "Reportes", desplazamiento: window.scrollY });
              window.scrollTo(0, 0);
            }} abrirPerfil={(id) => {
              abrirPerfilDesdeReportes({ cuenta: sesion, id, desplazamiento: window.scrollY });
              ir("Participantes");
              window.scrollTo(0, 0);
            }} />
          </Suspense>
        </Activity>
      )}
      {enLaboratorio ? (
        <Suspense fallback={<p role="status">Abriendo laboratorio…</p>}><Laboratorio key={sesion} cuenta={sesion!} /></Suspense>
      ) : elegida ? (
        <PanelRifa
          key={elegida.id_rifa}
          rifa={elegida}
          resumen={resumen.find((fila) => fila.id_rifa === elegida.id_rifa)}
          vencida={grupo(elegida) === 1}
          pestanaInicial={activa?.pestana}
          operacionInicial={activa?.operacion}
          compartirInicial={activa?.compartir}
          volverAParticipantes={activa?.origen === "Participantes" ? () => {
            abrir(undefined);
            recargar();
            requestAnimationFrame(() => window.scrollTo(0, activa?.desplazamiento ?? 0));
          } : undefined}
          volverARifas={() => navegar("Rifas")}
          volverAReportes={activa?.origen === "Reportes" ? () => {
            abrir(undefined);
            requestAnimationFrame(() => window.scrollTo(0, activa.desplazamiento ?? 0));
          } : undefined}
          volverAlResumen={
            activa?.origen === "Resumen" ? () => navegar("Resumen") : undefined
          }
          version={version}
          recargar={recargar}
        />
      ) : seccion === "Reportes" ? null : nuevo ? (
        <>
          <button onClick={() => crear(false)}>← Volver</button>
          <h1>Nueva rifa</h1>
          <EditarRifa
            alGuardar={(id) => {
              recargar();
              crear(false);
              ir("Rifas");
              abrir({ id });
            }}
          />
        </>
      ) : seccion === "Resumen" ? (
        !datosCuenta ? (
          errorConsulta ? (
            <button onClick={recargar}>Reintentar consulta</button>
          ) : (
            <p role="status">Cargando información…</p>
          )
        ) : (
          <ResumenGeneral
            rifas={ordenadas}
            resumen={resumen}
            fechasEstado={fechasEstado}
            seleccionada={rifaEstadisticas}
            filtrar={filtrarResumen}
            vencida={(r) => grupo(r) === 1}
            nuevaRifa={() => {
              crear(true);
              window.scrollTo(0, 0);
            }}
            abrirRifa={(id, vender) => {
              ir("Rifas");
              abrir({
                id,
                pestana: vender ? "Números y ventas" : undefined,
                origen: "Resumen",
              });
              window.scrollTo(0, 0);
            }}
            navegar={navegar}
          />
        )
      ) : null}
      {seccion === "Participantes" && (
        <div hidden={!!elegida}>
          <Participantes key={sesion + (perfilDesdeReportes?.id ?? "")} cuenta={sesion} version={version} ahora={ahora}
            rifas={rifasPorId} recargar={recargar}
            perfilInicial={perfilDesdeReportes?.id}
            volverAReportes={perfilDesdeReportes ? () => {
              navegar("Reportes");
              requestAnimationFrame(() => window.scrollTo(0, perfilDesdeReportes.desplazamiento));
            } : undefined}
            abrirRifa={(destino) => {
              abrir({ ...destino, origen: "Participantes", desplazamiento: window.scrollY });
              window.scrollTo(0, 0);
            }} />
        </div>
      )}
      {seccion === "Rifas" && (
        <div hidden={!!elegida || nuevo}>
          <BibliotecaRifas
            rifas={rifas}
            resumen={resumen}
            ahora={ahora}
            cargando={cargandoRifas}
            error={errorConsulta}
            recargar={recargar}
            nuevaRifa={() => {
              crear(true);
              window.scrollTo(0, 0);
            }}
            abrirRifa={(id, pestana) => {
              abrir({ id, pestana });
              window.scrollTo(0, 0);
            }}
          />
        </div>
      )}
    </Panel>
  );
}
const ruta = location.pathname.match(/^\/(boleto|rifa)\/([^/]+)\/?$/);
const disponibilidad = location.pathname.match(
  /^\/disponibilidad(?:\/(.*?))?\/?$/,
);
createRoot(document.getElementById("root")!).render(
  disponibilidad ? (
    <Disponibilidad token={disponibilidad[1] ?? ""} />
  ) : ruta ? (
    <Publico token={ruta[2]} esRifa={ruta[1] === "rifa"} />
  ) : (
    <Inicio />
  ),
);
