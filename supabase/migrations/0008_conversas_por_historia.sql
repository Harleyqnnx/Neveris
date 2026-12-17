-- Cada conversa do celular pertence a uma História (crônica)
alter table public.conversas add column cronica_id uuid references public.cronicas (id) on delete cascade;
create index on public.conversas (cronica_id, contato_id);

drop index public.conversas_par;
create unique index conversas_par on public.conversas
  (coalesce(cronica_id::text, ''), contato_id, coalesce(remetente_personagem_id::text, lower(remetente_nome)));
