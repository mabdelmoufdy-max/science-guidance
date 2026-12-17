-- معاينة بلا كتابة ثم تأكيد مشروط بنفس الإسنادات والجدول.
begin;
create function private.transfer_delegation_v500(p_teacher uuid,p_delegation uuid,p_term uuid,p_expected text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  role_now public.app_role:=private.current_app_role();
  t public.teacher_records%rowtype;
  d public.delegations%rowtype;
  yr uuid; src text; dest text; token text;
  old_links jsonb; removed jsonb; kept jsonb; slots jsonb; before_data jsonb;
  lost int; saved int; scheduled int;
begin
  if actor is null or role_now is null or role_now not in ('admin','stage_coordinator','supervisor')
     or private.cap_allowed('teacher.edit') is not true or private.cap_allowed('delegation.manage') is not true
  then raise exception 'لا توجد صلاحية للنقل النهائي.'; end if;
  perform pg_advisory_xact_lock(hashtext('tp_timetable:'||p_teacher::text));
  select m.academic_year_id into yr from public.terms m join public.academic_years y on y.id=m.academic_year_id
    where m.id=p_term and m.is_active and y.is_active for share of m,y;
  if not found or exists(select from public.terms where is_active and id<>p_term)
    then raise exception 'راجع الفصل الدراسي النشط.'; end if;
  select * into t from public.teacher_records where id=p_teacher and active for update;
  if not found or private.can_access_school(t.home_school_id) is not true then raise exception 'المعلم خارج النطاق المتاح.'; end if;
  select * into d from public.delegations where id=p_delegation and teacher_id=t.id and active
    and from_school_id=t.home_school_id and to_school_id<>t.home_school_id
    and start_date<=current_date and (end_date is null or end_date>=current_date) for update;
  if not found or private.can_access_school(d.to_school_id) is not true then
    raise exception 'راجع سريان الانتداب وصلاحيتك في المدرستين.';
  end if;
  perform 1 from public.delegations where teacher_id=t.id and active and id<>d.id for update;
  if found then raise exception 'يوجد انتداب آخر. راجع الانتدابات قبل النقل النهائي.'; end if;
  select a.name,b.name into strict src,dest from public.schools a,public.schools b
    where a.id=d.from_school_id and b.id=d.to_school_id for share of a,b;
  perform 1 from public.teacher_school_assignments where teacher_id=t.id and term_id=p_term order by id for update;
  if exists(select from public.teacher_school_assignments where teacher_id=t.id and term_id=p_term and active
            and school_id not in (d.from_school_id,d.to_school_id)) then raise exception 'راجع ارتباط المعلم بمدرسة أخرى.'; end if;
  select jsonb_agg(to_jsonb(l) order by l.id) into old_links from public.teacher_school_assignments l
    where l.teacher_id=t.id and l.term_id=p_term and l.school_id in (d.from_school_id,d.to_school_id);

  perform 1 from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
    where a.teacher_id=t.id and a.term_id=p_term order by a.id for update of a for share of c;
  perform 1 from public.teacher_timetable_slots where teacher_id=t.id and term_id=p_term order by id for update;
  select jsonb_agg(to_jsonb(a) order by a.id) filter(where c.school_id=d.from_school_id),
         jsonb_agg(to_jsonb(a) order by a.id) filter(where c.school_id=d.to_school_id),
         coalesce(sum(a.weekly_periods) filter(where c.school_id=d.from_school_id),0),
         coalesce(sum(a.weekly_periods) filter(where c.school_id=d.to_school_id),0)
    into removed,kept,lost,saved
    from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
    where a.teacher_id=t.id and a.term_id=p_term;
  if removed is not null and (private.cap_allowed('assignment.manage') is not true or private.cap_allowed('timetable.manage') is not true)
    then raise exception 'لا تملك صلاحية إلغاء إسنادات المدرسة القديمة وجدولها.'; end if;
  select jsonb_agg(to_jsonb(s) order by s.id),count(*) filter(where s.school_id=d.to_school_id)
    into slots,scheduled from public.teacher_timetable_slots s where s.teacher_id=t.id and s.term_id=p_term
    and s.school_id in (d.from_school_id,d.to_school_id);
  before_data:=jsonb_build_object('school_id',t.home_school_id,'links',old_links,'delegation_id',d.id,
    'released',removed,'retained',kept,'slots',slots);
  token:=md5(jsonb_build_array(actor,role_now,t.id,t.row_version,p_term,src,dest,d,before_data)::text);
  if p_expected is null then
    return jsonb_build_object('teacher',t.full_name,'source',src,'target',dest,'token',token,
      'lost',lost,'saved',saved,'scheduled',scheduled,'old_count',coalesce(jsonb_array_length(removed),0));
  end if;
  if token<>p_expected then raise exception 'تغيّرت البيانات. راجع النقل وأعد التأكيد.'; end if;

  update public.delegations set active=false where id=d.id and active;
  if not found then raise exception 'تعذّر إنهاء الانتداب.'; end if;
  update public.teacher_school_assignments set is_home_school=false,active=false
    where teacher_id=t.id and term_id=p_term and school_id=d.from_school_id;
  insert into public.teacher_school_assignments(teacher_id,school_id,academic_year_id,term_id,is_home_school,active)
    values(t.id,d.to_school_id,yr,p_term,true,true)
    on conflict(teacher_id,school_id,term_id) do update set active=true,is_home_school=true,academic_year_id=excluded.academic_year_id;
  -- نفك فقط الإسنادات المؤكدة قبل تغيير المدرسة. تتبعها الخانات والطلبات بمفاتيحها الخارجية.
  -- نرفض أي اختلاف قبل تشغيل مشغّل النقل العام v491.
  if removed is not null then
    delete from public.teaching_assignments a using public.school_classes c
      where a.teacher_id=t.id and a.term_id=p_term and c.id=a.class_id and c.school_id=d.from_school_id
        and a.id in (select (x->>'id')::uuid from jsonb_array_elements(removed) x);
  end if;
  if exists(select from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
            where a.teacher_id=t.id and a.term_id=p_term and c.school_id=d.from_school_id)
    then raise exception 'تغيّرت إسنادات المدرسة القديمة. أعد المعاينة.'; end if;
  update public.teacher_records set home_school_id=d.to_school_id where id=t.id and home_school_id=d.from_school_id;
  if not found or exists(select from public.delegations where id=d.id and active)
     or not exists(select from public.teacher_records where id=t.id and home_school_id=d.to_school_id)
     or not exists(select from public.teacher_school_assignments where teacher_id=t.id and term_id=p_term and school_id=d.to_school_id and active and is_home_school)
     or exists(select from public.teacher_school_assignments where teacher_id=t.id and term_id=p_term and school_id=d.from_school_id and active)
     or exists(select from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
          where a.teacher_id=t.id and a.term_id=p_term and c.school_id=d.from_school_id)
     or exists(select from public.teacher_timetable_slots where teacher_id=t.id and term_id=p_term and school_id=d.from_school_id)
     or kept is distinct from (select jsonb_agg(to_jsonb(a) order by a.id) from public.teaching_assignments a
          join public.school_classes c on c.id=a.class_id where a.teacher_id=t.id and a.term_id=p_term and c.school_id=d.to_school_id)
     or (select jsonb_agg(x order by x->>'id') from jsonb_array_elements(slots) x where x->>'school_id'=d.to_school_id::text)
        is distinct from (select jsonb_agg(to_jsonb(s) order by s.id::text) from public.teacher_timetable_slots s
          where s.teacher_id=t.id and s.term_id=p_term and s.school_id=d.to_school_id)
  then raise exception 'تعذّر ضمان سلامة الإسنادات والجدول. تم التراجع عن النقل.'; end if;
  insert into public.audit_log(actor_profile_id,actor_role,action,entity_type,entity_id,old_data,new_data)
    values(actor,role_now,'delegation_to_home','teacher',t.id::text,before_data,
      jsonb_build_object('school_id',d.to_school_id,'term_id',p_term,'delegation_id',d.id,'periods',saved,'scheduled',scheduled));
  if not found then raise exception 'تعذّر تسجيل النقل.'; end if;
  return jsonb_build_object('transferred',true,'saved',saved,'scheduled',scheduled);
end $$;
revoke all on function private.transfer_delegation_v500(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.transfer_delegation_v500(uuid,uuid,uuid,text) to authenticated;
create function public.transfer_delegation_v500(p_teacher uuid,p_delegation uuid,p_term uuid,p_expected text default null)
returns jsonb language sql security invoker set search_path='' as $$
  select private.transfer_delegation_v500(p_teacher,p_delegation,p_term,p_expected);
$$;
revoke all on function public.transfer_delegation_v500(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.transfer_delegation_v500(uuid,uuid,uuid,text) to authenticated;
commit;
