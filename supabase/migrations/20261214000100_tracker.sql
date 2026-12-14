begin;

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> '')
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  department_id uuid not null references public.departments(id),
  role text not null default 'employee' check (role in ('employee', 'manager')),
  created_at timestamptz not null default now()
);

create table public.use_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  problem text not null check (char_length(btrim(problem)) between 1 and 4000),
  ai_tool text not null check (ai_tool in ('ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Other')),
  department_id uuid not null references public.departments(id),
  hours_saved_per_week numeric not null check (
    hours_saved_per_week >= 0 and hours_saved_per_week < 'Infinity'::numeric
  ),
  status text not null default 'Idea' check (status in ('Idea', 'Testing', 'In use', 'Rejected')),
  manager_comment text check (char_length(manager_comment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index use_cases_owner_created_idx on public.use_cases (user_id, created_at desc, id desc);
create index use_cases_created_idx on public.use_cases (created_at desc, id desc);

insert into public.departments (name) values ('Finance'), ('HR'), ('IT'), ('Marketing'), ('Sales');

create schema if not exists private;

create function private.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, department_id)
  values (new.id, btrim(new.raw_user_meta_data ->> 'full_name'),
          (new.raw_user_meta_data ->> 'department_id')::uuid);
  return new;
end;
$$;

create trigger create_tracker_profile
after insert on auth.users
for each row execute function private.create_profile();

create function private.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'manager'
  );
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create trigger set_use_case_updated_at
before update on public.use_cases
for each row execute function private.set_updated_at();

-- The normal update endpoint only has grants for employee-editable columns.
-- This function is the sole browser-write path for the two review fields.
create function public.review_use_case(case_id uuid, next_status text, comment_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_manager() then
    raise exception 'Manager access required' using errcode = '42501';
  end if;
  update public.use_cases
  set status = next_status, manager_comment = nullif(btrim(comment_text), '')
  where id = case_id;
  if not found then
    raise exception 'Use case no longer exists' using errcode = 'P0002';
  end if;
end;
$$;

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.use_cases enable row level security;

revoke all on public.departments, public.profiles, public.use_cases from public, anon, authenticated;
grant select on public.departments to anon, authenticated;
grant select on public.profiles, public.use_cases to authenticated;
grant insert (title, problem, ai_tool, department_id, hours_saved_per_week),
      update (title, problem, ai_tool, department_id, hours_saved_per_week),
      delete on public.use_cases to authenticated;

revoke all on function private.create_profile(), private.set_updated_at(),
  private.is_manager(), public.review_use_case(uuid, text, text) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_manager(), public.review_use_case(uuid, text, text) to authenticated;

-- Sign-up needs the public department names before a session exists.
create policy departments_read on public.departments for select to anon, authenticated using (true);
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_manager()));
create policy use_cases_read on public.use_cases for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_manager()));
create policy use_cases_insert on public.use_cases for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'Idea' and manager_comment is null);
create policy use_cases_update on public.use_cases for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy use_cases_delete on public.use_cases for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
