import assert from "node:assert/strict";
import { test } from "node:test";
import {
  centroInicial, disponerPelotas, entradaConducto, llegadaGarra,
  radioGarra, salidaGarra, trayectoriaGarra,
} from "../src/garra-geometria.ts";

test("La garra representa el conjunto elegible completo con identidad y radio estables", () => {
  for (const cantidad of [0, 1, 3, 10, 25, 50, 75, 100, 150, 100_000]) {
    const elegibles = Array.from({ length: cantidad }, (_, i) => 3 * i + 1);
    const radio = radioGarra(Math.max(cantidad, 1));
    const pelotas = disponerPelotas(elegibles, radio);
    assert.deepEqual(pelotas.map((p) => p.numero), elegibles);
    for (const p of pelotas) {
      assert.ok(p.x - radio >= 28 && p.x + radio < 612, `x: ${p.numero}, ${cantidad}`);
      assert.ok(p.y - radio > 260 && p.y + radio < 427, `y: ${p.numero}, ${cantidad}`);
    }
    if (cantidad > 1) {
      const [ultima] = disponerPelotas([elegibles.at(-1)], radio);
      assert.equal(ultima.numero, pelotas.at(-1).numero);
      assert.equal(ultima.color, pelotas.at(-1).color);
      assert.equal(ultima.giro, pelotas.at(-1).giro);
      assert.equal(ultima.etiqueta, pelotas.at(-1).etiqueta);
      assert.ok(ultima.y >= pelotas.at(-1).y);
    }
  }
});

test("La trayectoria agarra la pelota autorizada de cualquier nivel y la entrega sin saltos", () => {
  const radio = radioGarra(150);
  const numeros = Array.from({ length: 150 }, (_, i) => 3 * i + 1);
  for (const p of disponerPelotas(numeros, radio)) {
    assert.equal(trayectoriaGarra(0, p, radio).x, centroInicial);
    assert.equal(trayectoriaGarra(1.2, p, radio).x, p.x);
    assert.equal(trayectoriaGarra(2.39, p, radio).sostenida, false);
    const captura = trayectoriaGarra(2.4, p, radio);
    assert.equal(captura.sostenida, true);
    assert.equal(captura.pelotaX, p.x);
    assert.equal(captura.pelotaY, p.y);
    assert.equal(captura.radio, radio);
    const cierra = trayectoriaGarra(2.9, p, radio);
    assert.ok(cierra.apertura < 1e-9);
    assert.ok(cierra.contacto > 0.9);
    const eleva = trayectoriaGarra(3.9, p, radio);
    assert.equal(eleva.giro, 0);
    assert.ok(eleva.contacto < 1e-9);
    assert.equal(trayectoriaGarra(4.9, p, radio).pelotaX, entradaConducto);
    const entrega = trayectoriaGarra(llegadaGarra, p, radio);
    assert.equal(entrega.pelotaX, salidaGarra.x);
    assert.equal(entrega.pelotaY, salidaGarra.y);
    for (const t of [0.37, 1.2, 2.4, 2.9, 3.9, 4.9, 5.06, 5.52, 6]) {
      const antes = trayectoriaGarra(t - 1e-5, p, radio);
      const despues = trayectoriaGarra(t + 1e-5, p, radio);
      assert.ok(Math.hypot(antes.x - despues.x, antes.y - despues.y) < 0.02);
      if (t >= 2.4)
        assert.ok(Math.hypot(antes.pelotaX - despues.pelotaX, antes.pelotaY - despues.pelotaY) < 0.02);
    }
  }
});
