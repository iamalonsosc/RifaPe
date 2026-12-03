begin;

-- Una reserva conserva su identidad tras convertirse en venta.
create view public.vw_cobros_reserva with (security_invoker=true) as
with operaciones as (
  select s.id_reserva,s.id_persona,s.id_rifa,s.fecha_creacion,s.fecha_vencimiento,
    s.tarifa_heredada,r.estado='terminada' and r.mantener_reservas_despues_sorteo vencimiento_suspendido,
    v.id_venta,v.estado estado_venta,
    case when s.estado='activa' then
      (public.cotizar_reserva(s.id_reserva)->>'total')::numeric
      else v.total end total,
    case when s.estado='activa' then 0 else public.cobro_vigente(v.id_venta) end abonado
  from public.reserva s
  join public.rifa r using(id_rifa)
  left join public.venta v on v.id_reserva_origen=s.id_reserva
  where (
    (r.estado='terminada' and r.mantener_reservas_despues_sorteo)
    or r.estado='activa'
    or (r.estado='en_sorteo' and r.permitir_ventas_sorteo and r.ventas_abiertas
      and exists(select from public.premio_rifa p where p.id_rifa=r.id_rifa and p.estado='pendiente'))
  ) and (
    (s.estado='activa' and (s.fecha_vencimiento is null or s.fecha_vencimiento>statement_timestamp()
      or (r.estado='terminada' and r.mantener_reservas_despues_sorteo)))
    or (s.estado='convertida' and v.estado='pendiente')
  )
)
select o.id_reserva,o.id_persona,o.id_rifa,o.fecha_creacion,o.fecha_vencimiento,
  o.vencimiento_suspendido,o.tarifa_heredada,o.id_venta,o.total,o.abonado,o.total-o.abonado saldo,
  case when o.id_venta is null then array(
    select n.numero from public.detalle_reserva d join public.numero_rifa n using(id_numero_rifa)
    where d.id_reserva=o.id_reserva order by n.numero
  ) else array(
    select n.numero from public.detalle_venta d join public.numero_rifa n using(id_numero_rifa)
    where d.id_venta=o.id_venta and d.estado='activo' order by n.numero
  ) end numeros
from operaciones o
where o.total>o.abonado;

revoke all on public.vw_cobros_reserva from public,anon,authenticated;
grant select on public.vw_cobros_reserva to authenticated;

create table public.recordatorio_pago (
  id_recordatorio uuid primary key,
  id_reserva uuid not null references public.reserva,
  id_venta uuid references public.venta,
  id_perfil uuid not null references public.perfil,
  fecha_confirmacion timestamptz not null default clock_timestamp(),
  canal text not null default 'WhatsApp' check (canal='WhatsApp'),
  saldo_recordado numeric(12,2) not null check (saldo_recordado>0),
  mensaje text not null check (char_length(btrim(mensaje)) between 1 and 4000)
);
create index on public.recordatorio_pago(id_reserva,fecha_confirmacion desc,id_recordatorio);
create index on public.recordatorio_pago(id_perfil,fecha_confirmacion desc,id_recordatorio);
alter table public.recordatorio_pago enable row level security;
revoke all on public.recordatorio_pago from public,anon,authenticated;
grant select on public.recordatorio_pago to authenticated;
create policy lectura_propietaria on public.recordatorio_pago for select to authenticated
  using (id_perfil=auth.uid());

create function public.confirmar_recordatorio_pago(
  p_solicitud uuid, p_reserva uuid, p_venta uuid, p_saldo numeric, p_mensaje text
) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  cuenta uuid := auth.uid();
  rifa uuid;
  previo public.recordatorio_pago;
  cobro public.vw_cobros_reserva;
begin
  select r.id_rifa into rifa
  from public.reserva s join public.rifa r using(id_rifa)
  join public.persona p on p.id_persona=s.id_persona and p.id_perfil=r.id_perfil
  where s.id_reserva=p_reserva and r.id_perfil=cuenta;
  if not found then raise exception 'Reserva no disponible'; end if;

  if p_solicitud is null or p_saldo is null or p_saldo<=0 or p_saldo<>round(p_saldo,2)
    or p_mensaje is null or char_length(btrim(p_mensaje)) not between 1 and 4000
    or char_length(p_mensaje)>4000 then
    raise exception 'Revisa los datos del recordatorio';
  end if;

  -- Comparte el bloqueo de rifa de los abonos y las bajas.
  perform public.bloquear_rifa(rifa,false);
  select * into previo from public.recordatorio_pago where id_recordatorio=p_solicitud and id_perfil=cuenta;
  if found then
    if (previo.id_reserva,previo.id_venta,previo.saldo_recordado,previo.mensaje)
      is distinct from (p_reserva,p_venta,p_saldo,p_mensaje) then
      raise exception 'La confirmación ya fue registrada con otros datos';
    end if;
    return previo.id_recordatorio;
  end if;

  select * into cobro from public.vw_cobros_reserva where id_reserva=p_reserva;
  if not found or (cobro.id_venta,cobro.saldo) is distinct from (p_venta,p_saldo) then
    raise exception 'La operación o el saldo cambiaron. Actualiza los datos antes de confirmar.';
  end if;

  insert into public.recordatorio_pago(id_recordatorio,id_reserva,id_venta,id_perfil,saldo_recordado,mensaje)
  values(p_solicitud,p_reserva,p_venta,cuenta,p_saldo,p_mensaje);
  return p_solicitud;
end $$;
revoke all on function public.confirmar_recordatorio_pago(uuid,uuid,uuid,numeric,text) from public,anon,authenticated;
grant execute on function public.confirmar_recordatorio_pago(uuid,uuid,uuid,numeric,text) to authenticated;

commit;
