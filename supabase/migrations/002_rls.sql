create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

alter table profiles enable row level security;
alter table bookings enable row level security;
alter table booking_passengers enable row level security;
alter table booking_addons enable row level security;
alter table payments enable row level security;
alter table saved_passengers enable row level security;
alter table seat_holds enable row level security;
alter table email_log enable row level security;
alter table airports enable row level security;
alter table airlines enable row level security;
alter table aircraft_types enable row level security;
alter table flights enable row level security;
alter table fares enable row level security;
alter table addons enable row level security;
alter table destinations enable row level security;
alter table visa_rules enable row level security;
alter table fx_rates enable row level security;
alter table flight_templates enable row level security;

create policy profiles_self on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_upd on profiles for update using (id = auth.uid())
  with check ((id = auth.uid() and role = 'user') or is_admin());
create policy bookings_own on bookings for all
  using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());
create policy bp_own on booking_passengers for all
  using (exists (select 1 from bookings b where b.id = booking_id and (b.user_id = auth.uid() or is_admin())));
create policy ba_own on booking_addons for all
  using (exists (select 1 from bookings b where b.id = booking_id and (b.user_id = auth.uid() or is_admin())));
create policy pay_read on payments for select
  using (exists (select 1 from bookings b where b.id = booking_id and (b.user_id = auth.uid() or is_admin())));
create policy sp_own on saved_passengers for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy holds_read on seat_holds for select using (true);
create policy email_admin on email_log for select using (is_admin());

do $$ declare t text; begin
  foreach t in array array['airports','airlines','aircraft_types','flights','fares','addons','destinations','visa_rules','fx_rates'] loop
    execute format('create policy %I_read on %I for select using (true)', t, t);
    execute format('create policy %I_admin on %I for all using (is_admin()) with check (is_admin())', t, t);
  end loop;
end $$;

create policy ft_admin on flight_templates for all using (is_admin()) with check (is_admin());
