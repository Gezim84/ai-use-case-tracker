-- For local development. The public demo manager intentionally uses fictional credentials.
create extension if not exists pgcrypto with schema extensions;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', person.id::uuid, 'authenticated', 'authenticated',
  person.email, extensions.crypt(person.password, extensions.gen_salt('bf')),
  now(), '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', person.full_name, 'department_id', departments.id),
  now(), now(), '', '', '', ''
from (values
  ('43c20000-0000-4000-8000-000000000001','manager@tracker.example','TrackerDemo2026!','Maya Chen','IT'),
  ('43c20000-0000-4000-8000-000000000002','sam@tracker.example','TrackerEmployee2026!','Sam Novak','Marketing'),
  ('43c20000-0000-4000-8000-000000000003','nia@tracker.example','TrackerEmployee2026!','Nia Reed','Finance')
) as person(id, email, password, full_name, department)
join public.departments on departments.name = person.department
on conflict (id) do nothing;

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users where id in (
  '43c20000-0000-4000-8000-000000000001', '43c20000-0000-4000-8000-000000000002',
  '43c20000-0000-4000-8000-000000000003'
)
on conflict (provider_id, provider) do nothing;

update public.profiles set role = 'manager' where id = '43c20000-0000-4000-8000-000000000001';

