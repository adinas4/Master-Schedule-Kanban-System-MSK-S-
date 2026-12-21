-- DESTRUCTIVE: use only to remove the additive logistics foundation.
-- Existing monitoring-supplier tables are not dropped or altered.

begin;

drop table if exists logistics_operations;
drop table if exists logistics_appointment_schedules;
drop table if exists logistics_appointments;
drop table if exists logistics_schedule_masters;
drop table if exists logistics_truck_request_submissions;
drop table if exists logistics_truck_requests;
drop table if exists logistics_trucks;
drop table if exists logistics_shift_breaks;
drop table if exists logistics_shifts;
drop table if exists logistics_docks;
drop table if exists logistics_config;
drop function if exists logistics_touch_updated_at_fn();

commit;

