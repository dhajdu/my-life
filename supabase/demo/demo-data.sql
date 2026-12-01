-- My Life: sample data for a practice install. Everything here is made up:
-- Alex Rivera, a designer who lives in Lisbon. Load it only into a practice
-- project, never into your real one (README, "Practice install with sample data").
--
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/demo/demo-data.sql
--
-- Run it after 00, 01 and 02, and after signing in once as the owner, so the
-- owner's account exists. Dates are relative to today, so the demo stays
-- current. It refuses to run twice (it checks for the demo's journal days).
-- Memories rows point at images that are not uploaded, so those tiles show
-- their captions without a picture.

do $$
declare
  o uuid;
  a_body uuid := (select id from public.areas where slug = 'body');
  a_mind uuid := (select id from public.areas where slug = 'mind');
  a_work uuid := (select id from public.areas where slug = 'work');
  a_places uuid := (select id from public.areas where slug = 'places');
  a_people uuid := (select id from public.areas where slug = 'people');
  a_direction uuid := (select id from public.areas where slug = 'direction');
  m_weight uuid := (select id from public.metrics where slug = 'weight_kg');
  m_steps uuid := (select id from public.metrics where slug = 'steps');
  m_sleep uuid := (select id from public.metrics where slug = 'sleep_hours');
  m_recovery uuid := (select id from public.metrics where slug = 'whoop_recovery');
  m_strain uuid := (select id from public.metrics where slug = 'whoop_strain');
  p_lis uuid; p_bcn uuid; p_jfk uuid; p_hnd uuid; p_home uuid;
  h_bcn uuid; h_jfk uuid; h_tyo uuid;
  t_bcn uuid; t_jfk uuid; t_tyo uuid;
  d date;
  i int;
begin
  select u.id into o from auth.users u join public.life_settings s on s.id and lower(u.email) = s.owner_email;
  if o is null then
    raise exception 'Sign in once as the owner (LIFE_OWNER_EMAIL) before loading the demo data';
  end if;
  if exists (select 1 from public.entries where owner_id = o and external_id like 'demo:%') then
    raise exception 'The demo data is already loaded';
  end if;

  -- ===== Places =====
  insert into public.places (owner_id, name, city, country, lat, lng, kind) values
    (o, 'Home', 'Lisbon', 'Portugal', 38.7223, -9.1393, 'home') returning id into p_home;
  insert into public.places (owner_id, name, city, country, lat, lng, kind, iata) values
    (o, 'Lisbon Humberto Delgado', 'Lisbon', 'Portugal', 38.7813, -9.1359, 'airport', 'LIS') returning id into p_lis;
  insert into public.places (owner_id, name, city, country, lat, lng, kind, iata) values
    (o, 'Barcelona El Prat', 'Barcelona', 'Spain', 41.2974, 2.0833, 'airport', 'BCN') returning id into p_bcn;
  insert into public.places (owner_id, name, city, country, lat, lng, kind, iata) values
    (o, 'New York JFK', 'New York', 'United States', 40.6413, -73.7781, 'airport', 'JFK') returning id into p_jfk;
  insert into public.places (owner_id, name, city, country, lat, lng, kind, iata) values
    (o, 'Tokyo Haneda', 'Tokyo', 'Japan', 35.5494, 139.7798, 'airport', 'HND') returning id into p_hnd;
  insert into public.places (owner_id, name, city, country, lat, lng, kind) values
    (o, 'Hotel Mar Blau', 'Barcelona', 'Spain', 41.3851, 2.1734, 'hotel') returning id into h_bcn;
  insert into public.places (owner_id, name, city, country, lat, lng, kind) values
    (o, 'The Hudson Loft', 'New York', 'United States', 40.7411, -74.0018, 'hotel') returning id into h_jfk;
  insert into public.places (owner_id, name, city, country, lat, lng, kind) values
    (o, 'Shibuya Garden Inn', 'Tokyo', 'Japan', 35.6595, 139.7005, 'hotel') returning id into h_tyo;

  -- ===== Trips: two past, one coming up =====
  insert into public.trips (owner_id, title, start_on, end_on, primary_place_id, purpose)
    values (o, 'Barcelona', current_date - 75, current_date - 71, h_bcn, 'personal') returning id into t_bcn;
  insert into public.trips (owner_id, title, start_on, end_on, primary_place_id, purpose)
    values (o, 'New York', current_date - 30, current_date - 24, h_jfk, 'business') returning id into t_jfk;
  insert into public.trips (owner_id, title, start_on, end_on, primary_place_id, purpose)
    values (o, 'Tokyo', current_date + 18, current_date + 27, h_tyo, 'business') returning id into t_tyo;

  insert into public.trip_legs (owner_id, trip_id, kind, confirmation_code, provider, number, origin_place_id, destination_place_id, starts_at, start_tz, ends_at, end_tz, leg_key) values
    (o, t_bcn, 'flight', 'DMO1A2', 'Demo Air', 'DA210', p_lis, p_bcn, ((current_date - 75) + time '08:10') at time zone 'Europe/Lisbon', 'Europe/Lisbon', ((current_date - 75) + time '11:15') at time zone 'Europe/Madrid', 'Europe/Madrid', 'demo:DA210'),
    (o, t_bcn, 'hotel', 'MB-4471', 'Hotel Mar Blau', null, null, h_bcn, ((current_date - 75) + time '15:00') at time zone 'Europe/Madrid', 'Europe/Madrid', ((current_date - 71) + time '11:00') at time zone 'Europe/Madrid', 'Europe/Madrid', 'demo:hotel-bcn'),
    (o, t_bcn, 'flight', 'DMO1A2', 'Demo Air', 'DA211', p_bcn, p_lis, ((current_date - 71) + time '18:40') at time zone 'Europe/Madrid', 'Europe/Madrid', ((current_date - 71) + time '19:50') at time zone 'Europe/Lisbon', 'Europe/Lisbon', 'demo:DA211'),
    (o, t_jfk, 'flight', 'DMO7K9', 'Demo Air', 'DA100', p_lis, p_jfk, ((current_date - 30) + time '10:30') at time zone 'Europe/Lisbon', 'Europe/Lisbon', ((current_date - 30) + time '13:20') at time zone 'America/New_York', 'America/New_York', 'demo:DA100'),
    (o, t_jfk, 'hotel', 'HL-2208', 'The Hudson Loft', null, null, h_jfk, ((current_date - 30) + time '15:00') at time zone 'America/New_York', 'America/New_York', ((current_date - 24) + time '11:00') at time zone 'America/New_York', 'America/New_York', 'demo:hotel-jfk'),
    (o, t_jfk, 'flight', 'DMO7K9', 'Demo Air', 'DA101', p_jfk, p_lis, ((current_date - 25) + time '21:00') at time zone 'America/New_York', 'America/New_York', ((current_date - 24) + time '08:45') at time zone 'Europe/Lisbon', 'Europe/Lisbon', 'demo:DA101'),
    (o, t_tyo, 'flight', 'DMO3Q4', 'Demo Air', 'DA450', p_lis, p_hnd, ((current_date + 18) + time '13:05') at time zone 'Europe/Lisbon', 'Europe/Lisbon', ((current_date + 19) + time '16:30') at time zone 'Asia/Tokyo', 'Asia/Tokyo', 'demo:DA450'),
    (o, t_tyo, 'hotel', 'SG-9013', 'Shibuya Garden Inn', null, null, h_tyo, ((current_date + 19) + time '15:00') at time zone 'Asia/Tokyo', 'Asia/Tokyo', ((current_date + 27) + time '11:00') at time zone 'Asia/Tokyo', 'Asia/Tokyo', 'demo:hotel-tyo'),
    (o, t_tyo, 'flight', 'DMO3Q4', 'Demo Air', 'DA451', p_hnd, p_lis, ((current_date + 27) + time '12:20') at time zone 'Asia/Tokyo', 'Asia/Tokyo', ((current_date + 27) + time '19:10') at time zone 'Europe/Lisbon', 'Europe/Lisbon', 'demo:DA451');

  -- ===== Journal: the last seven days =====
  for i in 0..6 loop
    d := current_date - i;
    insert into public.entries (owner_id, area_id, kind, entry_date, title, body_md, external_id, fields)
    values (
      o, a_mind, 'journal', d,
      'Journal - ' || (array['Ship the studio site redesign', 'Write the client proposal for Harbour Coffee', 'Plan the Tokyo workshop', 'Finish the brand guide draft', 'Clear the inbox and invoices', 'Sketch the new portfolio layout', 'Call three past clients'])[i + 1],
      '### **Morning Gratitude **🙏🏽' || E'\n\n' ||
        '- ' || (array['A slow coffee on the balcony', 'Sun on the river walk', 'A kind note from a client', 'Dinner with Sam', 'A quiet Sunday', 'Finishing a hard drawing', 'A long call with my sister'])[i + 1] || E'\n' ||
        '- Good sleep' || E'\n' || '- The tram running on time' || E'\n\n' ||
        '#  ❶ **The One Thing**' || E'\n\n' ||
        '**Today**: ' || (array['Ship the studio site redesign', 'Write the client proposal for Harbour Coffee', 'Plan the Tokyo workshop', 'Finish the brand guide draft', 'Clear the inbox and invoices', 'Sketch the new portfolio layout', 'Call three past clients'])[i + 1] || E'\n' ||
        '**Health**: 30 minute run along the river' || E'\n',
      'demo:journal:' || d,
      jsonb_build_object(
        'one_thing', (array['Ship the studio site redesign', 'Write the client proposal for Harbour Coffee', 'Plan the Tokyo workshop', 'Finish the brand guide draft', 'Clear the inbox and invoices', 'Sketch the new portfolio layout', 'Call three past clients'])[i + 1],
        'one_thing_health', '30 minute run along the river',
        'gratitude', jsonb_build_array((array['A slow coffee on the balcony', 'Sun on the river walk', 'A kind note from a client', 'Dinner with Sam', 'A quiet Sunday', 'Finishing a hard drawing', 'A long call with my sister'])[i + 1], 'Good sleep', 'The tram running on time'),
        'nhb', ''
      )
    );
  end loop;

  insert into public.todos (owner_id, title, added_on, planned_on, done_on, sort_order) values
    (o, 'Send the Harbour Coffee proposal', current_date - 1, current_date, null, 1),
    (o, 'Book the Tokyo workshop room', current_date - 2, current_date, null, 2),
    (o, 'Renew the domain for the studio site', current_date - 3, null, null, 3),
    (o, 'Pay the quarterly tax estimate', current_date - 5, null, current_date - 1, 4);

  -- ===== Goals: the One Thing ladder =====
  insert into public.goals (owner_id, area_id, title, horizon, track, status) values
    (o, a_direction, 'Run a small, independent design studio that funds a calm life by the sea', 'vision', 'business', 'open'),
    (o, a_body, 'Stay strong and well enough to run a half marathon at 50', 'vision', 'health', 'open');
  insert into public.goals (owner_id, area_id, title, horizon, track, status, due_on) values
    (o, a_work, 'Sign four retainer clients', 'year', 'business', 'behind', make_date(extract(year from current_date)::int, 12, 31)),
    (o, a_body, 'Run 1,000 km this year', 'year', 'health', 'open', make_date(extract(year from current_date)::int, 12, 31));
  insert into public.goals (owner_id, area_id, title, horizon, track, status, period, focus) values
    (o, a_work, 'Launch the new studio site', 'month', 'business', 'open', to_char(current_date, 'YYYY-MM'), true),
    (o, a_body, 'Run three times a week', 'month', 'health', 'open', to_char(current_date, 'YYYY-MM'), false),
    (o, a_work, 'Send two proposals', 'week', 'business', 'open', to_char(date_trunc('week', current_date), 'YYYY-MM-DD'), true),
    (o, a_body, 'Sleep seven hours a night', 'week', 'health', 'open', to_char(date_trunc('week', current_date), 'YYYY-MM-DD'), false);
  insert into public.goals (owner_id, area_id, title, horizon, track, status, metric_id, target_value, period) values
    (o, a_body, 'Average 8,000 steps a day', 'month', 'health', 'open', m_steps, 8000, to_char(current_date, 'YYYY-MM'));

  -- ===== Health: 90 days of readings, smooth and made up =====
  for i in 0..89 loop
    d := current_date - i;
    insert into public.measurements (owner_id, metric_id, measured_on, value) values
      (o, m_weight, d, round((72.5 + 0.8 * sin(i / 9.0) + i * 0.01)::numeric, 1)),
      (o, m_steps, d, round(7600 + 2400 * sin(i / 3.0))),
      (o, m_sleep, d, round((7.1 + 0.6 * cos(i / 4.0))::numeric, 2));
    if m_recovery is not null then
      insert into public.measurements (owner_id, metric_id, measured_on, value) values
        (o, m_recovery, d, round(62 + 20 * sin(i / 5.0))),
        (o, m_strain, d, round((11 + 3 * cos(i / 6.0))::numeric, 1));
    end if;
  end loop;

  -- One blood panel, three months ago.
  insert into public.lab_results (owner_id, tested_on, lab, category, panel, analyte, value, unit, ref_low, ref_high, ref_text, flag, sort_order) values
    (o, current_date - 90, 'Demo Lab', 'hba1c', 'HbA1c', 'HbA1c', 5.4, '%', null, 5.6, 'Normal under 5.7', 'normal', 1),
    (o, current_date - 90, 'Demo Lab', 'biochemistry', 'Glucose', 'Glucose (fasting)', 91, 'mg/dL', 70, 99, '70 to 99', 'normal', 2),
    (o, current_date - 90, 'Demo Lab', 'lipids', 'Lipid Panel', 'LDL Cholesterol', 118, 'mg/dL', null, 99, 'Optimal under 100', 'high', 3),
    (o, current_date - 90, 'Demo Lab', 'lipids', 'Lipid Panel', 'HDL Cholesterol', 58, 'mg/dL', 40, null, '40 and over', 'normal', 4),
    (o, current_date - 90, 'Demo Lab', 'vitamins', 'Vitamins', 'Vitamin D (25-OH)', 27, 'ng/mL', 30, 100, '30 to 100', 'low', 5);
  insert into public.measurements (owner_id, metric_id, measured_on, value)
  select o, m.id, current_date - 90, v.value
  from (values ('hba1c', 5.4), ('glucose_fasting', 91), ('ldl', 118), ('hdl', 58), ('vitamin_d', 27)) as v(slug, value)
  join public.metrics m on m.slug = v.slug
  on conflict do nothing;

  -- ===== Timeline records =====
  insert into public.records (owner_id, area_id, kind, title, started_on, date_precision, notes) values
    (o, a_work, 'company', 'Opened Rivera Studio', make_date(extract(year from current_date)::int - 4, 3, 1), 'month', 'Brand and web design for small food and travel businesses'),
    (o, a_places, 'home', 'Moved to Lisbon', make_date(extract(year from current_date)::int - 6, 9, 1), 'month', null),
    (o, a_people, 'milestone', 'Sam and I got married', make_date(extract(year from current_date)::int - 2, 6, 14), 'day', null),
    (o, a_body, 'milestone', 'First half marathon', make_date(extract(year from current_date)::int - 1, 10, 20), 'day', '2:04, a long way from fast');

  -- ===== Memories (no image files: captions only) =====
  insert into public.memories (owner_id, google_media_id, storage_path, thumb_path, mime_type, width, height, taken_at, filename, caption) values
    (o, 'demo-1', o || '/demo/demo-1.jpg', o || '/demo/demo-1-thumb.jpg', 'image/jpeg', 1600, 1067, (current_date - 73) + time '19:30', 'demo-1.jpg', 'Sunset at Barceloneta'),
    (o, 'demo-2', o || '/demo/demo-2.jpg', o || '/demo/demo-2-thumb.jpg', 'image/jpeg', 1600, 1067, (current_date - 27) + time '12:10', 'demo-2.jpg', 'Lunch with the Harbour Coffee team'),
    (o, 'demo-3', o || '/demo/demo-3.jpg', o || '/demo/demo-3-thumb.jpg', 'image/jpeg', 1067, 1600, (current_date - 3) + time '08:00', 'demo-3.jpg', 'River run before work');

  -- ===== Last month's review =====
  insert into public.month_reviews (owner_id, period, headline, summary, grade_health, grade_business, health_md, business_md, moves_md, numbers, closing, status) values
    (o, to_char(current_date - interval '1 month', 'YYYY-MM'), 'A good month, mostly',
     'New York went well and brought one retainer. Running slipped while travelling.',
     'B-', 'B+',
     '- Ran 9 times against a target of 12' || E'\n' || '- Sleep held at seven hours',
     '- Signed Harbour Coffee as a retainer' || E'\n' || '- Studio site still not live',
     '- Run three times a week, travel or not' || E'\n' || '- Launch the studio site',
     array['12 runs', '2 proposals'], 'Keep it simple.', 'done');
end $$;
