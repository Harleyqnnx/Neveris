-- Mensagens com foto e mensagens apagadas ("Mensagem apagada" fica no lugar)
alter table public.mensagens
  add column imagem_url text,
  add column apagada boolean not null default false,
  add column apagada_em timestamptz;
alter table public.mensagens alter column texto drop not null;
alter table public.mensagens drop constraint mensagens_texto_check;
alter table public.mensagens add constraint mensagens_conteudo_check check (
  apagada
  or (texto is not null and length(texto) between 1 and 4000)
  or imagem_url is not null
);
alter table public.mensagens add constraint mensagens_texto_tamanho check (texto is null or length(texto) <= 4000);
