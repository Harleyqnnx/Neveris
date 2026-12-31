-- Corvo: curtidas (uma por personagem por post)
create table if not exists public.corvo_curtidas (
  post_id uuid not null references public.corvo_posts(id) on delete cascade,
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  cronica_id uuid not null references public.cronicas(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, personagem_id)
);
create index if not exists corvo_curtidas_cronica_idx on public.corvo_curtidas(cronica_id);
alter table public.corvo_curtidas enable row level security;
create policy "admin curtidas" on public.corvo_curtidas for all using ((select sou_admin())) with check ((select sou_admin()));
alter publication supabase_realtime add table public.corvo_curtidas;
