create function public.convert_paid_teacher_atomic(
  p_teacher_id uuid, p_job_title text, p_appointment_date date,
  p_work_start_date date, p_new_home_school_id uuid, p_delegate_school_id uuid,
  p_apply boolean default false, p_reason text default null
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor uuid := auth.uid();
  app_role public.app_role := private.current_app_role();
  teacher public.teacher_records%rowtype;
  home public.schools%rowtype;
  target public.schools%rowtype;
  term public.terms%rowtype;
  existing public.delegations%rowtype;
  active_delegation public.delegations%rowtype;
  job text := btrim(p_job_title);
  rule_job text := case when job in ('معلم','معلم مساعد') then 'معلم مساعد + معلم' else job end;
  keep_assignments boolean;
  classes jsonb;
  assignment_ids uuid[];
  periods integer;
  previous jsonb;
  result jsonb;
  new_norm integer;
  new_senior boolean;
begin
  if actor is null or not coalesce(app_role = 'admin' or
       (app_role = 'stage_coordinator' and private.is_general_coordinator(actor)), false) then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;

  if p_apply is true then
    select * into teacher from public.teacher_records where id=p_teacher_id for update;
  else
    select * into teacher from public.teacher_records where id=p_teacher_id;
  end if;
  if not found or not teacher.active or teacher.work_type is distinct from 'paid' or teacher.home_school_id is null then
    raise exception 'يجب اختيار معلمة بالأجر نشطة ولها مدرسة أصلية.';
  end if;

  select * into home from public.schools where id=p_new_home_school_id and stage='ابتدائي';
  if not found then raise exception 'اختر مدرسة تثبيت ابتدائية مسجلة.'; end if;
  select * into target from public.schools where id=p_delegate_school_id and stage='إعدادي';
  if not found or target.id=home.id then raise exception 'اختر مدرسة انتداب إعدادية مسجلة ومختلفة عن مدرسة التثبيت.'; end if;

  if p_appointment_date is null or p_work_start_date is null
     or not isfinite(p_appointment_date) or not isfinite(p_work_start_date)
     or p_appointment_date not between date '1971-01-01' and current_date
     or p_work_start_date not between date '1971-01-01' and current_date then
    raise exception 'أدخل تاريخي تعيين واستلام عمل صالحين من 1971 وحتى اليوم.';
  end if;

  if job is null or job not in ('معلم مساعد','معلم','معلم أول','معلم أول (أ)','معلم خبير','كبير معلمين')
     or not exists (
       select 1 from public.workload_rules where stage=home.stage and job_title=rule_job
         and active and effective_from<=current_date
         and (effective_to is null or effective_to>=current_date)
     ) then
    raise exception 'اختر درجة وظيفية لها نصاب معتمد في مدرسة التثبيت.';
  end if;

  for active_delegation in
    select * from public.delegations where teacher_id=teacher.id and active
      and (end_date is null or end_date>=current_date)
  loop
    if existing.id is not null or active_delegation.delegation_type <> 'partial'
       or active_delegation.to_school_id <> target.id or active_delegation.start_date>current_date then
      raise exception 'يوجد انتداب نشط غير متوافق. ألغيه أولًا من صفحة بيانات المعلم.';
    end if;
    existing := active_delegation;
  end loop;

  if exists (
    select 1 from public.teacher_long_leaves l
    join public.academic_years y on y.id=l.academic_year_id and y.is_active
    where l.teacher_id=teacher.id and l.renewal_status='renewed'
  ) then
    raise exception 'لا يمكن التثبيت أثناء إجازة طويلة مجددة.';
  end if;

  select t.* into strict term from public.terms t join public.academic_years y on y.id=t.academic_year_id
    where t.is_active and y.is_active;

  keep_assignments := target.id=teacher.home_school_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',c.class_name,'periods',a.weekly_periods)
           order by c.class_name,a.id),'[]'::jsonb), coalesce(sum(a.weekly_periods),0), array_agg(a.id)
    into classes, periods, assignment_ids
    from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
    where a.teacher_id=teacher.id and c.school_id=teacher.home_school_id and c.term_id=term.id;

  result := jsonb_build_object(
    'keep_assignments',keep_assignments, 'classes',classes, 'periods',periods,
    'kept',case when keep_assignments then classes else '[]'::jsonb end,
    'removed',case when keep_assignments then '[]'::jsonb else classes end,
    'current',jsonb_build_object('work_type',teacher.work_type,'job_title',teacher.job_title,
      'home_school_id',teacher.home_school_id,'is_senior_teacher',teacher.is_senior_teacher),
    'home_school',home.name,'delegate_school',target.name,'delegation_type','partial',
    'warnings',jsonb_build_array(
      case when keep_assignments
        then 'تُحتسب الحصص المحفوظة كتدريس أساسي بعد التثبيت وقد يتغير العجز قبل الأجر في المدرسة الإعدادية.'
        else 'إلغاء الإسناد قد يزيد العجز في المدرسة الإعدادية القديمة.' end,
      'يعاد حساب الإشراف حسب القواعد المعتمدة. أثر العجز الرقمي غير معروض.'
    )
  );

  begin
    if p_apply is true then
      previous := jsonb_build_object(
        'teacher',to_jsonb(teacher),
        'assignments',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.teaching_assignments a where a.teacher_id=teacher.id),
        'school_links',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.teacher_school_assignments a where a.teacher_id=teacher.id),
        'delegations',(select coalesce(jsonb_agg(to_jsonb(d)),'[]') from public.delegations d where d.teacher_id=teacher.id)
      );
    end if;

    -- حفظ الدرجة والنقل في تحديث واحد لمنع إعادة حساب الإشراف في المدرسة القديمة على حالة وسيطة.
    if not keep_assignments and assignment_ids is not null then
      -- نفس عملية unassign_class_atomic؛ مشغّل الإسناد يزيل حصص الجدول.
      delete from public.teaching_assignments where teacher_id=teacher.id and id=any(assignment_ids);
    end if;

    update public.teacher_records
    set work_type='permanent', job_title=job, appointment_date=p_appointment_date,
        work_start_date=p_work_start_date, home_school_id=home.id
    where id=teacher.id;

    update public.teacher_school_assignments
    set is_home_school=false, active=(school_id=target.id)
    where teacher_id=teacher.id and term_id=term.id and is_home_school and school_id<>home.id;

    if existing.id is null then
      insert into public.delegations(teacher_id,delegation_type,from_school_id,to_school_id,start_date,end_date,active)
      values (teacher.id,'partial',home.id,target.id,current_date,null,true)
      returning * into existing;
    else
      update public.delegations set from_school_id=home.id where id=existing.id returning * into existing;
    end if;

    insert into public.teacher_school_assignments(teacher_id,school_id,academic_year_id,term_id,is_home_school,active)
    values (teacher.id,home.id,term.academic_year_id,term.id,true,true),
           (teacher.id,target.id,term.academic_year_id,term.id,false,true)
    on conflict (teacher_id,school_id,term_id) do update
      set is_home_school=excluded.is_home_school,active=excluded.active,academic_year_id=excluded.academic_year_id;

    select w.weekly_target,w.is_senior_teacher into strict new_norm,new_senior
      from public.teacher_workload_summary w where w.teacher_id=teacher.id;
    result := result || jsonb_build_object('weekly_target',new_norm,'is_senior_teacher',new_senior);

    if p_apply is not true then
      raise exception using errcode='Z4721',message='معاينة التثبيت';
    end if;

    insert into public.audit_log(actor_profile_id,actor_role,action,entity_type,entity_id,old_data,new_data)
    values (actor,app_role,'convert_paid_teacher','teacher',teacher.id::text,previous,
      result || jsonb_build_object(
        'teacher',(select to_jsonb(t) from public.teacher_records t where t.id=teacher.id),
        'school_links',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.teacher_school_assignments a where a.teacher_id=teacher.id),
        'delegation',to_jsonb(existing),'reason',nullif(btrim(p_reason),'')
      ));
  exception when sqlstate 'Z4721' then
    if p_apply is true then raise; end if;
  end;

  return result;
end;
$$;

revoke all on function public.convert_paid_teacher_atomic(uuid,text,date,date,uuid,uuid,boolean,text) from public, anon, authenticated;
-- أزل أي منح صريحة ورثتها الدالة من الصلاحيات الافتراضية للمخطط.
do $$
declare
  signature constant text := 'public.convert_paid_teacher_atomic(uuid,text,date,date,uuid,uuid,boolean,text)';
  grantee_name name;
begin
  for grantee_name in
    select r.rolname from pg_proc p
    cross join lateral aclexplode(p.proacl) a
    join pg_roles r on r.oid=a.grantee
    where p.oid=signature::regprocedure and a.grantee<>p.proowner and a.privilege_type='EXECUTE'
  loop
    execute format('revoke execute on function %s from %I',signature,grantee_name);
  end loop;
end
$$;
grant execute on function public.convert_paid_teacher_atomic(uuid,text,date,date,uuid,uuid,boolean,text) to authenticated;
