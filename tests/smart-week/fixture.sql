-- قاعدة اختبار فارغة فقط، بمعرّفات مصطنعة
do $$ begin
  if current_database() !~ '^claim_test_[0-9]+$' then raise exception 'test database only'; end if;
end $$;
create schema private;
create type delegation_type as enum ('full','partial');
create function uid(n int) returns uuid language sql immutable as $$select md5(n::text)::uuid$$;
create table academic_years(id uuid primary key,is_active bool);
create table terms(id uuid primary key,academic_year_id uuid,is_active bool);
create table schools(id uuid primary key,name text);
create table school_classes(id uuid primary key,school_id uuid,term_id uuid,class_name text,stage text,grade text,grade_order int);
create table teacher_records(id uuid primary key,home_school_id uuid,full_name text,active bool default true,weekly_target_override int,work_type text);
create table teacher_school_assignments(teacher_id uuid,school_id uuid,term_id uuid,active bool,is_home_school bool);
create table delegations(teacher_id uuid,from_school_id uuid,to_school_id uuid,active bool,start_date date,end_date date,delegation_type delegation_type);
create table teacher_long_leaves(teacher_id uuid,academic_year_id uuid,renewal_status text);
create table curriculum_subjects(id uuid,subject_name text);
create table class_subject_requirements(class_id uuid,subject_id uuid,weekly_periods int);
create table school_timetable_config(school_id uuid,term_id uuid,operating_days smallint[]);
create table teaching_assignments(id uuid primary key default gen_random_uuid(),teacher_id uuid,class_id uuid,subject_id uuid,weekly_periods int,academic_year_id uuid,term_id uuid,unique(term_id,class_id,subject_id));
create table teacher_timetable_slots(id uuid default gen_random_uuid(),teacher_id uuid,term_id uuid,assignment_id uuid references teaching_assignments(id) on delete cascade);
create table audit_log(actor_role text,action text,entity_type text,entity_id text,old_data jsonb,new_data jsonb);
create function private.tp_check(text,text) returns jsonb language sql as $$
 select jsonb_build_object('status',case when $2='fixture' then 'ok' else 'invalid' end,'limited',false,'teacher_id',uid($1::int))$$;
create function private.tp_active() returns table(term_id uuid,year_id uuid) language sql as $$select id,academic_year_id from terms where is_active$$;
create function private.pf_open(text,text,uuid,uuid) returns boolean language sql as $$select true$$;
create function private.teacher_workload_target(uuid) returns table(weekly_target int) language sql as $$select 24$$;
create function private.tp_class_grade_label(text,text) returns text language sql as $$select $2$$;
create function private.tp_class_name_label(text) returns text language sql as $$select $1$$;
create function teacher_portal_timetable_get(text,text) returns jsonb language sql as $$select '{"ok":true}'::jsonb$$;
insert into academic_years values(uid(1),true);
insert into terms values(uid(2),uid(1),true);
insert into schools values(uid(3),'مدرسة أ'),(uid(4),'مدرسة ب');
insert into teacher_records(id,home_school_id,full_name) select uid(n),uid(3),'تجريبي '||n from generate_series(10,13) n;
insert into school_classes select uid(n),uid(case when n=22 then 4 else 3 end),uid(2),'فصل '||n,'stage','1',1 from generate_series(20,22) n;
insert into curriculum_subjects values(uid(5),'علوم');
insert into class_subject_requirements select id,uid(5),4 from school_classes;
insert into teaching_assignments select uid(n+10),uid(10),uid(n),uid(5),4,uid(1),uid(2) from generate_series(20,22) n;
insert into teacher_timetable_slots(teacher_id,term_id,assignment_id) select teacher_id,term_id,id from teaching_assignments;
