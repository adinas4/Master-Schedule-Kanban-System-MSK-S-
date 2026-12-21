alter table logistics_trucks add column if not exists customer_id text references master_customers(id) on delete restrict;
alter table logistics_schedule_masters add column if not exists customer_id text references master_customers(id) on delete restrict;
alter table logistics_appointments add column if not exists customer_id text references master_customers(id) on delete restrict;

alter table logistics_schedule_masters alter column supplier_id drop not null;
alter table logistics_appointments alter column supplier_id drop not null;

create index if not exists logistics_trucks_customer_idx on logistics_trucks (customer_id) where customer_id is not null;
