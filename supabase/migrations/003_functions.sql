create or replace function hold_seat(p_booking uuid, p_flight uuid, p_seat text, p_mins int default 10)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_exp timestamptz := now() + make_interval(mins => p_mins);
begin
  if not exists (select 1 from bookings where id = p_booking and user_id = auth.uid()) then
    raise exception 'not your booking';
  end if;
  delete from seat_holds where expires_at < now();
  delete from seat_holds where booking_id = p_booking and flight_id = p_flight;
  if exists (select 1 from booking_passengers where flight_id = p_flight and seat = p_seat and active) then
    raise exception 'SEAT_TAKEN';
  end if;
  begin
    insert into seat_holds (flight_id, seat, booking_id, expires_at) values (p_flight, p_seat, p_booking, v_exp);
  exception when unique_violation then
    raise exception 'SEAT_HELD';
  end;
  update bookings set hold_expires_at = v_exp, status = 'held' where id = p_booking;
  return v_exp;
end $$;

create or replace function confirm_booking(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update booking_passengers bp set seat = h.seat
    from seat_holds h
   where bp.booking_id = p_booking and h.booking_id = p_booking and bp.seat is null;
  delete from seat_holds where booking_id = p_booking;
  update bookings set status = 'ticketed', hold_expires_at = null where id = p_booking;
  update fares f set seats_left = greatest(seats_left - 1, 0)
    from bookings b where b.id = p_booking and f.flight_id = b.flight_id and f.cabin = b.cabin;
end $$;

revoke execute on function confirm_booking(uuid) from public, anon, authenticated;

create or replace function expire_holds() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with d as (delete from seat_holds where expires_at < now() returning booking_id)
  update bookings set status = 'expired'
   where id in (select booking_id from d) and status in ('held','draft','pending_payment');
  get diagnostics n = row_count; return n;
end $$;

create or replace function min_fare_by_day(p_origin char, p_dest char, p_from date, p_days int default 5, p_cabin cabin_class default 'economy')
returns table (day date, min_price numeric, currency char(3))
language sql stable as $$
  select (f.dep_at at time zone 'Africa/Nairobi')::date, min(fa.price), min(fa.currency)
    from flights f join fares fa on fa.flight_id = f.id and fa.cabin = p_cabin
   where f.origin = p_origin and f.dest = p_dest
     and (f.dep_at at time zone 'Africa/Nairobi')::date >= p_from
     and (f.dep_at at time zone 'Africa/Nairobi')::date < p_from + p_days
   group by 1 order by 1
$$;
