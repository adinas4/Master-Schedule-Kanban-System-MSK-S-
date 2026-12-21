-- Additive logistics foundation for monitoring-supplier.
-- Existing users, vendors, schedules, delivery notes, and audit_logs remain the source of truth.

create table if not exists logistics_config (
  id integer primary key default 1 check (id = 1),
  slot_interval_minutes integer not null default 15 check (slot_interval_minutes > 0),
  buffer_between_trucks_minutes integer not null default 15 check (buffer_between_trucks_minutes >= 0),
  arrival_tolerance_minutes integer not null default 30 check (arrival_tolerance_minutes >= 0),
  default_loading_minutes integer not null default 120 check (default_loading_minutes > 0),
  default_unloading_minutes integer not null default 120 check (default_unloading_minutes > 0),
  timezone text not null default 'Asia/Jakarta',
  holidays jsonb not null default '[]'::jsonb,
  working_weekdays jsonb not null default '[1,2,3,4,5]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into logistics_config (id) values (1) on conflict (id) do nothing;

create table if not exists logistics_docks (
  id bigserial primary key,
  dock_number integer not null unique check (dock_number > 0),
  name text not null,
  activity_type text not null default 'both'
    check (activity_type in ('loading', 'unloading', 'both')),
  max_time_minutes integer not null default 120 check (max_time_minutes > 0),
  capacity integer not null default 1 check (capacity > 0),
  active boolean not null default true,
  notes text,
  created_by integer references users(id) on delete set null,
  updated_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists logistics_shifts (
  id bigserial primary key,
  name text not null unique,
  start_time time without time zone not null,
  end_time time without time zone not null,
  crosses_midnight boolean not null default false,
  capacity integer not null default 20 check (capacity > 0),
  active boolean not null default true,
  created_by integer references users(id) on delete set null,
  updated_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_time <> end_time)
);

create table if not exists logistics_shift_breaks (
  id bigserial primary key,
  shift_id bigint not null references logistics_shifts(id) on delete cascade,
  label text not null,
  start_time time without time zone not null,
  end_time time without time zone not null,
  crosses_midnight boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_time <> end_time),
  unique (shift_id, start_time, end_time)
);

create index if not exists idx_logistics_shift_breaks_shift
  on logistics_shift_breaks (shift_id, sort_order, start_time);

