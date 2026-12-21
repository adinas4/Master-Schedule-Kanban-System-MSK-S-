alter table if exists logistics_config
  add column if not exists vehicle_rules jsonb not null default '{}'::jsonb,
  add column if not exists dock_maintenance jsonb not null default '[]'::jsonb;
