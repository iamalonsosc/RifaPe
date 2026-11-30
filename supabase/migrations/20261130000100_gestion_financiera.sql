begin;

create function privado.validar_importe_financiero(p_importe numeric, p_minimo numeric)
returns void language plpgsql immutable set search_path='' as $$
begin
  if p_importe is null or p_importe < p_minimo or p_importe > 9999999999.99
     or p_importe <> round(p_importe,2) then
    raise exception 'Indica un importe válido con hasta dos decimales';
  end if;
end $$;

create table public.costo_premio_historial (
  id_revision bigint generated always as identity primary key,
  id_premio_rifa uuid not null references public.premio_rifa,
  costo numeric(12,2) check(costo>=0),
  fecha_adquisicion date,
  fecha_registro timestamptz not null default clock_timestamp(),
  id_perfil uuid not null references public.perfil
);
create index on public.costo_premio_historial(id_premio_rifa,id_revision desc);
alter table public.costo_premio_historial enable row level security;
create policy lectura_propietaria on public.costo_premio_historial for select to authenticated using(id_perfil=auth.uid());
revoke all on public.costo_premio_historial from public,anon,authenticated;
grant select on public.costo_premio_historial to authenticated;

create view public.vw_costos_premio with(security_invoker=true) as
  select distinct on (c.id_premio_rifa) c.id_premio_rifa,p.id_rifa,c.costo,c.fecha_adquisicion
    from public.costo_premio_historial c join public.premio_rifa p using(id_premio_rifa)
    order by c.id_premio_rifa,c.id_revision desc;
revoke all on public.vw_costos_premio from public,anon,authenticated;
grant select on public.vw_costos_premio to authenticated;

create function public.guardar_costo_premio(p_rifa uuid,p_premio uuid,p_costo numeric,p_fecha date)
returns void language plpgsql security definer set search_path='' as $$
declare anterior public.costo_premio_historial;
begin
  perform 1 from public.rifa where id_rifa=p_rifa and id_perfil=auth.uid() for update;
  if not found then raise exception 'Rifa inválida'; end if;
  if not exists(select from public.premio_rifa where id_premio_rifa=p_premio and id_rifa=p_rifa)
    then raise exception 'Premio inválido'; end if;
  if p_costo is not null then perform privado.validar_importe_financiero(p_costo,0); end if;
  if p_fecha is not null and not isfinite(p_fecha) then raise exception 'Fecha inválida'; end if;
  select * into anterior from public.costo_premio_historial where id_premio_rifa=p_premio
    order by id_revision desc limit 1;
  if (anterior.costo,anterior.fecha_adquisicion) is distinct from (p_costo,p_fecha) then
    insert into public.costo_premio_historial(id_premio_rifa,costo,fecha_adquisicion,id_perfil)
      values(p_premio,p_costo,p_fecha,auth.uid());
  end if;
end $$;

create function public.guardar_premio_con_costo(
  p_rifa uuid,p_nombre text,p_orden integer,p_extraccion integer,p_sorpresa boolean,
  p_imagen text,p_descripcion text,p_premio uuid,p_prioridad integer,p_costo numeric,p_fecha date
) returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.guardar_premio_con_prioridad(p_rifa,p_nombre,p_orden,p_extraccion,p_sorpresa,p_imagen,p_descripcion,p_premio,p_prioridad);
  if p_premio is null then
    select id_premio_rifa into strict p_premio from public.premio_rifa where id_rifa=p_rifa and orden_sorteo=p_orden;
  end if;
  perform public.guardar_costo_premio(p_rifa,p_premio,p_costo,p_fecha);
end $$;

create table public.gasto_rifa (
  id_gasto uuid primary key default gen_random_uuid(),
  id_rifa uuid not null references public.rifa,
  categoria text not null check(categoria in ('Transporte','Publicidad','Impresiones','Embalaje','Comisiones','Otros')),
  concepto text not null check(btrim(concepto)<>''),
  importe numeric(12,2) not null check(importe>0),
  fecha date not null,
  observaciones text,
  estado text not null default 'activo' check(estado in ('activo','anulado')),
  fecha_registro timestamptz not null default clock_timestamp(),
  id_perfil uuid not null references public.perfil
);
create index on public.gasto_rifa(id_rifa);
create table public.historial_gasto_rifa (
  id_revision bigint generated always as identity primary key,
  id_gasto uuid not null references public.gasto_rifa,
  accion text not null check(accion in ('registro','edicion','anulacion')),
  anterior jsonb,
  nuevo jsonb not null,
  motivo text,
  id_solicitud uuid not null unique,
  solicitud jsonb not null,
  fecha_registro timestamptz not null default clock_timestamp(),
  id_perfil uuid not null references public.perfil
);
create index on public.historial_gasto_rifa(id_gasto,id_revision);
alter table public.gasto_rifa enable row level security;
alter table public.historial_gasto_rifa enable row level security;
create policy lectura_propietaria on public.gasto_rifa for select to authenticated using(id_perfil=auth.uid());
create policy lectura_propietaria on public.historial_gasto_rifa for select to authenticated using(id_perfil=auth.uid());
revoke all on public.gasto_rifa,public.historial_gasto_rifa from public,anon,authenticated;
grant select on public.gasto_rifa,public.historial_gasto_rifa to authenticated;

