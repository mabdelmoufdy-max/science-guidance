-- v520 (2027-01-01): كل معلم نشط (أساسي أو أجر) يعدّل بياناته المسجلة من بوابة المعلمين وتُحفظ على طول بلا اعتماد
-- بقول المستخدم: «افتح تعديل البيانات للمعلمين في البوابة ماعدا رقم التليفون والرقم القومي» ثم «المعينين الجداد مش ليهم درجه لسه» ثم «كله على طول».
-- يوسّع دالة v490 نفسها (نفس الاسم والمنح)، ويعدّل سطرًا واحدًا في teacher_portal_fill_missing. لا جداول ولا أعمدة ولا منح جديدة.
-- الخادم يرفض: التليفون والرقم القومي والمدرسة ونوع العمل (لا يقبلها أصلًا)، والدرجة وتاريخها للمعيَّن منذ 1/1/2025 (grade_new).
-- «معلم بالاجر مش يقدر يغير لمعين»: نوع العمل لا يُقبل من أحد، ومعلم الأجر لا يُقبل منه المسمى ولا تاريخ التعيين ولا الدرجة وتاريخها.
-- مفاتيح الإيقاف كما هي: «editing» للمعلم، و«paid_ws» لتاريخ استلام عمل معلم الأجر.
-- الاسترجاع: rollback_v520_portal_teacher_edit_all_2027-01-01.sql