create table if not exists logistics_trucks (
  id bigserial primary key,
  supplier_id text references master_vendors(id) on delete set null,
  plate_number text not null,
  plate_normalized text not null unique,
  truck_type text not null,
  company text,
  capacity_kg numeric(18,3) check (capacity_kg is null or capacity_kg >= 0),
  capacity_cbm numeric(18,3) check (capacity_cbm is null or capacity_cbm >= 0),
  inner_length_cm numeric(18,2) check (inner_length_cm is null or inner_length_cm >= 0),
  inner_width_cm numeric(18,2) check (inner_width_cm is null or inner_width_cm >= 0),
  inner_height_cm numeric(18,2) check (inner_height_cm is null or inner_height_cm >= 0),
  driver_name text,
  driver_phone text,
  status text not null default 'available'
    check (status in ('available', 'scheduled', 'on_trip', 'maintenance', 'inactive')),
  verified_at timestamptz,
  verified_by integer references users(id) on delete set null,
  created_by integer references users(id) on delete set null,
  updated_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_logistics_trucks_supplier_status
  on logistics_trucks (supplier_id, status);

create table if not exists logistics_schedule_masters (
  id bigserial primary key,
  supplier_id text not null references master_vendors(id) on delete restrict,
  truck_id bigint references logistics_trucks(id) on delete set null,
  dock_id bigint not null references logistics_docks(id) on delete restrict,
  shift_id bigint not null references logistics_shifts(id) on delete restrict,
  weekday smallint not null check (weekday between 0 and 6),
  planned_start_time time without time zone not null,
  planned_end_time time without time zone not null,
  ends_next_day boolean not null default false,
  activity_type text not null default 'unloading' check (activity_type in ('loading', 'unloading')),
  cycle_code text,
  cycle_x integer check (cycle_x is null or cycle_x > 0),
  cycle_y integer check (cycle_y is null or cycle_y > 0),
  cycle_z integer check (cycle_z is null or cycle_z > 0),
  rit text,
  active boolean not null default true,
  notes text,
  change_reason text not null,
  created_by integer references users(id) on delete set null,
  updated_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (planned_start_time <> planned_end_time),
  check (
    (cycle_x is null and cycle_y is null and cycle_z is null)
    or (cycle_x is not null and cycle_y is not null and cycle_z is not null)
  )
);

alter table logistics_schedule_masters
  add column if not exists weekday smallint;

create index if not exists idx_logistics_schedule_masters_active_slot
  on logistics_schedule_masters (active, weekday, dock_id, shift_id, planned_start_time);

create table if not exists logistics_truck_requests (
  id bigserial primary key,
  supplier_id text not null references master_vendors(id) on delete cascade,
  token_hash char(64) not null unique,
  status text not null default 'open' check (status in ('open', 'revoked', 'expired')),
  expires_at timestamptz not null,
  submission_count integer not null default 0 check (submission_count >= 0),
  last_submitted_at timestamptz,
  created_by integer references users(id) on delete set null,
  revoked_by integer references users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table logistics_truck_requests
  add column if not exists token_ciphertext text,
  add column if not exists email_sent_at timestamptz,
  add column if not exists email_sent_to text,
  add column if not exists email_sent_by integer references users(id) on delete set null,
  add column if not exists email_last_subject text,
  add column if not exists email_send_count integer not null default 0,
  add column if not exists email_last_error text,
  add column if not exists email_smtp_status text,
  add column if not exists email_message_id text,
  add column if not exists email_rejected_to text;

create index if not exists idx_logistics_truck_requests_supplier_status
  on logistics_truck_requests (supplier_id, status, expires_at desc);

create table if not exists logistics_truck_request_submissions (
  id bigserial primary key,
  request_id bigint not null references logistics_truck_requests(id) on delete cascade,
  truck_id bigint references logistics_trucks(id) on delete set null,
  submitter_name text not null,
  company text not null,
  payload jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now()
);

create index if not exists idx_logistics_truck_request_submissions_request
  on logistics_truck_request_submissions (request_id, submitted_at desc);

create table if not exists logistics_appointments (
  id bigserial primary key,
  appointment_number text not null unique,
  supplier_id text not null references master_vendors(id) on delete restrict,
  delivery_note_id integer references delivery_notes(id) on delete set null,
  truck_id bigint references logistics_trucks(id) on delete set null,
  dock_id bigint references logistics_docks(id) on delete set null,
  shift_id bigint references logistics_shifts(id) on delete set null,
  planned_date date not null,
  planned_start_time time without time zone,
  planned_end_time time without time zone,
  ends_next_day boolean not null default false,
  activity_type text not null default 'unloading'
    check (activity_type in ('loading', 'unloading')),
  cycle_code text,
  cycle_x integer check (cycle_x is null or cycle_x > 0),
  cycle_y integer check (cycle_y is null or cycle_y > 0),
  cycle_z integer check (cycle_z is null or cycle_z > 0),
  rit text,
  source text not null default 'manual'
    check (source in ('cycle', 'supplier', 'manual', 'urgent')),
  status text not null default 'DRAFT'
    check (status in (
      'DRAFT', 'REQUESTED', 'SCHEDULED', 'CONFIRMED', 'IN_TRANSIT',
      'ARRIVED', 'WAITING', 'CALLED', 'IN_PROGRESS', 'COMPLETED',
      'EXITED', 'HOLD', 'CANCELLED', 'REJECTED', 'LATE', 'URGENT'
    )),
  override_reason text,
  notes text,
  requested_by integer references users(id) on delete set null,
  approved_by integer references users(id) on delete set null,
  approved_at timestamptz,
  created_by integer references users(id) on delete set null,
  updated_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (cycle_x is null and cycle_y is null and cycle_z is null)
    or (cycle_x is not null and cycle_y is not null and cycle_z is not null)
  ),
  check (
    planned_start_time is null
    or planned_end_time is null
    or planned_start_time <> planned_end_time
  )
);

alter table logistics_appointments
  add column if not exists master_schedule_id bigint references logistics_schedule_masters(id) on delete set null,
  add column if not exists is_exception boolean not null default false,
  add column if not exists exception_reason text;

create unique index if not exists uq_logistics_appointments_master_date
  on logistics_appointments (master_schedule_id, planned_date)
  where master_schedule_id is not null;

update logistics_schedule_masters m
set weekday = coalesce(
  (select extract(dow from min(a.planned_date))::smallint from logistics_appointments a where a.master_schedule_id=m.id),
  extract(dow from m.created_at)::smallint
)
where weekday is null;

alter table logistics_schedule_masters
  alter column weekday set not null;

create index if not exists idx_logistics_appointments_date_status
  on logistics_appointments (planned_date, status);
create index if not exists idx_logistics_appointments_supplier_date
  on logistics_appointments (supplier_id, planned_date desc);
create index if not exists idx_logistics_appointments_dock_slot
  on logistics_appointments (dock_id, planned_date, planned_start_time, planned_end_time)
  where status not in ('CANCELLED', 'REJECTED');
create index if not exists idx_logistics_appointments_delivery_note
  on logistics_appointments (delivery_note_id)
  where delivery_note_id is not null;

create table if not exists logistics_appointment_schedules (
  appointment_id bigint not null references logistics_appointments(id) on delete cascade,
  schedule_id integer not null references schedules(id) on delete restrict,
  linked_qty numeric(18,3) check (linked_qty is null or linked_qty > 0),
  created_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (appointment_id, schedule_id)
);

create index if not exists idx_logistics_appointment_schedules_schedule
  on logistics_appointment_schedules (schedule_id, appointment_id);

create table if not exists logistics_operations (
  id bigserial primary key,
  appointment_id bigint unique references logistics_appointments(id) on delete set null,
  operation_date date not null,
  queue_number integer not null check (queue_number > 0),
  status text not null default 'SCHEDULED'
    check (status in (
      'SCHEDULED', 'ARRIVED', 'WAITING', 'CALLED', 'IN_PROGRESS',
      'COMPLETED', 'EXITED', 'LATE', 'URGENT', 'HOLD', 'CANCELLED'
    )),
  dock_id bigint references logistics_docks(id) on delete set null,
  truck_id bigint references logistics_trucks(id) on delete set null,
  actual_plate_number text,
  method text check (method is null or method in ('scan', 'officer', 'urgent')),
  arrival_time timestamptz,
  called_time timestamptz,
  start_time timestamptz,
  finish_time timestamptz,
  exit_time timestamptz,
  pic text,
  hold_reason text,
  over_limit_reason text,
  registered_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (operation_date, queue_number)
);

alter table logistics_operations
  add column if not exists actual_plate_number text;

create index if not exists idx_logistics_operations_date_status
  on logistics_operations (operation_date, status, queue_number);
create index if not exists idx_logistics_operations_dock_active
  on logistics_operations (dock_id, operation_date, status)
  where status in ('CALLED', 'IN_PROGRESS');

create or replace function logistics_touch_updated_at_fn()
returns trigger as $$
begin
  new.updated_at := now();
  return new;
end;
$$ language plpgsql;

do $$
declare
  target_table text;
  trigger_name text;
begin
  foreach target_table in array array[
    'logistics_config',
    'logistics_docks',
    'logistics_shifts',
    'logistics_shift_breaks',
    'logistics_trucks',
    'logistics_schedule_masters',
    'logistics_truck_requests',
    'logistics_appointments',
    'logistics_operations'
  ]
  loop
    trigger_name := format('touch_%s_updated_at', target_table);
    if not exists (select 1 from pg_trigger where tgname = trigger_name) then
      execute format(
        'create trigger %I before update on %I for each row execute function logistics_touch_updated_at_fn()',
        trigger_name,
        target_table
      );
    end if;
  end loop;
end $$;

do $$
declare
  target_table text;
  trigger_name text;
begin
  if to_regprocedure('audit_trigger_fn()') is null then
    raise exception 'audit_trigger_fn() existing tidak ditemukan';
  end if;

  foreach target_table in array array[
    'logistics_config',
    'logistics_docks',
    'logistics_shifts',
    'logistics_shift_breaks',
    'logistics_trucks',
    'logistics_schedule_masters',
    'logistics_truck_requests',
    'logistics_truck_request_submissions',
    'logistics_appointments',
    'logistics_appointment_schedules',
    'logistics_operations'
  ]
  loop
    trigger_name := format('audit_%s', target_table);
    if not exists (select 1 from pg_trigger where tgname = trigger_name) then
      execute format(
        'create trigger %I after insert or update or delete on %I for each row execute function audit_trigger_fn()',
        trigger_name,
        target_table
      );
    end if;
  end loop;
end $$;

