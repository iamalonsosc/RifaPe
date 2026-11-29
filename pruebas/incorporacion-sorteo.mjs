import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";

export async function probarActualizacionSorteo({ q, uno, admin, migracion }) {
  await q("begin");
  try {
    await q("set local role authenticated");
    await q("select set_config('request.jwt.claim.sub',$1,true)", [admin]);
    const persona = await uno("select guardar_persona('Compradora histórica')");
    async function crear(terminada) {
      const id = await uno(
        "select guardar_rifa('Rifa histórica',10,8,now(),'numero')",
      );
      const numeros = (
        await q(
          "select id_numero_rifa from numero_rifa where id_rifa=$1 order by numero",
          [id],
        )
      ).map((n) => n.id_numero_rifa);
      const venta = await uno("select registrar_venta($1,$2,$3)", [
        id,
        persona,
        numeros.slice(0, 4),
      ]);
      await q("select confirmar_pago($1,40,'efectivo')", [venta]);
      await q("select configurar_ventas_sorteo($1,true,5)", [id]);
      await q("select guardar_premio($1,'Premio previo',1,$2,false)", [
        id,
        terminada ? 1 : 3,
      ]);
      if (!terminada)
        await q("select guardar_premio($1,'Premio pendiente',2,1,false)", [id]);
      const premio = await uno(
        "select id_premio_rifa from premio_rifa where id_rifa=$1 order by orden_sorteo limit 1",
        [id],
      );
      await q("select iniciar_sorteo($1)", [id]);
      const [primera] = await q(
        "select * from extraer_numero_sorteo($1,$2,1,$3)",
        [id, premio, randomUUID()],
      );
      if (terminada) await q("select finalizar_sorteo($1)", [id]);
      const historial = () =>
        q("select * from vw_historial_ganadores where id_rifa=$1", [id]);
      return { id, premio, primera, numeros, historial };
    }
    const terminada = await crear(true);
    const enCurso = await crear(false);
    const historialAntes = await terminada.historial();
    await q("reset role");
    await q(migracion.replace(/^begin;/i, "").replace(/commit;\s*$/i, ""));
    await q("set local role authenticated");
    assert.deepEqual(await terminada.historial(), historialAntes);
    for (const { primera } of [terminada, enCurso])
      assert.deepEqual(
        await uno(
          "select numeros_elegibles from extraccion_sorteo where id_extraccion=$1",
          [primera.id_extraccion],
        ),
        primera.numeros_elegibles,
      );
    assert.equal(
      await uno(
        "select incorporacion_ventas_sorteo from rifa where id_rifa=$1",
        [enCurso.id],
      ),
      "siguiente_premio",
    );
    const venta = await uno("select registrar_venta($1,$2,$3)", [
      enCurso.id,
      persona,
      [enCurso.numeros[4]],
    ]);
    await q("select confirmar_pago($1,5,'efectivo')", [venta]);
    const candidatos = await uno("select resumen_candidatos($1,$2)", [
      enCurso.id,
      enCurso.premio,
    ]);
    assert.equal(candidatos.participantes_bloqueados, true);
    assert.deepEqual(
      candidatos.muestra,
      enCurso.primera.numeros_elegibles.filter(
        (n) => enCurso.numeros[n - 1] !== enCurso.primera.id_numero_rifa,
      ),
    );
    const [segunda] = await q(
      "select * from extraer_numero_sorteo($1,$2,2,$3)",
      [enCurso.id, enCurso.premio, randomUUID()],
    );
    assert.deepEqual(segunda.numeros_elegibles, candidatos.muestra);
    assert.deepEqual(await terminada.historial(), historialAntes);
  } finally {
    await q("rollback");
  }
}

