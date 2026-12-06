create extension if not exists pgcrypto;
create type booking_status as enum ('draft','held','pending_payment','paid','ticketed','cancelled','expired');
create type pay_method as enum ('mpesa','card','airtel','bank');
create type pay_status as enum ('initiated','pending','success','failed','refunded');
create type cabin_class as enum ('economy','premium','business');
create type trip_scope as enum ('domestic','international');
create type user_role as enum ('user','admin');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text, email text, phone text,
  role user_role not null default 'user',
  lang text not null default 'en',
  currency text not null default 'KES',
  created_at timestamptz not null default now()
);

create table airports (
  iata char(3) primary key, name text not null, city text not null,
  country_code char(2) not null, tz text not null,
  lat numeric, lng numeric, image_url text
);

create table airlines (
  code text primary key, name text not null, logo_url text, is_lcc boolean not null default false
);

create table aircraft_types (
  code text primary key, name text not null,
  layout text not null,
  row_start int not null, row_end int not null,
  extra_legroom_rows int[] not null default '{}',
  exit_rows int[] not null default '{}'
);

create table flight_templates (
  id uuid primary key default gen_random_uuid(),
  airline text not null references airlines(code),
  flight_no text not null,
  origin char(3) not null references airports(iata),
  dest char(3) not null references airports(iata),
  dep_time time not null,
  duration_min int not null,
  stops int not null default 0, via char(3),
  aircraft text not null references aircraft_types(code),
  days int[] not null default '{1,2,3,4,5,6,7}',
  scope trip_scope not null,
  base_price numeric not null,
  currency char(3) not null,
  bag_kg int not null default 20,
  terminal_dep text, terminal_arr text,
  active boolean not null default true
);

create table flights (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references flight_templates(id) on delete set null,
  airline text not null references airlines(code),
  flight_no text not null,
  origin char(3) not null references airports(iata),
  dest char(3) not null references airports(iata),
  dep_at timestamptz not null, arr_at timestamptz not null,
  stops int not null default 0, via char(3),
  aircraft text not null references aircraft_types(code),
  scope trip_scope not null,
  bag_kg int not null default 20,
  gate text, terminal_dep text, terminal_arr text,
  status text not null default 'scheduled',
  unique (flight_no, dep_at)
);
create index flights_search_idx on flights (origin, dest, dep_at);

create table fares (
  id uuid primary key default gen_random_uuid(),
  flight_id uuid not null references flights(id) on delete cascade,
  cabin cabin_class not null,
  price numeric not null, currency char(3) not null,
  seats_left int not null default 20,
  includes jsonb not null default '{}',
  unique (flight_id, cabin)
);

create table addons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null, name text not null, description text,
  price_kes numeric not null, price_usd numeric not null,
  scope trip_scope, city text, image_url text, active boolean default true
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  pnr char(6) unique not null,
  user_id uuid not null references profiles(id),
  flight_id uuid not null references flights(id),
  cabin cabin_class not null default 'economy',
  status booking_status not null default 'draft',
  adults int not null default 1, children int not null default 0, infants int not null default 0,
  currency char(3) not null, subtotal numeric not null default 0,
  taxes numeric not null default 0, total numeric not null default 0,
  fx_rate numeric,
  contact_email text not null, contact_phone text not null,
  hold_expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index bookings_user_idx on bookings (user_id, created_at desc);

create table booking_passengers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  flight_id uuid not null references flights(id),
  title text, first_name text not null, last_name text not null,
  dob date, nationality char(2) default 'KE',
  doc_type text check (doc_type in ('id','passport')), doc_number text,
  seat text, seat_price numeric not null default 0,
  active boolean not null default true
);
create unique index one_seat_per_flight on booking_passengers (flight_id, seat)
  where seat is not null and active;

create table seat_holds (
  flight_id uuid not null references flights(id) on delete cascade,
  seat text not null,
  booking_id uuid not null references bookings(id) on delete cascade,
  expires_at timestamptz not null,
  primary key (flight_id, seat)
);

create table booking_addons (
  booking_id uuid references bookings(id) on delete cascade,
  addon_id uuid references addons(id),
  qty int not null default 1, price numeric not null,
  primary key (booking_id, addon_id)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  method pay_method not null, status pay_status not null default 'initiated',
  amount numeric not null, currency char(3) not null,
  phone text, provider_ref text,
  mpesa_checkout_id text unique, mpesa_receipt text,
  raw jsonb, created_at timestamptz not null default now()
);

create table saved_passengers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text, first_name text, last_name text, dob date,
  nationality char(2) default 'KE', doc_type text, doc_number text
);

create table fx_rates (
  base char(3) not null, quote char(3) not null, rate numeric not null,
  fetched_at timestamptz not null default now(), primary key (base, quote)
);
insert into fx_rates values ('USD','KES',129,now());

create table destinations (
  iata char(3) primary key references airports(iata),
  headline text, blurb text, image_url text, group_name text
);

create table visa_rules (
  id serial primary key, nationality char(2) not null, to_country char(2) not null,
  requirement text not null, note text
);

create table email_log (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id), to_email text, subject text,
  status text, sent_at timestamptz default now()
);

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          case when lower(new.email) = 'mzeeraiji@gmail.com' then 'admin'::user_role else 'user'::user_role end);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();
