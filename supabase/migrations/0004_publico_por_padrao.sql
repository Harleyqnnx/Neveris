-- Novos personagens e crônicas nascem públicos (rascunhos são privados pelo site)
alter table public.personagens alter column publico set default true;
alter table public.cronicas alter column publico set default true;
