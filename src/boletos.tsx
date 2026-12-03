import { TarjetaPago, mensajeMetodo, metodoDe } from "./metodo-pago";
import { enlaceBoleto } from "./enlaces-publicos";
import { CatalogoPremios } from './catalogo-premios';
import { CircleCheck, Clock, Info, Search, Send } from "lucide-react";
import { copiarMensaje, enlaceWhatsApp } from "./whatsapp";
import {
  PlataformaBoleto,
  plataformaDe,
  nombresPlataforma,
} from "./plataformas";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import QRCode from "qrcode";
import { Campo, Formulario, Accion } from "./controles";
import { normalizar } from "./seleccion-persona";
import {
  db,
  campo,
  filas,
  rpc,
  type Persona,
  fecha as formatoFecha,
  soles,
  type Premio,
  numero,
  imagen,
  type Ticket,
  type Rifa,
  type Fila,
  type Visual,
} from "./datos";
function informacionRifa(r: Rifa, premios: Premio[]) {
  const lista = premios
    .filter((p) => p.prioridad != null)
    .sort((a, b) => a.prioridad! - b.prioridad!);
  return {
    metodo_pago: metodoDe(r),
    rifa: r.nombre,
    fecha: r.fecha_sorteo,
    imagen: r.imagen_premio_url,
    destacados: lista.map((p) =>
      p.es_sorpresa ? "Premio sorpresa" : p.nombre,
    ),
    fotos_destacadas: lista.map((p) =>
      p.es_sorpresa ? "/regalo-sorpresa.svg" : p.imagen_url,
    ),
    mas_premios: premios.length > lista.length,
  };
}
const fechaBoleto = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Lima",
});
function usuarioTikTok(valor: string) {
  const perfil = valor
    .trim()
    .match(
      /^(?:https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.]+)\/?(?:[?#][^\s]*)?|@?([\w.]+))$/i,
    );
  if (!perfil)
    throw Error("Escribe el usuario de TikTok o pega el enlace a su perfil.");
  return perfil[1] || perfil[2];
}

// El lienzo se exporta a tamaño completo y la vista se adapta a la pantalla.
function VistaEscalada({
  children,
  ancho = 900,
}: {
  children: ReactNode;
  ancho?: number;
}) {
  const marco = useRef<HTMLDivElement>(null),
    contenido = useRef<HTMLDivElement>(null);
  const [medida, medir] = useState({ escala: 1, alto: 0 });
  useLayoutEffect(() => {
    const caja = marco.current!,
      interior = contenido.current!;
    function ajustar() {
      const escala = Math.min(1, caja.clientWidth / ancho);
      medir({ escala, alto: Math.ceil(interior.offsetHeight * escala) });
    }
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(caja);
    observador.observe(interior);
    return () => observador.disconnect();
  }, [ancho]);
  return (
    <div
      ref={marco}
      style={{
        maxWidth: ancho,
        width: "100%",
        height: medida.alto,
        overflow: "hidden",
      }}
    >
      <div
        ref={contenido}
        style={{
          width: ancho,
          transformOrigin: "top left",
          transform: "scale(" + medida.escala + ")",
        }}
      >
        {children}
      </div>
    </div>
  );
}
function PremiosBoleto({ b }: { b: Ticket }) {
  const caja = useRef<HTMLDivElement>(null);
  const [posiciones, distribuir] = useState<
    { columna: number; arriba: number }[]
  >([]);
  const cantidad = posiciones.length;
  useLayoutEffect(() => {
    const root = caja.current!;
    const lista = root.querySelector("ol")!;
    const aviso = root.querySelector<HTMLElement>(".aviso-premios")!;
    function medir() {
      const filas = Array.from(lista.children) as HTMLElement[];
      const margen = parseFloat(getComputedStyle(lista).rowGap) || 0;
      const libre = root.clientHeight - lista.offsetTop;
      function ubicar(alto: number) {
        let columna = 0,
          arriba = 0;
        const posiciones = [];
        for (const fila of filas) {
          if (arriba + fila.offsetHeight > alto) {
            columna++;
            arriba = 0;
          }
          if (columna > 1 || fila.offsetHeight > alto) break;
          posiciones.push({ columna, arriba });
          arriba += fila.offsetHeight + margen;
        }
        const alturas = filas
          .slice(0, posiciones.length)
          .map((fila) => fila.offsetHeight);
        const total = alturas.reduce(
          (suma, altura) => suma + altura + margen,
          0,
        );
        let izquierda = 0;
        let diferencia = Infinity;
        let corte = alturas.length;
        for (let i = 1; i < alturas.length; i++) {
          izquierda += alturas[i - 1] + margen;
          const derecha = total - izquierda;
          const distancia = Math.abs(izquierda - derecha);
          if (
            Math.max(izquierda, derecha) - margen <= alto &&
            distancia < diferencia
          ) {
            corte = i;
            diferencia = distancia;
          }
        }
        arriba = 0;
        return alturas.map((altura, i) => {
          if (i === corte) arriba = 0;
          const posicion = { columna: i < corte ? 0 : 1, arriba };
          arriba += altura + margen;
          return posicion;
        });
      }
      const todas = ubicar(libre);
      distribuir(
        b.mas_premios || todas.length < filas.length
          ? ubicar(libre - aviso.offsetHeight - margen)
          : todas,
      );
    }
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(root);
    obs.observe(lista);
    obs.observe(aviso);
    return () => obs.disconnect();
  }, [b]);
  const premios = b.destacados ?? [];
  return (
    <div ref={caja} className="premios-boleto">
      {!!premios.length && <small>Premios destacados</small>}
      <ol>
        {premios.map((nombre, i) => (
          <li
            key={i}
            style={{
              visibility: i < cantidad ? "visible" : "hidden",
              left: posiciones[i]?.columna ? "calc(50% + 5px)" : 0,
              top: posiciones[i]?.arriba ?? 0,
            }}
          >
            {b.plantilla.mostrar_fotos_premios !== false &&
              (b.fotos_destacadas?.[i] || nombre === "Premio sorpresa") &&
              (i < cantidad ? (
                <img
                  className="producto-boleto"
                  crossOrigin="anonymous"
                  src={b.fotos_destacadas?.[i] || "/regalo-sorpresa.svg"}
                  alt={nombre}
                />
              ) : (
                <i className="producto-boleto" />
              ))}
            <span>{nombre}</span>
          </li>
        ))}
      </ol>
      <small
        className="aviso-premios"
        style={{
          visibility:
            b.mas_premios || cantidad < premios.length ? "visible" : "hidden",
        }}
      >
        ¡Y MÁS PREMIOS!
      </small>
    </div>
  );
}
const lugarPendiente =
  "Por el momento no está definido, consultar el link de su boleto 7 días antes del evento.";
function AccesoEvento({ b }: { b: Ticket }) {
  const presencial = b.modalidad === "presencial" || !!b.direccion;
  const enlace = presencial
    ? b.enlace_mapa ||
      (b.direccion
        ? "https://www.google.com/maps/search/?api=1&query=" +
          encodeURIComponent(b.direccion)
        : "")
    : b.destino;
  const pendiente = b.modalidad === "sin_definir";
  const titulo = pendiente
    ? "Lugar del sorteo por definir"
    : presencial
      ? "Ver ubicación"
      : "Ver sorteo en vivo";
  const destino = enlace && URL.canParse(enlace) ? new URL(enlace) : null;
  return !pendiente && destino?.protocol === "https:" ? (
    <a className="boton-evento" href={enlace} target="_blank" rel="noreferrer">
      {titulo}
    </a>
  ) : (
    <>
      <button disabled>{titulo}</button>
      {!pendiente && (
        <small>El organizador aún no ha publicado el enlace.</small>
      )}
    </>
  );
}
function Tarjeta({
  publico = false,
  b,
  muestra = false,
  qrInicial = "",
  compartirInicial = false,
}: {
  b: Ticket;
  muestra?: boolean;
  qrInicial?: string;
  publico?: boolean;
  compartirInicial?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [qr, setQr] = useState(qrInicial);
  const url = enlaceBoleto(b.codigo_grupo ?? b.codigo);
  const numeros = b.numeros ?? [b.numero];
  useEffect(() => {
    if (qrInicial || b.estado === "anulado") return;
    let vivo = true;
    setQr("");
    QRCode.toDataURL(url, { margin: 4, width: 384 }).then((q) => {
      if (vivo) setQr(q);
    });
    return () => {
      vivo = false;
    };
  }, [url, qrInicial, b.estado]);
  async function generarPNG() {
    await document.fonts.ready;
    if (!ref.current || (b.plantilla.mostrar_qr && !qr))
      throw Error("Espera a que cargue el boleto.");
    await Promise.all(
      Array.from(ref.current.querySelectorAll("img"), (i) => i.decode()),
    );
    const { toPng } = await import("html-to-image");
    return toPng(ref.current, { pixelRatio: 2 });
  }
  async function exportar(pdf: boolean) {
    const data = await generarPNG();
    if (!ref.current) return;
    const archivo = "Boleto-" + numero(b.numero);
    if (pdf) {
      const { jsPDF } = await import("jspdf");
      const { offsetWidth: width, offsetHeight: height } = ref.current;
      const doc = new jsPDF({
        unit: "pt",
        format: [width, height],
        orientation: width > height ? "landscape" : "portrait",
      });
      doc.addImage(data, "PNG", 0, 0, width, height);
      doc.save(archivo + ".pdf");
    } else {
      const a = document.createElement("a");
      a.href = data;
      a.download = archivo + ".png";
      a.click();
    }
  }
  if (b.estado === "anulado")
    return (
      <section>
        <h2>BOLETO ANULADO</h2>
        {b.estado_rifa === "anulada" && <p>Rifa anulada</p>}
        <p>Este boleto ya no es válido para participar en el sorteo.</p>
      </section>
    );
  return (
    <section className="soporte-boleto">
      <VistaEscalada>
        <div
          ref={ref}
          className={"boleto " + b.plantilla.tema}
          style={
            b.plantilla.fondo_url
              ? {
                  backgroundImage:
                    "linear-gradient(105deg,#10261fec,#10261f8a),url(" +
                    JSON.stringify(b.plantilla.fondo_url) +
                    ")",
                }
              : undefined
          }
        >
          <div className="cuerpo-boleto">
            <div className="cabecera-boleto">
              <div>
                <small>RifaPes</small>
                <h3>{b.plantilla.titulo}</h3>
                <h2>{b.rifa}</h2>
                <p>{fechaBoleto.format(new Date(b.fecha))}</p>
              </div>
              {b.imagen && (
                <img
                  className="imagen-rifa"
                  crossOrigin="anonymous"
                  src={b.imagen}
                  alt={"Fotografía de " + b.rifa}
                />
              )}
            </div>
            <div className="numero-boleto">
              <small>Tus números</small>
              <div
                className="numeros-agrupados"
                style={{
                  gridTemplateColumns:
                    "repeat(" +
                    Math.min(numeros.length, numeros.length <= 12 ? 5 : 7) +
                    ", minmax(0,1fr))",
                  fontSize:
                    numeros.length === 1
                      ? 58
                      : numeros.length < 4
                        ? 36
                        : numeros.length < 13
                          ? 28
                          : 19,
                }}
              >
                {numeros.map((n) => (
                  <b key={n}>{numero(n)}</b>
                ))}
              </div>
              {numeros.length > 1 && <small>{numeros.length} números</small>}
            </div>
            <div className="datos-titular-boleto">
              <h3>{b.participante}</h3>
              {b.telefono && <p>{b.telefono}</p>}
              {b.plantilla.mostrar_lugar && b.direccion && <p>{b.direccion}</p>}
              {b.plantilla.mostrar_lugar && b.modalidad === "sin_definir" && (
                <p>Sin definir</p>
              )}

              <div className="fila-extra-boleto">
                {b.plantilla.mostrar_lugar && <PlataformaBoleto b={b} />}

                {b.metodo_pago && (
                  <TarjetaPago metodo={b.metodo_pago} compacto />
                )}
            </div>
          </div>
            {b.plantilla.mostrar_qr && qr && (
              <img
                className="qr-boleto"
                src={qr}
                alt="QR de consulta del boleto"
              />
            )}
          </div>
          <div className="talon-boleto">
            {b.plantilla.mostrar_premio && <PremiosBoleto b={b} />}
          </div>
          {/* <TarjetaPago metodo={b.metodo_pago} franja /> */}
        </div>
      </VistaEscalada>
      {!muestra && (
        <div className="acciones">
          <Accion texto="Descargar PNG" ejecutar={() => exportar(false)} />
          <Accion texto="Descargar PDF" ejecutar={() => exportar(true)} />
          {!publico && (
            <CompartirIndividual
              key={JSON.stringify(b)}
              b={b}
              url={url}
              generar={generarPNG}
              abiertoInicial={compartirInicial && (!b.plantilla.mostrar_qr || !!qr)}
            />
          )}
          {!publico && b.destino?.startsWith("https://") && (
            <a href={b.destino} target="_blank" rel="noreferrer">
              Ver sorteo
            </a>
          )}
          {publico && <AccesoEvento b={b} />}
        </div>
      )}
    </section>
  );
}
function CompartirIndividual({
  b,
  url,
  generar,
  abiertoInicial,
}: {
  b: Ticket;
  url: string;
  generar: () => Promise<string>;
  abiertoInicial: boolean;
}) {
  const [mensaje, editar] = useState(
      "¡Hola, " + b.participante + "!",
    ),
    [foto, preparar] = useState<File>(),
    [imagen, descargar] = useState(""),
    [ocupado, cargar] = useState(false),
    [aviso, informar] = useState("");
  const [telefono, corregir] = useState(b.telefono ?? "");
  const limpio = telefono.trim().replace(/[\s()-]/g, "");
  const movil = /^(?:\+?51)?(9\d{8})$/.exec(limpio);
  const destino = movil
    ? "51" + movil[1]
    : /^\+(?!51)[1-9]\d{7,14}$/.test(limpio)
      ? limpio.slice(1)
      : "";
  const numeros = b.numeros ?? [b.numero];
  const filasNumeros = [];
  for (let i = 0; i < numeros.length; i += 5) {
    filasNumeros.push(
      numeros
        .slice(i, i + 5)
        .map(numero)
        .join(" · "),
    );
  }
  const instante = new Date(b.fecha);
  const dia = instante.toLocaleDateString("es-PE", {
    dateStyle: "full",
    timeZone: "America/Lima",
  });
  const hora = instante.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Lima",
  });
  const plataforma = plataformaDe(b);
  const presencial =
    b.modalidad === "presencial" || (!plataforma && !!b.direccion);
  const estados = new Map(
    b.estados_numeros?.map((n) => [n.numero, n.estado_numero]),
  );
  const grupos = [
    [
      "pagada",
      "¡Gracias por participar! Tu boleto ha sido emitido correctamente y tus números ya están participando en el sorteo.",
    ],
    [
      "reservado",
      b.incluir_numeros_sin_pagar
        ? "Tus números participan mientras la reserva esté vigente."
        : "¡Gracias por reservar! Tus números han sido reservados correctamente. Recuerda completar el pago para participar en el sorteo.",
    ],
    [
      "pendiente",
      b.incluir_numeros_sin_pagar
        ? "Tus números registrados participan aunque quede saldo pendiente."
        : "Tu boleto ha sido registrado correctamente. Recuerda completar el saldo pendiente para que tus números puedan participar en el sorteo.",
    ],
  ];
  const avisos = grupos.flatMap(([estado, aviso]) => {
    const incluidos = numeros.filter((n) => estados.get(n) === estado);
    if (!incluidos.length) return [];
    return [
      incluidos.length === numeros.length
        ? aviso
        : "Números " + incluidos.map(numero).join(", ") + " · " + aviso,
    ];
  });
  const texto = [
    mensaje,
    ...(b.estado_rifa === "terminada" || b.estado_rifa === "anulada" ? [] : avisos),
    b.importes && "💰 *Total:* " + soles(b.importes.total),
    b.importes && (b.importes.saldo === 0 ? "📋 *Estado:* Pagado" :
      b.importes.saldo < b.importes.total ? "📋 *Estado:* Pago parcial · Saldo pendiente: " + soles(b.importes.saldo) :
      "📋 *Estado:* Pendiente de pago"),
    mensajeMetodo(b.metodo_pago),
    "🎟️ *DETALLES DE TU BOLETO*",
    [
      "🏷️ *Rifa:* " + b.rifa,
      "👤 *Participante:* " + b.participante,
      "🔢 *Números adquiridos (" + numeros.length + "):*",
      ...filasNumeros,
    ].join("\n"),
    [
      "📅 *Fecha:* " + dia[0].toUpperCase() + dia.slice(1),
      "🕔 *Hora:* " + hora + " (Perú)",
      presencial
        ? "📍 *Modalidad:* Presencial"
        : plataforma
          ? "📍 *Modalidad:* Virtual · " + plataforma.nombre
          : "",
    ]
      .filter(Boolean)
      .join("\n"),
    "📲 *CONSULTA TU BOLETO DIGITAL*\nPuedes visualizar tu boleto en el siguiente enlace:\n" +
      url,
    b.modalidad === "sin_definir"
      ? "📍 *Sin definir*\n" + lugarPendiente
      : presencial
        ? [
            "🎊 *¡ACOMPÁÑANOS EN NUESTRO GRAN SORTEO!*",
            [
              b.direccion && "📍 *Lugar:* " + b.direccion,
              b.enlace_mapa && "🗺️ *Cómo llegar:* " + b.enlace_mapa,
            ]
              .filter(Boolean)
              .join("\n"),
            "¡Te esperamos para compartir este gran momento y conocer a nuestros ganadores!",
          ]
            .filter(Boolean)
            .join("\n\n")
        : plataforma
          ? "🔴 *¡ACOMPÁÑANOS EN EL SORTEO EN VIVO!*\nIngresa a la transmisión el día del sorteo:\n" +
            b.destino
          : "",
    "🍀 ¡Mucha suerte y gracias por tu apoyo!",
    "─────────────────\n🎟️ *RifaPes* | Tu suerte comienza aquí.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const compatible =
    foto &&
    !!navigator.share &&
    navigator.canShare?.({ files: [foto], text: texto });
  async function prepararFoto() {
    cargar(true);
    informar("");
    try {
      const png = await generar();
      const blob = await (await fetch(png)).blob();
      preparar(
        new File([blob], "Boleto-" + numero(b.numero) + ".png", {
          type: "image/png",
        }),
      );
      descargar(png);
    } catch {
      informar(
        "No se pudo preparar la imagen. Revisa las fotos y vuelve a intentar.",
      );
    } finally {
      cargar(false);
    }
  }
  return (
    <details
      className="compartir"
      open={abiertoInicial}
      onToggle={(e) => {
        if (e.currentTarget.open && !foto && !ocupado) void prepararFoto();
      }}
    >
      <summary>Compartir por WhatsApp</summary>
      <Campo titulo="Teléfono para este envío">
        <input
          type="tel"
          value={telefono}
          placeholder="+51 987 654 321"
          onChange={(e) => corregir(e.target.value)}
        />
      </Campo>
      {!destino && (
        <p>
          Ingresa un celular peruano de nueve dígitos o un número internacional
          con + para abrir su chat.
        </p>
      )}
      <Campo titulo="Mensaje personalizado">
        <textarea value={mensaje} onChange={(e) => editar(e.target.value)} />
      </Campo>
      <p>
        {b.rifa} · {b.participante} · {numero(b.numero)} ·{" "}
        {fechaBoleto.format(new Date(b.fecha))}
      </p>
      {!foto ? (
        <button disabled={ocupado} onClick={prepararFoto}>
          {ocupado ? "Preparando imagen…" : "Preparar imagen"}
        </button>
      ) : (
        <>
          {compatible && (
            <button
              onClick={async () => {
                try {
                  await navigator.share({ files: [foto], text: texto });
                } catch (e) {
                  if (!(e instanceof DOMException && e.name === "AbortError"))
                    informar("Puedes usar la descarga manual.");
                }
              }}
            >
              Compartir imagen y mensaje
            </button>
          )}
          <p>
            Para enviar al cliente, descarga el PNG y adjúntalo en su chat. Si
            usas el selector del dispositivo, elige allí la aplicación y el
            contacto.
          </p>
          <a href={imagen} download={foto.name}>
            Descargar imagen
          </a>
          {" · "}
          <button onClick={() => void copiarMensaje(texto, informar)}>Copiar mensaje</button>
          {destino && (
            <a
              href={enlaceWhatsApp(texto, destino)}
              target="_blank"
              rel="noreferrer"
            >
              Abrir WhatsApp
            </a>
          )}
        </>
      )}
      <p role="status">{aviso}</p>
    </details>
  );
}
function EditorPlantilla({
  inicial,
  premios,
  rifa,
  destino,
  modalidad,
  direccion,
  recargar,
}: {
  inicial: Visual;
  premios: Premio[];
  rifa: Rifa;
  destino?: string;
  modalidad?: string;
  direccion?: string;
  recargar: () => void;
}) {
  const [borrador, editar] = useState(inicial);
  const [archivo, seleccionar] = useState<File | null>(null);
  const [vistaLocal, previsualizar] = useState("");
  const [aviso, avisar] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!archivo) {
      previsualizar("");
      return;
    }
    const url = URL.createObjectURL(archivo);
    previsualizar(url);
    return () => URL.revokeObjectURL(url);
  }, [archivo]);
  function elegirDiseno(tema: string) {
    seleccionar(null);
    if (entrada.current) entrada.current.value = "";
    avisar("");
    editar({ ...borrador, tema, fondo_url: null });
  }
  const visual = {
    ...borrador,
    fondo_url: archivo ? vistaLocal : borrador.fondo_url,
  };
  return (
    <div className="editor-plantilla">
      <Formulario
        guardar={async (f) => {
          const fondo = await imagen(f, "fondo", borrador.fondo_url);
          await rpc("guardar_plantilla_con_fotos", {
            p_rifa: rifa.id_rifa,
            p_titulo: borrador.titulo.trim(),
            p_tema: borrador.tema,
            p_premio: borrador.mostrar_premio,
            p_lugar: borrador.mostrar_lugar,
            p_qr: borrador.mostrar_qr,
            p_fondo: fondo,
            p_fotos: borrador.mostrar_fotos_premios !== false,
          });
          recargar();
        }}
      >
        <Campo titulo="Título">
          <input
            required
            value={borrador.titulo}
            onChange={(e) => editar({ ...borrador, titulo: e.target.value })}
          />
        </Campo>
        <fieldset className="catalogo">
          <legend>Diseño del boleto</legend>
          {["elegante", "navidad", "verano"].map((tema) => (
            <label key={tema} className="opcion-diseno">
              <input
                type="radio"
                name="tema"
                value={tema}
                checked={
                  !visual.fondo_url && !archivo && borrador.tema === tema
                }
                onChange={() => elegirDiseno(tema)}
              />
              <span className={"miniatura " + tema} aria-hidden="true" />
              <span>{tema}</span>
            </label>
          ))}
        </fieldset>
        <div className="opciones-boleto">
          {(
            [
              ["mostrar_premio", "Mostrar premio"],
              ["mostrar_lugar", "Mostrar lugar"],
              ["mostrar_qr", "Mostrar QR"],
            ] as const
          ).map(([clave, texto]) => (
            <label className="interruptor" key={clave}>
              {texto}
              <input
                type="checkbox"
                role="switch"
                checked={borrador[clave]}
                onChange={(e) =>
                  editar({ ...borrador, [clave]: e.target.checked })
                }
              />
            </label>
          ))}
        </div>
        <label className="interruptor">
          Mostrar fotos de premios
          <input
            role="switch"
            type="checkbox"
            disabled={!borrador.mostrar_premio}
            checked={borrador.mostrar_fotos_premios !== false}
            onChange={(e) =>
              editar({ ...borrador, mostrar_fotos_premios: e.target.checked })
            }
          />
        </label>
        <Campo titulo="Fondo personalizado · 1800 × 800 px recomendados">
          <input
            ref={entrada}
            type="file"
            name="fondo"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              if (
                f &&
                (f.size > 5242880 ||
                  !["image/png", "image/jpeg", "image/webp"].includes(f.type))
              ) {
                avisar("Elige una imagen PNG, JPEG o WebP de hasta 5 MB.");
                e.target.value = "";
                seleccionar(null);
                return;
              }
              avisar("");
              seleccionar(f);
            }}
          />
        </Campo>
        {aviso && <p role="alert">{aviso}</p>}
        {(archivo || borrador.fondo_url) && (
          <button type="button" onClick={() => elegirDiseno(borrador.tema)}>
            Quitar fondo personalizado
          </button>
        )}
      </Formulario>
      <div className="vista-plantilla">
        <h3>Vista previa</h3>
        <Tarjeta
          muestra
          b={{
            codigo: "MUESTRA",
            estado: "muestra",

            numero: 7,
            participante: "Participante de ejemplo",
            premio: "",
            ...informacionRifa(rifa, premios),

            plantilla: visual,
            destino,
            modalidad,
            direccion,
          }}
        />
      </div>
    </div>
  );
}
type Comprobante = {
  id_persona: string;
  token_grupo: string;
  estado: string;
  estado_rifa: string;
  numeros: number[];
  importes?: Ticket["importes"];
  estados_numeros: Ticket["estados_numeros"];
  datos_emision_historicos: Ticket;
};
type Emision = {
  id_persona: string;
  id_venta: string | null;
  id_reserva: string | null;
  estado: string;
  fecha_emision: string;
  datos_emision_historicos: Pick<Ticket, "numero">;
};
function emisionesParaEnvio(emisiones: Emision[]) {
  const fechas = new Map<string, number>();
  for (const emision of emisiones) {
    if (emision.estado !== "emitido" || (!emision.id_venta && !emision.id_reserva)) continue;
    const origen = emision.id_venta ? "pagada" : "reservado";
    const clave = `${emision.id_persona}:${emision.datos_emision_historicos.numero}:${origen}`;
    const fecha = Date.parse(emision.fecha_emision);
    if (fecha > (fechas.get(clave) ?? -Infinity)) fechas.set(clave, fecha);
  }
  return fechas;
}

