import { test } from "node:test";
import assert from "node:assert/strict";
import {
  anguloEn,
  fraccionGiro,
  normalizar,
  progresoGiro,
  segmentoBajoFlecha,
  segmentos,
  trayectoria,
  vuelta,
} from "../src/ruleta-geometria.ts";

test("Segmentos ordenados, sin rellenar huecos ni restaurar números excluidos", () => {
  const entrada = [150, 7, 27, 1, 15];
  assert.deepEqual(segmentos(entrada), [1, 7, 15, 27, 150]);
  assert.deepEqual(entrada, [150, 7, 27, 1, 15]);
  assert.deepEqual(segmentos(entrada.filter((n) => n !== 27)), [1, 7, 15, 150]);
  assert.deepEqual(segmentos([]), []);
  assert.equal(segmentoBajoFlecha(2, 0), -1);
});

test("Cada destino se centra bajo la flecha para todos los tamaños y ángulos iniciales", () => {
  for (const cantidad of [1, 2, 5, 10, 25, 50, 75, 100, 125, 150]) {
    for (let indice = 0; indice < cantidad; indice++) {
      for (const inicial of [-70, -0.2, 0, 1.7, 5.99, 113]) {
        const plan = trayectoria(inicial, indice, cantidad);
        const fin = anguloEn(plan, 6000, 6000);
        assert.equal(segmentoBajoFlecha(fin, cantidad), indice);
        assert.ok(
          Math.abs(normalizar(fin - plan.destino + Math.PI) - Math.PI) < 1e-10,
        );
        assert.ok(plan.giro >= 5 * vuelta && plan.giro < 6 * vuelta);
      }
    }
  }
});

test("El ángulo depende del tiempo, conserva el destino a 30 y 60 FPS y nunca retrocede", () => {
  let reposo = 1.91;
  for (const objetivo of [0, 149, 27, 101, 1]) {
    const plan = trayectoria(reposo, objetivo, 150);
    assert.equal(anguloEn(plan, 0, 500), reposo);
    for (const ms of [500, 6500, 14600]) {
      const final = ms * fraccionGiro;
      for (const fps of [13, 30, 60, 120]) {
        let anterior = reposo;
        for (let t = 1000 / fps; t < final; t += 1000 / fps) {
          const a = anguloEn(plan, t, final);
          assert.ok(a >= anterior);
          anterior = a;
        }
        assert.equal(
          segmentoBajoFlecha(anguloEn(plan, final + 1000 / fps, final), 150),
          objetivo,
        );
      }
    }
    reposo = plan.destino;
  }
});

test("Aceleración y frenado tienen extremos estacionarios y velocidad continua en los cortes", () => {
  const e = 1e-5;
  assert.equal(progresoGiro(0), 0);
  assert.equal(progresoGiro(1), 1);
  assert.ok(progresoGiro(e) < 1e-8);
  assert.ok(1 - progresoGiro(1 - e) < 1e-8);
  for (const corte of [1.5 / 6, 3.5 / 6]) {
    const antes = (progresoGiro(corte) - progresoGiro(corte - e)) / e;
    const despues = (progresoGiro(corte + e) - progresoGiro(corte)) / e;
    assert.ok(Math.abs(antes - despues) < 1e-6);
  }
});
