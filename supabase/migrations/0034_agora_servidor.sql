-- hora do servidor, para os celulares não dependerem do relógio de cada aparelho
create or replace function public.agora() returns timestamptz language sql stable set search_path to '' as $$ select now() $$;
grant execute on function public.agora() to anon, authenticated;
