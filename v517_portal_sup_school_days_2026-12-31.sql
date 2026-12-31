-- v517: جدول المشرف في بوابة المعلمين يعرض أيام عمل مدرسته فقط (school_timetable_config.operating_days).
-- قراءة فقط: لا يمس الحصص المسجلة ولا الحفظ ولا الصلاحيات. المدرسة بلا إعداد = الأحد–الخميس (كما في v482c).
-- أي يوم عليه حصة مسجلة يبقى ظاهرًا حتى لا تختفي حصة. الاسترجاع: rollback_v517_portal_sup_school_days_2026-12-31.sql
create table if not exists private.v517_backup_functions as
  select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as def, now() as saved_at
    from pg_proc p where p.oid in ('public.teacher_portal_sup_timetable_get(text,text,uuid)'::regprocedure,
                                   'public.teacher_portal_sup_timetable_overview(text,text)'::regprocedure);
revoke all on private.v517_backup_functions from public, anon, authenticated;

create or replace function private.v517_school_days(p_school uuid, p_term uuid) returns jsonb
language sql stable set search_path to 'pg_catalog', 'public', 'pg_temp' as $f$
  select jsonb_agg(d order by case d when 6 then -1 else d end) from (
    select unnest(coalesce((select c.operating_days from public.school_timetable_config c
                             where c.school_id = p_school and c.term_id = p_term limit 1), '{0,1,2,3,4}'::smallint[])) as d
    union
    select x.weekday from public.teacher_timetable_slots x where x.school_id = p_school and x.term_id = p_term) q;
$f$;
revoke all on function private.v517_school_days(uuid, uuid) from public, anon, authenticated;

do $m$
declare f text; src text; old_t constant text := '''days'', jsonb_build_array(6,0,1,2,3,4)';
begin
  foreach f in array array['public.teacher_portal_sup_timetable_get(text,text,uuid)','public.teacher_portal_sup_timetable_overview(text,text)'] loop
    src := pg_get_functiondef(f::regprocedure);
    if (length(src) - length(replace(src, old_t, ''))) / length(old_t) <> 1 then raise exception 'v517: لا تطابق واحد في %', f; end if;
    execute replace(src, old_t, '''days'', private.v517_school_days(v_school, a.term_id)');
  end loop;
end $m$;
