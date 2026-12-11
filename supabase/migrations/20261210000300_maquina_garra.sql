begin;

alter table public.rifa
  drop constraint rifa_juego_sorteo_check,
  add constraint rifa_juego_sorteo_check
    check (juego_sorteo in ('balls','wheel','mystery-boxes','claw-machine'));

alter table public.extraccion_sorteo
  drop constraint extraccion_sorteo_juego_sorteo_check,
  add constraint extraccion_sorteo_juego_sorteo_check
    check (juego_sorteo in ('balls','wheel','mystery-boxes','claw-machine'));

create or replace function public.configurar_juego_sorteo(p_rifa uuid,p_premio uuid,p_juego text) returns void
language plpgsql security definer set search_path='' as $$
declare premio uuid;
begin
  perform public.bloquear_rifa(p_rifa,false);
  if p_juego is null or p_juego not in ('balls','wheel','mystery-boxes','claw-machine')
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

commit;
