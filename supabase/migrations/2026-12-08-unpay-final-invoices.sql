-- Darragh Matthews + Clarkes memorial: final invoices were sent but NOT paid.
-- Clears only their "invoice paid on" date so they show as Outstanding.
-- Backs up both rows first; stops without changing anything unless each name
-- matches exactly one client.

create table if not exists backup_20261208_projects as table projects;
alter table backup_20261208_projects enable row level security;

do $$
declare d int; c int;
begin
  select count(*) into d from projects where name ilike '%darragh%' or client_name ilike '%darragh%';
  select count(*) into c from projects where name ilike '%clarke%' or client_name ilike '%clarke%';
  if d <> 1 or c <> 1 then
    raise exception 'Stopped, nothing changed: found % Darragh and % Clarkes clients (expected 1 each)', d, c;
  end if;
  update projects set invoice_paid_at = null
   where name ilike '%darragh%' or client_name ilike '%darragh%'
      or name ilike '%clarke%' or client_name ilike '%clarke%';
end $$;

-- Check: both should now show invoice_paid_at empty, deposits unchanged
select name, stage, budget_amount, deposit_amount, deposit_paid_at, invoice_paid_at
from projects
where name ilike '%darragh%' or client_name ilike '%darragh%'
   or name ilike '%clarke%' or client_name ilike '%clarke%';
