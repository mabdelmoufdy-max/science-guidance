-- v482c (2026-12-12): ترسل teacher_portal_smart_week في 'get' خانة جديدة 'days' = أيام عمل مدارس المعلم
-- من إعداد «أيام الدراسة» الموجود (school_timetable_config.operating_days). قراءة فقط: لا جداول ولا أعمدة ولا بيانات جديدة.
-- الفرق الوحيد عن v482: إضافة 'days' في رد 'get'. باقي الدالة كما هي حرفيًا. التراجع: rollback_v482c_saturday_days_2026-12-12.sql
create or replace function public.teacher_portal_smart_week(p_civil text,p_phone text,p_action text default 'get',p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 identity_check jsonb:=private.tp_check(p_civil,p_phone);
 me uuid; term record; school_ids uuid[]; can_edit boolean; available jsonb; current_week jsonb;
 revision text; picked record; old_row public.teaching_assignments; req private.tt482_requests;
 mapped jsonb; response jsonb; work_school uuid; target integer; new_id uuid;
begin
 if identity_check->>'status' is distinct from 'ok' or coalesce((identity_check->>'limited')::boolean,true) then
   return jsonb_build_object('ok',false,'reason',case when identity_check->>'status'='ok' then 'no_phone' else identity_check->>'status' end);
 end if;
 me:=(identity_check->>'teacher_id')::uuid;
 select * into strict term from private.tp_active();
 perform pg_advisory_xact_lock(hashtext('tp_timetable:'||me::text));
 select array_agg(s.id) into school_ids from public.schools s
 where exists(select 1 from private.v376_assignable(s.id,term.term_id) x where x.id=me);
 can_edit:=private.pf_open('timetable','teacher',null,me) and cardinality(coalesce(school_ids,'{}'))>0;
 current_week:=public.teacher_portal_timetable_get(p_civil,p_phone);
 if current_week->>'ok' is distinct from 'true' then return current_week; end if;
 select md5(concat(term.term_id,
   (select jsonb_agg(array[a.id::text,a.weekly_periods::text] order by a.id) from public.teaching_assignments a where a.teacher_id=me and a.term_id=term.term_id),
   (select jsonb_agg(s.id order by s.id) from public.teacher_timetable_slots s where s.teacher_id=me and s.term_id=term.term_id)))
 into revision;
 if p_action='get' then
   select coalesce(jsonb_agg(jsonb_build_object('key',c.id::text||':'||r.subject_id,
     'class_id',c.id,'school_id',s.id,'school_name',s.name,'class_name',c.class_name,
     'grade_label',private.tp_class_grade_label(c.stage,c.grade),'class_label',private.tp_class_name_label(c.class_name),
     'subject',sub.subject_name,'periods',r.weekly_periods,'owner',tr.full_name,'assignment_id',a.id,
     'requested',exists(select 1 from private.tt482_requests q where q.assignment_id=a.id and q.requester=me))
     order by s.name,c.grade_order,c.class_name,sub.subject_name),'[]') into available
   from public.school_classes c join public.schools s on s.id=c.school_id
   join public.class_subject_requirements r on r.class_id=c.id and r.weekly_periods>0
   join public.curriculum_subjects sub on sub.id=r.subject_id
   left join public.teaching_assignments a on a.class_id=c.id and a.subject_id=r.subject_id and a.term_id=term.term_id
   left join public.teacher_records tr on tr.id=a.teacher_id
   where c.term_id=term.term_id and c.school_id=any(school_ids) and a.teacher_id is distinct from me
     and private.pf_open('assign','teacher',c.school_id,me);
   select coalesce(tr.weekly_target_override,w.weekly_target) into target
    from public.teacher_records tr cross join lateral private.teacher_workload_target(tr.id) w
    where tr.id=me and tr.work_type='permanent';
   return current_week||jsonb_build_object('revision',revision,'open',can_edit,'options',available,'target',target,
    /* v482c: أيام عمل مدارس المعلم من «أيام الدراسة» (school_timetable_config)؛ المدرسة بلا إعداد = الأحد–الخميس. */
    'days',(select coalesce(jsonb_agg(distinct x.dd order by x.dd),'[0,1,2,3,4]'::jsonb)
      from (select unnest(coalesce(cfg.operating_days,'{0,1,2,3,4}'::smallint[])) dd
        from unnest(coalesce(school_ids,'{}'::uuid[]) || coalesce((select array_agg(distinct c.school_id)
          from public.teaching_assignments a join public.school_classes c on c.id=a.class_id
          where a.teacher_id=me and a.term_id=term.term_id),'{}'::uuid[])) sid
        left join public.school_timetable_config cfg on cfg.school_id=sid and cfg.term_id=term.term_id) x),
    'reviewed',(select reviewed_at from private.tt482_state where teacher_id=me and term_id=term.term_id),
    'draft',(select draft from private.tt482_state where teacher_id=me and term_id=term.term_id),
    'requests',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'name',t.full_name,'class_name',c.class_name,
      'school',s.name,'subject',sub.subject_name)),'[]') from private.tt482_requests q
      join public.teaching_assignments a on a.id=q.assignment_id and a.teacher_id=me
      join public.school_classes c on c.id=a.class_id join public.schools s on s.id=c.school_id
      join public.curriculum_subjects sub on sub.id=a.subject_id join public.teacher_records t on t.id=q.requester
      where q.owner_id=me and a.term_id=term.term_id));
 end if;
 if can_edit is not true then raise exception 'التعديل مغلق أو لا توجد مدرسة متاحة للإسناد.'; end if;
 if p_data->>'revision' is distinct from revision then
   raise exception 'تغيّر الجدول أو الإسناد. حدّث الصفحة وراجع التعديلات.';
 end if;
 if p_action in ('draft','save') and (jsonb_typeof(p_data->'slots') is distinct from 'array'
   or jsonb_array_length(p_data->'slots')>48 or pg_column_size(p_data)>24000) then raise exception 'بيانات الجدول غير صحيحة.'; end if;
 if p_action='draft' then
   insert into private.tt482_state(teacher_id,term_id,draft) values(me,term.term_id,p_data)
   on conflict(teacher_id,term_id) do update set draft=excluded.draft;
   return jsonb_build_object('ok',true);
 elsif p_action='save' then
   -- ترتيب الأقفال ثابت. يفشل الحفظ كله إذا سبق معلم آخر إلى الفصل.
   for picked in
     select x.key,count(*) n from jsonb_to_recordset(p_data->'slots') x(key text)
     where position(':' in x.key)>0 group by x.key order by x.key
   loop
     select c.school_id into work_school from public.school_classes c
       where c.id=split_part(picked.key,':',1)::uuid and c.term_id=term.term_id and c.school_id=any(school_ids) for update;
     if not found or not private.pf_open('assign','teacher',work_school,me) then raise exception 'الفصل خارج نطاق الإسناد المتاح.'; end if;
     if exists(select 1 from public.teaching_assignments a where a.class_id=split_part(picked.key,':',1)::uuid
       and a.subject_id=split_part(picked.key,':',2)::uuid and a.term_id=term.term_id) then
       raise exception 'سبق إسناد الفصل. احتفظ بالمسودة وراجع الفصول المتاحة.';
     end if;
     insert into public.teaching_assignments(teacher_id,class_id,subject_id,academic_year_id,term_id,weekly_periods)
       select me,r.class_id,r.subject_id,term.year_id,term.term_id,r.weekly_periods
       from public.class_subject_requirements r where r.class_id=split_part(picked.key,':',1)::uuid
       and r.subject_id=split_part(picked.key,':',2)::uuid and r.weekly_periods=picked.n
       and picked.key=r.class_id::text||':'||r.subject_id returning id into new_id;
     if not found then raise exception 'أكمل كل حصص الفصل الجديد أو احفظ مسودة.'; end if;
     insert into public.audit_log(actor_role,action,entity_type,entity_id,new_data)
       values('teacher','smart_week_assign','teaching_assignment',new_id::text,jsonb_build_object('teacher_id',me,'key',picked.key));
   end loop;
   select coalesce(jsonb_agg(jsonb_build_object('weekday',x.weekday,'period_number',x.period_number,
     'assignment_id',case when position(':' in x.key)>0 then
       (select a.id::text from public.teaching_assignments a where a.teacher_id=me and a.term_id=term.term_id
        and a.class_id::text||':'||a.subject_id=x.key) else x.key end)),'[]') into mapped
     from jsonb_to_recordset(p_data->'slots') x(key text,weekday int,period_number int);
   response:=public.teacher_portal_timetable_save(p_civil,p_phone,mapped);
   if response->>'ok' is distinct from 'true' then
     raise exception '%',case response->>'reason' when 'over_periods' then 'تجاوزت حصص الفصل المقررة.'
       when 'conflict' then 'تعارض في جدول المعلم أو الفصل.' else 'تعذر الحفظ. راجع الجدول وصلاحية التعديل.' end;
   end if;
 elsif p_action in ('request','release','accept','reject') then
   if p_action in ('accept','reject') then
     select * into req from private.tt482_requests where id=(p_data->>'request')::uuid and owner_id=me for update;
     if not found then raise exception 'الطلب غير متاح.'; end if;
   end if;
   select * into old_row from public.teaching_assignments where id=coalesce(req.assignment_id,(p_data->>'assignment')::uuid)
     and term_id=term.term_id for update;
   if not found then raise exception 'تغيّر الإسناد.'; end if;
   select school_id into work_school from public.school_classes where id=old_row.class_id;
   if not coalesce(work_school=any(school_ids),false) or not private.pf_open('assign','teacher',work_school,me)
       or (p_action='request')=(old_row.teacher_id=me) then raise exception 'غير مصرح'; end if;
   if p_action='request' then
     insert into private.tt482_requests(assignment_id,owner_id,requester) values(old_row.id,old_row.teacher_id,me) on conflict do nothing;
   elsif p_action='reject' then
     delete from private.tt482_requests where id=req.id;
   else
     if p_data->>'confirm' is distinct from p_action then raise exception 'يلزم تأكيد العملية.'; end if;
     if p_action='accept' and (not exists(select 1 from private.v376_assignable(work_school,term.term_id) v where v.id=req.requester)
       or not private.pf_open('timetable','teacher',null,req.requester)) then raise exception 'المعلم غير متاح لاستلام الفصل.'; end if;
     -- كما في teacher_portal_sup_unassign بعد التحقق من هوية صاحب الإسناد ونطاقه.
     perform set_config('app.tp_timetable','on',true);
     delete from public.teaching_assignments where id=old_row.id;
     perform set_config('app.tp_timetable','off',true);
     if p_action='accept' then
       insert into public.teaching_assignments(teacher_id,class_id,subject_id,weekly_periods,academic_year_id,term_id)
       values(req.requester,old_row.class_id,old_row.subject_id,old_row.weekly_periods,term.year_id,term.term_id);
     end if;
   end if;
   insert into public.audit_log(actor_role,action,entity_type,entity_id,new_data)
   values('teacher','smart_week_'||p_action,'teaching_assignment',old_row.id::text,
     jsonb_build_object('teacher_id',me,'owner',old_row.teacher_id,'requester',coalesce(req.requester,me),'class_id',old_row.class_id,'subject_id',old_row.subject_id));
   return jsonb_build_object('ok',true);
 elsif p_action is distinct from 'confirm' then raise exception 'عملية غير معروفة.';
 end if;
 insert into private.tt482_state(teacher_id,term_id,reviewed_at) values(me,term.term_id,now())
 on conflict(teacher_id,term_id) do update set reviewed_at=now(),draft=case when p_action='save' then null else tt482_state.draft end;
 return jsonb_build_object('ok',true);
end $$;

revoke all on function public.teacher_portal_smart_week(text,text,text,jsonb) from public;
grant execute on function public.teacher_portal_smart_week(text,text,text,jsonb) to anon,authenticated;
