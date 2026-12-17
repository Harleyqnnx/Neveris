-- Marca a conversa como lida usando o relógio do servidor (confirmação de leitura confiável)
create or replace function public.marcar_visto(p_conversa uuid, p_lado text)
returns void language plpgsql set search_path = '' as $$
begin
  if p_lado = 'mestre' then
    update public.conversas set visto_mestre_em = now() where id = p_conversa;
  elsif p_lado = 'jogador' then
    update public.conversas set visto_jogador_em = now() where id = p_conversa;
  end if;
end; $$;
revoke execute on function public.marcar_visto(uuid, text) from public, anon;
grant execute on function public.marcar_visto(uuid, text) to authenticated;
