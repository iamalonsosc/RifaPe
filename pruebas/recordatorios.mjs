import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function probarRecordatorios(t, { q, uno, otra, admin }) {
  await t.test(
    "Cobros de reservas y recordatorios privados, históricos e idempotentes",
    async () => {
      const persona = await uno(
        "select guardar_persona('Participante de recordatorios')",
      );
      const rifa = await uno(
        "select guardar_rifa('Cobranza de prueba',25,5,now(),'numero')",
      );
      const ns = await q(
        "select id_numero_rifa from numero_rifa where id_rifa=$1 order by numero",
        [rifa],
      );
      const reservar = (i, vencer) =>
        uno("select reservar_numeros($1,$2,array[$3::uuid],$4)", [
          rifa,
          persona,
          ns[i].id_numero_rifa,
          vencer,
        ]);
      const reserva = await reservar(0, null);
      const otraReserva = await reservar(
        1,
        new Date(Date.now() + 24 * 3600000).toISOString(),
      );
      const vigente = async (r) =>
        (
          await q("select * from vw_cobros_reserva where id_reserva=$1", [r])
        )[0];
      const confirmar = "select confirmar_recordatorio_pago($1,$2,$3,$4,$5)";
      const primera = [
        randomUUID(),
        reserva,
        null,
        25,
        "Saldo pendiente S/ 25.00",
      ];
      const saldo = await vigente(reserva);
      assert.equal(Number(saldo.total), 25);
      assert.equal(Number(saldo.abonado), 0);
      assert.deepEqual(saldo.numeros, [1]);
      assert.equal((await vigente(otraReserva)).id_persona, persona);
      await assert.rejects(
        q(confirmar, [randomUUID(), reserva, null, 24, "Saldo incorrecto"]),
        /cambiaron/,
      );
      await assert.rejects(
        q("insert into recordatorio_pago(id_recordatorio) values($1)", [
          randomUUID(),
        ]),
        /permission denied/,
      );

      await otra.query("reset role");
      await otra.query("set role authenticated");
      await otra.query("select set_config('request.jwt.claim.sub',$1,false)", [
        admin,
      ]);
      const resultados = await Promise.all([
        uno(confirmar, primera),
        otra.query(confirmar, primera),
      ]);
      assert.equal(resultados[0], primera[0]);
      assert.equal(Object.values(resultados[1].rows[0])[0], primera[0]);
      assert.equal(
        await uno(
          "select count(*) from recordatorio_pago where id_reserva=$1",
          [reserva],
        ),
        "1",
      );
      assert.equal(Number((await vigente(reserva)).saldo), 25);

      const venta = await uno(
        "select registrar_venta($1,$2,array[$3::uuid],$4)",
        [rifa, persona, ns[0].id_numero_rifa, reserva],
      );
      await q("select confirmar_pago($1,10,'efectivo',null,$2)", [
        venta,
        randomUUID(),
      ]);
      assert.equal((await vigente(reserva)).id_venta, venta);
      assert.equal(Number((await vigente(reserva)).saldo), 15);
      assert.equal(Number((await vigente(reserva)).abonado), 10);
      assert.equal(await uno(confirmar, primera), primera[0]);
      const segunda = [
        randomUUID(),
        reserva,
        venta,
        15,
        "Saldo pendiente S/ 15.00",
      ];
      assert.equal(await uno(confirmar, segunda), segunda[0]);
      await assert.rejects(
        q(confirmar, [...segunda.slice(0, 4), "Otro texto"]),
        /otros datos/,
      );

      await q("select confirmar_pago($1,15,'efectivo',null,$2)", [
        venta,
        randomUUID(),
      ]);
      assert.equal(await vigente(reserva), undefined);
      await assert.rejects(
        q(confirmar, [randomUUID(), reserva, venta, 15, "Saldo anterior"]),
        /cambiaron/,
      );
      assert.equal(await uno(confirmar, segunda), segunda[0]);
      await q("select liberar_reserva($1)", [otraReserva]);
      assert.equal(await vigente(otraReserva), undefined);
      const guardados = await q(
        "select saldo_recordado,canal,id_perfil from recordatorio_pago where id_reserva=$1 order by saldo_recordado",
        [reserva],
      );
      assert.deepEqual(
        guardados.map((r) => [Number(r.saldo_recordado), r.canal, r.id_perfil]),
        [
          [15, "WhatsApp", admin],
          [25, "WhatsApp", admin],
        ],
      );
      assert.equal(Number(await uno("select cobro_vigente($1)", [venta])), 25);

      try {
        await q("select set_config('request.jwt.claim.sub',$1,false)", [
          randomUUID(),
        ]);
        assert.equal(
          await uno(
            "select count(*) from recordatorio_pago where id_reserva=$1",
            [reserva],
          ),
          "0",
        );
        assert.equal(await vigente(reserva), undefined);
        await assert.rejects(q(confirmar, primera), /Reserva no disponible/);
        await q("set role anon");
        await assert.rejects(
          q("select mensaje from recordatorio_pago"),
          /permission denied/,
        );
        await assert.rejects(
          q("select * from vw_cobros_reserva"),
          /permission denied/,
        );
        await assert.rejects(q(confirmar, primera), /permission denied/);
      } finally {
        await q("reset role");
        await q("set role authenticated");
        await q("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
      }
    },
  );
}
