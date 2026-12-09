-- Ejecutar las dos lecturas con la identidad autenticada de la propietaria.
-- Alcance: todo el historial hasta la consulta. auth.uid() debe ser esa cuenta.
-- Sustituir los nombres de ejemplo en ambas lecturas.
begin transaction isolation level repeatable read read only;

-- Conciliación de los dos casos y de otros participantes cuyo neto exceda
-- el compromiso en esa misma rifa. Conservar los UUID para distinguir homónimos.
with rifas as materialized (
  select id_rifa, nombre, estado, mantener_reservas_despues_sorteo
  from public.rifa where id_perfil = auth.uid() and upper(trim(nombre)) = 'NOMBRE DE RIFA'
), ventas as (
  select v.*, r.estado estado_rifa, r.mantener_reservas_despues_sorteo,
    coalesce((select sum(p.importe) from public.pago p where p.id_venta = v.id_venta and p.estado = 'confirmado' and p.fecha_pago <= statement_timestamp()), 0) bruto,
    coalesce((select sum(d.importe) from public.devolucion d join public.pago p using (id_pago)
      where p.id_venta = v.id_venta and p.estado = 'confirmado' and d.estado = 'realizada' and d.fecha_devolucion <= statement_timestamp()), 0) devuelto_anterior,
    coalesce((select sum(d.importe) from public.devolucion d join public.pago p using (id_pago)
      where p.id_venta = v.id_venta and p.estado = 'confirmado' and d.estado = 'pendiente'), 0) pendiente_anterior,
    coalesce((select c.importe from public.compromiso_devolucion c where c.id_venta = v.id_venta
      and c.fecha_registro <= statement_timestamp() order by c.id_revision desc limit 1), 0) acordado,
    coalesce((select sum(m.importe) from public.movimiento_devolucion m join public.compromiso_devolucion c on c.id_revision = m.id_compromiso
      where c.id_venta = v.id_venta and m.fecha_efectiva <= statement_timestamp()), 0) desembolsado
  from public.venta v join rifas r using (id_rifa) where v.fecha_venta <= statement_timestamp()
), importes as (
  select v.*, bruto - devuelto_anterior - desembolsado neto,
    pendiente_anterior + greatest(0, acordado - desembolsado) pendiente_devolver
  from ventas v
), operaciones as (
  select id_rifa, id_persona, id_venta id, estado <> 'cancelada' vigente,
    estado <> 'cancelada' and not (id_reserva_origen is not null and estado_rifa = 'terminada'
      and mantener_reservas_despues_sorteo and greatest(0,neto-pendiente_anterior) < total) vendida,
    total, bruto, neto, pendiente_devolver
  from importes
  union all
  select s.id_rifa, s.id_persona, s.id_reserva, s.estado = 'activa' and r.estado <> 'anulada'
    and (s.fecha_vencimiento is null or s.fecha_vencimiento > statement_timestamp() or
      (r.estado = 'terminada' and r.mantener_reservas_despues_sorteo)), false,
    case when s.ofertas_pactadas is not null then (public.cotizar_reserva(s.id_reserva)->>'total')::numeric end, 0, 0, 0
  from public.reserva s join rifas r using (id_rifa) where s.fecha_creacion <= statement_timestamp()
), personas as (
  select id_rifa, id_persona, coalesce(sum(total) filter(where vigente), 0) comprometido_vigente,
    sum(bruto) recibido_bruto, sum(bruto-neto) devuelto, sum(neto) neto_historico,
    coalesce(sum(neto) filter(where vigente), 0) pagado_vigente,
    coalesce(sum(neto) filter(where not vigente), 0) neto_en_bajas,
    sum(pendiente_devolver) pendiente_devolver
  from operaciones group by id_rifa, id_persona
)
select p.*, (select count(distinct d.id_numero_rifa) from operaciones o join public.detalle_venta d on d.id_venta = o.id
  where o.id_rifa = p.id_rifa and o.id_persona = p.id_persona and o.vendida and d.estado = 'activo') numeros_adquiridos,
  p.neto_historico - p.comprometido_vigente diferencia_ranking,
  concat_ws(' ', n.nombres, n.apellidos) participante
