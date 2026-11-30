begin;

create index on public.auditoria(entidad,id_registro,fecha_creacion);

create function public.fuentes_reportes(p_rifa uuid,p_estado text)
returns jsonb language sql stable security invoker set search_path='' as $$
  with rifas as materialized (
    select id_rifa,nombre,estado,fecha_sorteo,fecha_creacion,cantidad_numeros,mantener_reservas_despues_sorteo
    from public.rifa where id_perfil=auth.uid()
      and (p_rifa is null or id_rifa=p_rifa) and (p_estado is null or estado=p_estado)
  ), ventas as materialized (
    select id_venta,id_rifa,id_persona,id_reserva_origen,v.estado,total,fecha_venta,fecha_cancelacion,
      motivo_anulacion,responsable_anulacion,estado_antes_anulacion,durante_sorteo
    from public.venta v join rifas using(id_rifa)
  ), reservas as materialized (
    select s.id_reserva,s.id_rifa,s.id_persona,s.estado,s.fecha_creacion,s.fecha_cambio,s.fecha_vencimiento,
      s.tarifa_heredada,
      case when s.ofertas_pactadas is not null then (public.cotizar_reserva(s.id_reserva)->>'total')::numeric end total
    from public.reserva s join rifas f using(id_rifa)
  ), pagos as materialized (
    select p.id_pago,p.id_venta,p.importe,p.fecha_pago,p.medio_pago,p.referencia,p.id_perfil_registro
    from public.pago p join ventas using(id_venta) where p.estado='confirmado'
  ), devoluciones as materialized (
    select d.id_devolucion,p.id_venta,d.importe,d.estado,d.motivo,d.fecha_devolucion
    from public.devolucion d join pagos p using(id_pago)
  ), premios as materialized (
    select p.id_premio_rifa,p.id_rifa,p.nombre,p.orden_sorteo,p.estado
    from public.premio_rifa p join rifas using(id_rifa)
  ), gastos as materialized (
    select g.* from public.gasto_rifa g join rifas using(id_rifa)
  ), compromisos as materialized (
    select c.id_revision,c.id_venta,c.modalidad,c.importe,c.motivo,c.fecha_registro,c.id_perfil
    from public.compromiso_devolucion c join ventas using(id_venta)
  ), extracciones as materialized (
    select e.id_extraccion,s.id_rifa,e.id_premio_rifa,e.id_persona,n.numero,e.orden_extraccion,
      e.es_ganadora,e.fecha_extraccion,res.fecha_resultado
    from public.extraccion_sorteo e join public.sorteo s using(id_sorteo) join rifas using(id_rifa)
    join public.numero_rifa n using(id_numero_rifa) left join public.resultado_sorteo res using(id_extraccion)
  ), auditoria as (
    select a.id_registro,a.entidad,a.accion,a.fecha_creacion,a.id_perfil,
      case when a.entidad='rifa' then jsonb_build_object('estado',a.datos_nuevos->'estado','cantidad_numeros',a.datos_nuevos->'cantidad_numeros')
           when a.entidad='premio_rifa' then jsonb_build_object('id_rifa',a.datos_nuevos->'id_rifa','nombre',a.datos_nuevos->'nombre','estado',a.datos_nuevos->'estado','orden_sorteo',a.datos_nuevos->'orden_sorteo')
           when a.entidad='reserva' then jsonb_build_object('estado',a.datos_nuevos->'estado','fecha_vencimiento',a.datos_nuevos->'fecha_vencimiento')
      end nuevo
    from public.auditoria a where
      (a.entidad='rifa' and a.id_registro in (select id_rifa from rifas))
      or (a.entidad='premio_rifa' and (coalesce(a.datos_nuevos,a.datos_anteriores)->>'id_rifa')::uuid in (select id_rifa from rifas))
      or (a.entidad='reserva' and a.id_registro in (select id_reserva from reservas))
      or (a.entidad='devolucion' and a.id_registro in (select id_devolucion from devoluciones))
  )
  select jsonb_build_object(
    'generado',statement_timestamp(),
    'rifas',coalesce((select jsonb_agg(r order by r.nombre,r.id_rifa) from rifas r),'[]'),
    'ventas',coalesce((select jsonb_agg(v order by v.fecha_venta,v.id_venta) from ventas v),'[]'),
    'reservas',coalesce((select jsonb_agg(s order by s.fecha_creacion,s.id_reserva) from reservas s),'[]'),
    'lineas_venta',coalesce((select jsonb_agg(jsonb_build_object('id_venta',d.id_venta,'numero',n.numero,'estado',d.estado))
      from public.detalle_venta d join ventas using(id_venta) join public.numero_rifa n using(id_numero_rifa)),'[]'),
    'lineas_reserva',coalesce((select jsonb_agg(jsonb_build_object('id_reserva',d.id_reserva,'numero',n.numero))
      from public.detalle_reserva d join reservas using(id_reserva) join public.numero_rifa n using(id_numero_rifa)),'[]'),
    'boletos',coalesce((select jsonb_agg(jsonb_build_object('id_venta',b.id_venta,'id_reserva',b.id_reserva,
      'estado',b.estado,'fecha_emision',b.fecha_emision,'numero',b.datos_emision_historicos->'numero'))
      from public.vw_boletos_rifa b join rifas using(id_rifa)),'[]'),
    'ajustes',coalesce((select jsonb_agg(jsonb_build_object('id_ajuste',a.id_ajuste,'id_venta',a.id_venta,
      'total_anterior',a.total_anterior,'total_nuevo',a.total_nuevo,'fecha',a.fecha,'numeros_retirados',a.numeros_retirados,
      'motivo',a.motivo,'id_perfil',a.id_perfil) order by a.fecha,a.id_ajuste)
      from public.ajuste_venta a join ventas using(id_venta)),'[]'),
    'pagos',coalesce((select jsonb_agg(p order by p.fecha_pago,p.id_pago) from pagos p),'[]'),
    'devoluciones',coalesce((select jsonb_agg(d) from devoluciones d),'[]'),
    'compromisos',coalesce((select jsonb_agg(c order by c.id_revision) from compromisos c),'[]'),
    'desembolsos',coalesce((select jsonb_agg(jsonb_build_object('id_movimiento',m.id_movimiento,'id_venta',c.id_venta,
      'id_compromiso',m.id_compromiso,'importe',m.importe,'fecha_efectiva',m.fecha_efectiva,
      'metodo',m.metodo,'referencia',m.referencia,'observaciones',m.observaciones,'id_perfil',m.id_perfil))
      from public.movimiento_devolucion m join compromisos c on c.id_revision=m.id_compromiso),'[]'),
    'premios',coalesce((select jsonb_agg(p) from premios p),'[]'),
    'costos',coalesce((select jsonb_agg(c order by c.id_revision) from public.costo_premio_historial c join premios using(id_premio_rifa)),'[]'),
    'gastos',coalesce((select jsonb_agg(g) from gastos g),'[]'),
    'historial_gastos',coalesce((select jsonb_agg(h order by h.id_revision) from public.historial_gasto_rifa h join gastos using(id_gasto)),'[]'),
    'extracciones',coalesce((select jsonb_agg(e order by e.fecha_extraccion,e.id_extraccion) from extracciones e),'[]'),
    'personas',coalesce((select jsonb_agg(jsonb_build_object('id_persona',p.id_persona,'nombres',p.nombres,
      'apellidos',p.apellidos,'telefono',p.telefono)) from public.persona p where p.id_persona in (
        select id_persona from ventas union select id_persona from reservas union select id_persona from extracciones)),'[]'),
    'auditoria',coalesce((select jsonb_agg(a order by a.fecha_creacion,a.accion,a.nuevo) from auditoria a),'[]'),
    'administradora',(select nombre from public.perfil where id_perfil=auth.uid())
  )
