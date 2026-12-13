-- نسخة تجريبية. نفس صلاحيات المستدعي ونطاق المدارس، وبيانات التقارير التفصيلية تبقى في الدالة الأصلية.
begin;
CREATE FUNCTION public.get_dashboard_dataset(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO 'pg_catalog', 'private', 'public', 'pg_temp'
AS $function$
with reqs as (
  select
    csr.class_id,
    jsonb_agg(jsonb_build_object('weekly_periods',csr.weekly_periods) order by csr.id) as requirements
  from public.class_subject_requirements csr
  group by csr.class_id
), scope_rows as (
  select roster.row_data
  from public.get_school_teacher_rosters_all(array(select sc.id from public.schools sc),p_term_id) r  -- v162: كل المدارس في تمريرة واحدة
  cross join lateral jsonb_array_elements(r.out_rows) roster(row_data)
), base_hierarchy as (
  select jsonb_build_object(
    'sups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',s.id,
        'civil_id',s.civil_id,
        'full_name',s.full_name,
        'active',s.active
      ) order by s.full_name)
      from public.supervisors s
      where s.active
    ),'[]'::jsonb),
    'schools', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',sc.id,
        'name',sc.name,
        'stage',sc.stage,
        'school_type',sc.school_type,
        'supervisor_id',sc.supervisor_id,
        'status',sc.status,
        'class_count',sc.class_count
      ) order by sc.name)
      from public.schools sc
    ),'[]'::jsonb),
    'teachers','[]'::jsonb
  ) as data
)
select case
  when auth.uid() is null or coalesce(private.current_app_role()::text,'') not in ('admin','supervisor','first_supervisor','stage_coordinator') then null
  -- التنبيهات تعتمد على ملخص المعلمين فقط عند غياب الكشوف.
  when not exists (select 1 from scope_rows where coalesce(row_data->>'teacher_id',row_data->>'id','') <> '')
    then public.get_reports_dataset(p_term_id)
  else jsonb_build_object(
  'hierarchy',(select data from base_hierarchy),
  'aug_ref','[]'::jsonb,  -- v229: لا يقرؤها البرنامج (شاشة الميزانية حُذفت v157)
  'oct_ref','[]'::jsonb,  -- v229
  'classes',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',c.id,
      'school_id',c.school_id,
      'stage',c.stage,
      'grade',c.grade,
      'science_periods',c.science_periods,
      'leader_teacher_id',c.leader_teacher_id,
      'class_subject_requirements',coalesce(r.requirements,'[]'::jsonb)
    ) order by c.school_id,c.grade_order,c.class_name)
    from public.school_classes c
    left join reqs r on r.class_id=c.id
    where c.term_id=p_term_id
  ),'[]'::jsonb),
  'teacher_records',(select private.v336_reports_teacher_records()),
  'school_teacher_rosters',coalesce((
    select jsonb_agg((sr.row_data - array['delegation_start_date','delegation_end_date','scope_auto_leadership_periods','global_auto_leadership_periods']) order by sr.row_data->>'scope_school_name',sr.row_data->>'full_name')
    from scope_rows sr
  ),'[]'::jsonb),
  'rules',coalesce((
    select jsonb_agg(jsonb_build_object(
      'job_title',w.job_title,
      'stage',w.stage,
      'weekly_norm',w.weekly_norm,
      'effective_from',w.effective_from,
      'effective_to',w.effective_to,
      'active',w.active
    ) order by w.stage,w.job_title,w.effective_from desc)
    from public.workload_rules w
    where w.active
  ),'[]'::jsonb),
  'assignments',coalesce((
    select jsonb_agg(jsonb_build_object(
      'teacher_id',a.teacher_id,
      'class_id',a.class_id,
      'weekly_periods',a.weekly_periods
    ) order by a.created_at)
    from public.teaching_assignments a
    where a.term_id=p_term_id
  ),'[]'::jsonb)
) end
$function$;
revoke all on function public.get_dashboard_dataset(uuid) from public, anon;
grant execute on function public.get_dashboard_dataset(uuid) to authenticated;
commit;
