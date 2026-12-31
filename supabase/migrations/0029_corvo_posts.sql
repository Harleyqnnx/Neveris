-- Corvo: app de posts do Celular (respostas da IA via Edge Function corvo-responder)
create table if not exists public.corvo_posts (
  id uuid primary key default gen_random_uuid(),
  cronica_id uuid not null references public.cronicas(id) on delete cascade,
  resposta_a uuid references public.corvo_posts(id) on delete cascade,
  autor_personagem_id uuid references public.personagens(id) on delete cascade,
  autor_nome text,
  autor_usuario text,
  autor_cor text,
  texto text not null check (char_length(texto) between 1 and 500),
  ia boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists corvo_posts_cronica_idx on public.corvo_posts(cronica_id, created_at desc);
create index if not exists corvo_posts_resposta_idx on public.corvo_posts(resposta_a);
alter table public.corvo_posts enable row level security;
create policy "admin lê o corvo" on public.corvo_posts for select using ((select sou_admin()));
create policy "admin escreve no corvo" on public.corvo_posts for all using ((select sou_admin())) with check ((select sou_admin()));
alter publication supabase_realtime add table public.corvo_posts;
