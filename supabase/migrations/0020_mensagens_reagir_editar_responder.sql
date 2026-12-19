-- Celular: responder, editar e reagir às mensagens
alter table public.mensagens
  add column if not exists responde_a uuid references public.mensagens(id) on delete set null,
  add column if not exists editada_em timestamptz,
  add column if not exists reacoes jsonb not null default '{}'::jsonb; -- { "jogador": "❤️", "contato": "😂" }

-- reage ou tira a reação de um lado, sem apagar a do outro lado (as regras de acesso continuam valendo)
create or replace function public.reagir_mensagem(p_mensagem uuid, p_lado text, p_emoji text)
returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb;
begin
  if p_lado not in ('jogador', 'contato') then raise exception 'lado inválido'; end if;
  update public.mensagens
     set reacoes = case when p_emoji is null or p_emoji = '' then reacoes - p_lado
                        else jsonb_set(reacoes, array[p_lado], to_jsonb(p_emoji)) end
   where id = p_mensagem
  returning reacoes into v;
  if v is null then raise exception 'mensagem não encontrada'; end if;
  return v;
end; $$;
revoke execute on function public.reagir_mensagem(uuid, text, text) from public, anon;
grant execute on function public.reagir_mensagem(uuid, text, text) to authenticated;
