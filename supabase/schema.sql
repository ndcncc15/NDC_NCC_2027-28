create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  cadet_id text unique,
  role text not null default 'cadet' check (role in ('cadet', 'cto')),
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  cadet_id uuid not null references public.profiles (id) on delete cascade,
  activity text not null,
  attended_on date not null,
  status text not null default 'present' check (status in ('present', 'absent', 'excused')),
  created_at timestamptz not null default now()
);

create table public.cadet_camps (
  id uuid primary key default gen_random_uuid(),
  cadet_id uuid not null references public.profiles (id) on delete cascade,
  camp_type text not null check (camp_type in ('ATC', 'TSC', 'EBSB', 'AITSC')),
  camp_name text not null,
  location text,
  starts_on date,
  ends_on date,
  status text not null default 'upcoming' check (status in ('upcoming', 'selected', 'completed')),
  created_at timestamptz not null default now()
);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  cadet_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  details text,
  achieved_on date,
  created_at timestamptz not null default now()
);

create or replace function public.is_ncc_cto()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'cto'
  );
$$;

create or replace function public.handle_new_ncc_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, cadet_id, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), 'Cadet'),
    nullif(new.raw_user_meta_data ->> 'cadet_id', ''),
    'cadet'
  );
  return new;
end;
$$;

create trigger on_auth_user_created_ncc_profile
  after insert on auth.users
  for each row execute function public.handle_new_ncc_user();

alter table public.profiles enable row level security;
alter table public.attendance enable row level security;
alter table public.cadet_camps enable row level security;
alter table public.achievements enable row level security;

create policy "Cadets and CTO can read profiles"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_ncc_cto()));
create policy "CTO manages profiles"
  on public.profiles for all to authenticated
  using ((select public.is_ncc_cto()))
  with check ((select public.is_ncc_cto()));

create policy "Cadets and CTO can read attendance"
  on public.attendance for select to authenticated
  using (cadet_id = (select auth.uid()) or (select public.is_ncc_cto()));
create policy "CTO manages attendance"
  on public.attendance for all to authenticated
  using ((select public.is_ncc_cto()))
  with check ((select public.is_ncc_cto()));

create policy "Cadets and CTO can read camps"
  on public.cadet_camps for select to authenticated
  using (cadet_id = (select auth.uid()) or (select public.is_ncc_cto()));
create policy "CTO manages camps"
  on public.cadet_camps for all to authenticated
  using ((select public.is_ncc_cto()))
  with check ((select public.is_ncc_cto()));

create policy "Cadets and CTO can read achievements"
  on public.achievements for select to authenticated
  using (cadet_id = (select auth.uid()) or (select public.is_ncc_cto()));
create policy "CTO manages achievements"
  on public.achievements for all to authenticated
  using ((select public.is_ncc_cto()))
  with check ((select public.is_ncc_cto()));

revoke all on function public.is_ncc_cto() from public;
grant execute on function public.is_ncc_cto() to authenticated;
grant select, insert, update, delete on public.profiles, public.attendance, public.cadet_camps, public.achievements to authenticated;

-- Disable public sign-ups in Supabase Auth. Create the CTO in the dashboard,
-- then promote that account using its Auth user UUID:
-- update public.profiles set role = 'cto', cadet_id = null where id = '<CTO_AUTH_USER_UUID>';
