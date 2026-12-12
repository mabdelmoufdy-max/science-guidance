create or replace function public.smart_week_progress(p_reminded uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 role_now public.app_role:=private.current_app_role();
 term uuid:=(select term_id from private.tp_active());
 rows_out jsonb;
begin
 if auth.uid() is null or role_now is null or role_now not in ('admin','stage_coordinator','supervisor','first_supervisor') then
   raise exception 'غير مصرح' using errcode='42501';
 end if;
 if p_reminded is not null then
   if role_now='first_supervisor' or not exists(
     select 1 from public.teacher_records t where t.id=p_reminded and t.active and exists(
      select 1 from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
      where a.term_id=term and a.teacher_id=t.id and c.school_id=any(private.accessible_school_ids()))
     and not exists(select 1 from public.teacher_long_leaves l join public.academic_years y on y.id=l.academic_year_id and y.is_active
       where l.teacher_id=t.id and l.renewal_status='renewed')
   ) then raise exception 'غير مصرح'; end if;
   insert into private.tt482_state(teacher_id,term_id,reminded_at) values(p_reminded,term,now())
    on conflict(teacher_id,term_id) do update set reminded_at=now();
   return jsonb_build_object('at',now());
 end if;
 -- مثل v340: حصص المدرسة وحدها، مع إظهار الإجازات للمتابعة المستقلة.
 with pairs as (
   select t.id tid,t.home_school_id sid from public.teacher_records t where t.active
   union
   select a.teacher_id,c.school_id from public.teaching_assignments a
     join public.school_classes c on c.id=a.class_id where a.term_id=term
 ), required as (
   select a.teacher_id,c.school_id,sum(a.weekly_periods) n from public.teaching_assignments a
     join public.school_classes c on c.id=a.class_id where a.term_id=term group by 1,2
 ), entered as (
   select teacher_id,school_id,count(*) n from public.teacher_timetable_slots where term_id=term group by 1,2
 ), scope as (
   select p.tid,p.sid,jsonb_build_object('school_id',sc.id,'school_name',sc.name,'stage',sc.stage,
     'teacher_id',t.id,'teacher_name',t.full_name,'phone',t.phone,'work_type',t.work_type,
     'required',coalesce(q.n,0),'entered',coalesce(en.n,0),'is_home_school',t.home_school_id=sc.id) as row
   from pairs p join public.teacher_records t on t.id=p.tid and t.active
     join public.schools sc on sc.id=p.sid
     left join required q on q.teacher_id=p.tid and q.school_id=p.sid
     left join entered en on en.teacher_id=p.tid and en.school_id=p.sid
   where p.sid=any(private.accessible_school_ids())
 ), last_edits as (
   select distinct on (a.entity_id) a.entity_id,a.created_at,
    coalesce(p.full_name,t.full_name) actor
   from public.audit_log a left join public.profiles p on p.id=a.actor_profile_id
   left join public.teacher_records t on t.id::text=coalesce(a.new_data->>'by_supervisor_teacher_id',a.entity_id)
   where a.action in ('teacher_timetable_saved','teacher_portal_timetable_saved','teacher_portal_sup_timetable_saved')
   order by a.entity_id,a.created_at desc
 )
 select coalesce(jsonb_agg(s.row||jsonb_build_object('reviewed',st.reviewed_at,'reminded',st.reminded_at,
  'edited',e.created_at,'actor',e.actor,
  'on_leave',exists(select 1 from public.teacher_long_leaves l join public.academic_years y on y.id=l.academic_year_id
     where y.is_active and l.teacher_id=s.tid and l.renewal_status='renewed'),
  'pending',exists(select 1 from private.tt482_requests q join public.teaching_assignments a on a.id=q.assignment_id
     where a.term_id=term and a.teacher_id=q.owner_id and s.tid in(q.requester,q.owner_id)),
  'supervisors',(select coalesce(jsonb_agg(jsonb_build_object('name',v.full_name,'id',v.id)),'[]')
   from public.supervisors v where v.active and (v.id=sc.supervisor_id or exists(
     select 1 from public.supervisor_school_subjects ss join public.curriculum_subjects cs on cs.subject_name=ss.subject_name
     join public.teaching_assignments a on a.subject_id=cs.id and a.teacher_id=s.tid and a.term_id=term
     join public.school_classes cl on cl.id=a.class_id and cl.school_id=s.sid
     where ss.active and ss.school_id=s.sid and ss.supervisor_id=v.id)))
  )),'[]') into rows_out from scope s join public.schools sc on sc.id=s.sid
  left join private.tt482_state st on st.teacher_id=s.tid and st.term_id=term
  left join last_edits e on e.entity_id=s.tid::text;
 return rows_out;
end $$;
revoke all on function public.smart_week_progress(uuid) from public,anon;
grant execute on function public.smart_week_progress(uuid) to authenticated;