export async function probarIncorporacionSorteo(t, { q, uno, otra }) {
  const titular = (nombre) => uno("select guardar_persona($1)", [nombre]);
  const persona = await titular("Compradora en vivo");
  const invitada = await titular("Otra compradora en vivo");
  const configurar = (id, modalidad) =>
    q("select configurar_incorporacion_ventas_sorteo($1,$2)", [id, modalidad]);
  const modalidadDe = (id) =>
    uno("select incorporacion_ventas_sorteo from rifa where id_rifa=$1", [id]);
  const sqlExtraer = "select * from extraer_numero_sorteo($1,$2,$3,$4)";
  const sqlVenta = "select registrar_venta_cotizada($1,$2,$3,$4)";
  const sqlResumen = "select resumen_candidatos($1,$2)";

  async function preparar({
    modalidad,
    rondas = [3, 1],
    iniciales = 5,
    saldo = false,
    regla = "numero",
  } = {}) {
    const id = await uno(
      "select guardar_rifa('Rifa en vivo de prueba',10,100,now(),$1)",
      [regla],
    );
    const numeros = (
      await q(
        "select id_numero_rifa from numero_rifa where id_rifa=$1 order by numero",
        [id],
      )
    ).map((n) => n.id_numero_rifa);
    const vender = (numero, comprador = persona) =>
      uno(sqlVenta, [id, comprador, [numeros[numero - 1]], 5]);
    const pagar = (venta, total = 5) =>
      q("select confirmar_pago($1,$2,'efectivo')", [venta, total]);
    const reservar = (numero) =>
      uno("select reservar_numeros($1,$2,$3,null)", [
        id,
        invitada,
        [numeros[numero - 1]],
      ]);
    const ventaInicial = await uno("select registrar_venta($1,$2,$3)", [
      id,
      persona,
      numeros.slice(0, iniciales),
    ]);
    await pagar(ventaInicial, iniciales * 10);
    for (const [i, ronda] of rondas.entries())
      await q("select guardar_premio($1,'Premio de prueba',$2,$3,false)", [
        id,
        i + 1,
        ronda,
      ]);
    const premios = (
      await q(
        "select id_premio_rifa from premio_rifa where id_rifa=$1 order by orden_sorteo",
        [id],
      )
    ).map((p) => p.id_premio_rifa);
    await q("select configurar_ventas_sorteo($1,true,5)", [id]);
    if (modalidad) await configurar(id, modalidad);
    if (saldo) await q("select configurar_participacion($1,true)", [id]);
    const resumen = (i = 0) => uno(sqlResumen, [id, premios[i]]);
    const abrir = (i) =>
      q("select abrir_participantes_premio($1,$2)", [id, premios[i]]);
    const iniciar = () => q("select iniciar_sorteo($1)", [id]);
    const extraer = async (orden, i = 0, solicitud = randomUUID()) =>
      (await q(sqlExtraer, [id, premios[i], orden, solicitud]))[0];
    return {
      id,
      numeros,
      premios,
      pagar,
      vender,
      reservar,
      resumen,
      abrir,
      iniciar,
      extraer,
    };
  }

  async function confirmarParticipacion(venta, numero, participacion) {
    assert.deepEqual(
      await q(
        "select numero,participacion from participacion_venta_sorteo($1)",
        [venta],
      ),
      [{ numero, participacion }],
    );
  }

  async function esperarBloqueo(cliente) {
    for (let i = 0; i < 100; i++) {
      if (
        await uno("select cardinality(pg_blocking_pids($1))>0", [
          cliente.processID,
        ])
      )
        return;
      await esperar(10);
    }
    assert.fail("La segunda conexión debía esperar la transacción de la rifa");
  }

  await t.test(
    "Incorporación inmediata, bloqueo de tres rondas y siguiente premio",
    async () => {
      const r = await preparar({ modalidad: "inmediata", iniciales: 60 });
      const inicial = Array.from({ length: 60 }, (_, i) => i + 1);
      await r.iniciar();
      await r.abrir(0);
      assert.equal((await r.resumen()).participantes_bloqueados, false);
      assert.deepEqual((await r.resumen()).muestra, inicial);

      const antes = await r.vender(61);
      await confirmarParticipacion(antes, 61, "sin_pago");
      assert.equal((await r.resumen()).numeros, 60);
      await r.pagar(antes);
      await confirmarParticipacion(antes, 61, "actual");
      const previo = [...inicial, 61];
      assert.deepEqual((await r.resumen()).muestra, previo);

      const primera = await r.extraer(1);
      assert.deepEqual(primera.numeros_elegibles, previo);
      assert.equal(primera.es_ganadora, false);
      const durante = await r.vender(62);
      await r.pagar(durante);
      await confirmarParticipacion(durante, 62, "siguiente");
      await r.abrir(0);
      const recarga = (await otra.query(sqlResumen, [r.id, r.premios[0]]))
        .rows[0].resumen_candidatos;
      assert.equal(recarga.participantes_bloqueados, true);
      assert.equal(recarga.numeros, 60);
      assert.deepEqual(
        recarga.muestra,
        previo.filter((n) => r.numeros[n - 1] !== primera.id_numero_rifa),
      );

      const segunda = await r.extraer(2);
      assert.deepEqual(segunda.numeros_elegibles, recarga.muestra);
      assert.equal(segunda.es_ganadora, false);
      const entreRondas = await r.vender(63);
      await r.pagar(entreRondas);
      await confirmarParticipacion(entreRondas, 63, "siguiente");
      const tercera = await r.extraer(3);
      assert.equal(tercera.es_ganadora, true);
      assert.deepEqual(
        tercera.numeros_elegibles,
        recarga.muestra.filter(
          (n) => r.numeros[n - 1] !== segunda.id_numero_rifa,
        ),
      );
      const ganador = r.numeros.indexOf(tercera.id_numero_rifa) + 1;
      const historial = () =>
        q(
          "select * from vw_historial_ganadores where id_rifa=$1 order by orden_sorteo",
          [r.id],
        );
      const [resultado] = await historial();
      assert.equal(resultado.numero, ganador);

      await r.abrir(1);
      const siguiente = await r.resumen(1);
      assert.equal(siguiente.participantes_bloqueados, false);
      assert.deepEqual(
        siguiente.muestra,
        [...previo, 62, 63].filter((n) => n !== ganador),
      );
      await r.extraer(1, 1);
      assert.deepEqual((await historial())[0], resultado);
      assert.deepEqual(
        await uno(
          "select numeros_elegibles from extraccion_sorteo where id_extraccion=$1",
          [primera.id_extraccion],
        ),
        previo,
      );
    },
  );

  await t.test(
    "Configuración por rifa, modo siguiente y rechazo en el último premio",
    async () => {
      const r = await preparar({ rondas: [1, 1], saldo: true });
      const a = await preparar({
        modalidad: "inmediata",
        rondas: [2],
        saldo: true,
      });
      const reserva = await r.reservar(65);
      assert.equal(await modalidadDe(r.id), "siguiente_premio");
      assert.equal(await modalidadDe(a.id), "inmediata");
      await r.iniciar();
      await r.abrir(0);
      await assert.rejects(configurar(r.id, "inmediata"), /inici/);
      const confirmacion = await q(
        "select * from registrar_venta_en_vivo_cotizada($1,$2,$3,5)",
        [r.id, persona, [r.numeros[60]]],
      );
      assert.deepEqual(confirmacion, [
        { numero: 61, participacion: "siguiente" },
      ]);
      const venta = await uno(
        "select id_venta from detalle_venta where id_numero_rifa=$1",
        [r.numeros[60]],
      );
      assert.deepEqual((await r.resumen()).muestra, [1, 2, 3, 4, 5, 65]);
      await r.abrir(0);
      assert.deepEqual((await r.resumen()).muestra, [1, 2, 3, 4, 5, 65]);
      const primera = await r.extraer(1);
      assert.deepEqual(primera.numeros_elegibles, [1, 2, 3, 4, 5, 65]);
      const antesDeMostrar = await r.vender(62);
      await confirmarParticipacion(antesDeMostrar, 62, "siguiente");

      await r.abrir(1);
      const ultimo = await r.resumen(1);
      assert.equal(ultimo.participantes_bloqueados, false);
      assert.equal(ultimo.puede_vender, false);
      assert.match(ultimo.motivo_venta, /premio/i);
      assert.ok(ultimo.muestra.includes(61));
      assert.ok(ultimo.muestra.includes(62));
      await assert.rejects(r.vender(63), /premio/i);
      await assert.rejects(r.reservar(63), /premio/i);
      const convertida = await uno(
        "select registrar_venta_cotizada($1,$2,$3,10,$4)",
        [r.id, invitada, [r.numeros[64]], reserva],
      );
      await r.pagar(convertida, 10);
      assert.deepEqual((await r.resumen(1)).muestra, ultimo.muestra);
      await r.pagar(venta);

      await a.iniciar();
      await a.abrir(0);
      assert.equal((await a.resumen()).puede_vender, true);
      const cargo = await a.vender(61);
      await a.extraer(1);
      assert.equal((await a.resumen()).participantes_bloqueados, true);
      assert.equal((await a.resumen()).puede_vender, false);
      await assert.rejects(a.vender(62), /premio/i);
      await assert.rejects(a.reservar(62));
      await a.pagar(cargo);
      assert.equal((await a.extraer(2)).es_ganadora, true);
    },
  );

  await t.test(
    "Deudas, reservas y cancelaciones mantienen el conjunto y el titular congelados",
    async () => {
      const r = await preparar({ modalidad: "inmediata", saldo: true });
      const reserva = await r.reservar(61);
      await r.iniciar();
      const pendiente = await r.vender(62);
      const cancelable = await r.vender(63);
      await r.pagar(pendiente, 2);
      assert.deepEqual(
        (await r.resumen()).muestra,
        [1, 2, 3, 4, 5, 61, 62, 63],
      );
      const primera = await r.extraer(1);
      await q("select liberar_reserva($1)", [reserva]);
      await assert.rejects(
        q("select cancelar_venta($1,'Prueba de cancelación')", [cancelable]),
        /inici/,
      );
      await r.pagar(pendiente, 3);
      const reemplazo = await r.vender(61);
      await confirmarParticipacion(reemplazo, 61, "siguiente");
      const segunda = await r.extraer(2);
      const tercera = await r.extraer(3);
      for (const [actual, previa] of [
        [segunda, primera],
        [tercera, segunda],
      ]) {
        assert.deepEqual(
          actual.numeros_elegibles,
          previa.numeros_elegibles.filter(
            (n) => r.numeros[n - 1] !== previa.id_numero_rifa,
          ),
        );
        if (actual.id_numero_rifa === r.numeros[60])
          assert.equal(actual.id_persona, invitada);
      }
      await r.abrir(1);
      assert.equal(
        (await r.resumen(1)).muestra.includes(63),
        tercera.id_numero_rifa !== r.numeros[62],
      );
    },
  );

  await t.test(
    "La exclusión por persona abarca compras nuevas de quien ya ganó",
    async () => {
      const r = await preparar({
        modalidad: "inmediata",
        saldo: true,
        regla: "persona",
        rondas: [1, 1],
      });
      await r.reservar(61);
      await r.iniciar();
      const ganador = await r.extraer(1);
      const otraPersona = ganador.id_persona === persona ? invitada : persona;
      await r.abrir(1);
      const ventaGanador = await r.vender(62, ganador.id_persona);
      const ventaOtra = await r.vender(63, otraPersona);
      await confirmarParticipacion(ventaGanador, 62, "excluido");
      await confirmarParticipacion(ventaOtra, 63, "actual");
      const muestra = (await r.resumen(1)).muestra;
      assert.ok(!muestra.includes(62));
      assert.ok(muestra.includes(63));
      assert.equal(muestra.includes(61), ganador.id_persona !== invitada);
      assert.equal(muestra.includes(1), ganador.id_persona !== persona);
      assert.equal((await r.extraer(1, 1)).id_persona, otraPersona);
    },
  );

  await t.test(
    "Ventas y extracción se serializan en ambos órdenes y el doble clic no duplica",
    async () => {
      for (const ventaPrimero of [true, false]) {
        const r = await preparar({ modalidad: "inmediata", saldo: true });
        await r.iniciar();
        const solicitud = randomUUID();
        const primera = [r.id, r.premios[0], 1, solicitud];
        const venta = [r.id, persona, [r.numeros[60]], 5];
        let pendiente, extraccion;
        await q("begin");
        try {
          if (ventaPrimero) {
            await uno(sqlVenta, venta);
            pendiente = otra.query(sqlExtraer, primera);
          } else {
            extraccion = await r.extraer(1, 0, solicitud);
            pendiente = otra.query(sqlVenta, venta);
          }
          pendiente.catch(() => {});
          await esperarBloqueo(otra);
          await q("commit");
        } catch (error) {
          await q("rollback");
          await pendiente?.catch(() => {});
          throw error;
        }
        const respuesta = await pendiente;
        if (ventaPrimero) extraccion = respuesta.rows[0];
        assert.equal(extraccion.numeros_elegibles.includes(61), ventaPrimero);
        assert.equal(
          (await otra.query(sqlExtraer, primera)).rows[0].id_extraccion,
          extraccion.id_extraccion,
        );
        await assert.rejects(r.extraer(1), /historial/i);
        assert.equal(
          await uno(
            "select count(*) from extraccion_sorteo where id_premio_rifa=$1",
            [r.premios[0]],
          ),
          "1",
        );
      }
    },
  );
}
