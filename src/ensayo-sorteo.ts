interface Seleccion {
  premio: number;
  ronda: number;
  n: number;
  ganadora: boolean;
  juego: string;
}

export interface Ensayo {
  fase:
    | "configuracion"
    | "lista"
    | "mezcla"
    | "salida"
    | "descartada"
    | "ganador"
    | "finalizado";
  historial: (Seleccion & { fecha: string })[];
  actual?: Seleccion;
  muestra?: readonly number[];
}

export const ensayoInicial: Ensayo = { fase: "configuracion", historial: [] };

type Accion =
  | { tipo: "iniciar" | "reiniciar" | "salida" | "continuar" }
  | { tipo: "resultado"; fecha: string; premios: number }
  | {
      tipo: "extraer";
      numeros: readonly number[];
      premios: number;
      regla: number;
      azar: number;
      juego: string;
      automatico: boolean;
    };

export function siguientePremio(s: Ensayo) {
  const ultima = s.historial.at(-1);
  return ultima ? ultima.premio + Number(ultima.ganadora) : 1;
}

export function elegibles(s: Ensayo, numeros: readonly number[]) {
  const premio = siguientePremio(s);
  const usados = new Set(
    s.historial
      .filter((e) => e.ganadora || e.premio === premio)
      .map((e) => e.n),
  );
  return numeros.filter((n) => !usados.has(n));
}

export function avanzar(s: Ensayo, a: Accion): Ensayo {
  switch (a.tipo) {
    case "reiniciar":
      return ensayoInicial;
    case "iniciar":
      return s.fase === "configuracion"
        ? { ...ensayoInicial, fase: "lista" }
        : s;
    case "continuar":
      return s.fase === "ganador"
        ? { ...s, fase: "lista", actual: undefined, muestra: undefined }
        : s;
    case "salida":
      return s.fase === "mezcla" ? { ...s, fase: "salida" } : s;
    case "resultado": {
      if (s.fase !== "salida" || !s.actual) return s;
      const fase = s.actual.ganadora
        ? s.actual.premio === a.premios
          ? "finalizado"
          : "ganador"
        : "descartada";
      return {
        ...s,
        fase,
        historial: [...s.historial, { ...s.actual, fecha: a.fecha }],
      };
    }
    case "extraer": {
      if (
        s.fase !== "lista" &&
        s.fase !== "descartada" &&
        !(a.automatico && s.fase === "ganador")
      )
        return s;
      const ultima = s.historial.at(-1);
      const premio = siguientePremio(s);
      if (premio > a.premios) return s;
      const ronda = ultima?.premio === premio ? ultima.ronda + 1 : 1;
      const muestra = elegibles(s, a.numeros);
      const n = muestra[Math.floor(a.azar * muestra.length)];
      if (n === undefined) return s;
      return {
        ...s,
        fase: "mezcla",
        muestra,
        actual: {
          premio,
          ronda,
          n,
          ganadora: ronda === a.regla,
          juego: a.juego,
        },
      };
    }
  }
}
