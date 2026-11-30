begin;

-- La cotización se reconstruye con las tarifas pactadas y el motor que las
-- aplicó. La auditoría de alta distingue una venta directa de una conversión.
create function public.fuentes_comerciales_reportes(p_rifa uuid,p_estado text)
returns jsonb language sql stable security definer set search_path='' as $$
  with rifas as materialized (
    select r.* from public.rifa r where r.id_perfil=auth.uid()
      and (p_rifa is null or r.id_rifa=p_rifa) and (p_estado is null or r.estado=p_estado)
  ), tarifas as materialized (
    select r.id_rifa,r.precio_numero,public.ofertas_vigentes(r.id_rifa) ofertas,
      (select (a.datos_nuevos->>'precio_numero')::numeric
       from public.auditoria a where a.entidad='rifa' and a.id_registro=r.id_rifa
         and a.datos_nuevos->>'estado'='en_sorteo'
         and a.datos_anteriores->>'estado'='activa'
       order by a.fecha_creacion limit 1) precio_inicio,
      (select (a.datos_nuevos->>'precio_numero')::numeric
       from public.auditoria a where a.entidad='rifa' and a.id_registro=r.id_rifa
         and a.datos_nuevos->>'estado'=r.estado
         and a.datos_anteriores->>'estado' is distinct from r.estado
       order by a.fecha_creacion desc limit 1) precio_cierre,
      -- El primer premio se presenta al iniciar. En la modalidad de
      -- incorporación diferida debe quedar otro premio para una venta nueva.
      case when r.permitir_ventas_sorteo and (r.estado='en_sorteo' or
        (r.estado='activa' and (select count(*) from public.premio_rifa p
          where p.id_rifa=r.id_rifa and p.estado='pendiente') >=
            case r.incorporacion_ventas_sorteo when 'inmediata' then 1 else 2 end))
        then r.precio_en_vivo end precio_en_vivo,
      (r.estado='activa' or (r.estado='en_sorteo' and r.permitir_ventas_sorteo
        and r.ventas_abiertas and r.precio_en_vivo is not null and exists(
          select from privado.destino_venta_sorteo(r.id_rifa) d where d.orden_admision is not null
        ))) admite_ventas
    from rifas r
  ), ventas as materialized (
    select v.id_venta,v.precio_base,v.ofertas_originales,
      case
        when v.precio_base is null then null
        when not v.durante_sorteo or v.id_reserva_origen is not null or v.ofertas_originales<>'[]' then 'normal'
        when v.orden_primer_premio is not null or exists(
          select from public.auditoria a where a.entidad='venta' and a.id_registro=v.id_venta
            and a.accion='INSERT' and a.datos_nuevos ? 'id_reserva_origen'
        ) then 'vivo'
      end modalidad,
      t.precio_inicio
    from public.venta v join tarifas t using(id_rifa)
  ), lineas as materialized (
    select d.id_venta,n.numero,d.precio_unitario,d.estado
    from public.detalle_venta d join ventas using(id_venta) join public.numero_rifa n using(id_numero_rifa)
  ), versiones as (
    -- Antes de cada ajuste se guarda la asignación real de la versión anterior.
    select a.id_venta, count(*)::integer cantidad,
      jsonb_object_agg(n.numero, d.precio_unitario) valores
    from public.ajuste_venta a join ventas using(id_venta)
    cross join lateral jsonb_to_recordset(a.detalle_anterior) d(id_numero_rifa uuid,precio_unitario numeric)
    join public.numero_rifa n on n.id_numero_rifa=d.id_numero_rifa
    group by a.id_ajuste
    union all
    select l.id_venta,count(*)::integer,jsonb_object_agg(l.numero,l.precio_unitario)
    from lineas l where l.estado='activo' or not exists(
      select from public.ajuste_venta a where a.id_venta=l.id_venta
    )
    group by l.id_venta
  ), cotizaciones as (
    select v.id_venta as id,
      case v.modalidad when 'normal' then v.precio_base when 'vivo' then v.precio_inicio end precio_normal,
      case when v.modalidad='vivo' then v.precio_base end precio_en_vivo,
      v.modalidad,false importe_estimado,
      coalesce(jsonb_object_agg(rev.cantidad, jsonb_build_object(
        'valores',rev.valores,
        'cotizacion',case when v.modalidad is not null then
          public.cotizar_numeros(rev.cantidad,v.precio_base,v.ofertas_originales) end
      )) filter(where rev.cantidad is not null),'{}') versiones
    from ventas v left join versiones rev using(id_venta)
    group by v.id_venta,v.precio_base,v.ofertas_originales,v.modalidad,v.precio_inicio
    union all
    select s.id_reserva,
      case when s.ofertas_pactadas is not null and not s.tarifa_heredada then s.precio_unitario end,
      null,case when s.ofertas_pactadas is not null and not s.tarifa_heredada then 'normal' end,
      s.tarifa_heredada,
      jsonb_build_object(count(*)::integer,jsonb_build_object(
        'cotizacion',case when s.ofertas_pactadas is not null and not s.tarifa_heredada then
          public.cotizar_numeros(count(*)::integer,s.precio_unitario,s.ofertas_pactadas) end
      ))
    from public.reserva s join rifas using(id_rifa) join public.detalle_reserva d using(id_reserva)
    group by s.id_reserva
  )
  select jsonb_build_object(
    'rifas',coalesce((select jsonb_agg(jsonb_build_object(
      'id_rifa',r.id_rifa,'precio_normal',t.precio_numero,'precio_cierre',t.precio_cierre,
      'precio_en_vivo',t.precio_en_vivo,'admite_ventas',t.admite_ventas and i.disponibles>0,
      'disponibles',i.disponibles,
      'ofertas',case when r.estado='activa' then (
        select coalesce(jsonb_agg(jsonb_build_object('cantidad',o.cantidad,'precio',o.precio)
          order by o.cantidad),'[]')
        from jsonb_to_recordset(t.ofertas) o(cantidad integer,precio numeric)
        where public.cotizar_numeros(o.cantidad,t.precio_numero,t.ofertas)->'ofertas'
          @> jsonb_build_array(jsonb_build_object('cantidad',o.cantidad,'precio',o.precio,'veces',1))
      ) else '[]'::jsonb end
    )) from rifas r join tarifas t using(id_rifa)
    cross join lateral (
      select count(*) disponibles from public.numero_rifa n where n.id_rifa=r.id_rifa
        and (n.estado='disponible' or (n.estado='reservado' and r.estado in ('activa','en_sorteo')
          and exists(select from public.detalle_reserva d join public.reserva s using(id_reserva)
            where d.id_numero_rifa=n.id_numero_rifa and s.estado='activa'
              and s.fecha_vencimiento<=statement_timestamp())))
    ) i),'[]'),
    'operaciones',coalesce((select jsonb_object_agg(c.id,to_jsonb(c)-'id') from cotizaciones c),'{}')
  )
$$;
revoke all on function public.fuentes_comerciales_reportes(uuid,text) from public,anon,authenticated;
grant execute on function public.fuentes_comerciales_reportes(uuid,text) to authenticated;

alter function public.fuentes_reportes(uuid,text) rename to fuentes_financieras_reportes;
create function public.fuentes_reportes(p_rifa uuid,p_estado text)
returns jsonb language sql stable security invoker set search_path='' as $$
  select public.fuentes_financieras_reportes(p_rifa,p_estado) ||
    jsonb_build_object('comercial',public.fuentes_comerciales_reportes(p_rifa,p_estado))
$$;
revoke all on function public.fuentes_reportes(uuid,text) from public,anon,authenticated;
grant execute on function public.fuentes_reportes(uuid,text) to authenticated;

notify pgrst, 'reload schema';
commit;
