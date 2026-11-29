begin;

create or replace function public.consultar_disponibilidad(p_token uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'metodo_pago',case when r.estado in ('activa','en_sorteo') then privado.metodo_pago(r) end,
    'nombre',r.nombre,'estado',r.estado,
    'foto',case when r.mostrar_foto_publica then r.imagen_premio_url end,
    'fecha',case when r.mostrar_fecha_publica then r.fecha_sorteo end,
    -- El campo precio conserva el contrato anterior durante la actualización del frontend.
    'precio',case when r.mostrar_precio_publico then
      case when r.estado='en_sorteo' and r.ventas_abiertas then r.precio_en_vivo else r.precio_numero end end,
    'precio_normal',case when r.mostrar_precio_publico and r.estado in ('activa','en_sorteo')
      then r.precio_numero end,
    'precio_vigente',case when r.mostrar_precio_publico and r.estado in ('activa','en_sorteo')
      then coalesce(tarifa.en_vivo,r.precio_numero) end,
    'precio_en_vivo',tarifa.en_vivo,
    'descuento_en_vivo',case when tarifa.en_vivo<r.precio_numero
      then round((r.precio_numero-tarifa.en_vivo)*100/r.precio_numero,2) end,
    -- Las ventas nuevas en vivo se cotizan sin paquetes. En activa, una oferta puede
    -- quedar desplazada por una combinación de ofertas más barata para esa cantidad.
    'ofertas',case when r.mostrar_precio_publico and r.estado='activa' then (
      with vigentes as materialized (select public.ofertas_vigentes(r.id_rifa) as paquetes)
      select coalesce(jsonb_agg(jsonb_build_object(
        'cantidad',o.cantidad,'precio',o.precio,
        'ahorro',r.precio_numero*o.cantidad-o.precio,
        'descuento',round((r.precio_numero*o.cantidad-o.precio)*100/(r.precio_numero*o.cantidad),2)
      ) order by o.cantidad),'[]'::jsonb)
      from vigentes cross join lateral jsonb_to_recordset(vigentes.paquetes) o(cantidad integer,precio numeric)
      where case when o.cantidad<=inventario.libres and o.precio<r.precio_numero*o.cantidad
        then (public.cotizar_numeros(o.cantidad,r.precio_numero,vigentes.paquetes)->'ofertas')
          @> jsonb_build_array(jsonb_build_object('cantidad',o.cantidad,'precio',o.precio))
        else false end
    ) end,
    'premios',case when r.mostrar_premios_publicos then privado.catalogo_premios(r.id_rifa,false) end,
    'premios_pendientes',case when r.estado='en_sorteo' and r.mostrar_premios_publicos then (
      select count(*) from public.premio_rifa p where p.id_rifa=r.id_rifa and p.estado='pendiente'
    ) end,
    'admite_nuevas_ventas',case when coalesce(inventario.libres,0)=0 then false
      when r.estado='activa' then true
      when r.estado='en_sorteo' and r.permitir_ventas_sorteo and r.ventas_abiertas then exists (
        select from privado.destino_venta_sorteo(r.id_rifa) d where d.orden_admision is not null
      ) else false end
  )) || coalesce(inventario.datos,'{}'::jsonb)
  from public.rifa r
  cross join lateral (
    select case when r.mostrar_precio_publico and r.estado='en_sorteo'
      and r.permitir_ventas_sorteo and r.ventas_abiertas then r.precio_en_vivo end as en_vivo
  ) tarifa
  left join lateral (
    select jsonb_build_object(
      'numeros', coalesce(jsonb_agg(case when n.estado='disponible' and
        (r.estado='activa' or r.ventas_abiertas) then n.numero else -n.numero end order by n.numero),'[]'),
      'reservados', coalesce(jsonb_agg(n.numero order by n.numero)
        filter(where n.estado='reservado' and e.id_numero_rifa is null),'[]'),
      'comprados_emitidos', coalesce(jsonb_agg(n.numero order by n.numero)
        filter(where n.estado='vendido' or (n.estado='reservado' and e.id_numero_rifa is not null)),'[]')
    ) as datos, count(*) filter(where n.estado='disponible') as libres
    from public.numero_rifa n
    left join (
      select distinct d.id_numero_rifa from public.reserva s
      join public.detalle_reserva d using(id_reserva)
      join public.boleto b using(id_detalle_reserva)
      where s.id_rifa=r.id_rifa and s.estado='activa' and b.estado='emitido'
        and (s.fecha_vencimiento is null or s.fecha_vencimiento>statement_timestamp())
    ) e using(id_numero_rifa)
    where n.id_rifa=r.id_rifa and r.estado in ('activa','en_sorteo')
    having r.estado in ('activa','en_sorteo')
  ) inventario on true
  where r.token_disponibilidad=p_token and r.disponibilidad_habilitada;
$$;

commit;
