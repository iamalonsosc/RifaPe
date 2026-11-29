begin;

alter table public.rifa
  add column mantener_reservas_despues_sorteo boolean not null default false;
alter table public.venta
  add column id_reserva_origen uuid unique references public.reserva(id_reserva);
alter table public.pago
  add column id_solicitud uuid unique;

-- Coinciden la transacción de conversión, la titularidad y la lista de números.
with conversiones as (
  select distinct v.id_venta,s.id_reserva
  from public.venta v
  join public.reserva s on s.id_rifa=v.id_rifa and s.id_persona=v.id_persona
  join public.auditoria a on a.entidad='reserva' and a.id_registro=s.id_reserva
    and a.fecha_creacion=v.fecha_venta and a.accion='UPDATE'
    and a.datos_anteriores->>'estado'='activa' and a.datos_nuevos->>'estado'='convertida'
  where v.estado='pendiente' and s.estado='convertida'
    and array(select d.id_numero_rifa from public.detalle_reserva d
              where d.id_reserva=s.id_reserva order by d.id_numero_rifa)
      = array(select d.id_numero_rifa from public.detalle_venta d
              where d.id_venta=v.id_venta order by d.id_numero_rifa)
), unicas as (
  select *,count(*) over(partition by id_venta) ventas,count(*) over(partition by id_reserva) reservas
  from conversiones
)
update public.venta v set id_reserva_origen=u.id_reserva
from unicas u where u.id_venta=v.id_venta and u.ventas=1 and u.reservas=1;