create function public.gestionar_gasto_rifa(
  p_rifa uuid,p_gasto uuid,p_accion text,p_categoria text,p_concepto text,
  p_importe numeric,p_fecha date,p_observaciones text,p_motivo text,p_revision bigint,
  p_solicitud uuid default gen_random_uuid()
) returns uuid language plpgsql security definer set search_path='' as $$
declare anterior public.gasto_rifa; nuevo public.gasto_rifa; registrada public.historial_gasto_rifa;
  parametros jsonb:=jsonb_build_array(p_rifa,p_gasto,p_accion,p_categoria,p_concepto,p_importe,p_fecha,p_observaciones,p_motivo,p_revision);
begin
  perform 1 from public.rifa where id_rifa=p_rifa and id_perfil=auth.uid() for update;
  if not found then raise exception 'Rifa inválida'; end if;
  if p_solicitud is null then raise exception 'Indica la solicitud del gasto'; end if;
  select * into registrada from public.historial_gasto_rifa where id_solicitud=p_solicitud and id_perfil=auth.uid();
  if found then
    if registrada.solicitud is distinct from parametros then raise exception 'La solicitud ya se registró con otros datos'; end if;
    return registrada.id_gasto;
  end if;
  if p_accion is null or p_accion not in ('registro','edicion','anulacion') then raise exception 'Acción inválida'; end if;
  if p_accion<>'registro' then
    select * into anterior from public.gasto_rifa where id_gasto=p_gasto and id_rifa=p_rifa for update;
    if not found or anterior.estado<>'activo' then raise exception 'Gasto inválido o anulado'; end if;
    if p_revision is distinct from (select max(id_revision) from public.historial_gasto_rifa where id_gasto=p_gasto)
      then raise exception 'El gasto cambió. Actualiza el reporte antes de continuar'; end if;
    if nullif(btrim(p_motivo),'') is null then raise exception 'Indica el motivo'; end if;
  elsif p_gasto is not null then raise exception 'Gasto inválido';
  end if;
  if p_accion<>'anulacion' then
    perform privado.validar_importe_financiero(p_importe,0.01);
    if p_fecha is null or not isfinite(p_fecha) then raise exception 'Indica la fecha del gasto'; end if;
  end if;
  if p_accion='registro' then
    insert into public.gasto_rifa(id_rifa,categoria,concepto,importe,fecha,observaciones,id_perfil)
      values(p_rifa,p_categoria,btrim(p_concepto),p_importe,p_fecha,nullif(btrim(p_observaciones),''),auth.uid())
      returning * into nuevo;
  elsif p_accion='edicion' then
    update public.gasto_rifa set categoria=p_categoria,concepto=btrim(p_concepto),importe=p_importe,
      fecha=p_fecha,observaciones=nullif(btrim(p_observaciones),'') where id_gasto=p_gasto returning * into nuevo;
  else
    update public.gasto_rifa set estado='anulado' where id_gasto=p_gasto returning * into nuevo;
  end if;
  insert into public.historial_gasto_rifa(id_gasto,accion,anterior,nuevo,motivo,id_perfil,id_solicitud,solicitud)
    values(nuevo.id_gasto,p_accion,case when p_gasto is not null then to_jsonb(anterior) end,to_jsonb(nuevo),
      nullif(btrim(p_motivo),''),auth.uid(),p_solicitud,parametros);
  return nuevo.id_gasto;
end $$;

