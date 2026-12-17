-- Celular: conversas entre um jogador (Escolhido ou nome livre) e um personagem do site,
-- que o mestre responde. Só admins leem e escrevem.

create table public.conversas (
  id uuid primary key default gen_random_uuid(),
  contato_id uuid not null references public.personagens (id) on delete cascade,
  remetente_personagem_id uuid references public.personagens (id) on delete cascade,
  remetente_nome text not null,
  visto_jogador_em timestamptz not null default now(),
  visto_mestre_em timestamptz not null default 'epoch',
  ultima_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (remetente_personagem_id is null or remetente_personagem_id <> contato_id)
);
-- uma conversa por par (quem manda, contato)
create unique index conversas_par on public.conversas
  (contato_id, coalesce(remetente_personagem_id::text, lower(remetente_nome)));
create index on public.conversas (ultima_em desc);

create table public.mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.conversas (id) on delete cascade,
  lado text not null check (lado in ('jogador', 'contato')),
  texto text not null check (length(texto) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.mensagens (conversa_id, created_at);

-- cada mensagem nova atualiza o horário da conversa
create or replace function public.mensagem_atualiza_conversa()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.conversas set ultima_em = new.created_at where id = new.conversa_id;
  return new;
end; $$;
create trigger mensagens_atualiza_conversa after insert on public.mensagens
  for each row execute function public.mensagem_atualiza_conversa();

alter table public.conversas enable row level security;
alter table public.mensagens enable row level security;
create policy "admin conversas" on public.conversas for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));
create policy "admin mensagens" on public.mensagens for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));

-- tempo real
alter publication supabase_realtime add table public.mensagens, public.conversas;
