-- Directors' wages per month. Paste into the Supabase SQL editor, Run.
-- SAFE: only ADDS one new, empty table. Nothing existing is touched.
-- Safe to re-run.

create table if not exists director_pay (
  id uuid primary key default gen_random_uuid(),
  month date not null,                 -- first day of the month
  director text not null,              -- 'Liam' or 'Paddy'
  amount numeric not null default 0,
  updated_at timestamptz not null default now(),
  unique (month, director)
);
alter table director_pay enable row level security;
drop policy if exists "authenticated users can do anything with director_pay" on director_pay;
create policy "authenticated users can do anything with director_pay"
  on director_pay for all to authenticated using (true) with check (true);
