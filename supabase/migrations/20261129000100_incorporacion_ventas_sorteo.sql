begin;

alter table public.rifa add column incorporacion_ventas_sorteo text not null default 'siguiente_premio'
  check (incorporacion_ventas_sorteo in ('inmediata','siguiente_premio'));
alter table public.sorteo add column id_premio_participantes_abiertos uuid references public.premio_rifa;
alter table public.venta add column orden_primer_premio integer check (orden_primer_premio>0);
alter table public.extraccion_sorteo
  add column asignaciones_elegibles jsonb,
  add column participantes_elegibles integer;

create function public.configurar_incorporacion_ventas_sorteo(p_rifa uuid,p_modalidad text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.bloquear_rifa(p_rifa);
  if p_modalidad is null or p_modalidad not in ('inmediata','siguiente_premio')
    then raise exception 'Indica una modalidad de incorporación válida'; end if;
  update public.rifa set incorporacion_ventas_sorteo=p_modalidad where id_rifa=p_rifa;
end $$;
revoke all on function public.configurar_incorporacion_ventas_sorteo(uuid,text) from public,anon,authenticated;
grant execute on function public.configurar_incorporacion_ventas_sorteo(uuid,text) to authenticated;

-- El primer premio se presenta al iniciar el sorteo. Los siguientes se presentan
-- al abrirlos en pantalla, después de que se haya registrado el premio anterior.
create function privado.abrir_primer_premio() returns trigger language plpgsql set search_path='' as $$
begin
  select p.id_premio_rifa into new.id_premio_participantes_abiertos
  from public.premio_rifa p where p.id_rifa=new.id_rifa and p.estado='pendiente'
  order by p.orden_sorteo limit 1;
  return new;
end $$;
revoke all on function privado.abrir_primer_premio() from public,anon,authenticated;
create trigger abrir_primer_premio before insert on public.sorteo
for each row execute function privado.abrir_primer_premio();

update public.sorteo s set id_premio_participantes_abiertos=(
  select p.id_premio_rifa from public.premio_rifa p
  where p.id_rifa=s.id_rifa and p.estado='pendiente' order by p.orden_sorteo limit 1
)
where s.estado='en_curso' and exists(
  select from public.rifa r where r.id_rifa=s.id_rifa and r.estado='en_sorteo'
);

create function privado.destino_venta_sorteo(p_rifa uuid)
returns table(id_premio_actual uuid,orden_actual integer,orden_siguiente integer,orden_admision integer,presentado boolean)
language sql stable set search_path='' as $$
  select actual.id_premio_rifa,actual.orden_sorteo,siguiente.orden_sorteo,
    case when actual.bloqueado or (
      r.incorporacion_ventas_sorteo='siguiente_premio'
      and actual.id_premio_rifa=s.id_premio_participantes_abiertos
    ) then siguiente.orden_sorteo else actual.orden_sorteo end,
    (actual.id_premio_rifa=s.id_premio_participantes_abiertos) is true
  from public.rifa r join public.sorteo s using(id_rifa)
  left join lateral (
    select p.id_premio_rifa,p.orden_sorteo,exists(
      select from public.extraccion_sorteo e
      where e.id_premio_rifa=p.id_premio_rifa and e.orden_extraccion=1
    ) bloqueado
    from public.premio_rifa p where p.id_rifa=r.id_rifa and p.estado='pendiente'
    order by p.orden_sorteo limit 1
  ) actual on true
  left join lateral (
    select p.orden_sorteo from public.premio_rifa p
    where p.id_rifa=r.id_rifa and p.estado='pendiente' and p.orden_sorteo>actual.orden_sorteo
    order by p.orden_sorteo limit 1
  ) siguiente on true
  where r.id_rifa=p_rifa and r.estado='en_sorteo' and s.estado='en_curso';
$$;
revoke all on function privado.destino_venta_sorteo(uuid) from public,anon,authenticated;

create function public.abrir_participantes_premio(p_rifa uuid,p_premio uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  -- Consultar el mismo premio no vuelve a tomar el bloqueo en cada sondeo.
  if not exists(
    select from public.rifa r join public.sorteo s using(id_rifa)
    join privado.destino_venta_sorteo(p_rifa) d on d.id_premio_actual=p_premio
    where r.id_rifa=p_rifa and r.id_perfil=auth.uid()
      and s.id_premio_participantes_abiertos is distinct from p_premio
  ) then return; end if;
  perform public.bloquear_rifa(p_rifa,false);
  update public.sorteo s set id_premio_participantes_abiertos=p_premio
  where s.id_rifa=p_rifa and s.id_premio_participantes_abiertos is distinct from p_premio
    and exists(select from privado.destino_venta_sorteo(p_rifa) d where d.id_premio_actual=p_premio);
end $$;
revoke all on function public.abrir_participantes_premio(uuid,uuid) from public,anon,authenticated;
grant execute on function public.abrir_participantes_premio(uuid,uuid) to authenticated;

-- El alta ya tiene el bloqueo de la rifa. Guardar el orden evita comparar horas
-- de inicio de transacciones que pudieron esperar dicho bloqueo.
create function privado.fijar_admision_venta_sorteo() returns trigger language plpgsql set search_path='' as $$
declare destino record;
begin
  if not new.durante_sorteo then return new; end if;
  select * into destino from privado.destino_venta_sorteo(new.id_rifa);
  -- Convertir una reserva existente mantiene la asignación. El pago puede
  -- darle elegibilidad antes de la primera extracción si la rifa la exige.
  if new.id_reserva_origen is not null then
    new.orden_primer_premio:=destino.orden_actual;
    return new;
  end if;
  if destino.orden_admision is null then
    raise exception 'Ventas cerradas. No quedan premios que admitan nuevas ventas para participar en el sorteo.';
  end if;
  new.orden_primer_premio:=destino.orden_admision;
  return new;
end $$;
revoke all on function privado.fijar_admision_venta_sorteo() from public,anon,authenticated;
create trigger fijar_admision_venta_sorteo before insert on public.venta
for each row execute function privado.fijar_admision_venta_sorteo();

create or replace function public.reservar_numeros(
  p_rifa uuid,p_persona uuid,p_numeros uuid[],p_vencimiento timestamptz
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  r_estado text;
  reserva_id uuid;
begin
  perform public.bloquear_rifa(p_rifa,false);
  select estado into strict r_estado from public.rifa where id_rifa=p_rifa;
  if r_estado='en_sorteo' and not exists(
    select from privado.destino_venta_sorteo(p_rifa) d where d.orden_admision is not null
  ) then
    raise exception 'No quedan premios que admitan nuevas reservas para participar en el sorteo.';
  end if;
  if r_estado<>'activa' then raise exception 'La rifa ya inició su sorteo'; end if;
  if not exists(select from public.persona where id_persona=p_persona and id_perfil=auth.uid())
    then raise exception 'Participante inválido'; end if;
  perform public.limpiar_reservas(p_rifa);
  if coalesce(cardinality(p_numeros),0)=0 or cardinality(p_numeros)<>(
    select count(*) from public.numero_rifa where id_rifa=p_rifa and id_numero_rifa=any(p_numeros) and estado='disponible'
  ) then raise exception 'Selección vacía, duplicada o no disponible'; end if;
  if p_vencimiento<=clock_timestamp() then raise exception 'Indica un vencimiento futuro'; end if;
  insert into public.reserva(id_rifa,id_persona,fecha_vencimiento,ofertas_pactadas)
  values(p_rifa,p_persona,p_vencimiento,public.ofertas_vigentes(p_rifa)) returning id_reserva into reserva_id;
  insert into public.detalle_reserva(id_reserva,id_numero_rifa) select reserva_id,unnest(p_numeros);
  update public.numero_rifa set estado='reservado' where id_numero_rifa=any(p_numeros);
  return reserva_id;
end $$;

-- Recuperar la primera lista de números de un premio heredado en curso. Si
-- falta esa lista, el corte de migración conserva candidatos vigentes y rondas
-- conocidas. No se actualizan extracciones de premios ya resueltos.
with primeras as (
  select e.id_extraccion,e.id_sorteo,e.id_premio_rifa,e.fecha_extraccion,e.numeros_elegibles,s.id_rifa
  from public.extraccion_sorteo e join public.sorteo s using(id_sorteo)
  join public.rifa r using(id_rifa) join public.premio_rifa p using(id_premio_rifa)
  where e.orden_extraccion=1 and r.estado='en_sorteo' and s.estado='en_curso' and p.estado='pendiente'
), conjuntos as (
  select inicial.id_extraccion,n.id_numero_rifa,titular.id_persona
  from primeras inicial
  join public.numero_rifa n on n.id_rifa=inicial.id_rifa and n.numero=any(inicial.numeros_elegibles)
  left join lateral (
    select historial.id_persona from (
      select e.id_persona,0 prioridad,e.fecha_extraccion fecha
      from public.extraccion_sorteo e where e.id_premio_rifa=inicial.id_premio_rifa
        and e.id_numero_rifa=n.id_numero_rifa and e.id_persona is not null
      union all
      select v.id_persona,1,v.fecha_venta from public.venta v join public.detalle_venta d using(id_venta)
      where d.id_numero_rifa=n.id_numero_rifa and v.fecha_venta<=inicial.fecha_extraccion
        and (v.fecha_cancelacion is null or v.fecha_cancelacion>=inicial.fecha_extraccion)
      union all
      select r.id_persona,1,r.fecha_creacion from public.reserva r join public.detalle_reserva d using(id_reserva)
      where d.id_numero_rifa=n.id_numero_rifa and r.fecha_creacion<=inicial.fecha_extraccion
        and (r.estado='activa' or r.fecha_cambio>=inicial.fecha_extraccion)
    ) historial order by historial.prioridad,historial.fecha desc,historial.id_persona limit 1
  ) titular on true
  union all
  select inicial.id_extraccion,c.id_numero_rifa,c.id_persona
  from primeras inicial cross join lateral public.candidatos_premio(inicial.id_sorteo,inicial.id_premio_rifa) c
  where inicial.numeros_elegibles is null
  union all
  select inicial.id_extraccion,e.id_numero_rifa,e.id_persona
  from primeras inicial join public.extraccion_sorteo e using(id_premio_rifa)
  where inicial.numeros_elegibles is null
), instantaneas as (
  select id_extraccion,jsonb_object_agg(id_numero_rifa,id_persona) asignaciones
  from conjuntos group by id_extraccion
)
update public.extraccion_sorteo e set asignaciones_elegibles=i.asignaciones
from instantaneas i where e.id_extraccion=i.id_extraccion;

create or replace view public.vw_asignaciones_elegibles with (security_invoker=true) as
  select v.id_rifa,v.id_numero_rifa,v.numero,v.id_persona,v.id_venta
  from public.vw_numeros_por_persona v join public.rifa r using(id_rifa)
  where v.estado='pagada' or (r.incluir_numeros_sin_pagar and v.estado='pendiente')
  union all
  select s.id_rifa,n.id_numero_rifa,n.numero,s.id_persona,null::uuid
  from public.reserva s join public.rifa r using(id_rifa)
  join public.detalle_reserva d using(id_reserva) join public.numero_rifa n using(id_numero_rifa)
  where r.incluir_numeros_sin_pagar and s.estado='activa' and n.estado='reservado'
    and (s.fecha_vencimiento is null or s.fecha_vencimiento>statement_timestamp());

create or replace function public.candidatos_premio(p_sorteo uuid,p_premio uuid)
returns table(id_numero_rifa uuid,id_persona uuid) language sql stable security invoker set search_path='' as $$
  with premio as (
    select s.id_sorteo,s.id_rifa,s.regla_ganador_fijada,p.orden_sorteo,primera.asignaciones_elegibles
    from public.sorteo s join public.premio_rifa p using(id_rifa)
    left join public.extraccion_sorteo primera
      on primera.id_premio_rifa=p.id_premio_rifa and primera.orden_extraccion=1
    where s.id_sorteo=p_sorteo and p.id_premio_rifa=p_premio
  )
  select a.key::uuid,a.value::uuid
  from premio p cross join lateral jsonb_each_text(p.asignaciones_elegibles) a
  where not exists(
    select from public.extraccion_sorteo e
    where e.id_premio_rifa=p_premio and e.id_numero_rifa=a.key::uuid
  )
  union all
  select a.id_numero_rifa,a.id_persona
  from premio p join public.vw_asignaciones_elegibles a using(id_rifa)
  left join public.venta v using(id_venta)
  where p.asignaciones_elegibles is null and coalesce(v.orden_primer_premio,0)<=p.orden_sorteo
    and not exists(
      select from public.extraccion_sorteo e join public.premio_rifa anterior using(id_premio_rifa)
      where e.id_sorteo=p.id_sorteo and (
        (e.id_premio_rifa=p_premio and e.id_numero_rifa=a.id_numero_rifa)
        or (anterior.orden_sorteo<p.orden_sorteo and e.es_ganadora and (
          (p.regla_ganador_fijada='numero' and e.id_numero_rifa=a.id_numero_rifa)
          or (p.regla_ganador_fijada='persona' and e.id_persona=a.id_persona)
        ))
      )
    );
$$;

create or replace view public.vw_selecciones_rifa with (security_invoker=true) as
select e.id_extraccion,e.id_sorteo,e.id_premio_rifa,e.id_numero_rifa,e.orden_extraccion,
  e.es_ganadora,e.fecha_extraccion,e.id_solicitud,s.id_rifa,n.numero,e.numeros_elegibles
from public.extraccion_sorteo e join public.sorteo s using(id_sorteo)
join public.numero_rifa n using(id_numero_rifa);

create or replace function public.resumen_candidatos(p_rifa uuid,p_premio uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  activa boolean;
  resumen jsonb;
begin
  select estado='activa' into activa from public.rifa where id_rifa=p_rifa and id_perfil=auth.uid();
  if not found then return null; end if;
  if activa then
    return (select jsonb_build_object(
      'estado_rifa','activa','extracciones',0,'inscritos',count(*),'numeros',count(*),
      'muestra',coalesce(array_agg(numero order by numero),'{}'),'participantes_bloqueados',false
    ) from public.vw_asignaciones_elegibles where id_rifa=p_rifa);
  end if;

  if p_premio is not null then perform public.abrir_participantes_premio(p_rifa,p_premio); end if;
  select jsonb_build_object(
    'numeros',candidatos.numeros,'participantes',candidatos.participantes,'muestra',candidatos.muestra,
    'estado_rifa',r.estado,'abiertas',r.ventas_abiertas,
    'extracciones',(select count(*) from public.extraccion_sorteo e where e.id_sorteo=s.id_sorteo),
    'ultimo_premio',(select e.id_premio_rifa from public.extraccion_sorteo e
      join public.premio_rifa p using(id_premio_rifa) where e.id_sorteo=s.id_sorteo
      order by p.orden_sorteo desc,e.orden_extraccion desc limit 1),
    'inscritos',(select count(*) from public.vw_asignaciones_elegibles where id_rifa=p_rifa),
    'vendidos',(select count(*) from public.numero_rifa where id_rifa=p_rifa and estado='vendido'),
    'participantes_bloqueados',exists(
      select from public.extraccion_sorteo e where e.id_sorteo=s.id_sorteo
      and e.id_premio_rifa=coalesce(p_premio,destino.id_premio_actual) and e.orden_extraccion=1
    ),
    'puede_vender',destino.orden_admision is not null,
    'motivo_venta',case when destino.orden_admision is null
      then 'No quedan premios que admitan nuevas ventas para participar en el sorteo.' end
  ) into resumen
  from public.rifa r left join public.sorteo s using(id_rifa)
  left join lateral privado.destino_venta_sorteo(r.id_rifa) destino on true
  cross join lateral (
    select count(*) numeros,count(distinct c.id_persona) participantes,coalesce(array_agg(n.numero order by n.numero),'{}') muestra
    from public.candidatos_premio(s.id_sorteo,coalesce(p_premio,destino.id_premio_actual)) c
    join public.numero_rifa n using(id_numero_rifa)
  ) candidatos
  where r.id_rifa=p_rifa and r.id_perfil=auth.uid();
  return resumen;
end $$;

-- Un solo camino toma el bloqueo, valida la petición y fija la lista oficial.
-- Los clientes con una lista explícita conservan la verificación de su esfera.
create or replace function public.extraer_numero_sorteo(
  p_rifa uuid,p_premio uuid,p_orden integer,p_solicitud uuid,p_elegibles integer[]
) returns public.extraccion_sorteo language plpgsql security definer set search_path='' as $$
declare
  s public.sorteo;
  p public.premio_rifa;
  e public.extraccion_sorteo;
  orden integer;
  elegibles integer[];
  asignaciones jsonb;
  participantes integer;
  numero_elegido uuid;
  persona_elegida uuid;
begin
  perform public.bloquear_rifa(p_rifa,false);
  select * into strict s from public.sorteo where id_rifa=p_rifa;
  select * into e from public.extraccion_sorteo
  where id_solicitud=p_solicitud and id_sorteo=s.id_sorteo and id_premio_rifa=p_premio and orden_extraccion=p_orden;
  if found then return e; end if;
  select * into p from public.premio_rifa where id_rifa=p_rifa and estado='pendiente' order by orden_sorteo limit 1;
  select count(*)+1 into orden from public.extraccion_sorteo where id_premio_rifa=p_premio;
  if s.estado<>'en_curso' or p.id_premio_rifa is distinct from p_premio or orden is distinct from p_orden
    then raise exception 'Actualiza el historial de extracciones'; end if;
  perform public.abrir_participantes_premio(p_rifa,p_premio);
  if orden=1 then perform public.limpiar_reservas(p_rifa); end if;

  with candidatos as materialized (
    select c.id_numero_rifa,c.id_persona,n.numero
    from public.candidatos_premio(s.id_sorteo,p_premio) c join public.numero_rifa n using(id_numero_rifa)
  ), elegido as (
    select c.id_numero_rifa,c.id_persona from candidatos c order by extensions.gen_random_bytes(16) limit 1
  )
  select
    array_agg(c.numero order by c.numero),
    case when orden=1 then jsonb_object_agg(c.id_numero_rifa,c.id_persona) end,
    count(distinct c.id_persona),
    (select id_numero_rifa from elegido),(select id_persona from elegido)
  into elegibles,asignaciones,participantes,numero_elegido,persona_elegida
  from candidatos c;

  if p_elegibles is not null and elegibles is distinct from p_elegibles
    then raise exception 'Los números elegibles cambiaron. Revisa la esfera y vuelve a sortear.'; end if;
  if numero_elegido is null or cardinality(elegibles)<p.numero_extraccion_ganadora-orden+1
    then raise exception 'Números insuficientes para %',p.nombre; end if;

  insert into public.extraccion_sorteo(
    id_sorteo,id_premio_rifa,id_numero_rifa,orden_extraccion,es_ganadora,id_solicitud,
    numeros_elegibles,id_persona,asignaciones_elegibles,participantes_elegibles
  ) values(
    s.id_sorteo,p_premio,numero_elegido,orden,orden=p.numero_extraccion_ganadora,p_solicitud,
    elegibles,persona_elegida,asignaciones,participantes
  ) returning * into e;
  if e.es_ganadora then
    insert into public.resultado_sorteo(id_sorteo,id_premio_rifa,id_extraccion)
    values(s.id_sorteo,p_premio,e.id_extraccion);
    update public.premio_rifa set estado='sorteado' where id_premio_rifa=p_premio;
    if not exists(select from public.premio_rifa where id_rifa=p_rifa and estado='pendiente') then
      update public.rifa set ventas_abiertas=false where id_rifa=p_rifa and ventas_abiertas;
    end if;
  end if;
  return e;
end $$;

create or replace function public.extraer_numero_sorteo(p_rifa uuid,p_premio uuid,p_orden integer,p_solicitud uuid)
returns public.extraccion_sorteo language sql security definer set search_path='' as $$
  select public.extraer_numero_sorteo(p_rifa,p_premio,p_orden,p_solicitud,null::integer[]);
$$;

create function public.participacion_venta_sorteo(p_venta uuid)
returns table(numero integer,participacion text) language sql stable security definer set search_path='' as $$
  select n.numero,case
    when exists(
      select from public.extraccion_sorteo e where e.id_sorteo=s.id_sorteo and e.es_ganadora and (
        (s.regla_ganador_fijada='numero' and e.id_numero_rifa=n.id_numero_rifa)
        or (s.regla_ganador_fijada='persona' and e.id_persona=v.id_persona)
      )
    ) then 'excluido'
    when destino.id_premio_actual is null then 'sin_premio'
    when v.estado='pendiente' and not r.incluir_numeros_sin_pagar then 'sin_pago'
    when actual.id_elegible is not null then case when destino.presentado then 'actual' else 'siguiente' end
    when destino.orden_siguiente is not null and coalesce(v.orden_primer_premio,0)<=destino.orden_siguiente
      then 'siguiente'
    else 'sin_premio' end
  from public.venta v join public.rifa r using(id_rifa)
  join public.detalle_venta d using(id_venta) join public.numero_rifa n using(id_numero_rifa)
  left join public.sorteo s on s.id_rifa=r.id_rifa
  left join lateral privado.destino_venta_sorteo(r.id_rifa) destino on true
  left join lateral (
    select a.id_numero_rifa id_elegible from public.candidatos_premio(s.id_sorteo,destino.id_premio_actual) a
    where a.id_numero_rifa=n.id_numero_rifa and a.id_persona=v.id_persona
      and coalesce(v.orden_primer_premio,0)<=destino.orden_actual
  ) actual on true
  where v.id_venta=p_venta and r.id_perfil=auth.uid() and v.estado<>'cancelada' and d.estado='activo'
  order by n.numero;
$$;
revoke all on function public.participacion_venta_sorteo(uuid) from public,anon,authenticated;
grant execute on function public.participacion_venta_sorteo(uuid) to authenticated;

create function public.registrar_venta_en_vivo_cotizada(
  p_rifa uuid,p_persona uuid,p_numeros uuid[],p_total numeric,p_reserva uuid default null
) returns table(numero integer,participacion text) language plpgsql security definer set search_path='' as $$
declare venta_id uuid;
begin
  perform public.bloquear_rifa(p_rifa,false);
  if not exists(select from public.rifa where id_rifa=p_rifa and estado='en_sorteo')
    then raise exception 'El sorteo no está en vivo'; end if;
  venta_id:=public.registrar_venta_cotizada(p_rifa,p_persona,p_numeros,p_total,p_reserva);
  return query select * from public.participacion_venta_sorteo(venta_id);
end $$;
revoke all on function public.registrar_venta_en_vivo_cotizada(uuid,uuid,uuid[],numeric,uuid) from public,anon,authenticated;
grant execute on function public.registrar_venta_en_vivo_cotizada(uuid,uuid,uuid[],numeric,uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
