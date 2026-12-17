-- Mapas do universo
create table public.mapas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  titulo text not null,
  regiao text,
  descricao text,
  imagem_url text,
  publico boolean not null default true,
  ordem int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.mapas (publico, ordem);
create trigger mapas_updated before update on public.mapas
  for each row execute function public.tocar_updated_at();

alter table public.mapas enable row level security;
create policy "ler mapas" on public.mapas for select to anon, authenticated
  using (publico or (select public.sou_admin()));
create policy "admin escreve mapas" on public.mapas for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));

-- Mapas costumam ser imagens grandes: limite de 25 MB por arquivo
update storage.buckets set file_size_limit = 26214400 where id = 'neveris';