create function public.configurar_reservas_despues_sorteo(p_rifa uuid,p_mantener boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.bloquear_rifa(p_rifa);
  update public.rifa set mantener_reservas_despues_sorteo=p_mantener where id_rifa=p_rifa;
end $$;
revoke all on function public.configurar_reservas_despues_sorteo(uuid,boolean) from public,anon,authenticated;
grant execute on function public.configurar_reservas_despues_sorteo(uuid,boolean) to authenticated;

-- Cron y la limpieza de operaciones conservan el mismo bloqueo de la rifa.
create or replace function public.limpiar_reservas(p_rifa uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.cerrar_reserva(s.id_reserva,'vencida')
  from public.reserva s join public.rifa r using(id_rifa)
  where s.id_rifa=p_rifa and s.estado='activa' and s.fecha_vencimiento<=clock_timestamp()
    and r.estado in ('activa','en_sorteo');
end $$;

create or replace function public.iniciar_sorteo(p_rifa uuid) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $func$
declare v_id uuid; v_regla text; v_total integer; v_grupos integer[]; v_previo integer:=0; v_disponibles integer; premio record;
begin perform bloquear_rifa(p_rifa,false);
 select id_sorteo into v_id from sorteo where id_rifa=p_rifa;
 if found then return v_id; end if;
 select regla_ganador into v_regla from rifa where id_rifa=p_rifa;
 select sum(c),array_agg(c order by c desc) into v_total,v_grupos from (select count(*)::integer c from vw_asignaciones_elegibles where id_rifa=p_rifa group by id_persona) g;
 if not exists(select from premio_rifa where id_rifa=p_rifa) then raise exception 'Agrega al menos un premio'; end if;
 for premio in select * from premio_rifa where id_rifa=p_rifa order by orden_sorteo loop
 v_disponibles:=coalesce(v_total,0)-case v_regla when 'numero' then v_previo when 'persona' then coalesce((select sum(c) from unnest(v_grupos[1:v_previo]) c),0) else 0 end;
 if v_disponibles<premio.numero_extraccion_ganadora then raise exception 'El premio % requiere % números y solo se garantizan % con la regla %',premio.nombre,premio.numero_extraccion_ganadora,v_disponibles,v_regla; end if;
 v_previo:=v_previo+1;
 end loop;
 if not (select permitir_ventas_sorteo or incluir_numeros_sin_pagar or mantener_reservas_despues_sorteo from rifa where id_rifa=p_rifa) then perform cerrar_reserva(id_reserva,'liberada') from reserva where id_rifa=p_rifa and estado='activa'; end if;
 insert into sorteo(id_rifa,regla_ganador_fijada,modo_ejecucion_fijado) select id_rifa,regla_ganador,modo_ejecucion from rifa where id_rifa=p_rifa returning id_sorteo into v_id;
 insert into participacion_sorteo select v_id,id_detalle_venta from vw_numeros_por_persona where id_rifa=p_rifa and estado='pagada';
 update rifa set estado='en_sorteo',ventas_abiertas=permitir_ventas_sorteo where id_rifa=p_rifa; return v_id;
end
$func$;

create or replace function public.finalizar_sorteo(p_rifa uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.bloquear_rifa(p_rifa,false);
  if not exists(select from public.sorteo where id_rifa=p_rifa)
    or exists(select from public.premio_rifa where id_rifa=p_rifa and estado='pendiente')
  then raise exception 'Faltan premios por sortear'; end if;
  if not exists(select from public.rifa where id_rifa=p_rifa and estado='en_sorteo') then return; end if;

  if (select mantener_reservas_despues_sorteo from public.rifa where id_rifa=p_rifa) then
    perform public.limpiar_reservas(p_rifa);
    update public.numero_rifa n set estado='reservado'
    from public.detalle_venta d join public.venta v using(id_venta)
    where v.id_rifa=p_rifa and v.id_reserva_origen is not null and v.estado='pendiente'
      and d.estado='activo' and n.id_numero_rifa=d.id_numero_rifa;
  else
    perform public.cerrar_reserva(id_reserva,'liberada')
    from public.reserva where id_rifa=p_rifa and estado='activa';
  end if;

  update public.sorteo set estado='terminado',fecha_fin=now() where id_rifa=p_rifa and estado='en_curso';
  update public.rifa set estado='terminada',ventas_abiertas=false where id_rifa=p_rifa;
end $$;

create or replace function public.liberar_reserva(p_reserva uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  r uuid;
begin
  select id_rifa into strict r from public.reserva where id_reserva=p_reserva;
  perform public.bloquear_rifa(r,false);
  if not exists(select from public.rifa where id_rifa=r and (
    estado in ('activa','en_sorteo') or (estado='terminada' and mantener_reservas_despues_sorteo)
  )) then raise exception 'Rifa cerrada'; end if;
  if exists(
    select from public.reserva s join public.rifa f using(id_rifa)
    where s.id_reserva=p_reserva and s.estado='convertida' and f.estado='terminada'
  ) then raise exception 'Actualiza la reserva antes de cancelarla'; end if;
  perform public.cerrar_reserva(p_reserva,'liberada');
end $$;

create or replace function public.cancelar_venta(p_venta uuid,p_motivo text) returns void
language plpgsql security definer set search_path='' as $$
declare
  r public.rifa;
  v public.venta;
begin
  perform public.bloquear_rifa((select id_rifa from public.venta where id_venta=p_venta),false);
  select * into strict v from public.venta where id_venta=p_venta;
  select * into strict r from public.rifa where id_rifa=v.id_rifa;
  if r.estado<>'activa' and not (
    r.estado='terminada' and r.mantener_reservas_despues_sorteo
    and v.id_reserva_origen is not null and v.estado='pendiente'
  ) then raise exception 'La rifa ya inició su sorteo'; end if;
  if r.estado='terminada' and nullif(trim(p_motivo),'') is null
  then raise exception 'Indica el motivo de cancelación'; end if;
  perform public.baja_venta(p_venta,p_motivo);
end $$;

create function privado.registrar_venta_interna(p_rifa uuid,p_persona uuid,p_numeros uuid[],p_reserva uuid,p_cobro_posterior boolean) returns uuid
language plpgsql security invoker set search_path = pg_catalog, public, pg_temp as $func$
declare v_id uuid; v_precio numeric; tarifas jsonb; importe numeric; cant integer:=cardinality(p_numeros);
begin
 if p_cobro_posterior then
   perform public.bloquear_rifa(p_rifa,false);
   if p_reserva is null or not exists(select from rifa where id_rifa=p_rifa and estado='terminada' and mantener_reservas_despues_sorteo)
     then raise exception 'La rifa no conserva reservas'; end if;
 else
   perform public.bloquear_para_venta(p_rifa);
   perform limpiar_reservas(p_rifa);
 end if;
 if not exists(select from persona where id_persona=p_persona and id_perfil=auth.uid()) then raise exception 'Participante inválido'; end if;
 if p_reserva is not null then
 if not exists(select from reserva where id_reserva=p_reserva and id_rifa=p_rifa and id_persona=p_persona and estado='activa') then raise exception 'Reserva inválida'; end if;
 if exists(select id_numero_rifa from detalle_reserva where id_reserva=p_reserva except select unnest(p_numeros)) or exists(select unnest(p_numeros) except select id_numero_rifa from detalle_reserva where id_reserva=p_reserva) then raise exception 'Los números deben coincidir con la reserva'; end if;
 perform cerrar_reserva(p_reserva,'convertida');
 end if;
 if cardinality(p_numeros) is null or cardinality(p_numeros)=0 or cardinality(p_numeros)<>(select count(*) from numero_rifa where id_rifa=p_rifa and id_numero_rifa=any(p_numeros) and estado='disponible') then raise exception 'Selección vacía, duplicada o no disponible'; end if;
 select coalesce((select precio_unitario from reserva where id_reserva=p_reserva),case when estado='en_sorteo' then precio_en_vivo else precio_numero end)
 into v_precio from rifa where id_rifa=p_rifa;
 select case when p_reserva is not null then coalesce((select ofertas_pactadas from reserva where id_reserva=p_reserva),ofertas_vigentes(p_rifa)) when estado='en_sorteo' then '[]'::jsonb else ofertas_vigentes(p_rifa) end into tarifas from rifa where id_rifa=p_rifa; importe:=(cotizar_numeros(cant,v_precio,tarifas)->>'total')::numeric;
 insert into venta(id_rifa,id_persona,total,precio_base,ofertas_originales,id_reserva_origen,durante_sorteo) values(p_rifa,p_persona,importe,v_precio,tarifas,p_reserva,(select estado='en_sorteo' from rifa where id_rifa=p_rifa)) returning id_venta into v_id;
 insert into detalle_venta(id_venta,id_numero_rifa,precio_unitario) select v_id,n,(floor(importe*100/cant)+case when pos<=mod(importe*100,cant) then 1 else 0 end)/100 from unnest(p_numeros) with ordinality as x(n,pos);
 update numero_rifa set estado=case when p_cobro_posterior then 'reservado' else 'vendido' end where id_numero_rifa=any(p_numeros);
 update boleto b set id_detalle_venta=d.id_detalle_venta,id_detalle_reserva=null
 from detalle_venta d join detalle_reserva dr using(id_numero_rifa)
 where d.id_venta=v_id and dr.id_reserva=p_reserva and b.id_detalle_reserva=dr.id_detalle_reserva;
 return v_id;
end
$func$;
revoke all on function privado.registrar_venta_interna(uuid,uuid,uuid[],uuid,boolean) from public,anon,authenticated;

create or replace function public.registrar_venta(p_rifa uuid,p_persona uuid,p_numeros uuid[],p_reserva uuid default null)
returns uuid language sql security definer set search_path='' as $$
  select privado.registrar_venta_interna(p_rifa,p_persona,p_numeros,p_reserva,false)
$$;

create function privado.confirmar_pago_interno(
  p_venta uuid,p_importe numeric,p_medio text,p_referencia text,p_solicitud uuid
) returns void language plpgsql security invoker set search_path='' as $$
declare
  v public.venta;
  r public.rifa;
  registrado public.pago;
  cobrado numeric;
begin
  perform public.bloquear_rifa((select id_rifa from public.venta where id_venta=p_venta),false);
  select * into strict v from public.venta where id_venta=p_venta;
  select * into strict r from public.rifa where id_rifa=v.id_rifa;

  select * into registrado from public.pago where id_solicitud=p_solicitud and id_venta=p_venta;
  if found then
    if (registrado.importe,registrado.medio_pago,registrado.referencia)
       is distinct from (p_importe,p_medio,p_referencia)
    then raise exception 'La solicitud de abono ya fue registrada con otros datos'; end if;
    return;
  end if;

  if r.estado='terminada' and r.mantener_reservas_despues_sorteo and v.id_reserva_origen is not null then
    if p_solicitud is null then raise exception 'Actualiza la aplicación para cobrar esta reserva'; end if;
  else
    perform public.bloquear_para_venta(v.id_rifa);
  end if;
  cobrado:=public.cobro_vigente(p_venta);
  if v.estado<>'pendiente' or p_importe is null or p_importe<=0
     or p_importe<>round(p_importe,2) or cobrado+p_importe>v.total
  then raise exception 'Importe o estado de venta inválido'; end if;

  insert into public.pago(id_venta,importe,medio_pago,referencia,id_solicitud)
    values(p_venta,p_importe,p_medio,p_referencia,p_solicitud);
  if cobrado+p_importe=v.total then
    update public.venta set estado='pagada' where id_venta=p_venta;
    if r.estado='terminada' then
      update public.numero_rifa n set estado='vendido'
      from public.detalle_venta d
      where d.id_venta=p_venta and d.estado='activo' and d.id_numero_rifa=n.id_numero_rifa;
    end if;
    perform public.emitir_boletos(p_venta);
    insert into public.participacion_sorteo(id_sorteo,id_detalle_venta)
      select s.id_sorteo,d.id_detalle_venta
      from public.sorteo s join public.detalle_venta d on d.id_venta=p_venta and d.estado='activo'
      where s.id_rifa=v.id_rifa and s.estado='en_curso' on conflict do nothing;
  end if;
end $$;
revoke all on function privado.confirmar_pago_interno(uuid,numeric,text,text,uuid) from public,anon,authenticated;

create or replace function public.confirmar_pago(p_venta uuid,p_importe numeric,p_medio text,p_referencia text default null)
returns void language sql security definer set search_path='' as $$
  select privado.confirmar_pago_interno(p_venta,p_importe,p_medio,p_referencia,null)
$$;

create function public.confirmar_pago(p_venta uuid,p_importe numeric,p_medio text,p_referencia text,p_solicitud uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_solicitud is null then raise exception 'Indica la solicitud de abono'; end if;
  perform privado.confirmar_pago_interno(p_venta,p_importe,p_medio,p_referencia,p_solicitud);
end $$;
revoke all on function public.confirmar_pago(uuid,numeric,text,text,uuid) from public,anon,authenticated;
grant execute on function public.confirmar_pago(uuid,numeric,text,text,uuid) to authenticated;

create function public.registrar_abono_reserva(
  p_reserva uuid,p_total numeric,p_importe numeric,p_medio text,p_referencia text,p_solicitud uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  s public.reserva;
  r public.rifa;
  venta_id uuid;
  numeros uuid[];
begin
  if p_solicitud is null then raise exception 'Indica la solicitud de abono'; end if;
  perform public.bloquear_rifa((select id_rifa from public.reserva where id_reserva=p_reserva),false);
  select * into strict s from public.reserva where id_reserva=p_reserva;
  select * into strict r from public.rifa where id_rifa=s.id_rifa;
  if r.estado<>'terminada' or not r.mantener_reservas_despues_sorteo
    then raise exception 'La rifa no conserva reservas'; end if;

  select v.id_venta into venta_id from public.venta v join public.pago p using(id_venta)
  where v.id_reserva_origen=p_reserva and p.id_solicitud=p_solicitud and v.total=p_total;
  if not found then
    if s.estado<>'activa' then raise exception 'Actualiza la reserva antes de registrar otro abono'; end if;
    select array_agg(d.id_numero_rifa order by n.numero) into numeros
    from public.detalle_reserva d join public.numero_rifa n using(id_numero_rifa)
    where d.id_reserva=p_reserva;
    venta_id:=privado.registrar_venta_interna(s.id_rifa,s.id_persona,numeros,p_reserva,true);
    if (select total from public.venta where id_venta=venta_id) is distinct from p_total
      then raise exception 'El precio cambió. Revisa la cotización antes de confirmar.'; end if;
  end if;
  perform privado.confirmar_pago_interno(venta_id,p_importe,p_medio,p_referencia,p_solicitud);
  return venta_id;
end $$;
revoke all on function public.registrar_abono_reserva(uuid,numeric,numeric,text,text,uuid) from public,anon,authenticated;
grant execute on function public.registrar_abono_reserva(uuid,numeric,numeric,text,text,uuid) to authenticated;

create or replace view public.vw_pagos_pendientes with(security_invoker=true) as
select v.id_venta,v.id_rifa,v.id_persona,v.estado,v.total,v.fecha_venta,v.fecha_cancelacion,
  v.total-public.cobro_vigente(v.id_venta) saldo,v.id_reserva_origen
from public.venta v where v.estado='pendiente';

create or replace view public.vw_boletos_rifa with(security_invoker=true) as
select b.id_boleto,b.id_detalle_venta,b.id_detalle_reserva,b.token_publico,b.fecha_emision,b.datos_emision_historicos,
 case when r.estado='activa' and r.fecha_vencimiento<=now()
   and not (rifa_reserva.estado='terminada' and rifa_reserva.mantener_reservas_despues_sorteo) then 'anulado' else b.estado end estado,
 coalesce(v.id_rifa,r.id_rifa) id_rifa,coalesce(v.id_persona,r.id_persona) id_persona,v.id_venta,r.id_reserva
from public.boleto b left join public.detalle_venta dv using(id_detalle_venta)
 left join public.venta v using(id_venta) left join public.detalle_reserva dr using(id_detalle_reserva)
 left join public.reserva r using(id_reserva)
 left join public.rifa rifa_reserva on rifa_reserva.id_rifa=r.id_rifa;

create or replace function public.emitir_boletos_reserva(p_reserva uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $func$
declare v reserva;
begin select * into strict v from reserva where id_reserva=p_reserva; perform bloquear_rifa(v.id_rifa,false);
 select * into strict v from reserva where id_reserva=p_reserva;
 if v.estado<>'activa' or (v.fecha_vencimiento<=clock_timestamp() and not exists(
   select from rifa where id_rifa=v.id_rifa and estado='terminada' and mantener_reservas_despues_sorteo
 )) then raise exception 'Reserva vencida o cerrada'; end if;
 insert into boleto(id_detalle_reserva,datos_emision_historicos)
 select d.id_detalle_reserva,jsonb_build_object('participante',concat_ws(' ',p.nombres,p.apellidos),'numero',n.numero,'rifa',r.nombre,'fecha',r.fecha_sorteo,'premio',(select string_agg(case when es_sorpresa then 'Premio sorpresa' else nombre end,', ' order by orden_sorteo) from premio_rifa where id_rifa=r.id_rifa),'plantilla',to_jsonb(t)-'id_rifa'-'id_plantilla_boleto')
 from detalle_reserva d join numero_rifa n using(id_numero_rifa) join rifa r using(id_rifa) join plantilla_boleto t using(id_rifa) join persona p on p.id_persona=v.id_persona where d.id_reserva=p_reserva on conflict(id_detalle_reserva) do nothing;
end
$func$;

create or replace view public.vw_numeros_grupo with(security_invoker=true) as
select d.id_rifa,d.id_persona,d.numero,
  case when n.estado='reservado' then 'reservado' else 'asignado' end estado_numero
from public.vw_numeros_por_persona d join public.numero_rifa n using(id_numero_rifa)
union all select id_rifa,id_persona,(datos_emision_historicos->>'numero')::int,'reservado' from public.vw_boletos_rifa where id_reserva is not null and estado='emitido';

create or replace function privado.importes_boleto(p_rifa uuid,p_persona uuid)
returns table(total numeric,saldo numeric) language sql stable security invoker set search_path='' as $$
  select coalesce(sum(importe),0), coalesce(sum(pendiente),0) from (
    select v.total importe, greatest(0,v.total-public.cobro_vigente(v.id_venta)) pendiente
      from public.venta v where v.id_rifa=p_rifa and v.id_persona=p_persona and v.estado<>'cancelada'
    union all
    select importe,importe from public.reserva s join public.rifa r using(id_rifa)
      cross join lateral (select (public.cotizar_numeros(
        (select count(*)::integer from public.detalle_reserva d where d.id_reserva=s.id_reserva),
        s.precio_unitario,s.ofertas_pactadas)->>'total')::numeric importe) cotizacion
      where s.id_rifa=p_rifa and s.id_persona=p_persona and s.estado='activa'
        and (s.fecha_vencimiento is null or s.fecha_vencimiento>statement_timestamp()
          or (r.estado='terminada' and r.mantener_reservas_despues_sorteo))
        and exists(select from public.vw_boletos_rifa b where b.id_reserva=s.id_reserva and b.estado='emitido')
  ) operaciones
$$;

notify pgrst, 'reload schema';
commit;
