-- Relógio da conversa: o mestre pode seguir a hora real ou definir a data/hora do jogo,
-- que continua andando a partir dali. Cada mensagem guarda a hora que deve exibir.

alter table public.conversas
  add column relogio_modo text not null default 'real' check (relogio_modo in ('real', 'personalizado')),
  add column relogio_ajuste interval not null default '0';

alter table public.mensagens add column data_exibida timestamptz;
update public.mensagens set data_exibida = created_at where data_exibida is null;

create or replace function public.mensagem_data_exibida()
returns trigger language plpgsql set search_path = '' as $$
declare v_ajuste interval;
begin
  select case when relogio_modo = 'personalizado' then relogio_ajuste else interval '0' end
    into v_ajuste from public.conversas where id = new.conversa_id;
  new.data_exibida := new.created_at + coalesce(v_ajuste, interval '0');
  return new;
end; $$;
create trigger mensagens_data_exibida before insert on public.mensagens
  for each row execute function public.mensagem_data_exibida();
alter table public.mensagens alter column data_exibida set not null;

-- define o relógio usando a hora do servidor (p_data = data/hora do jogo neste instante)
create or replace function public.definir_relogio(p_conversa uuid, p_modo text, p_data timestamptz default null)
returns void language plpgsql set search_path = '' as $$
begin
  if p_modo = 'real' then
    update public.conversas set relogio_modo = 'real', relogio_ajuste = '0' where id = p_conversa;
  elsif p_modo = 'personalizado' and p_data is not null then
    update public.conversas set relogio_modo = 'personalizado', relogio_ajuste = p_data - now() where id = p_conversa;
  else
    raise exception 'modo de relógio inválido';
  end if;
end; $$;
revoke execute on function public.definir_relogio(uuid, text, timestamptz) from public, anon;
grant execute on function public.definir_relogio(uuid, text, timestamptz) to authenticated;

-- ajuste em segundos, para o site calcular a hora do jogo
alter table public.conversas add column relogio_ajuste_seg double precision
  generated always as (extract(epoch from relogio_ajuste)) stored;
