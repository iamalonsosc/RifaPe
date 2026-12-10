// Un reloj visible alimenta el motor y los dos hitos del ensayo.
export function relojVisible() {
  let acumulado = 0;
  let pausado = false;
  let actualizar: (() => void) | undefined;
  let desde: number | undefined;
  const leer = () =>
    acumulado + (desde === undefined ? 0 : performance.now() - desde);
  function iniciar(pasos: readonly { ms: number; ejecutar: () => void }[]) {
    let paso = 0;
    let timer: number | undefined;
    acumulado = 0;
    function programar() {
      window.clearTimeout(timer);
      acumulado = leer();
      desde = undefined;
      if (document.hidden || pausado) return;
      desde = performance.now();
      const proximo = pasos[paso];
      if (!proximo) return;
      timer = window.setTimeout(
        () => {
          // El plazo puede vencer antes de que se despache visibilitychange.
          if (document.hidden || pausado) {
            acumulado = Math.min(leer(), proximo.ms);
            desde = undefined;
            return;
          }
          paso++;
          proximo.ejecutar();
          if (paso < pasos.length) programar();
        },
        Math.max(0, proximo.ms - leer()),
      );
    }
    actualizar = programar;
    document.addEventListener("visibilitychange", programar);
    programar();
    return () => {
      actualizar = undefined;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", programar);
      acumulado = leer();
      desde = undefined;
    };
  }
  return {
    leer,
    iniciar,
    pausar(valor: boolean) {
      pausado = valor;
      actualizar?.();
    },
  };
}

export function despuesDe(ms: number, ejecutar: () => void) {
  return relojVisible().iniciar([{ ms, ejecutar }]);
}
