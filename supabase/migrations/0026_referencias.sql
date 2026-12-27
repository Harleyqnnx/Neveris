-- Referências das fichas: pastas, subpastas, fotos e vídeos
create table if not exists public.referencias (
  id uuid primary key default gen_random_uuid(),
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  pasta_id uuid references public.referencias(id) on delete cascade,
  tipo text not null check (tipo in ('pasta','imagem','video')),
  nome text,
  url text,
  created_at timestamptz not null default now()
);
create index if not exists referencias_personagem_idx on public.referencias(personagem_id);
create index if not exists referencias_pasta_idx on public.referencias(pasta_id);
alter table public.referencias enable row level security;
create policy "ver referências de fichas visíveis" on public.referencias for select using (
  exists (select 1 from public.personagens p where p.id = personagem_id and (p.publico or (select sou_admin())))
);
create policy "admin escreve referências" on public.referencias for all using ((select sou_admin())) with check ((select sou_admin()));
-- vídeos no armazenamento (até 50 MB por arquivo)
update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
  where id = 'neveris';