-- Los abonos de reservas se registran en la venta vinculada. Los acuerdos
-- explícitos y sus desembolsos conservan una sola relación con esa operación.
create table public.compromiso_devolucion (
  id_revision bigint generated always as identity primary key,
  id_venta uuid not null references public.venta,
  modalidad text not null check(modalidad in ('completa','parcial','sin_devolucion')),
  importe numeric(12,2) not null check(importe>=0),
  motivo text not null check(btrim(motivo)<>''),
  id_solicitud uuid not null unique,
  solicitud jsonb not null,
  fecha_registro timestamptz not null default clock_timestamp(),
  id_perfil uuid not null references public.perfil
);
create index on public.compromiso_devolucion(id_venta,id_revision desc);
create table public.movimiento_devolucion (
  id_movimiento uuid primary key,
  id_compromiso bigint not null references public.compromiso_devolucion(id_revision),
  importe numeric(12,2) not null check(importe>0),
  fecha_efectiva timestamptz not null,
  metodo text check(metodo in ('yape','plin','efectivo','transferencia','otro')),
  referencia text,
  observaciones text,
  fecha_registro timestamptz not null default clock_timestamp(),
  id_perfil uuid not null references public.perfil
);
create index on public.movimiento_devolucion(id_compromiso);
alter table public.compromiso_devolucion enable row level security;
alter table public.movimiento_devolucion enable row level security;
create policy lectura_propietaria on public.compromiso_devolucion for select to authenticated using(id_perfil=auth.uid());
create policy lectura_propietaria on public.movimiento_devolucion for select to authenticated using(id_perfil=auth.uid());
revoke all on public.compromiso_devolucion,public.movimiento_devolucion from public,anon,authenticated;
grant select on public.compromiso_devolucion,public.movimiento_devolucion to authenticated;

create function privado.validar_fecha_desembolso(p_venta uuid,p_fecha timestamptz,p_importe numeric)
returns void language plpgsql set search_path='' as $$
begin
  if exists(
    with movimientos as (
      select date_trunc('second',p.fecha_pago) fecha,p.importe from public.pago p where p.id_venta=p_venta
      union all
      select d.fecha_devolucion,-d.importe from public.devolucion d join public.pago p using(id_pago)
        where p.id_venta=p_venta and d.estado='realizada'
      union all
      select m.fecha_efectiva,-m.importe from public.movimiento_devolucion m
        join public.compromiso_devolucion c on c.id_revision=m.id_compromiso where c.id_venta=p_venta
      union all
      select p_fecha,-p_importe
    ), saldos as (
      select fecha,sum(sum(importe)) over(order by fecha) saldo from movimientos group by fecha
    )
    select from saldos where fecha>=p_fecha and saldo<0
  ) then raise exception 'La fecha efectiva deja una devolución sin fondos recibidos'; end if;
end $$;

create function privado.baja_venta_financiera(p_venta uuid,p_motivo text,p_devolucion_anterior boolean)
returns void language plpgsql set search_path='' as $$
begin
  update public.venta set estado='cancelada',fecha_cancelacion=now(),motivo_anulacion=p_motivo,
    responsable_anulacion=auth.uid(),estado_antes_anulacion=estado where id_venta=p_venta and estado<>'cancelada';
  if not found then return; end if;
  update public.numero_rifa set estado='disponible' where id_numero_rifa in(
    select id_numero_rifa from public.detalle_venta where id_venta=p_venta and estado='activo');
  update public.detalle_venta set estado='cancelado' where id_venta=p_venta and estado='activo';
  update public.boleto set estado='anulado' where id_detalle_venta in(
    select id_detalle_venta from public.detalle_venta where id_venta=p_venta);
  if p_devolucion_anterior then perform public.preparar_devolucion(p_venta,public.cobro_vigente(p_venta),p_motivo); end if;
end $$;

create or replace function public.baja_venta(p_venta uuid,p_motivo text)
returns void language sql set search_path='' as $$
  select privado.baja_venta_financiera(p_venta,p_motivo,true)
$$;

create function privado.cancelar_venta_financiera(p_venta uuid,p_motivo text,p_devolucion_anterior boolean)
returns void language plpgsql set search_path='' as $$
declare r public.rifa; v public.venta;
begin
  perform public.bloquear_rifa((select id_rifa from public.venta where id_venta=p_venta),false);
  select * into strict v from public.venta where id_venta=p_venta;
  select * into strict r from public.rifa where id_rifa=v.id_rifa;
  if r.estado<>'activa' and not (
    r.estado='terminada' and r.mantener_reservas_despues_sorteo
    and v.id_reserva_origen is not null and v.estado='pendiente'
  ) then raise exception 'La rifa ya inició su sorteo'; end if;
  if r.estado='terminada' and nullif(btrim(p_motivo),'') is null then
    raise exception 'Indica el motivo de cancelación';
  end if;
  perform privado.baja_venta_financiera(p_venta,p_motivo,p_devolucion_anterior);
