import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function probarPresentacionOficial(t, { q, uno, otra, admin }) {
  await t.test(
    "Simulación oficial de 150 boletos pagados y 25 premios con rondas mixtas",
    async () => {
      const rifa = await uno(
        "select guardar_rifa('Rifa de prueba con rondas mixtas',10,150,now(),'numero')",
      );
      const numeros = await q(
        "select id_numero_rifa,numero from numero_rifa where id_rifa=$1 order by numero",
        [rifa],
      );
      assert.equal(numeros.length, 150);
      for (const { id_numero_rifa, numero } of numeros) {
        const persona = await uno(
          "select guardar_persona('Participante ficticio ' || $1::text)",
          [numero],
        );
        const venta = await uno("select registrar_venta($1,$2,$3)", [
          rifa,
          persona,
          [id_numero_rifa],
        ]);
        await q("select confirmar_pago($1,10,'efectivo')", [venta]);
        await q("select emitir_boletos($1)", [venta]);
      }
      assert.equal(
        await uno("select count(*) from vw_boletos_rifa where id_rifa=$1", [
          rifa,
        ]),
        "150",
      );
      const modalidades = [1, 3, 5, 10];
      for (let orden = 1; orden <= 25; orden++) {
        const ronda = modalidades[(orden - 1) % modalidades.length];
        await q("select guardar_premio($1,$2,$3,$4,false)", [
          rifa,
          `Premio ficticio ${orden}`,
          orden,
          ronda,
        ]);
      }
      await q("select iniciar_sorteo($1)", [rifa]);
      const premios = await q(
        "select id_premio_rifa,numero_extraccion_ganadora from premio_rifa where id_rifa=$1 order by orden_sorteo",
        [rifa],
      );
      for (const [indice, premio] of premios.entries()) {
        const juegos = ["balls", "wheel", "mystery-boxes", "claw-machine"];
        const juego = juegos[indice % juegos.length];
        await q("select configurar_juego_sorteo($1,$2,$3)", [
          rifa,
          premio.id_premio_rifa,
          juego,
        ]);
        for (
          let ronda = 1;
          ronda <= premio.numero_extraccion_ganadora;
          ronda++
        ) {
          const dato = await uno(
            "select extraer_presentacion_sorteo($1,$2,$3,$4,$5)",
            [rifa, premio.id_premio_rifa, ronda, randomUUID(), juego],
          );
          assert.equal(
            dato.es_ganadora,
            ronda === premio.numero_extraccion_ganadora,
          );
          assert.equal(
            dato.numeros_elegibles.length,
            150 - indice - (ronda - 1),
          );
          assert.equal(dato.juego_sorteo, juego);
          assert.ok(dato.numeros_elegibles.includes(dato.numero));
          await q("select confirmar_presentacion_sorteo($1,$2)", [
            rifa,
            dato.id_extraccion,
          ]);
        }
      }
      await q("select finalizar_sorteo($1)", [rifa]);
      assert.equal(
        await uno(
          "select count(distinct numero) from vw_historial_ganadores where id_rifa=$1",
          [rifa],
        ),
        "25",
      );
      assert.equal(
        await uno("select count(*) from vw_selecciones_rifa where id_rifa=$1", [
          rifa,
        ]),
        "115",
      );
    },
  );
  await t.test(
    "Presentación oficial con Cajas misteriosas: idempotencia, permisos y bloqueo entre rondas",
    async () => {
      const rifa = await uno(
        "select guardar_rifa('Ensayo oficial',10,10,now(),'numero')",
      );
      const persona = await uno(
        "select guardar_persona('Participante de prueba')",
      );
      const numeros = (
        await q(
          "select id_numero_rifa from numero_rifa where id_rifa=$1 order by numero",
          [rifa],
        )
      ).map((n) => n.id_numero_rifa);
      const venta = await uno("select registrar_venta($1,$2,$3)", [
        rifa,
        persona,
        numeros,
      ]);
      await q("select confirmar_pago($1,100,'efectivo')", [venta]);
      await q("select guardar_premio($1,'Primero',1,3,false)", [rifa]);
      await q("select guardar_premio($1,'Segundo',2,1,false)", [rifa]);
      const [{ id: primero }, { id: segundo }] = await q(
        "select id_premio_rifa id from premio_rifa where id_rifa=$1 order by orden_sorteo",
        [rifa],
      );

      const extraer = "select extraer_presentacion_sorteo($1,$2,$3,$4,$5)";
      const cajas = "mystery-boxes";
      const elegir = (premio, juego) =>
        q("select configurar_juego_sorteo($1,$2,$3)", [rifa, premio, juego]);
      const leer = (premio, orden) =>
        uno("select consultar_extraccion_presentacion($1,$2,$3)", [
          rifa,
          premio,
          orden,
        ]);
      const confirmar = (e) =>
        q("select confirmar_presentacion_sorteo($1,$2)", [
          rifa,
          e.id_extraccion,
        ]);
      await assert.rejects(elegir(segundo, "wheel"), /Actualiza el premio/);
      await assert.rejects(
        elegir(primero, "inexistente"),
        /no se puede cambiar/,
      );
      await elegir(primero, cajas);
      await q("select iniciar_sorteo($1)", [rifa]);
      const solicitudes = [randomUUID(), randomUUID()];
      const carrera = await Promise.allSettled([
        uno(extraer, [rifa, primero, 1, solicitudes[0], cajas]),
        otra.query(extraer, [rifa, primero, 1, solicitudes[1], cajas]),
      ]);
      assert.equal(carrera.filter((x) => x.status === "fulfilled").length, 1);
      const e1 = await leer(primero, 1);
      assert.equal(solicitudes.includes(e1.id_solicitud), true);
      assert.equal(e1.juego_sorteo, cajas);
      assert.equal(e1.presentada_en, null);
      assert.ok(e1.numeros_elegibles.includes(e1.numero));
      assert.deepEqual(
        await uno(extraer, [rifa, primero, 1, e1.id_solicitud, cajas]),
        e1,
      );
      await assert.rejects(
        uno(extraer, [rifa, primero, 2, randomUUID(), cajas]),
        /Presenta el resultado/,
      );
      await otra.query("select set_config('request.jwt.claim.sub',$1,false)", [
        randomUUID(),
      ]);
      try {
        const ajena = await otra.query(
          "select consultar_extraccion_presentacion($1,$2,1) e",
          [rifa, primero],
        );
        assert.equal(ajena.rows[0].e, null);
        await assert.rejects(
          otra.query("select confirmar_presentacion_sorteo($1,$2)", [
            rifa,
            e1.id_extraccion,
          ]),
        );
        await assert.rejects(
          otra.query(extraer, [rifa, primero, 2, randomUUID(), cajas]),
        );
        await assert.rejects(
          otra.query("select configurar_juego_sorteo($1,$2,'balls')", [
            rifa,
            primero,
          ]),
        );
      } finally {
        await otra.query(
          "select set_config('request.jwt.claim.sub',$1,false)",
          [admin],
        );
      }
      await confirmar(e1);
      await confirmar(e1);
      assert.ok((await leer(primero, 1)).presentada_en);
      await assert.rejects(elegir(primero, "balls"), /Actualiza el premio/);
      await assert.rejects(
        uno(extraer, [rifa, primero, 2, randomUUID(), "balls"]),
        /Actualiza el juego/,
      );
      const e2 = await uno(extraer, [rifa, primero, 2, randomUUID(), cajas]);
      await confirmar(e2);
      const e3 = await uno(extraer, [rifa, primero, 3, randomUUID(), cajas]);
      assert.equal(e3.es_ganadora, true);
      await assert.rejects(
        elegir(segundo, "balls"),
        /Presenta el resultado anterior/,
      );
      await assert.rejects(
        q("select extraer_numero_sorteo($1,$2,1,$3)", [
          rifa,
          segundo,
          randomUUID(),
        ]),
        /Presenta el resultado anterior/,
      );
      await confirmar(e3);
      await elegir(segundo, "balls");
      const e4 = await uno(extraer, [rifa, segundo, 1, randomUUID(), "balls"]);
      assert.equal(e4.es_ganadora, true);
      await assert.rejects(
        q("select finalizar_sorteo($1)", [rifa]),
        /Presenta el resultado anterior/,
      );
      await confirmar(e4);
      await q("select finalizar_sorteo($1)", [rifa]);
      await assert.rejects(
        uno(extraer, [rifa, segundo, 2, randomUUID(), "balls"]),
      );
      assert.deepEqual(
        (
          await q(
            "select juego_sorteo from vw_historial_ganadores where id_rifa=$1 order by orden_sorteo",
            [rifa],
          )
        ).map((g) => g.juego_sorteo),
        [cajas, "balls"],
      );
    },
  );
}