$$;

revoke all on function public.fuentes_reportes(uuid,text) from public,anon,authenticated;
grant execute on function public.fuentes_reportes(uuid,text) to authenticated;

create or replace view public.vw_estados_rifa with(security_invoker=true) as
with ultimo_acuerdo as (
  select distinct on (id_venta) id_venta,importe from public.compromiso_devolucion
  order by id_venta,id_revision desc
), desembolsos as (
  select c.id_venta,sum(m.importe) importe from public.movimiento_devolucion m
  join public.compromiso_devolucion c on c.id_revision=m.id_compromiso group by c.id_venta
), nuevas as (
  select v.id_rifa,sum(greatest(c.importe-coalesce(d.importe,0),0)) pendiente,sum(d.importe) realizado
  from ultimo_acuerdo c join public.venta v using(id_venta) left join desembolsos d using(id_venta)
  group by v.id_rifa
)
select r.id_rifa,s.fecha_inicio,s.fecha_fin,a.fecha_anulacion,a.motivo,
  coalesce((select sum(d.importe) from public.devolucion d join public.pago using(id_pago)
    join public.venta v using(id_venta) where v.id_rifa=r.id_rifa and d.estado='pendiente'),0)+coalesce(n.pendiente,0) por_devolver,
  coalesce((select sum(d.importe) from public.devolucion d join public.pago using(id_pago)
    join public.venta v using(id_venta) where v.id_rifa=r.id_rifa and d.estado='realizada'),0)+coalesce(n.realizado,0) devuelto
from public.rifa r left join public.sorteo s using(id_rifa)
  left join public.anulacion_rifa a using(id_rifa) left join nuevas n using(id_rifa);
commit;