end $$;

create or replace function public.cancelar_venta(p_venta uuid,p_motivo text)
returns void language sql security definer set search_path='' as $$
  select privado.cancelar_venta_financiera(p_venta,p_motivo,true)
$$;

create function public.gestionar_compromiso_devolucion(
  p_venta uuid,p_solicitud uuid,p_motivo text,p_modalidad text,p_importe numeric,
  p_cancelar boolean,p_fecha_efectiva timestamptz,p_metodo text,p_referencia text,p_observaciones text,
  p_detalles uuid[] default null,p_disponible numeric default null
) returns void language plpgsql security definer set search_path='' as $$
declare v public.venta; anterior public.compromiso_devolucion; registrada public.compromiso_devolucion;
  disponible numeric; acordado numeric; revision bigint;
  parametros jsonb:=jsonb_build_array(p_venta,p_motivo,p_modalidad,p_importe,p_cancelar,p_fecha_efectiva,p_metodo,p_referencia,p_observaciones,p_detalles,p_disponible);
begin
  select vta.* into v from public.venta vta join public.rifa r using(id_rifa)
    where vta.id_venta=p_venta and r.id_perfil=auth.uid() for update of r;
  if not found then raise exception 'Operación inválida'; end if;
  select * into registrada from public.compromiso_devolucion where id_solicitud=p_solicitud;
  if found then
    if registrada.solicitud is distinct from parametros then raise exception 'La solicitud ya se registró con otros datos'; end if;
    return;
  end if;
  if p_solicitud is null or p_cancelar is null or nullif(btrim(p_motivo),'') is null then
    raise exception 'Indica una solicitud y el motivo';
  end if;
  select * into strict v from public.venta where id_venta=p_venta;
  if p_cancelar=(v.estado='cancelada') then raise exception 'Actualiza el estado de la operación'; end if;
  select * into anterior from public.compromiso_devolucion where id_venta=p_venta order by id_revision desc limit 1;
  disponible:=public.cobro_vigente(p_venta);
  if p_disponible is not null and p_disponible<>disponible then
    raise exception 'El importe disponible cambió. Actualiza la operación antes de continuar';
  end if;
  if disponible<=0 then raise exception 'La operación carece de dinero disponible para acordar'; end if;
  if p_modalidad='completa' then acordado:=disponible;
  elsif p_modalidad='parcial' then
    perform privado.validar_importe_financiero(p_importe,0.01);
    if p_importe>=disponible then raise exception 'La devolución parcial debe ser menor al importe disponible'; end if;
    acordado:=p_importe;
  elsif p_modalidad='sin_devolucion' then acordado:=0;
  else raise exception 'Selecciona una modalidad de devolución';
  end if;
  if anterior.id_revision is not null and acordado<=anterior.importe then
    raise exception 'El nuevo acuerdo debe ampliar el importe comprometido';
  end if;
  if p_fecha_efectiva is not null and (not isfinite(p_fecha_efectiva) or p_fecha_efectiva>clock_timestamp()
    or p_fecha_efectiva<date_trunc('second',v.fecha_venta) or acordado=0 or not p_cancelar) then
    raise exception 'Fecha efectiva de devolución inválida';
  end if;
  if p_fecha_efectiva is not null then perform privado.validar_fecha_desembolso(p_venta,p_fecha_efectiva,acordado); end if;
  if p_detalles is not null then
    if not p_cancelar or cardinality(p_detalles)=0 or cardinality(p_detalles)<>(
      select count(*) from public.detalle_venta where id_venta=p_venta and estado='activo'
    ) or cardinality(p_detalles)<>(
      select count(*) from public.detalle_venta where id_venta=p_venta and estado='activo' and id_detalle_venta=any(p_detalles)
    ) then raise exception 'Actualiza la selección de números antes de continuar'; end if;
    insert into public.ajuste_venta(id_venta,id_perfil,motivo,total_anterior,total_nuevo,detalle_anterior,numeros_retirados)
      select p_venta,auth.uid(),p_motivo,v.total,0,jsonb_agg(to_jsonb(d)),array_agg(n.numero order by n.numero)
      from public.detalle_venta d join public.numero_rifa n using(id_numero_rifa)
      where d.id_venta=p_venta and d.estado='activo';
  end if;
  if p_cancelar then perform privado.cancelar_venta_financiera(p_venta,p_motivo,false); end if;
  insert into public.compromiso_devolucion(id_venta,modalidad,importe,motivo,id_solicitud,solicitud,id_perfil)
    values(p_venta,p_modalidad,acordado,btrim(p_motivo),p_solicitud,parametros,auth.uid()) returning id_revision into revision;
  if p_fecha_efectiva is not null then
    insert into public.movimiento_devolucion(id_movimiento,id_compromiso,importe,fecha_efectiva,metodo,referencia,observaciones,id_perfil)
      values(p_solicitud,revision,acordado,p_fecha_efectiva,p_metodo,p_referencia,p_observaciones,auth.uid());
  end if;