export async function probarPreferenciaPorRifa(t, { q, uno }) {
  await t.test(
    "Esfera y ruleta completan sorteos independientes y respetan el historial legado",
    async () => {
      const persona = await uno(
        "select guardar_persona('Participación de control')",
      );
      for (const [formato, juegoEsperado] of [
        ["legado", null],
        ["ruleta", "wheel"],
        ["esfera", "balls"],
      ]) {
        const rifa = await uno("select guardar_rifa($1,5,10,now(),'numero')", [
          "Control " + formato,
        ]);
        const numeros = (
          await q(
            "select id_numero_rifa from numero_rifa where id_rifa=$1 order by numero limit 3",
            [rifa],
          )
        ).map((n) => n.id_numero_rifa);
        const venta = await uno("select registrar_venta($1,$2,$3)", [
          rifa,
          persona,
          numeros,
        ]);
        await q("select confirmar_pago($1,15,'efectivo')", [venta]);
        await q("select guardar_premio($1,'Premio único',1,1,false)", [rifa]);
        const premio = await uno(
          "select id_premio_rifa from premio_rifa where id_rifa=$1",
          [rifa],
        );
        assert.equal(
          await uno("select juego_sorteo from rifa where id_rifa=$1", [rifa]),
          "balls",
        );
        if (juegoEsperado === "wheel")
          await q("select configurar_juego_sorteo($1,$2,'wheel')", [
            rifa,
            premio,
          ]);
        await q("select iniciar_sorteo($1)", [rifa]);
        const uuid = randomUUID();
        if (juegoEsperado === null) {
          await q("select extraer_numero_sorteo($1,$2,1,$3)", [
            rifa,
            premio,
            uuid,
          ]);
        } else {
          const e = await uno(
            "select extraer_presentacion_sorteo($1,$2,1,$3,$4)",
            [rifa, premio, uuid, juegoEsperado],
          );
          await q("select confirmar_presentacion_sorteo($1,$2)", [
            rifa,
            e.id_extraccion,
          ]);
        }
        await q("select finalizar_sorteo($1)", [rifa]);
        assert.equal(
          await uno(
            "select juego_sorteo from vw_historial_ganadores where id_rifa=$1",
            [rifa],
          ),
          juegoEsperado,
        );
      }
    },
  );
}
