-- One row per teacher. The whole tracker lives in the data column as JSON.
-- rev is a version counter: a device may only overwrite the version it last
-- read, which is what stops two devices from flattening each other's scores.
create table if not exists public.tracker_state (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb   not null default '{}'::jsonb,
  rev        integer not null default 0,
  client_id  text,
  updated_at timestamptz not null default now()
);

-- Safe if you ran an earlier version of this script.
alter table public.tracker_state add column if not exists rev integer not null default 0;

-- Row Level Security: this is what actually keeps one teacher's data private.
-- Without it, anyone with the public key could read everybody's scores.
alter table public.tracker_state enable row level security;

drop policy if exists "own row read"   on public.tracker_state;
drop policy if exists "own row insert" on public.tracker_state;
drop policy if exists "own row update" on public.tracker_state;

create policy "own row read"   on public.tracker_state
  for select using (auth.uid() = user_id);

create policy "own row insert" on public.tracker_state
  for insert with check (auth.uid() = user_id);

create policy "own row update" on public.tracker_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Table privileges. Row Level Security decides WHICH rows a teacher may touch;
-- these grants decide whether the table may be touched at all. Without them even
-- a correctly signed-in teacher gets: permission denied for table tracker_state.
-- Note that `anon` (signed out) is granted nothing on purpose.
grant select, insert, update on public.tracker_state to authenticated;

-- Lets the TV screen update the instant the iPad scores, without refreshing.
-- Guarded so re-running this whole script never errors.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tracker_state'
  ) then
    alter publication supabase_realtime add table public.tracker_state;
  end if;
end $$;
