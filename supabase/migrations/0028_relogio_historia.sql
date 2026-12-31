-- Hora e data do celular por história (o mestre muda pelo relógio da tela inicial). null = hora real.
alter table public.cronicas add column if not exists relogio_ajuste_seg bigint;

-- mensagens novas: conversa com hora própria manda; senão vale a hora da história
create or replace function public.mensagem_data_exibida()
returns trigger language plpgsql set search_path = '' as $$
declare v_ajuste interval;
begin
  select case when c.relogio_modo = 'personalizado' then c.relogio_ajuste
              when h.relogio_ajuste_seg is not null then make_interval(secs => h.relogio_ajuste_seg)
              else interval '0' end
    into v_ajuste
    from public.conversas c left join public.cronicas h on h.id = c.cronica_id
   where c.id = new.conversa_id;
  new.data_exibida := new.created_at + coalesce(v_ajuste, interval '0');
  return new;
end; $$;
