-- My Life: your settings and the starter rows. Run last (README, Step 3), with psql:
--
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v owner_email="you@example.com" -f supabase/02-starter.sql
--
-- owner_email is the only address allowed to sign up, so it must be the same
-- as LIFE_OWNER_EMAIL. Safe to run again: it updates the email and skips rows
-- that are already there.

-- The one owner.
insert into public.life_settings (owner_email) values (lower(:'owner_email'))
on conflict (id) do update set owner_email = excluded.owner_email;

-- Sources the app writes to that the migrations do not create.
insert into public.sources (slug, name, method, cadence) values
  ('whoop', 'Whoop', 'Whoop API', 'daily'),
  ('lab', 'Lab results', 'Imported by script', 'on demand')
on conflict (slug) do nothing;

-- Whoop metrics (the Whoop sync fills any metric whose slug starts with whoop_).
insert into public.metrics (area_id, slug, name, unit, aggregation, direction, source_id)
select a.id, m.slug, m.name, m.unit, m.agg, m.dir, s.id
from (values
  ('whoop_recovery', 'Recovery (Whoop)', '%', 'avg', 'higher_better'),
  ('whoop_strain', 'Day strain (Whoop)', 'strain', 'avg', 'target'),
  ('whoop_hrv_ms', 'HRV (Whoop)', 'ms', 'avg', 'higher_better'),
  ('whoop_resting_hr', 'Resting heart rate (Whoop)', 'bpm', 'avg', 'lower_better'),
  ('whoop_sleep_hours', 'Sleep (Whoop)', 'hours', 'avg', 'higher_better'),
  ('whoop_sleep_performance', 'Sleep performance (Whoop)', '%', 'avg', 'higher_better'),
  ('whoop_kcal', 'Energy burned (Whoop)', 'kcal', 'avg', 'target'),
  ('whoop_workout_kcal', 'Workout energy (Whoop)', 'kcal', 'sum', 'target')
) as m(slug, name, unit, agg, dir)
join public.areas a on a.slug = 'body'
join public.sources s on s.slug = 'whoop'
on conflict (slug) do nothing;

-- The nine tracked blood markers, in US units. Change a unit and its range
-- here before your first import if your lab reports in mmol/L.
insert into public.metrics (area_id, slug, name, unit, aggregation, direction, source_id, ref_low, ref_high, ref_note)
select a.id, m.slug, m.name, m.unit, 'last', m.dir, s.id, m.lo, m.hi, m.note
from (values
  ('hba1c', 'HbA1c', '%', 'lower_better', null::numeric, 5.6::numeric, 'Normal under 5.7, prediabetes 5.7 to 6.4, diabetes 6.5 and over'),
  ('glucose_fasting', 'Fasting glucose', 'mg/dL', 'lower_better', 70, 99, 'Normal 70 to 99, prediabetes 100 to 125'),
  ('ldl', 'LDL cholesterol', 'mg/dL', 'lower_better', null, 99, 'Optimal under 100'),
  ('cholesterol_total', 'Total cholesterol', 'mg/dL', 'lower_better', null, 199, 'Desirable under 200'),
  ('triglycerides', 'Triglycerides', 'mg/dL', 'lower_better', null, 149, 'Normal under 150'),
  ('hdl', 'HDL cholesterol', 'mg/dL', 'higher_better', 40, null, '40 and over'),
  ('hs_crp', 'hs-CRP', 'mg/L', 'lower_better', null, 2.9, 'Low risk under 1, average 1 to 3'),
  ('egfr', 'eGFR', 'mL/min/1.73m2', 'higher_better', 90, null, '90 and over'),
  ('vitamin_d', 'Vitamin D (25-OH)', 'ng/mL', 'target', 30, 100, '30 to 100')
) as m(slug, name, unit, dir, lo, hi, note)
join public.areas a on a.slug = 'body'
join public.sources s on s.slug = 'lab'
on conflict (slug) do nothing;

-- Marketing: your brand, slug 'me' (rename it on the Brand page). Made now if
-- you have already signed in, otherwise at your first sign-in.
create or replace function public.life_seed_brand() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = (select lower(owner_email) from public.life_settings limit 1) then
    insert into public.brands (owner_id, slug, name) values (new.id, 'me', 'Me') on conflict (slug) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists life_seed_brand on auth.users;
create trigger life_seed_brand after insert on auth.users for each row execute function public.life_seed_brand();
insert into public.brands (owner_id, slug, name)
select u.id, 'me', 'Me' from auth.users u where lower(u.email) = lower(:'owner_email')
on conflict (slug) do nothing;