create or replace function public.teacher_portal_new_teacher_edit(p_civil text, p_phone text, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  c jsonb; t public.teacher_records; k text; v text;
  v_saved text[] := '{}'; v_old jsonb := '{}'; v_new jsonb := '{}';
  v_perm boolean; v_ws_open boolean;
  n_name text; n_appt date; n_qual text; n_qyear int; n_qtype text; n_qiss text; n_qgr text; n_qdate date;
  n_job text; n_grade date; n_ws date;
  n_code text; n_email text; n_res text; n_spec text; n_rel text; n_nat text; n_mar text;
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
  if not t.active then return jsonb_build_object('ok', false, 'reason', 'not_eligible'); end if;
  v_perm := t.work_type = 'permanent';
  v_ws_open := v_perm or coalesce(private.pf_open('paid_ws','teacher',null,t.id), true);
  for k, v in select key, btrim(value) from jsonb_each_text(p_fields) loop
    if v is null or v = '' then continue; end if;
    begin
      if k = 'full_name' then
        v := regexp_replace(v, '\s+', ' ', 'g');
        if v = t.full_name then continue; end if;
        if length(v) < 6 or length(v) > 120 or v ~ '[0-9A-Za-z٠-٩]' or array_length(string_to_array(v, ' '), 1) < 3 then raise exception 'x'; end if;
        n_name := v;
      elsif k = 'teacher_code' then
        v := private.tp_digits(v);
        if v = coalesce(t.teacher_code,'') then continue; end if;
        if v !~ '^[0-9]{6,8}$' then raise exception 'x'; end if;
        if exists (select 1 from public.teacher_records o where o.teacher_code = v and o.active and o.id <> t.id) then
          return jsonb_build_object('ok', false, 'reason', 'code_taken');
        end if;
        n_code := v;
      elsif k = 'email' then
        v := lower(v);
        if v = lower(coalesce(t.email,'')) then continue; end if;
        if length(v) > 120 or v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'x'; end if;
        n_email := v;
      elsif k = 'residence' then
        if v = coalesce(t.residence,'') then continue; end if;
        if length(v) < 2 or length(v) > 150 then raise exception 'x'; end if; n_res := v;
      elsif k = 'specialty' then
        if v = coalesce(t.specialty,'') then continue; end if;
        if v not in ('علوم', 'فيزياء', 'كيمياء', 'أحياء') then raise exception 'x'; end if; n_spec := v;
      elsif k = 'religion' then
        if v = coalesce(t.religion,'') then continue; end if;
        if v not in ('مسلم', 'مسيحي') then raise exception 'x'; end if; n_rel := v;
      elsif k = 'nationality' then
        if v = coalesce(t.nationality,'') then continue; end if;
        if length(v) < 2 or length(v) > 40 then raise exception 'x'; end if; n_nat := v;
      elsif k = 'marital_status' then
        if v = coalesce(t.marital_status,'') then continue; end if;
        if v not in ('أعزب', 'متزوج', 'مطلق', 'أرمل') then raise exception 'x'; end if; n_mar := v;
      elsif k = 'appointment_date' and v_perm then
        n_appt := v::date;
        if n_appt = t.appointment_date then n_appt := null; continue; end if;
        if n_appt < date '1970-01-01' or n_appt > current_date then raise exception 'x'; end if;
      elsif k = 'qualification' then
        if v = coalesce(t.qualification,'') then continue; end if;
        if length(v) < 2 or length(v) > 150 then raise exception 'x'; end if; n_qual := v;
      elsif k = 'qualification_year' then
        v := private.tp_digits(v);
        if v = t.qualification_year::text then continue; end if;
        if v !~ '^[0-9]{4}$' or v::int < 1960 or v::int > extract(year from current_date)::int then raise exception 'x'; end if;
        n_qyear := v::int;
      elsif k = 'qualification_type' then
        if v = coalesce(t.qualification_type,'') then continue; end if;
        if v not in ('عليا', 'فوق المتوسط', 'متوسط') then raise exception 'x'; end if; n_qtype := v;
      elsif k = 'qualification_issuer' then
        if v = coalesce(t.qualification_issuer,'') then continue; end if;
        if length(v) < 2 or length(v) > 150 then raise exception 'x'; end if; n_qiss := v;
      elsif k = 'qualification_grade' then
        if v = coalesce(t.qualification_grade,'') then continue; end if;
        if v not in ('امتياز', 'جيد جدا', 'جيد', 'مقبول') then raise exception 'x'; end if; n_qgr := v;
      elsif k = 'qualification_date' then
        n_qdate := v::date;
        if n_qdate = t.qualification_date then n_qdate := null; continue; end if;
        if n_qdate < date '1960-01-01' or n_qdate > current_date then raise exception 'x'; end if;
      elsif k = 'job_title' and v_perm then
        if v = coalesce(t.job_title,'') then continue; end if;
        if v not in ('معلم مساعد', 'معلم', 'معلم أول', 'معلم أول (أ)', 'معلم خبير', 'كبير معلمين') then raise exception 'x'; end if;
        n_job := v;
      elsif k = 'grade_acquired_date' and v_perm then
        n_grade := v::date;
        if n_grade = t.grade_acquired_date then n_grade := null; continue; end if;
        if n_grade < date '1970-01-01' or n_grade > current_date then raise exception 'x'; end if;
      elsif k = 'work_start_date' and v_ws_open then
        n_ws := v::date;
        if n_ws = t.work_start_date then n_ws := null; continue; end if;
        if n_ws < date '1970-01-01' or n_ws > current_date then raise exception 'x'; end if;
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
  -- المعيَّن منذ 1/1/2025 ليست له درجة بعد (بالتاريخ المسجل أو بالتاريخ الذي يكتبه الآن)
  if (n_job is not null or n_grade is not null)
     and (t.appointment_date >= date '2025-01-01' or n_appt >= date '2025-01-01') then
    return jsonb_build_object('ok', false, 'reason', 'grade_new');
  end if;
  if array_length(v_saved, 1) is null then return jsonb_build_object('ok', false, 'reason', 'no_change'); end if;
  begin
    -- البيانات الشخصية والمؤهل لا تلمس أعمدة الدرجة والتواريخ، فلا يُعاد حساب مشرف المدرسة بسببها
    update public.teacher_records set
      teacher_code = coalesce(n_code, teacher_code), email = coalesce(n_email, email), residence = coalesce(n_res, residence),
      religion = coalesce(n_rel, religion), nationality = coalesce(n_nat, nationality), marital_status = coalesce(n_mar, marital_status),
      qualification = coalesce(n_qual, qualification), qualification_year = coalesce(n_qyear, qualification_year),
      qualification_type = coalesce(n_qtype, qualification_type), qualification_issuer = coalesce(n_qiss, qualification_issuer),
      qualification_grade = coalesce(n_qgr, qualification_grade), qualification_date = coalesce(n_qdate, qualification_date)
    where id = t.id and coalesce(n_code, n_email, n_res, n_rel, n_nat, n_mar, n_qual, n_qyear::text, n_qtype, n_qiss, n_qgr, n_qdate::text) is not null;
    update public.teacher_records set full_name = n_name where id = t.id and n_name is not null;
    update public.teacher_records set specialty = n_spec where id = t.id and n_spec is not null;
    update public.teacher_records set
      job_title = coalesce(n_job, job_title), appointment_date = coalesce(n_appt, appointment_date),
      grade_acquired_date = coalesce(n_grade, grade_acquired_date), work_start_date = coalesce(n_ws, work_start_date)
    where id = t.id and coalesce(n_job, n_appt::text, n_grade::text, n_ws::text) is not null;
  exception when unique_violation then
    -- مشرف المادة في الثانوي غيّر تخصصه إلى تخصص له مشرف آخر في مدرسته: لا يُحفظ شيء
    return jsonb_build_object('ok', false, 'reason', 'rejected',
      'message', 'لا يمكن تغيير التخصص من هنا لأنك مشرف المادة ولهذا التخصص مشرف آخر في مدرستك. تواصل مع موجهك.');
  when others then
    -- رسائل مشغلات الجدول (مثل منع تكرار الاسم في المدرسة) تصل للمعلم كما هي إن كانت عربية، ولا يُحفظ شيء
    return jsonb_build_object('ok', false, 'reason', 'rejected',
      'message', case when sqlerrm ~ '[ء-ي]' then sqlerrm else null end);
  end;
  insert into public.audit_log(actor_role, action, entity_type, entity_id, old_data, new_data)
    values ('teacher', 'teacher_portal_new_teacher_edit', 'teacher', t.id::text, v_old, v_new);
  return jsonb_build_object('ok', true, 'saved', to_jsonb(v_saved));
end $function$;

revoke all on function public.teacher_portal_new_teacher_edit(text, text, jsonb) from public;
grant execute on function public.teacher_portal_new_teacher_edit(text, text, jsonb) to anon, authenticated;

-- إكمال الناقص: لا يُقبل «تاريخ الحصول على الدرجة» من المعيَّن منذ 1/1/2025 (يُتجاهل ويُحفظ الباقي)
do $mig$
declare
  v_def text := pg_get_functiondef('public.teacher_portal_fill_missing(text,text,jsonb)'::regprocedure);
  v_anchor text := E'  end loop;\n  if array_length(v_saved, 1) is null then return jsonb_build_object(''ok'', false, ''reason'', ''no_change''); end if;\n';
  v_add text := E'  end loop;\n  if n_grade is not null and coalesce(n_appt, t.appointment_date) >= date ''2025-01-01'' then -- v520\n    n_grade := null; v_saved := array_remove(v_saved, ''grade_acquired_date'');\n  end if;\n';
begin
  if position('-- v520' in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_anchor, ''))) <> length(v_anchor) then
    raise exception 'v520: تعريف teacher_portal_fill_missing تغيّر، راجعه قبل التطبيق';
  end if;
  execute replace(v_def, v_anchor, v_add || substr(v_anchor, length(E'  end loop;\n') + 1));
end $mig$;
