import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function probarReportes(t, { q, uno, otra, admin, pago, vender }) {
  const crear = (nombre) =>
    uno("select guardar_rifa($1,10,20,now(),'numero')", [nombre]);
  const datos = (id, estado = null) =>
    uno("select fuentes_reportes($1,$2)", [id, estado]);
  const ids = (id) =>
    q(
      "select id_numero_rifa from numero_rifa where id_rifa=$1 order by numero",
      [id],
    ).then((n) => n.map((f) => f.id_numero_rifa));
  const compromiso =
    "select gestionar_compromiso_devolucion($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)";
  const salida = "select registrar_devolucion_operacion($1,$2,$3,$4,$5,$6,$7)";
  const gasto = "select gestionar_gasto_rifa($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)";
  const registrar = (
    v,
    modalidad,
    importe,
    { cancelar = true, efectuar = false, solicitud = randomUUID() } = {},
  ) =>
    q(compromiso, [
      v,
      solicitud,
      "Acuerdo con participante",
      modalidad,
      importe,
      cancelar,
      efectuar ? new Date() : null,
      efectuar ? "transferencia" : null,
      "Referencia",
      null,
    ]);
  const abono = (v, importe, id = randomUUID()) => [
    v,
    id,
    importe,
    new Date(),
    "yape",
    "001",
    null,
  ];
  let rifa;

  await t.test(
    "Conciliación de solo lectura por propietaria con ventas vigentes y dadas de baja",
    async () => {
      const id = await crear("Conciliación de prueba");
      const titular = await uno("select guardar_persona('Titular de prueba')");
      const ns = await ids(id);
      const anterior = await vender(ns.slice(0, 3), id, titular);
      await pago(anterior, 30);
      await registrar(anterior, "parcial", 10);
      const vigente = await vender(ns.slice(0, 3), id, titular);
      await pago(vigente, 30);
      const sql = (await readFile("docs/diagnostico-reportes-05-3.sql", "utf8"))
        .replaceAll("'NOMBRE DE RIFA'", "'CONCILIACIÓN DE PRUEBA'")
        .replaceAll("'participante de ejemplo a'", "'titular de prueba'");
      const [inicio, totales, cronologia] = sql.split(/;\s*\n/);
      await q(inicio);
      try {
        const [p] = await q(totales);
        assert.equal(p.id_persona, titular);
        assert.deepEqual(
          [
            p.numeros_adquiridos,
            p.comprometido_vigente,
            p.neto_historico,
            p.pagado_vigente,
            p.neto_en_bajas,
            p.pendiente_devolver,
          ].map(Number),
          [3, 30, 60, 30, 30, 10],
        );
        const eventos = await q(cronologia);
        assert.equal(
          eventos.filter((e) => e.evento === "Pago o abono confirmado").length,
          2,
        );
        assert.equal(
          eventos.find((e) => e.evento === "Acuerdo de devolución")
            .id_operacion,
          anterior,
        );
        assert.equal(eventos.filter((e) => e.evento === "Alta").length, 2);
      } finally {
        await q("rollback");
      }
    },
  );

  await t.test(
    "Fuentes completas, costo privado y auditoría de gastos",
    async () => {
      rifa = await crear("Finanzas");
      await q(
        "select guardar_premio_con_costo($1,'Sorpresa',1,1,true,null,null,null,null,null,null)",
        [rifa],
      );
      await q(
        "select guardar_premio_con_costo($1,'Donación',2,1,false,null,null,null,null,0,null)",
        [rifa],
      );
      const premio = await uno(
        "select id_premio_rifa from premio_rifa where id_rifa=$1 and orden_sorteo=1",
        [rifa],
      );
      let fuente = await datos(rifa);
      assert.equal(fuente.costos.length, 1);
      assert.equal(fuente.costos[0].costo, 0);
      assert.equal(fuente.premios.length, 2);
      await assert.rejects(
        q("select guardar_costo_premio($1,$2,1.001,null)", [rifa, premio]),
        /dos decimales/,
      );
      await q("select guardar_costo_premio($1,$2,23.56,null)", [rifa, premio]);
      await q("select guardar_costo_premio($1,$2,25.56,'2026-11-29')", [
        rifa,
        premio,
      ]);
      const nuevo = await uno(gasto, [
        rifa,
        null,
        "registro",
        "Transporte",
        "Entrega",
        10.25,
        "2026-11-29",
        null,
        null,
        null,
      ]);
      fuente = await datos(rifa);
      const revision = fuente.historial_gastos[0].id_revision;
      assert.equal(fuente.historial_gastos[0].nuevo.importe, 10.25);
      assert.equal(fuente.costos.at(-1).costo, 25.56);
      await assert.rejects(
        q(gasto, [
          rifa,
          nuevo,
          "edicion",
          "Otros",
          "Entrega",
          20,
          "2026-11-29",
          "",
          "",
          revision,
        ]),
        /motivo/,
      );
      await q(gasto, [
        rifa,
        nuevo,
        "edicion",
        "Otros",
        "Logística",
        20,
        "2026-11-29",
        "Comprobante",
        "Corrección",
        revision,
      ]);
      await assert.rejects(
        q(gasto, [
          rifa,
          nuevo,
          "anulacion",
          null,
          null,
          null,
          null,
          null,
          "Error",
          revision,
        ]),
        /cambió/,
      );
      const ultima = (await datos(rifa)).historial_gastos.at(-1);
      await assert.rejects(
        q(gasto, [
          rifa,
          nuevo,
          "anulacion",
          null,
          null,
          null,
          null,
          null,
          "",
          ultima.id_revision,
        ]),
        /motivo/,
      );
      await q(gasto, [
        rifa,
        nuevo,
        "anulacion",
        null,
        null,
        null,
        null,
        null,
        "Reembolso externo",
        ultima.id_revision,
      ]);
      fuente = await datos(rifa);
      assert.deepEqual(
        fuente.historial_gastos.map((h) => h.accion),
        ["registro", "edicion", "anulacion"],
      );
      assert.equal(fuente.historial_gastos[1].anterior.importe, 10.25);
      assert.equal(fuente.historial_gastos[2].nuevo.estado, "anulado");
      await assert.rejects(
        q(gasto, [
          rifa,
          nuevo,
          "edicion",
          "Otros",
          "Cambio",
          25,
          "2026-11-29",
          null,
          "Corrección",
          fuente.historial_gastos[2].id_revision,
        ]),
        /anulado/,
      );
      await q("select configurar_disponibilidad($1,true)", [rifa]);
      const token = await uno(
        "select token_disponibilidad from rifa where id_rifa=$1",
        [rifa],
      );
      await q("set role service_role");
      try {
        const publico = await uno("select consultar_disponibilidad($1)", [
          token,
        ]);
        assert.ok(publico);
        assert.doesNotMatch(
          JSON.stringify(publico),
          /25\.56|costo|fecha_adquisicion|gast[oa]/i,
        );
      } finally {
        await q("set role authenticated");
      }
      assert.deepEqual((await datos(rifa, "terminada")).rifas, []);
      assert.equal((await datos(rifa, "activa")).rifas[0].id_rifa, rifa);
    },
  );

  await t.test(
    "Devoluciones completas, parciales, pendientes y sin devolución",
    async () => {
      const numeros = await ids(rifa);
      const casos = [
        ["completa", null, 20, true],
        ["parcial", 10, 10, true],
        ["sin_devolucion", null, 0, false],
        ["parcial", 30, 0, false],
      ];
      const operaciones = [];
      for (const [
        i,
        [modalidad, importe, esperado, efectuar],
      ] of casos.entries()) {
        const n = i * 5;
        const v = await vender(numeros.slice(n, n + 5), rifa);
        await pago(v, i === 3 ? 50 : 20);
        await registrar(v, modalidad, importe, { efectuar });
        operaciones.push(v);
        assert.equal(
          await uno("select estado from venta where id_venta=$1", [v]),
          "cancelada",
        );
        assert.equal(
          await uno("select count(*) from pago where id_venta=$1", [v]),
          "1",
        );
        assert.equal(
          await uno(
            "select coalesce(sum(m.importe),0)::int from movimiento_devolucion m join compromiso_devolucion c on c.id_revision=m.id_compromiso where c.id_venta=$1",
            [v],
          ),
          esperado,
        );
      }
      const fuente = await datos(rifa);
      assert.equal(fuente.pagos.length, 4);
      assert.equal(fuente.desembolsos.length, 2);
      assert.equal(fuente.devoluciones.length, 0);
      assert.equal(
        await uno(
          "select por_devolver::int from vw_estados_rifa where id_rifa=$1",
          [rifa],
        ),
        30,
      );
      const sin = operaciones[2];
      await assert.rejects(q(salida, abono(sin, 1)), /pendiente/);
      await registrar(sin, "parcial", 15, { cancelar: false });
      assert.equal(
        (await datos(rifa)).compromisos.filter((c) => c.id_venta === sin)
          .length,
        2,
      );
      await assert.rejects(
        registrar(sin, "parcial", 10, { cancelar: false }),
        /ampliar/,
      );
      const activa = await vender([numeros[0]], rifa);
      await assert.rejects(
        registrar(activa, "completa", null),
        /carece de dinero/,
      );
      assert.equal(
        await uno("select estado from venta where id_venta=$1", [activa]),
        "pendiente",
      );
      await q("select cancelar_venta($1,'Sin abonos')", [activa]);
    },
  );

  await t.test(
    "Idempotencia, concurrencia y rechazo atómico de una devolución",
    async () => {
      const id = await crear("Reembolsos en partes");
      const numeros = await ids(id);
      const v = await vender(numeros.slice(0, 5), id);
      await pago(v, 50);
      const solicitud = randomUUID();
      await registrar(v, "parcial", 40, { solicitud });
      await registrar(v, "parcial", 40, { solicitud });
      await assert.rejects(
        registrar(v, "parcial", 39, { solicitud }),
        /otros datos/,
      );
      assert.equal((await datos(id)).compromisos.length, 1);
      const primera = abono(v, 10);
      await q(salida, primera);
      await q(salida, primera);
      await assert.rejects(q(salida, abono(v, 30.01)), /importe pendiente/);
      await assert.rejects(q(salida, abono(v, 0)), /importe válido/);
      await q(salida, abono(v, 15));
      const simultaneas = await Promise.allSettled([
        q(salida, abono(v, 15)),
        otra.query(salida, abono(v, 15)),
      ]);
      assert.equal(
        simultaneas.filter((r) => r.status === "fulfilled").length,
        1,
      );
      const fuente = await datos(id);
      assert.equal(fuente.desembolsos.length, 3);
      assert.equal(
        fuente.desembolsos.reduce((s, m) => s + m.importe, 0),
        40,
      );
      assert.equal(fuente.pagos[0].importe, 50);
      assert.equal(
        await uno(
          "select por_devolver::int from vw_estados_rifa where id_rifa=$1",
          [id],
        ),
        0,
      );
      const otraVenta = await vender(numeros.slice(5, 10), id);
      await pago(otraVenta, 25);
      await assert.rejects(registrar(otraVenta, "parcial", 25.01), /menor/);
      assert.equal(
        await uno("select estado from venta where id_venta=$1", [otraVenta]),
        "pendiente",
      );
      assert.equal((await datos(id)).compromisos.length, 1);
      await q("select set_config('request.jwt.claim.sub',$1,false)", [
        randomUUID(),
      ]);
      try {
        assert.deepEqual((await datos(id)).rifas, []);
        await assert.rejects(
          registrar(otraVenta, "completa", null),
          /Operación inválida/,
        );
        assert.deepEqual(await q("select * from movimiento_devolucion"), []);
        assert.deepEqual(await q("select * from costo_premio_historial"), []);
        await q("set role anon");
        await assert.rejects(datos(id), /permission denied/);
        for (const tabla of [
          "gasto_rifa",
          "historial_gasto_rifa",
          "compromiso_devolucion",
          "movimiento_devolucion",
          "costo_premio_historial",
        ])
          await assert.rejects(
            q("select * from " + tabla),
            /permission denied/,
          );
      } finally {
        await q("set role authenticated");
        await q("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
      }
    },
  );

  await t.test(
    "Reportes de una rifa finalizada y fuentes de más de mil pagos",
    async () => {
      const id = await crear("Volumen de reportes");
      const numeros = await ids(id);
      const v = await vender(numeros, id);
      await q(
        "select confirmar_pago($1,0.01,'yape') from generate_series(1,1005)",
        [v],
      );
      await pago(v, 189.95);
      assert.equal((await datos(id)).pagos.length, 1006);
      await q(
        "select guardar_premio_con_prioridad($1,'Premio',1,1,false,null,null,null,null)",
        [id],
      );
      const premio = await uno(
        "select id_premio_rifa from premio_rifa where id_rifa=$1",
        [id],
      );
      await q("select iniciar_sorteo($1)", [id]);
      await q("select abrir_participantes_premio($1,$2)", [id, premio]);
      await q("select extraer_numero_sorteo($1,$2,1,$3)", [
        id,
        premio,
        randomUUID(),
      ]);
      await q("select finalizar_sorteo($1)", [id]);
      const original = (await datos(id)).extracciones;
      assert.equal(original.length, 1);
      assert.equal(original[0].es_ganadora, true);
      await q("select guardar_costo_premio($1,$2,60,null)", [id, premio]);
      const args = [
        id,
        null,
        "registro",
        "Comisiones",
        "Gestión",
        5.25,
        "2026-11-29",
        null,
        null,
        null,
        randomUUID(),
      ];
      assert.equal(
        await uno(gasto.replace("$10)", "$10,$11)"), args),
        await uno(gasto.replace("$10)", "$10,$11)"), args),
      );
      const final = await datos(id, "terminada");
      assert.deepEqual(final.extracciones, original);
      assert.equal(final.costos[0].costo, 60);
      assert.equal(final.gastos.length, 1);
      assert.equal(final.pagos.length, 1006);
      assert.equal(final.comercial.rifas[0].disponibles, 0);
      assert.equal(
        final.comercial.operaciones[v].versiones[20].cotizacion.total,
        200,
      );
    },
  );
  await t.test(
    "Rendimiento comercial de 100 números y acceso por propietaria",
    async () => {
      const guardar = (id, lista) =>
        uno(
          "select guardar_rifa_ofertas('Caso comercial',10,100,now(),'numero',null,null,$1,$2)",
          [id, JSON.stringify(lista)],
        );
      const oferta = { cantidad: 3, precio: 25, activa: true };
      const id = await guardar(null, []);
      const ns = await ids(id);
      const vacia = await datos(id);
      assert.equal(vacia.comercial.rifas[0].disponibles, 100);
      assert.deepEqual(vacia.comercial.operaciones, {});
      const normal = await vender(ns.slice(0, 80), id);
      await pago(normal, 800);
      await guardar(id, [oferta]);
      const paquete = await vender(ns.slice(80, 89), id);
      await pago(paquete, 75);
      // Cambiar o desactivar las ofertas actuales no modifica el paquete pactado.
      await guardar(id, [
        { ...oferta, precio: 23 },
        { cantidad: 6, precio: 47, activa: true },
      ]);
      await q("select guardar_premio($1,'Premio comercial',1,1,false)", [id]);
      const premio = await uno(
        "select id_premio_rifa from premio_rifa where id_rifa=$1",
        [id],
      );
      await q("select guardar_costo_premio($1,$2,350,null)", [id, premio]);
      await q("select configurar_ventas_sorteo($1,true,5)", [id]);
      assert.equal((await datos(id)).comercial.rifas[0].precio_en_vivo, null);
      await q("select configurar_incorporacion_ventas_sorteo($1,'inmediata')", [
        id,
      ]);
      const activa = await datos(id);
      assert.deepEqual(activa.comercial.rifas[0].ofertas, [
        { cantidad: 3, precio: 23 },
      ]);
      assert.equal(activa.comercial.rifas[0].precio_en_vivo, 5);
      await q("select iniciar_sorteo($1)", [id]);
      const enVivo = await datos(id);
      assert.equal(enVivo.comercial.rifas[0].admite_ventas, true);
      assert.deepEqual(enVivo.comercial.rifas[0].ofertas, []);
      await q("select cambiar_apertura_ventas($1,false)", [id]);
      assert.equal((await datos(id)).comercial.rifas[0].admite_ventas, false);
      await q("select cambiar_apertura_ventas($1,true)", [id]);
      const vivo = await vender(ns.slice(89, 99), id);
      await pago(vivo, 50);
      await q("select abrir_participantes_premio($1,$2)", [id, premio]);
      await q("select extraer_numero_sorteo($1,$2,1,$3)", [
        id,
        premio,
        randomUUID(),
      ]);
      await q("select finalizar_sorteo($1)", [id]);
      const final = await datos(id);
      const c = final.comercial;
      assert.equal(c.rifas[0].precio_cierre, 10);
      assert.equal(c.rifas[0].admite_ventas, false);
      assert.equal(c.rifas[0].disponibles, 1);
      assert.equal(c.operaciones[normal].versiones[80].cotizacion.total, 800);
      assert.deepEqual(c.operaciones[paquete].versiones[9].cotizacion, {
        total: 75,
        ofertas: [{ cantidad: 3, precio: 25, veces: 3 }],
      });
      assert.deepEqual(
        [
          c.operaciones[vivo].modalidad,
          c.operaciones[vivo].precio_normal,
          c.operaciones[vivo].precio_en_vivo,
        ],
        ["vivo", 10, 5],
      );
      assert.equal(
        final.pagos.reduce((total, p) => total + p.importe, 0),
        925,
      );
      assert.equal(final.costos[0].costo, 350);
      await q("select set_config('request.jwt.claim.sub',$1,false)", [
        randomUUID(),
      ]);
      try {
        assert.deepEqual((await datos(id)).comercial, {
          rifas: [],
          operaciones: {},
        });
        await q("set role anon");
        await assert.rejects(
          q("select fuentes_comerciales_reportes($1,null)", [id]),
          /permission denied/,
        );
        await assert.rejects(
          q("select fuentes_reportes($1,null)", [id]),
          /permission denied/,
        );
      } finally {
        await q("set role authenticated");
        await q("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
      }
    },
  );

  await t.test(
    "Cotizaciones pactadas de reservas, conversiones y ajustes parciales",
    async () => {
      const guardar = (id, precio, ofertas) =>
        uno(
          "select guardar_rifa_ofertas('Cotizaciones trazables',$1,20,now(),'numero',null,null,$2,$3)",
          [precio, id, JSON.stringify(ofertas)],
        );
      const id = await guardar(null, 10, [
        { cantidad: 3, precio: 25, activa: true },
      ]);
      const ns = await ids(id);
      const mixta = await vender(ns.slice(0, 4), id);
      const persona = await uno(
        "select id_persona from venta where id_venta=$1",
        [mixta],
      );
      const reserva = await uno("select reservar_numeros($1,$2,$3,null)", [
        id,
        persona,
        ns.slice(4, 7),
      ]);
      await guardar(id, 12, []);
      const fuente = (await datos(id)).comercial;
      assert.equal(fuente.rifas[0].precio_normal, 12);
      assert.equal(fuente.operaciones[mixta].precio_normal, 10);
      assert.deepEqual(fuente.operaciones[mixta].versiones[4].cotizacion, {
        total: 35,
        ofertas: [{ cantidad: 3, precio: 25, veces: 1 }],
      });
      assert.equal(
        fuente.operaciones[reserva].versiones[3].cotizacion.total,
        25,
      );
      const retirar = await uno(
        "select id_detalle_venta from detalle_venta where id_venta=$1 and id_numero_rifa=$2",
        [mixta, ns[3]],
      );
      await q(
        "select ajustar_numeros_venta($1,$2,true,'Ajuste comercial',25,0)",
        [mixta, [retirar]],
      );
      const ajustada = (await datos(id)).comercial.operaciones[mixta];
      assert.equal(ajustada.versiones[4].cotizacion.total, 35);
      assert.equal(ajustada.versiones[3].cotizacion.total, 25);
      assert.equal(Object.keys(ajustada.versiones[3].valores).length, 3);
      await pago(mixta, 25);
      await q("select guardar_premio($1,'Premio',1,1,false)", [id]);
      await q("select configurar_ventas_sorteo($1,true,5)", [id]);
      await q("select iniciar_sorteo($1)", [id]);
      const conversion = await uno("select registrar_venta($1,$2,$3,$4)", [
        id,
        persona,
        ns.slice(4, 7),
        reserva,
      ]);
      const pactada = (await datos(id)).comercial.operaciones[conversion];
      assert.equal(pactada.modalidad, "normal");
      assert.equal(pactada.precio_normal, 10);
      assert.equal(pactada.precio_en_vivo, null);
      assert.equal(pactada.versiones[3].cotizacion.total, 25);
    },
  );
}
