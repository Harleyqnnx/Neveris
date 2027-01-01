-- um só relógio por história: as conversas não têm mais hora própria
create or replace function public.mensagem_data_exibida()
 returns trigger language plpgsql set search_path to ''
as $function$
declare v_ajuste interval;
begin
  select case when h.relogio_ajuste_seg is not null then make_interval(secs => h.relogio_ajuste_seg) else interval '0' end
    into v_ajuste
    from public.conversas c left join public.cronicas h on h.id = c.cronica_id
   where c.id = new.conversa_id;
  new.data_exibida := new.created_at + coalesce(v_ajuste, interval '0');
  return new;
end; $function$;
update public.cronicas h set relogio_ajuste_seg = x.seg
  from (select distinct on (cronica_id) cronica_id, ceil(extract(epoch from relogio_ajuste))::int as seg
          from public.conversas where relogio_modo = 'personalizado' order by cronica_id, ultima_em desc nulls last) x
 where x.cronica_id = h.id and h.relogio_ajuste_seg is null;
update public.conversas set relogio_modo = 'real', relogio_ajuste = interval '0' where relogio_modo = 'personalizado';
