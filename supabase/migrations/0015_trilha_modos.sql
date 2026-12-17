-- Modos de reprodução da trilha: repetir (nao | lista | faixa) e ordem aleatória
alter table public.trilha_estado
  add column if not exists repetir text not null default 'lista' check (repetir in ('nao', 'lista', 'faixa')),
  add column if not exists aleatorio boolean not null default false;

-- muda só o modo, sem mexer em quem está controlando a música
create or replace function public.trilha_modo(p_repetir text, p_aleatorio boolean)
returns public.trilha_estado
language plpgsql
set search_path to ''
as $$
declare v public.trilha_estado;
begin
  update public.trilha_estado set repetir = p_repetir, aleatorio = p_aleatorio
  where id = 1
  returning * into v;
  if v.id is null then raise exception 'sem permissão para controlar a trilha'; end if;
  return v;
end; $$;

revoke all on function public.trilha_modo(text, boolean) from public, anon;
grant execute on function public.trilha_modo(text, boolean) to authenticated;
