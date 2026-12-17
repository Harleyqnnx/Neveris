-- E-mails autorizados a virar admin assim que a conta for criada
create table public.admin_convites (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table public.admin_convites enable row level security;
create policy "admin vê convites" on public.admin_convites for select to authenticated using ((select public.sou_admin()));

create or replace function public.promover_admin_convidado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.admin_convites where lower(email) = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end; $$;
revoke execute on function public.promover_admin_convidado() from public, anon, authenticated;

create trigger ao_criar_usuario_promover_admin
  after insert on auth.users
  for each row execute function public.promover_admin_convidado();

insert into public.admin_convites (email) values ('mndss.alice@gmail.com');
