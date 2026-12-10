begin;

alter table public.rifa add column juego_sorteo text not null default 'balls'
  check (juego_sorteo in ('balls','wheel'));
alter table public.extraccion_sorteo add column juego_sorteo text
  check (juego_sorteo in ('balls','wheel')),
  add column presentada_en timestamptz;

-- La preferencia visual no forma parte de las reglas fijadas del sorteo.
create or replace function public.proteger_configuracion() returns trigger
language plpgsql set search_path='' as $$
declare editables constant text[] := array['estado','fecha_modificacion','ventas_abiertas',
  'token_disponibilidad','disponibilidad_habilitada','mostrar_foto_publica',
  'mostrar_precio_publico','mostrar_fecha_publica','mostrar_premios_publicos','fecha_configuracion_publica',
  'juego_sorteo'];
begin
  if tg_table_name='rifa' then
    if new.estado in ('anulada','terminada') then new.ventas_abiertas:=false; end if;
    if old.estado<>'activa' and (to_jsonb(new)-editables) is distinct from (to_jsonb(old)-editables)
      then raise exception 'Configuración fijada'; end if;
  elsif exists(select from public.sorteo where id_rifa=coalesce(new.id_rifa,old.id_rifa)) then
    if tg_op<>'UPDATE' or (to_jsonb(new)-'estado') is distinct from (to_jsonb(old)-'estado')
      then raise exception 'Premios fijados'; end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

create unique index una_presentacion_pendiente_sorteo on public.extraccion_sorteo(id_sorteo)
  where juego_sorteo is not null and presentada_en is null;

create or replace view public.vw_selecciones_rifa with (security_invoker=true) as
 select e.id_extraccion,e.id_sorteo,e.id_premio_rifa,e.id_numero_rifa,e.orden_extraccion,
 e.es_ganadora,e.fecha_extraccion,e.id_solicitud,s.id_rifa,n.numero,e.numeros_elegibles,e.juego_sorteo,e.presentada_en
 from public.extraccion_sorteo e join public.sorteo s using(id_sorteo)
 join public.numero_rifa n using(id_numero_rifa);

create or replace view public.vw_historial_ganadores with (security_invoker=true) as
 select s.id_rifa,p.nombre premio,p.orden_sorteo,n.numero,e.id_persona,
 concat_ws(' ',a.nombres,a.apellidos) participante,res.fecha_resultado,e.juego_sorteo
 from public.resultado_sorteo res join public.sorteo s using(id_sorteo)
 join public.premio_rifa p using(id_premio_rifa)
 join public.extraccion_sorteo e using(id_extraccion)
 join public.numero_rifa n using(id_numero_rifa) join public.persona a on a.id_persona=e.id_persona;

create function public.configurar_juego_sorteo(p_rifa uuid,p_premio uuid,p_juego text) returns void
language plpgsql security definer set search_path='' as $$
declare premio uuid;
begin
  perform public.bloquear_rifa(p_rifa,false);
  if p_juego is null or p_juego not in ('balls','wheel')
    or not exists(select from public.rifa where id_rifa=p_rifa and estado in ('activa','en_sorteo')) then
    raise exception 'El juego no se puede cambiar en este estado';
  end if;
  select id_premio_rifa into premio from public.premio_rifa
  where id_rifa=p_rifa and estado='pendiente' order by orden_sorteo limit 1;
  if premio is null or premio is distinct from p_premio
    or exists(select from public.extraccion_sorteo where id_premio_rifa=premio) then
    raise exception 'Actualiza el premio antes de cambiar de juego';
  end if;
  if exists (
    select from public.extraccion_sorteo e join public.sorteo s using(id_sorteo)
    where s.id_rifa=p_rifa and e.juego_sorteo is not null and e.presentada_en is null
  ) then raise exception 'Presenta el resultado anterior antes de cambiar de juego'; end if;
  update public.rifa set juego_sorteo=p_juego where id_rifa=p_rifa;
end $$;

create function public.consultar_extraccion_presentacion(p_rifa uuid,p_premio uuid,p_orden integer) returns jsonb
language sql stable security invoker set search_path='' as $$
  select to_jsonb(e) || jsonb_build_object('numero',n.numero)
  from public.extraccion_sorteo e join public.sorteo s using(id_sorteo)
  join public.numero_rifa n using(id_numero_rifa)
  where s.id_rifa=p_rifa and e.id_premio_rifa=p_premio and e.orden_extraccion=p_orden;
