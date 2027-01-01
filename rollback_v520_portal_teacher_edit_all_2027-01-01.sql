-- استرجاع v520: يعيد دالة v490 كما كانت (للمعيَّنين منذ 1/1/2025 فقط)، ويزيل سطر v520 من teacher_portal_fill_missing.
-- أعد البوابة أولًا إلى v519 (main efbac9d) ثم شغّل هذا الملف.
-- التعديلات التي حفظها المعلمون لا تُسترجع تلقائيًا؛ قيمها القديمة في audit_log (action='teacher_portal_new_teacher_edit', old_data).
-- يُشغَّل من SQL Editor: https://supabase.com/dashboard/project/xehjwzszhsaqdqmcatum/sql/new

create or replace function public.teacher_portal_new_teacher_edit(p_civil text, p_phone text, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  c jsonb; t public.teacher_records; k text; v text;
  v_saved text[] := '{}'; v_old jsonb := '{}'; v_new jsonb := '{}';
  n_name text; n_appt date; n_qual text; n_qyear int; n_qtype text; n_qiss text; n_qgr text; n_qdate date;
  n_job text; n_grade date; n_ws date;
begin
  c := private.tp_check(p_civil, p_phone);
  if c ->> 'status' <> 'ok' then
    return jsonb_build_object('ok', false, 'reason', c ->> 'status') || (c - array['teacher_id','status','limited']);
  end if;
  if coalesce((c ->> 'limited')::boolean, false) then return jsonb_build_object('ok', false, 'reason', 'no_phone'); end if;
  if not coalesce(private.pf_open('editing','teacher',null,(c ->> 'teacher_id')::uuid), true) then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  select * into t from public.teacher_records where id = (c ->> 'teacher_id')::uuid for update;
  if not t.active or t.work_type is distinct from 'permanent'
     or t.appointment_date is null or t.appointment_date < date '2025-01-01' then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible');
  end if;
  for k, v in select key, btrim(value) from jsonb_each_text(p_fields) loop
    if v is null or v = '' then continue; end if;
    begin
      if k = 'full_name' then
        v := regexp_replace(v, '\s+', ' ', 'g');
        if length(v) < 6 or length(v) > 120 or v ~ '[0-9A-Za-z٠-٩]' or array_length(string_to_array(v, ' '), 1) < 3 then raise exception 'x'; end if;
        if v = t.full_name then continue; end if; n_name := v;
      elsif k = 'appointment_date' then
        n_appt := v::date; if n_appt < date '1970-01-01' or n_appt > current_date then raise exception 'x'; end if;
        if n_appt = t.appointment_date then continue; end if;
      elsif k = 'qualification' then
        if length(v) < 2 or length(v) > 150 then raise exception 'x'; end if;
        if v = coalesce(t.qualification,'') then continue; end if; n_qual := v;
      elsif k = 'qualification_year' then
        v := private.tp_digits(v);
        if v !~ '^[0-9]{4}$' or v::int < 1960 or v::int > extract(year from current_date)::int then raise exception 'x'; end if;
        if v::int = t.qualification_year then continue; end if; n_qyear := v::int;
      elsif k = 'qualification_type' then
        if v not in ('عليا', 'فوق المتوسط', 'متوسط') then raise exception 'x'; end if;
        if v = coalesce(t.qualification_type,'') then continue; end if; n_qtype := v;
      elsif k = 'qualification_issuer' then
        if length(v) < 2 or length(v) > 150 then raise exception 'x'; end if;
        if v = coalesce(t.qualification_issuer,'') then continue; end if; n_qiss := v;
      elsif k = 'qualification_grade' then
        if v not in ('امتياز', 'جيد جدا', 'جيد', 'مقبول') then raise exception 'x'; end if;
        if v = coalesce(t.qualification_grade,'') then continue; end if; n_qgr := v;
      elsif k = 'qualification_date' then
        n_qdate := v::date; if n_qdate < date '1960-01-01' or n_qdate > current_date then raise exception 'x'; end if;
        if n_qdate = t.qualification_date then continue; end if;
      elsif k = 'job_title' then
        if v not in ('معلم مساعد', 'معلم', 'معلم أول', 'معلم أول (أ)', 'معلم خبير', 'كبير معلمين') then raise exception 'x'; end if;
        if v = coalesce(t.job_title,'') then continue; end if; n_job := v;
      elsif k = 'grade_acquired_date' then
        n_grade := v::date; if n_grade < date '1970-01-01' or n_grade > current_date then raise exception 'x'; end if;
        if n_grade = t.grade_acquired_date then continue; end if;
      elsif k = 'work_start_date' then
        n_ws := v::date; if n_ws < date '1970-01-01' or n_ws > current_date then raise exception 'x'; end if;
        if n_ws = t.work_start_date then continue; end if;
      else
        continue;
      end if;
    exception when others then
      return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', k);
    end;
    v_saved := v_saved || k;
    v_old := v_old || jsonb_build_object(k, to_jsonb(t) -> k);
    v_new := v_new || jsonb_build_object(k, v);
  end loop;
  if array_length(v_saved, 1) is null then return jsonb_build_object('ok', false, 'reason', 'no_change'); end if;
  begin
    update public.teacher_records set
      full_name = coalesce(n_name, full_name), appointment_date = coalesce(n_appt, appointment_date),
      qualification = coalesce(n_qual, qualification), qualification_year = coalesce(n_qyear, qualification_year),
      qualification_type = coalesce(n_qtype, qualification_type), qualification_issuer = coalesce(n_qiss, qualification_issuer),
      qualification_grade = coalesce(n_qgr, qualification_grade), qualification_date = coalesce(n_qdate, qualification_date),
      job_title = coalesce(n_job, job_title), grade_acquired_date = coalesce(n_grade, grade_acquired_date),
      work_start_date = coalesce(n_ws, work_start_date)
    where id = t.id;
  exception when others then
    -- رسائل مشغلات الجدول (مثل منع تكرار الاسم في المدرسة) تصل للمعلم كما هي إن كانت عربية
    return jsonb_build_object('ok', false, 'reason', 'rejected',
      'message', case when sqlerrm ~ '[ء-ي]' then sqlerrm else null end);
  end;
  insert into public.audit_log(actor_role, action, entity_type, entity_id, old_data, new_data)
    values ('teacher', 'teacher_portal_new_teacher_edit', 'teacher', t.id::text, v_old, v_new);
  return jsonb_build_object('ok', true, 'saved', to_jsonb(v_saved));
end $function$;

revoke all on function public.teacher_portal_new_teacher_edit(text, text, jsonb) from public;
grant execute on function public.teacher_portal_new_teacher_edit(text, text, jsonb) to anon, authenticated;

do $mig$
declare
  v_def text := pg_get_functiondef('public.teacher_portal_fill_missing(text,text,jsonb)'::regprocedure);
  v_add text := E'  if n_grade is not null and coalesce(n_appt, t.appointment_date) >= date ''2025-01-01'' then -- v520\n    n_grade := null; v_saved := array_remove(v_saved, ''grade_acquired_date'');\n  end if;\n';
begin
  if position(v_add in v_def) > 0 then execute replace(v_def, v_add, ''); end if;
end $mig$;