end $$;

create function public.registrar_devolucion_operacion(
  p_venta uuid,p_solicitud uuid,p_importe numeric,p_fecha timestamptz,p_metodo text,p_referencia text,p_observaciones text
) returns void language plpgsql security definer set search_path='' as $$
declare v public.venta; c public.compromiso_devolucion; mov public.movimiento_devolucion; pagado numeric;
begin
  select vta.* into v from public.venta vta join public.rifa r using(id_rifa)
    where vta.id_venta=p_venta and r.id_perfil=auth.uid() for update of r;
  if not found then raise exception 'Operación inválida'; end if;
  select * into mov from public.movimiento_devolucion where id_movimiento=p_solicitud;
  if found then
    if not exists(select from public.compromiso_devolucion where id_revision=mov.id_compromiso and id_venta=p_venta)
      or (mov.importe,mov.fecha_efectiva,mov.metodo,mov.referencia,mov.observaciones)
         is distinct from (p_importe,p_fecha,p_metodo,p_referencia,p_observaciones)
      then raise exception 'La solicitud ya se registró con otros datos'; end if;
    return;
  end if;
  select * into strict v from public.venta where id_venta=p_venta;
  if v.estado<>'cancelada' or p_solicitud is null then raise exception 'Operación o solicitud inválida'; end if;
  perform privado.validar_importe_financiero(p_importe,0.01);
  if p_fecha is null or not isfinite(p_fecha) or p_fecha>clock_timestamp() or p_fecha<date_trunc('second',v.fecha_venta)
    then raise exception 'Indica una fecha efectiva entre el registro de la operación y el momento actual'; end if;
  select * into c from public.compromiso_devolucion where id_venta=p_venta order by id_revision desc limit 1;
  select coalesce(sum(m.importe),0) into pagado from public.movimiento_devolucion m
    join public.compromiso_devolucion d on d.id_revision=m.id_compromiso where d.id_venta=p_venta;
  if c.id_revision is null or p_importe>least(c.importe,public.cobro_vigente(p_venta))-pagado
    then raise exception 'La devolución supera el importe pendiente'; end if;
  perform privado.validar_fecha_desembolso(p_venta,p_fecha,p_importe);
  insert into public.movimiento_devolucion(id_movimiento,id_compromiso,importe,fecha_efectiva,metodo,referencia,observaciones,id_perfil)
    values(p_solicitud,c.id_revision,p_importe,p_fecha,p_metodo,p_referencia,p_observaciones,auth.uid());
end $$;

revoke all on function privado.validar_importe_financiero(numeric,numeric),
  privado.validar_fecha_desembolso(uuid,timestamptz,numeric),
  privado.baja_venta_financiera(uuid,text,boolean),privado.cancelar_venta_financiera(uuid,text,boolean)
  from public,anon,authenticated;
revoke all on function public.guardar_costo_premio(uuid,uuid,numeric,date),
  public.guardar_premio_con_costo(uuid,text,integer,integer,boolean,text,text,uuid,integer,numeric,date),
  public.gestionar_gasto_rifa(uuid,uuid,text,text,text,numeric,date,text,text,bigint,uuid),
  public.gestionar_compromiso_devolucion(uuid,uuid,text,text,numeric,boolean,timestamptz,text,text,text,uuid[],numeric),
  public.registrar_devolucion_operacion(uuid,uuid,numeric,timestamptz,text,text,text)
  from public,anon,authenticated;
grant execute on function public.guardar_costo_premio(uuid,uuid,numeric,date),
  public.guardar_premio_con_costo(uuid,text,integer,integer,boolean,text,text,uuid,integer,numeric,date),
  public.gestionar_gasto_rifa(uuid,uuid,text,text,text,numeric,date,text,text,bigint,uuid),
  public.gestionar_compromiso_devolucion(uuid,uuid,text,text,numeric,boolean,timestamptz,text,text,text,uuid[],numeric),
  public.registrar_devolucion_operacion(uuid,uuid,numeric,timestamptz,text,text,text) to authenticated;
commit;