function ultimaEmisionParaEnvio(b: Comprobante, fechas: Map<string, number>) {
  if (b.estado !== "emitido" || !b.numeros.length) return undefined;
  const estados = new Map(
    b.estados_numeros?.map((n) => [n.numero, n.estado_numero]),
  );
  let ultima = -Infinity;
  for (const n of b.numeros) {
    const fecha = fechas.get(`${b.id_persona}:${n}:${estados.get(n)}`);
    if (fecha === undefined) return undefined;
    ultima = Math.max(ultima, fecha);
  }
  return ultima;
}

const tiempoRelativo = new Intl.RelativeTimeFormat("es-PE", { numeric: "auto" });
function fechaEmisionEnvio(fecha: number, fechaLocal: string) {
  const minutos = Math.max(0, Math.floor((Date.now() - fecha) / 60_000));
  if (minutos < 1) return "Hace un momento";
  if (minutos < 60) return tiempoRelativo.format(-minutos, "minute");
  if (minutos < 1440) return tiempoRelativo.format(-Math.floor(minutos / 60), "hour");
  return fechaLocal;
}

async function descargarLote(boletos: Ticket[]) {
  const [{ zipSync }, { toBlob }] = await Promise.all([
    import("fflate"),
    import("html-to-image"),
  ]);
  const archivos: Record<string, Uint8Array> = {};
  const zona = document.createElement("div");
  zona.style.cssText = "position:fixed;left:-10000px;width:900px;top:0";
  document.body.append(zona);
  const root = createRoot(zona);
  try {
    await document.fonts.ready;
    for (const b of boletos) {
      const qr = await QRCode.toDataURL(
        enlaceBoleto(b.codigo),
        { margin: 4, width: 384 },
      );
      flushSync(() =>
        root.render(<Tarjeta key={b.codigo} b={b} muestra qrInicial={qr} />),
      );
      const el = zona.querySelector<HTMLElement>(".boleto")!;
      await Promise.all([...el.querySelectorAll("img")].map((i) => i.decode()));
      await new Promise<void>((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(() => ok())),
      );
      const png = await toBlob(el, { pixelRatio: 2 });
      if (!png) throw Error("No se pudo generar el boleto.");
      archivos["Boleto-" + b.codigo + ".png"] = new Uint8Array(
        await png.arrayBuffer(),
      );
    }
    const contenido = zipSync(archivos, { level: 0 });
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(contenido)], { type: "application/zip" }),
    );
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "Boletos-RifaPes.zip";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } finally {
    root.unmount();
    zona.remove();
  }
}
export function Publico({
  token,
  esRifa = false,
}: {
  token: string;
  esRifa?: boolean;
}) {
  const [publicada, verRifa] = useState<{
    nombre: string;
    estado: string;
    fecha: string;
    precio: number;
    ofertas: { cantidad: number; precio: number }[];
  }>();
  const [b, set] = useState<Ticket | null>(null),
    [msg, aviso] = useState("Consultando boleto…");
  useEffect(() => {
    let vivo = true;
    async function consultar() {
      if (!db) throw Error("Falta configurar Supabase.");
      const { data, error } = await db.functions.invoke("consultar-boleto", {
        body: { token },
      });
      if (error) {
        const respuesta = error.context;
        const status = respuesta?.status;
        if (status === 404 && respuesta instanceof Response) {
          const detalle = await respuesta
            .clone()
            .json()
            .catch(() => null);
          if (detalle?.code === "NOT_FOUND")
            throw Error(
              "La consulta pública aún no está desplegada en este proyecto de Supabase.",
            );
        }
        throw Error(
          status === 404
            ? "Boleto no encontrado."
            : status === 429
              ? "Demasiadas consultas. Intenta en un minuto."
              : status === 503
                ? "El servicio de boletos está temporalmente fuera de servicio."
                : "No se pudo conectar con la consulta pública. Comprueba tu conexión o contacta con la organización.",
        );
      }
      if (!vivo) return;
      if (esRifa && data?.tipo === "rifa") verRifa(data);
      else if (!esRifa && data && data.tipo !== "rifa") set(data);
      else throw Error("Enlace no encontrado.");
    }
    void consultar().catch((e) => aviso(e.message));
    return () => {
      vivo = false;
    };
  }, [token, esRifa]);
  return (
    <main className="publico">
      <p className="ceja">RifaPes</p>
      <h1>
        {esRifa
          ? (publicada?.nombre ?? "Consulta de rifa")
          : "Consulta de boleto"}
      </h1>
      {publicada && (
        <>
          <h2>Rifa {publicada.estado.replace("_", " ")}</h2>
          <p>{fechaBoleto.format(new Date(publicada.fecha))}</p>
          {publicada.estado === "activa" && (
            <>
              <p>Precio por número {soles(publicada.precio)}</p>
              {publicada.ofertas.map((o) => (
                <p key={o.cantidad}>
                  {o.cantidad} números por {soles(o.precio)}
                </p>
              ))}
            </>
          )}
        </>
      )}
      {b ? (
        <>
          <Tarjeta b={b} publico />
          {b.estado !== "anulado" && (
            <>
              <TarjetaPago metodo={b.metodo_pago} copiar>
                {b.estado_rifa !== "terminada" && b.estado_rifa !== "anulada" && (b.saldo_pendiente ?? 0) > 0 &&
                  <p>Saldo pendiente: {soles(b.saldo_pendiente!)}.
                    {!b.tiene_abonos && " Realiza el pago al número indicado y coordina la confirmación con el organizador de la rifa."}
                  </p>}
              </TarjetaPago>
              <h2>¡Conoce todos los premios que puedes ganar!</h2>
              <CatalogoPremios premios={b.premios_publicos} />
              {!!b.numeros_anulados?.length && (
                <p>
                  Boleto parcialmente anulado · Números vigentes: {b.numeros?.map(numero).join(", ")} · Números anulados: {b.numeros_anulados.map(numero).join(", ")}
                </p>
              )}
              {b.modalidad === "sin_definir" && <p>{lugarPendiente}</p>}
              {b.direccion && <p>Lugar del evento: {b.direccion}</p>}
            </>
          )}
          {b.estado === "emitido" && b.estado_rifa && (
            <p>
              Boleto vigente · Rifa {b.estado_rifa.replace("_", " ")}
              {b.estados_numeros?.some(
                (n) => n.estado_numero === "reservado",
              ) &&
                " · Reservados: " +
                  b.estados_numeros
                    .filter((n) => n.estado_numero === "reservado")
                    .map((n) => numero(n.numero))
                    .join(", ")}
            </p>
          )}
        </>
      ) : (
        !publicada && <p role="status">{msg}</p>
      )}
    </main>
  );
}
export function Boletos({
  premios,
  r,
  version,
  recargar,
  inicioCompartir,
}: {
  premios: Premio[];
  r: Rifa;
  version: number;
  recargar: () => void;
  inicioCompartir?: { persona: string; numero: number };
}) {
  const [tpl, plantilla] = useState<Visual>(),
    [c, transmision] = useState<Fila>(),
    [telefonos, guardarTelefonos] = useState(new Map<string, Persona["telefono"]>()),
    [bs, boletos] = useState<(Comprobante & { ultimaEmision?: number })[]>(),
    [err, error] = useState(""),
    [errEnvio, errorEnvio] = useState(""),
    [seleccionManual, abrir] = useState<string>(),
    [busqueda, buscar] = useState(""),
    [modo, modalidad] = useState("");
  const idRifa = r.id_rifa;
  useEffect(() => {
    let vivo = true;
    async function cargar() {
      const f: [string, string] = ["id_rifa", idRifa];
      const [t, c] = await Promise.all([
        filas<Visual>("plantilla_boleto", f),
        filas<Fila>("configuracion_transmision", f),
      ]);
      if (vivo) {
        plantilla(t[0]);
        transmision(c[0]);
        modalidad(String(c[0]?.modalidad ?? ""));
        error("");
      }
    }
    void cargar().catch((e) => {
      if (vivo) error(e.message);
    });
    return () => {
      vivo = false;
    };
  }, [idRifa, version]);
  useEffect(() => {
    const consultados = new Set<string>();
    let vivo = true,
      pendiente = false,
      timer: ReturnType<typeof setTimeout>;
    async function cargar() {
      if (pendiente || document.hidden) return;
      clearTimeout(timer);
      pendiente = true;
      try {
        const f: [string, string] = ["id_rifa", idRifa];
        const [b, emisiones] = await Promise.all([
          filas<Comprobante>("vw_comprobantes_operacion", f, "token_grupo"),
          filas<Emision>("vw_boletos_rifa", f, "id_boleto"),
        ]);
        if (!vivo) return;
        const fechas = emisionesParaEnvio(emisiones);
        const comprobantes = b.filter((x) => typeof x.id_persona === "string");
        if (comprobantes.some((x) => !consultados.has(x.id_persona))) {
          const personas = await filas<Persona>("persona", undefined, "id_persona");
          if (!vivo) return;
          comprobantes.forEach((x) => consultados.add(x.id_persona));
          guardarTelefonos(new Map(personas.map((p) => [p.id_persona, p.telefono])));
        }
        boletos(
          comprobantes
            .map((x) => ({ ...x, ultimaEmision: ultimaEmisionParaEnvio(x, fechas) }))
            .sort(
              (a, b) =>
                a.datos_emision_historicos.numero -
                b.datos_emision_historicos.numero,
            ),
        );
        errorEnvio("");
      } catch (e) {
        if (vivo) errorEnvio((e as Error).message);
      } finally {
        pendiente = false;
        if (vivo && !document.hidden) timer = setTimeout(cargar, 10000);
      }
    }
    document.addEventListener("visibilitychange", cargar);
    void cargar();
    return () => {
      vivo = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", cargar);
    };
  }, [idRifa, version]);
  const destino =
    c?.modalidad === "tiktok" && c.usuario_tiktok
      ? "https://www.tiktok.com/@" + String(c.usuario_tiktok).replace(/^@/, "")
      : ["teams", "meet", "otro"].includes(String(c?.modalidad))
        ? String(c?.enlace_reunion || "")
        : undefined;
  const informacion = informacionRifa(r, premios);
  const tickets = (bs ?? []).map((x) => ({
    ...x.datos_emision_historicos,
    ...informacion,
    telefono: telefonos.get(x.id_persona),
    plantilla: tpl ?? x.datos_emision_historicos.plantilla,
    ultimaEmision: x.ultimaEmision,
    incluir_numeros_sin_pagar: r.incluir_numeros_sin_pagar,
    codigo: x.token_grupo,
    numeros: x.numeros,
    estados_numeros: x.estados_numeros,
    importes: x.importes,
    numero: x.numeros[0],
    estado: x.estado,
    estado_rifa: x.estado_rifa,
    modalidad: String(c?.modalidad || ""),
    enlace_mapa:
      c?.modalidad === "presencial" ? String(c.enlace_mapa || "") : undefined,
    destino,
    direccion:
      c?.modalidad === "presencial" ? String(c.direccion || "") : undefined,
  }));
  const disponibles = tickets
    .filter((t): t is typeof t & { ultimaEmision: number } => t.ultimaEmision !== undefined)
    .sort((a, b) => b.ultimaEmision - a.ultimaEmision);
  const codigoInicial = inicioCompartir && bs?.find((x) =>
    x.id_persona === inicioCompartir.persona && x.ultimaEmision !== undefined &&
    x.estados_numeros?.some((n) => n.numero === inicioCompartir.numero && n.estado_numero === "pagada"),
  )?.token_grupo;
  const seleccion = seleccionManual ?? codigoInicial;
  const compartirInicial = seleccionManual === undefined && !!codigoInicial;
  const vistaBoleto = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (compartirInicial) {
      vistaBoleto.current?.focus({ preventScroll: true });
      vistaBoleto.current?.scrollIntoView({ block: "start" });
    }
  }, [compartirInicial]);
  const termino = normalizar(busqueda);
  const soloDigitos = /^[+\d\s().-]+$/.test(termino)
    ? termino.replace(/\D/g, "")
    : "";
  const telefonoBuscado = /^51\d{9}$/.test(soloDigitos) ? soloDigitos.slice(2) : soloDigitos;
  const resultados = disponibles.filter(
    (t) =>
      normalizar(t.participante).includes(termino) ||
      (telefonoBuscado && t.telefono?.replace(/\D/g, "").includes(telefonoBuscado)) ||
      (/^\d+$/.test(termino) && t.numeros.includes(Number(termino))),
  );
  const b = resultados.find((b) => b.codigo === seleccion);
  return (
    <>
      {err && <p role="alert">{err}</p>}
      {inicioCompartir && bs && !codigoInicial && seleccionManual === undefined && (
        <p role="status">El boleto seleccionado ya no está disponible para envío.</p>
      )}
      {tpl && r.estado === "activa" && (
        <details>
          <summary>Plantilla de los boletos de esta rifa</summary>
          <EditorPlantilla
            key={JSON.stringify([r.id_rifa, tpl])}
            premios={premios}
            inicial={tpl}
            rifa={r}
            modalidad={String(c?.modalidad || "")}
            destino={destino}
            direccion={
              c?.modalidad === "presencial"
                ? String(c.direccion || "")
                : undefined
            }
            recargar={recargar}
          />
        </details>
      )}
      {c && r.estado !== "anulada" && (
        <details>
          <summary>Lugar y transmisión</summary>
          <Formulario
            guardar={async (f) => {
              await rpc("guardar_transmision", {
                p_rifa: r.id_rifa,
                p_modalidad: modo,
                p_usuario:
                  modo === "tiktok" ? usuarioTikTok(campo(f, "usuario")) : null,
                p_enlace: campo(f, "enlace") || null,
                p_direccion: campo(f, "direccion") || null,
                p_mapa: campo(f, "mapa") || null,
              });
              recargar();
            }}
          >
            <Campo titulo="Modalidad">
              <select
                value={
                  ["presencial", "sin_definir"].includes(modo)
                    ? modo
                    : "virtual"
                }
                onChange={(e) =>
                  modalidad(
                    e.target.value === "virtual" ? "teams" : e.target.value,
                  )
                }
              >
                <option value="sin_definir">Sin definir</option>
                <option value="presencial">Presencial</option>
                <option value="virtual">Virtual</option>
              </select>
            </Campo>
            {!["presencial", "sin_definir"].includes(modo) && (
              <Campo titulo="Plataforma de transmisión">
                <select
                  value={modo}
                  onChange={(e) => modalidad(e.target.value)}
                >
                  {["teams", "meet", "tiktok", "otro"].map((s) => (
                    <option key={s} value={s}>
                      {nombresPlataforma[s]}
                    </option>
                  ))}
                </select>
              </Campo>
            )}
            {modo === "sin_definir" ? (
              <p>{lugarPendiente}</p>
            ) : modo === "presencial" ? (
              <>
                <Campo titulo="Dirección">
                  <input
                    name="direccion"
                    defaultValue={String(c.direccion || "")}
                  />
                </Campo>
                <Campo titulo="Enlace de Google Maps (opcional)">
                  <input
                    name="mapa"
                    type="url"
                    placeholder="https://maps.app.goo.gl/…"
                    defaultValue={String(c.enlace_mapa || "")}
                  />
                </Campo>
              </>
            ) : modo === "tiktok" ? (
              <Campo titulo="Usuario o enlace de TikTok">
                <input
                  name="usuario"
                  required
                  placeholder="@usuario o https://www.tiktok.com/@usuario"
                  defaultValue={String(c.usuario_tiktok || "")}
                />
              </Campo>
            ) : (
              <Campo titulo="Enlace HTTPS">
                <input
                  name="enlace"
                  type="url"
                  pattern="https://.+"
                  required
                  defaultValue={String(c.enlace_reunion || "")}
                />
              </Campo>
            )}
          </Formulario>
        </details>
      )}
      <section className="envio-boletos" aria-labelledby="titulo-envio-boletos">
        <header>
          <h2 id="titulo-envio-boletos"><Send size={18} aria-hidden="true" /> Enviar boleto</h2>
          <p>{r.nombre}</p>
        </header>
        <div className="envio-busqueda">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar boleto"
            placeholder="Buscar nombre, número o teléfono…"
            value={busqueda}
            onChange={(e) => buscar(e.target.value)}
          />
        </div>
        {errEnvio && <p role="alert">{errEnvio}</p>}
        <div className="envio-resumen">
          <p role="status">
            {bs ? (
              <>
                {disponibles.length === 1
                  ? "1 boleto disponible para envío."
                  : `${disponibles.length} boletos disponibles para envío.`}
                {termino && disponibles.length > 0 &&
                  ` ${resultados.length === 1 ? "1 coincidencia." : `${resultados.length} coincidencias.`}`}
              </>
            ) : errEnvio ? "No se pudieron cargar los boletos." : "Cargando boletos…"}
          </p>
          {resultados.length > 1 && <span>Más recientes primero</span>}
        </div>
        {bs && !resultados.length && (
          <p>
            {disponibles.length
              ? "No se encontraron boletos para esta búsqueda."
              : "Aún no hay boletos emitidos para enviar."}
          </p>
        )}
        {resultados.length > 0 && (
          <ul className="envio-lista" aria-label="Boletos disponibles para envío">
            {resultados.map((boleto) => {
              const iniciales = boleto.participante.trim().split(/\s+/).slice(0, 2)
                .map((parte) => [...parte][0]).join("").toLocaleUpperCase();
              const estados = boleto.estados_numeros ?? [];
              const estadoPorNumero = new Map(estados.map((n) => [n.numero, n.estado_numero]));
              const reservado = estados.some((n) => n.estado_numero === "reservado");
              const pagado = estados.some((n) => n.estado_numero === "pagada");
              const emitido = new Date(boleto.ultimaEmision).toISOString();
              const fechaLocal = formatoFecha(emitido);
              return (
                <li key={boleto.codigo}>
                  <button type="button" className="envio-opcion" aria-pressed={b?.codigo === boleto.codigo}
                    onClick={() => abrir(b?.codigo === boleto.codigo ? "" : boleto.codigo)}>
                    <span className="envio-identidad">
                      <span className="envio-iniciales" aria-hidden="true">{iniciales}</span>
                      <span>
                        <strong>{boleto.participante}</strong>
                        {boleto.telefono && <small>{boleto.telefono}</small>}
                      </span>
                    </span>
                    <span className="envio-estado" data-reservado={reservado}>
                      {reservado ? <Clock size={14} aria-hidden /> : <CircleCheck size={14} aria-hidden />}
                      {reservado ? (pagado ? "Incluye reserva" : "Reservado") : "Pagado"}
                    </span>
                    <span className="envio-numeros">
                      {boleto.numeros.map((n) => {
                        const estado = estadoPorNumero.get(n);
                        return (
                          <b key={n} data-estado={estado}
                            title={estado === "reservado" ? "Reservado" : estado === "pagada" ? "Pagado" : undefined}>
                            {numero(n)}
                          </b>
                        );
                      })}
                    </span>
                    {boleto.importes && <strong className="envio-importe">{soles(boleto.importes.total)}</strong>}
                    <small className="envio-emision">
                      <time dateTime={emitido} title={fechaLocal}>{fechaEmisionEnvio(boleto.ultimaEmision, fechaLocal)}</time>
                      {" · Boleto emitido"}
                    </small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {b ? (
          <a className="envio-accion" href="#boleto-seleccionado">Ver opciones de envío</a>
        ) : (
          <button type="button" className="envio-accion" disabled>Selecciona un boleto</button>
        )}
        <p className="envio-nota"><Info size={15} aria-hidden="true" /> Se incluyen ventas pagadas y reservas con boleto emitido vigente.</p>
      </section>
      {tickets.some((t) => t.estado === "emitido") && (
        <Accion
          texto="Descargar boletos agrupados (ZIP)"
          ejecutar={() =>
            descargarLote(tickets.filter((t) => t.estado === "emitido"))
          }
        />
      )}
      {b && (
        <div id="boleto-seleccionado" tabIndex={-1} ref={vistaBoleto}>
          <Tarjeta b={b} compartirInicial={compartirInicial} />
          <a href={enlaceBoleto(b.codigo)} target="_blank" rel="noreferrer">
            Abrir consulta pública
          </a>
        </div>
      )}
    </>
  );
}
