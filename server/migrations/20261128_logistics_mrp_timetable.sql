alter table logistics_trucks add column if not exists is_internal boolean not null default false;
alter table logistics_trucks add column if not exists fleet_code text;

create table if not exists logistics_route_timetables (
  id text primary key,
  title text not null,
  timetable jsonb not null check (jsonb_typeof(timetable)='array')
);

insert into logistics_trucks (plate_number, plate_normalized, fleet_code, truck_type, driver_name, company, is_internal)
values
  ('B 9201 TCG', 'B9201TCG', 'MRP 20', 'TOYOTA DYNA', 'Erwin / Suryadi', 'PT MRP', true),
  ('B 9561 TCE', 'B9561TCE', 'MRP 18', 'TOYOTA DYNA', 'Eko / Rahmat', 'PT MRP', true),
  ('B 9083 QU', 'B9083QU', 'MP 10', 'HINO 500S', 'Bebeng / Makmur', 'PT MRP', true),
  ('B 8954 TCO', 'B8954TCO', 'MP 41', 'HINO 500S', 'Panji / Kalimi', 'PT MRP', true),
  ('B 9373 TCE', 'B9373TCE', 'MP 15', 'TOYOTA DYNA', 'Riki / Irsan', 'PT MRP', true),
  ('B 9384 TCL', 'B9384TCL', 'MRP 06', 'TOYOTA DYNA', 'Fahmi', 'PT MRP', true),
  ('B 9464 FCM', 'B9464FCM', null, 'HINO 300S', 'Bambang / Deni', 'PT MRP', true),
  ('B 9506 TCE', 'B9506TCE', 'MP 17', 'HINO 500S', 'Maulana / Ruswanto', 'PT MRP', true),
  ('B 9371 TCE', 'B9371TCE', 'MP 13', 'TOYOTA DYNA', 'Rohmat / Viki', 'PT MRP', true),
  ('B 9741 SI', 'B9741SI', 'MP 07', 'HINO 500S', 'Surip', 'PT MRP', true)
on conflict (plate_normalized) do nothing;

insert into logistics_route_timetables (id, title, timetable)
values ('mrp-truck-timetable', 'Table Time Armada PT MRP', $timetable$
[
  {"plates":["B 9201 TCG","B 9561 TCE"],"columns":["Plan 1","Plan 2","Plan 3"],"rows":[
    ["1","TBINA Cibitung","07:30","08:10","08:50"],
    ["2","TBINA Cibitung","09:40","10:20","11:00"],
    ["3","TBINA Cibitung","13:00","13:40","14:20"],
    ["4","TBINA Cibitung","14:40","15:20","15:50"],
    ["5","TBINA Cibitung","20:50","21:20","22:00"],
    ["6","TBINA Cibitung","22:40","23:20","23:40"],
    ["7","TBINA Cibitung","01:00","01:40","02:20"],
    ["8","TBINA Cibitung","03:00","03:40","04:20"],
    ["1 & 2","Chiyoda","09:20","13:30",null],
    ["3 & 4","Chiyoda","22:30","01:20",null]
  ]},
  {"plates":["B 9506 TCE"],"columns":["Plan 1","Plan 2","Plan 3"],"rows":[
    ["1","TBINA Cibitung","08:00",null,"09:00"],
    ["1","TBINA Cibitung","10:20",null,"11:00"],
    ["2","TBINA Cibitung","13:00","13:40","14:00"],
    ["2","TBINA Cibitung","14:30",null,"15:45"],
    ["3","TBINA Cibitung","21:00",null,"22:00"],
    ["3","TBINA Cibitung","22:30",null,"23:30"],
    ["4","TBINA Cibitung","01:20",null,"02:20"],
    ["4","TBINA Cibitung","03:00",null,"04:20"]
  ]},
  {"plates":["B 9083 QU"],"columns":["Jam"],"rows":[
    ["1","BTP","08:30"],
    ["1","BTI","10:30"],
    ["2","BTP","13:30"],
    ["2","BTI","14:30"],
    ["3","BTP","21:30"],
    ["3","BTI","01:40"]
  ]},
  {"plates":["B 9464 FCM"],"columns":["FG","Material"],"rows":[
    ["1","TBINA Cibitung","07:30","08:40"],
    ["2","TBINA Cibitung","09:40","10:40"],
    ["3","TBINA Cibitung","13:20","14:20"],
    ["4","TBINA Cibitung","15:00","15:40"],
    ["5","TBINA Cibitung","21:30",null],
    ["6","TBINA Cibitung","23:00",null],
    ["7","TBINA Cibitung","01:40",null],
    ["8","TBINA Cibitung","03:30",null]
  ]},
  {"plates":["B 9741 SI"],"columns":["Jam"],"rows":[
    ["1","PT KBB","08:50"],
    ["2","PT KBU P1","09:50"],
    ["3","PT Shinto","10:50"],
    ["4","PT Tecno","11:50"],
    ["5","PT Lier","12:50"],
    ["6","PT KBU P2","13:50"],
    ["7","PT KNT","14:50"],
    ["8","PT ADIKU","15:50"]
  ]},
  {"plates":["B 8954 TCO"],"columns":["BTI-MKP","BTI-KP","BTI-DKP"],"rows":[
    ["1","TBINA Karawang","08:30","09:30","10:30"],
    ["2","TBINA Karawang","13:45","14:40","15:00"],
    ["3","TBINA Karawang","21:40","22:30","23:00"],
    ["4","TBINA Karawang","01:40","02:30","03:30"]
  ]},
  {"plates":["B 9373 TCE"],"columns":["IN","OUT"],"rows":[
    ["1","TBINA Karawang","08:30","09:30"],
    ["1","TBDINA","10:30","11:20"],
    ["2","TBINA Karawang","13:45","14:30"],
    ["2","TBDINA","15:00","15:30"],
    ["3","TBINA Karawang","21:30","22:10"],
    ["3","TBDINA","23:00","23:30"],
    ["4","TBINA Karawang","01:20","02:20"],
    ["4","TBDINA","03:00","03:30"]
  ]},
  {"plates":["B 9384 TCL"],"columns":["Jam"],"rows":[
    [null,"All Customer",null],
    [null,"All Supplier",null]
  ]},
  {"plates":["B 9371 TCE"],"columns":["IN","OUT","Keterangan"],"rows":[
    ["1","FJI Karawang","08:30","10:00","Delivery"],
    ["2","Direct FG & WIP Antar Plant","11:00","16:00","WIP (FG)"],
    ["3","FJI Karawang","21:00","23:30","Delivery"],
    ["4","Direct FG & WIP Antar Plant","00:30","04:30","WIP (FG)"]
  ]}
]
$timetable$::jsonb)
on conflict (id) do nothing;