from personas p join public.persona n using (id_persona)
where lower(trim(concat_ws(' ', n.nombres, n.apellidos))) in ('participante de ejemplo a','participante de ejemplo b')
   or p.neto_historico > p.comprometido_vigente
order by p.id_rifa, p.id_persona;

-- Evidencia del origen, los movimientos y los boletos. La RPC es la misma
-- instantánea por rifa que recibe Reportes. Nunca unir líneas de números a pagos.
with fuentes as materialized (
  select r.id_rifa, public.fuentes_reportes(r.id_rifa,null) datos
  from public.rifa r where r.id_perfil = auth.uid() and upper(trim(r.nombre)) = 'NOMBRE DE RIFA'
), casos as (
  select f.*, p->>'id_persona' persona, concat_ws(' ',p->>'nombres',p->>'apellidos') nombre
  from fuentes f cross join lateral jsonb_array_elements(datos->'personas') p
  where lower(trim(concat_ws(' ',p->>'nombres',p->>'apellidos'))) in ('participante de ejemplo a','participante de ejemplo b')
), operaciones as (
  select c.*, v->>'id_venta' id, 'Venta' tipo, v ficha,
    (select jsonb_agg(l order by (l->>'numero')::int) from jsonb_array_elements(datos->'lineas_venta') l where l->>'id_venta'=v->>'id_venta') numeros
  from casos c cross join lateral jsonb_array_elements(datos->'ventas') v where v->>'id_persona'=c.persona
  union all
  select c.*, s->>'id_reserva', 'Reserva', s,
    (select jsonb_agg(l order by (l->>'numero')::int) from jsonb_array_elements(datos->'lineas_reserva') l where l->>'id_reserva'=s->>'id_reserva')
  from casos c cross join lateral jsonb_array_elements(datos->'reservas') s where s->>'id_persona'=c.persona
), eventos as (
  select o.id_rifa, o.persona, o.nombre, o.id, o.tipo, e.*
  from operaciones o cross join lateral (
    select coalesce(ficha->>'fecha_venta', ficha->>'fecha_creacion')::timestamptz instante, 'Alta' evento,
      ficha || jsonb_build_object('numeros_historicos',numeros,'precios_y_paquetes',datos->'comercial'->'operaciones'->id,
        'importe_original',coalesce((select a->'total_anterior' from jsonb_array_elements(datos->'ajustes') a
          where a->>'id_venta'=id order by (a->>'fecha')::timestamptz, a->>'id_ajuste' limit 1), ficha->'total')) detalle
    union all
    select (ficha->>'fecha_cambio')::timestamptz, 'Cambio de reserva', ficha where ficha->>'fecha_cambio' is not null
    union all
    select (ficha->>'fecha_cancelacion')::timestamptz, 'Baja de venta', ficha where ficha->>'fecha_cancelacion' is not null
    union all
    select (b->>'fecha_emision')::timestamptz, 'Emisión de boleto (estado actual)', b from jsonb_array_elements(datos->'boletos') b
      where b->>'id_venta'=id or (b->>'id_venta' is null and b->>'id_reserva'=id)
    union all
    select (p->>'fecha_pago')::timestamptz, 'Pago o abono confirmado', p from jsonb_array_elements(datos->'pagos') p where p->>'id_venta'=id
    union all
    select (a->>'fecha')::timestamptz, 'Ajuste de venta', a from jsonb_array_elements(datos->'ajustes') a where a->>'id_venta'=id
    union all
    select (d->>'fecha_devolucion')::timestamptz, 'Devolución heredada · ' || (d->>'estado'), d
      from jsonb_array_elements(datos->'devoluciones') d where d->>'id_venta'=id
    union all
    select (c->>'fecha_registro')::timestamptz, 'Acuerdo de devolución', c from jsonb_array_elements(datos->'compromisos') c where c->>'id_venta'=id
    union all
    select (m->>'fecha_efectiva')::timestamptz, 'Devolución efectuada', m from jsonb_array_elements(datos->'desembolsos') m where m->>'id_venta'=id
  ) e
)
select id_rifa, persona id_persona, nombre, id id_operacion, tipo, instante, instante at time zone 'America/Lima' fecha_lima,
  evento, detalle from eventos order by id_rifa, persona, instante nulls last, id, evento, detalle;
rollback;
