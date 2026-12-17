-- Mapas ligados às histórias (para agrupar "mesmas histórias" na página de Mapas)
create table public.cronica_mapas (
  cronica_id uuid not null references public.cronicas(id) on delete cascade,
  mapa_id uuid not null references public.mapas(id) on delete cascade,
  primary key (cronica_id, mapa_id)
);
create index on public.cronica_mapas (mapa_id);
alter table public.cronica_mapas enable row level security;
create policy "todos veem mapas das historias" on public.cronica_mapas for select to anon, authenticated using (true);
create policy "admin liga mapas" on public.cronica_mapas for insert to authenticated with check ((select public.sou_admin()));
create policy "admin desliga mapas" on public.cronica_mapas for delete to authenticated using ((select public.sou_admin()));
