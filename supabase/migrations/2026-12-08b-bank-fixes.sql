-- Fixes from the bank check (8 Dec 2026). Paste into the Supabase SQL editor, Run.
-- 1. Backup first. 2. Each change checks the client name matches exactly one
--    project, otherwise NOTHING is changed and it stops with a message.

create table if not exists backup_20261208b_projects as table projects;
create table if not exists backup_20261208b_maintenance_payments as table maintenance_payments;
alter table backup_20261208b_projects enable row level security;
alter table backup_20261208b_maintenance_payments enable row level security;

do $$
declare r int; m int; s int; d int; c int; b int; h int;
begin
  select count(*) into r from projects where name ilike '%rackz%';
  select count(*) into m from projects where name ilike '%md transport%';
  select count(*) into s from projects where name ilike '%sli dala%' or name ilike '%slidala%';
  select count(*) into d from projects where name ilike '%darragh%' or client_name ilike '%darragh%';
  select count(*) into c from projects where name ilike '%clarke%' or client_name ilike '%clarke%';
  select count(*) into b from projects where name ilike '%prestige%';
  select count(*) into h from projects where name ilike '%home perfection%';
  if r <> 1 or m <> 1 or s <> 1 or d <> 1 or c <> 1 or b <> 1 or h <> 1 then
    raise exception 'Stopped, nothing changed. Matches: Rackzz %, MD Transport %, Sli Dala %, Darragh %, Clarkes %, Prestige %, Home Perfection % (expected 1 each)', r, m, s, d, c, b, h;
  end if;

  -- Rackzz, MD Transport, Prestige Barbers, Home Perfection: no maintenance charged in year one
  delete from maintenance_payments
   where project_id in (select id from projects
                         where name ilike '%rackz%' or name ilike '%md transport%' or name ilike '%prestige%'
                            or name ilike '%home perfection%');

  -- Sli Dala: €25 written off (Warren paid €350 + €375)
  update projects set budget_amount = 725,
         notes = coalesce(notes || E'\n', '') || '€25 written off (paid €725 of €750), Dec 2026'
   where (name ilike '%sli dala%' or name ilike '%slidala%') and budget_amount = 750;

  -- Darragh + Clarkes: final invoices sent, not paid
  update projects set invoice_paid_at = null
   where name ilike '%darragh%' or client_name ilike '%darragh%'
      or name ilike '%clarke%' or client_name ilike '%clarke%';
end $$;

-- Check
select p.name, p.budget_amount, p.deposit_paid_at, p.invoice_paid_at,
       (select count(*) from maintenance_payments mp where mp.project_id = p.id) as maintenance_payments
from projects p
where p.name ilike any (array['%rackz%','%md transport%','%prestige%','%home perfection%','%sli dala%','%slidala%','%darragh%','%clarke%'])
   or p.client_name ilike any (array['%darragh%','%clarke%']);