$$;

create function public.resumen_presentacion_sorteo(p_rifa uuid,p_premio uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare preferencia text;
begin
  select juego_sorteo into preferencia from public.rifa where id_rifa=p_rifa;
  if not found then return null; end if;
  return public.resumen_candidatos(p_rifa,p_premio) || jsonb_build_object('juego_sorteo',preferencia);
end;
$$;

create function public.extraer_presentacion_sorteo(p_rifa uuid,p_premio uuid,p_orden integer,p_solicitud uuid,p_juego text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  e public.extraccion_sorteo;
  juego text;
begin
  perform public.bloquear_rifa(p_rifa,false);
  if p_solicitud is null then raise exception 'Falta el identificador de la solicitud'; end if;
  select x.* into e from public.extraccion_sorteo x join public.sorteo s using(id_sorteo)
  where s.id_rifa=p_rifa and x.id_premio_rifa=p_premio and x.orden_extraccion=p_orden
    and x.id_solicitud=p_solicitud;
  if found then
    return public.consultar_extraccion_presentacion(p_rifa,p_premio,p_orden);
  end if;

  select coalesce(x.juego_sorteo,'balls') into juego from public.extraccion_sorteo x
    join public.sorteo s using(id_sorteo)
    where s.id_rifa=p_rifa and x.id_premio_rifa=p_premio and x.orden_extraccion=1;
  if not found then select juego_sorteo into juego from public.rifa where id_rifa=p_rifa; end if;
  if p_juego is distinct from juego then raise exception 'Actualiza el juego del premio'; end if;

  e := public.extraer_numero_sorteo(p_rifa,p_premio,p_orden,p_solicitud,null::integer[]);
  update public.extraccion_sorteo set juego_sorteo=juego where id_extraccion=e.id_extraccion;
  return public.consultar_extraccion_presentacion(p_rifa,p_premio,p_orden);
end $$;

-- La misma barrera protege incluso los RPC de clientes anteriores.
create function privado.comprobar_presentacion_pendiente() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (
    select from public.extraccion_sorteo e where e.id_sorteo=new.id_sorteo
      and e.juego_sorteo is not null and e.presentada_en is null
  ) then raise exception 'Presenta el resultado anterior para continuar'; end if;
  return new;
end $$;
revoke all on function privado.comprobar_presentacion_pendiente() from public,anon,authenticated;

create trigger extraccion_requiere_presentacion_anterior
  before insert on public.extraccion_sorteo
  for each row execute function privado.comprobar_presentacion_pendiente();
create trigger cierre_requiere_presentacion_anterior
  before update of estado on public.sorteo
  for each row when (new.estado='terminado' and old.estado is distinct from new.estado)
  execute function privado.comprobar_presentacion_pendiente();
create trigger apertura_requiere_presentacion_anterior
  before update of id_premio_participantes_abiertos on public.sorteo
  for each row when (old.id_premio_participantes_abiertos is distinct from new.id_premio_participantes_abiertos)
  execute function privado.comprobar_presentacion_pendiente();

create function public.confirmar_presentacion_sorteo(p_rifa uuid,p_extraccion uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.bloquear_rifa(p_rifa,false);
  update public.extraccion_sorteo e set presentada_en=coalesce(e.presentada_en,now())
    from public.sorteo s where s.id_rifa=p_rifa and e.id_sorteo=s.id_sorteo
    and e.id_extraccion=p_extraccion and e.juego_sorteo is not null;
  if not found then raise exception 'La extracción no corresponde a esta rifa'; end if;
end $$;

revoke all on function public.confirmar_presentacion_sorteo(uuid,uuid) from public,anon,authenticated;
grant execute on function public.confirmar_presentacion_sorteo(uuid,uuid) to authenticated;

revoke all on function public.configurar_juego_sorteo(uuid,uuid,text),
  public.consultar_extraccion_presentacion(uuid,uuid,integer), public.resumen_presentacion_sorteo(uuid,uuid),
  public.extraer_presentacion_sorteo(uuid,uuid,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.configurar_juego_sorteo(uuid,uuid,text),
  public.consultar_extraccion_presentacion(uuid,uuid,integer), public.resumen_presentacion_sorteo(uuid,uuid),
  public.extraer_presentacion_sorteo(uuid,uuid,integer,uuid,text) to authenticated;
commit;
