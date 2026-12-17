-- Apelido de cada Escolhido no celular, por história
create table public.celular_perfis (
  cronica_id uuid not null references public.cronicas (id) on delete cascade,
  personagem_id uuid not null references public.personagens (id) on delete cascade,
  apelido text not null check (length(trim(apelido)) between 1 and 40),
  updated_at timestamptz not null default now(),
  primary key (cronica_id, personagem_id)
);
alter table public.celular_perfis enable row level security;
create policy "admin perfis" on public.celular_perfis for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));
alter publication supabase_realtime add table public.celular_perfis;
