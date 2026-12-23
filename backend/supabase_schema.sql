-- Apex TwinBMS — Supabase (PostgreSQL) Schema
-- Run this entire script once in Supabase Dashboard -> SQL Editor -> New Query

create table if not exists public.building_settings (
  id text primary key default 'default',
  building_name text not null default 'Apex Meridian Tower — Wing A',
  location text not null default 'Tech District · Sector 4',
  total_floors integer not null default 3,
  total_area_sqm double precision not null default 1079.0,
  electricity_tariff_usd double precision not null default 0.16,
  simulation_speed double precision not null default 1.0,
  notifications_enabled boolean not null default true,
  auto_mitigation_alerts boolean not null default true,
  thresholds jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id text primary key,
  name text not null,
  floor integer not null,
  zone text not null,
  area_sqm double precision not null,
  capacity integer not null,
  status text not null default 'optimal',
  temperature double precision not null,
  humidity double precision not null,
  co2_ppm double precision not null,
  aqi double precision not null,
  occupancy integer not null default 0,
  energy_kw double precision not null,
  daily_kwh double precision not null,
  target_temp double precision not null default 22.5,
  fire_detected boolean not null default false,
  smoke_level double precision not null default 0.0,
  spatial jsonb not null,
  simulated boolean not null default true
);

create table if not exists public.devices (
  id text primary key,
  name text not null,
  type text not null,
  room_id text not null references public.rooms(id) on delete cascade,
  room_name text not null,
  floor integer not null,
  is_on boolean not null default false,
  status text not null default 'standby',
  rated_kw double precision not null,
  current_kw double precision not null default 0.0,
  level integer not null default 0,
  target_temp double precision,
  last_changed text not null,
  simulated boolean not null default true
);

create index if not exists idx_devices_room_id on public.devices(room_id);

create table if not exists public.device_logs (
  id text primary key,
  timestamp text not null,
  device_id text not null,
  device_name text not null,
  device_type text not null,
  room_id text not null,
  room_name text not null,
  action text not null,
  previous_state text not null,
  new_state text not null,
  source text not null
);

create index if not exists idx_device_logs_ts on public.device_logs(timestamp desc);

create table if not exists public.alerts (
  id text primary key,
  timestamp text not null,
  room_id text not null,
  room_name text not null,
  floor integer not null,
  category text not null,
  severity text not null,
  title text not null,
  description text not null,
  metric_value double precision not null,
  threshold_value double precision not null,
  acknowledged boolean not null default false,
  acknowledged_at text,
  resolved boolean not null default false,
  simulated boolean not null default true
);

create index if not exists idx_alerts_ts on public.alerts(timestamp desc);

create table if not exists public.telemetry_history (
  id bigserial primary key,
  timestamp text not null,
  hour integer not null,
  day_of_week integer not null,
  room_id text not null,
  room_name text not null,
  floor integer not null,
  zone text not null,
  area_sqm double precision not null,
  occupancy integer not null,
  temperature double precision not null,
  humidity double precision not null,
  co2_ppm double precision not null,
  outdoor_temp double precision not null,
  lights_on integer not null,
  ac_on integer not null,
  hvac_on integer not null,
  energy_kw double precision not null,
  energy_kwh_6h double precision not null,
  simulated boolean not null default true
);

create index if not exists idx_telemetry_history_ts on public.telemetry_history(timestamp desc);
create index if not exists idx_telemetry_history_room_ts on public.telemetry_history(room_id, timestamp desc);
