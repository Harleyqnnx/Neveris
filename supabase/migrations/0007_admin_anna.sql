-- Segunda conta de admin
insert into public.admin_convites (email) values ('annacarolinesevla@gmail.com') on conflict do nothing;
insert into public.admins (user_id) select id from auth.users where email = 'annacarolinesevla@gmail.com' on conflict do nothing;
