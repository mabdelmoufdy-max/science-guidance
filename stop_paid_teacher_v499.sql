-- Preview when p_expected is null. Commit only the exact reviewed assignments.
create function private.stop_paid_teacher_v499(p_teacher uuid,p_term uuid,p_expected text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.app_role := private.current_app_role();
  t public.teacher_records%rowtype;
  a record;
  items jsonb := '[]';
  token text;
  total integer := 0;
  details jsonb;
begin
  if auth.uid() is null or r is null or r not in ('admin','stage_coordinator','supervisor') then
    raise exception 'لا توجد صلاحية للإيقاف';
  end if;
  perform 1 from public.terms where id=p_term and is_active for share;
  if not found then raise exception 'تغيّر الفصل الدراسي. حدّث الصفحة.'; end if;
  select * into t from public.teacher_records where id=p_teacher for update;
  if not found or t.active is not true or t.work_type is distinct from 'paid'
     or private.can_access_school(t.home_school_id) is not true then
    raise exception 'المعلم غير متاح للإيقاف ضمن صلاحياتك.';
  end if;
  for a in
    select x.id,x.teacher_id,x.term_id,x.subject_id,x.class_id,x.weekly_periods,c.school_id,c.stage,s.name
    from public.teaching_assignments x join public.school_classes c on c.id=x.class_id
    join public.schools s on s.id=c.school_id
    where x.teacher_id=t.id and x.term_id=p_term order by x.id for update of x for share of c,s
  loop
    if private.can_access_school(a.school_id) is not true or
       (r='stage_coordinator' and private.can_access_stage(a.stage) is not true) then
      raise exception 'توجد إسنادات خارج نطاق صلاحياتك. راجع مدير النظام. لم يتم الإيقاف أو إلغاء أي إسناد.';
    end if;
    items := items || jsonb_build_array(to_jsonb(a));
    total := total + a.weekly_periods;
  end loop;
  if jsonb_array_length(items) <> (select count(*) from public.teaching_assignments where teacher_id=t.id and term_id=p_term)
  then raise exception 'تعذر التحقق من جميع الإسنادات.'; end if;
  token := md5(jsonb_build_array(t.id,t.row_version,t.full_name,p_term,auth.uid(),r,items)::text);
  if p_expected is null then
    select jsonb_agg(to_jsonb(g) order by g.name,g.stage) into details from
      (select x.name,x.stage,sum(x.weekly_periods) periods from jsonb_to_recordset(items)
       as x(school_id uuid,name text,stage text,weekly_periods integer) group by x.school_id,x.name,x.stage) g;
    return jsonb_build_object('teacher',t.full_name,'token',token,'total',total,'count',jsonb_array_length(items),'schools',coalesce(details,'[]'::jsonb));
  end if;
  if token<>p_expected then raise exception 'تغيّرت البيانات. راجع الإسناد وأعد التأكيد.'; end if;
  for a in select value as item from jsonb_array_elements(items) loop
    delete from public.teaching_assignments where id=(a.item->>'id')::uuid and teacher_id=t.id and term_id=p_term;
    if not found then raise exception 'تعذر إلغاء الإسناد.'; end if;
    insert into public.audit_log(actor_profile_id,actor_role,action,entity_type,entity_id,old_data,new_data)
      values(auth.uid(),r,'teaching_assignment_removed','teaching_assignment',a.item->>'id',a.item-'name',
        jsonb_build_object('school_id',a.item->>'school_id','reason','stop_paid_teacher'));
  end loop;
  update public.teacher_records set active=false where id=t.id and active and work_type='paid';
  if not found or exists(select from public.teaching_assignments where teacher_id=t.id and term_id=p_term)
  then raise exception 'تعذر إتمام الإيقاف وإلغاء الإسناد معًا.'; end if;
  return jsonb_build_object('stopped',true,'total',total);
end;
$$;
revoke all on function private.stop_paid_teacher_v499(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.stop_paid_teacher_v499(uuid,uuid,text) to authenticated;

create function public.stop_paid_teacher_v499(p_teacher uuid,p_term uuid,p_expected text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.stop_paid_teacher_v499(p_teacher,p_term,p_expected);
$$;
revoke all on function public.stop_paid_teacher_v499(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.stop_paid_teacher_v499(uuid,uuid,text) to authenticated;
