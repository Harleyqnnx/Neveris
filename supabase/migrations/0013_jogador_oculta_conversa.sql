-- O jogador "apaga" a conversa só para ele: ela some do celular do jogador,
-- mas continua inteira para o mestre. Mensagens novas fazem ela reaparecer (só com as novas).
alter table public.conversas add column oculta_jogador_em timestamptz;

create or replace function public.ocultar_conversa_jogador(p_conversa uuid)
returns void language plpgsql set search_path = '' as $$
begin
  update public.conversas set oculta_jogador_em = now() where id = p_conversa;
end; $$;
revoke execute on function public.ocultar_conversa_jogador(uuid) from public, anon;
grant execute on function public.ocultar_conversa_jogador(uuid) to authenticated;
