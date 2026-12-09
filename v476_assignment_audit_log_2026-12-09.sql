-- v476: تسجيل الإسناد وإلغاء الإسناد في سجل الإجراءات (audit_log) باسم المستخدم،
-- حتى يُحسب في «سجل الدخول ← الإجراءات» (admin_access_actions يعدّ الأسطر ذات actor_profile_id).
-- ملاحظة: نُفّذ على قاعدة البيانات 2026-12-09 باسم ترحيل v473_assignment_audit_log قبل إعادة الترقيم إلى v476 (v473 مستخدم لوضع العمل بلا إنترنت).
-- السبب: assign_class_atomic وunassign_class_atomic لم تكتبا في audit_log أصلًا، فيظهر «بلا إجراءات».
-- التغيير الوحيد: إضافة سطر تسجيل في الدالتين. منطق الإسناد والصلاحيات والرسائل كما هي حرفيًا.
-- الدالتان تبقيان SECURITY INVOKER (بلا تغيير)؛ الإدراج يمر بسياسة audit_insert القائمة
-- (actor_profile_id = auth.uid() ودور غير فارغ) مثل reassign_class_atomic.
-- التسجيل داخل كتلة استثناء: لو فشل لأي سبب لا يُفشل الإسناد نفسه.
-- لا أثر رجعي: الإسنادات السابقة لم تُسجَّل ولن تُحسب.
-- الاسترجاع: rollback_v476_assignment_audit_log_2026-12-09.sql

CREATE OR REPLACE FUNCTION public.assign_class_atomic(p_teacher_id uuid, p_class_id uuid, p_subject_id uuid, p_academic_year_id uuid, p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'private', 'public', 'pg_temp'
AS $function$
declare
  v_school_id uuid;
  v_class_term uuid;
  v_class_year uuid;
  v_required integer;
  v_assignment_id uuid;
  v_teacher_allowed boolean:=false;
  v_role public.app_role:=public.current_app_role();
begin
  select school_id,term_id,academic_year_id into v_school_id,v_class_term,v_class_year
    from public.school_classes where id=p_class_id for update;
  if not found then raise exception 'الفصل غير موجود أو غير متاح لهذا الحساب'; end if;
  if v_class_term<>p_term_id or v_class_year<>p_academic_year_id then raise exception 'الفصل لا يتبع العام أو الفصل الدراسي النشط'; end if;

  select exists(
    select 1
    from jsonb_array_elements(public.get_school_teacher_roster(v_school_id,p_term_id)) r
    where r->>'teacher_id'=p_teacher_id::text
  ) into v_teacher_allowed;
  if not v_teacher_allowed then
    raise exception 'المعلم غير متاح للعمل بهذه المدرسة في الفترة الحالية';
  end if;

  select weekly_periods into v_required from public.class_subject_requirements
   where class_id=p_class_id and subject_id=p_subject_id for share;
  if v_required is null or v_required<=0 then raise exception 'لا يوجد نصاب صالح لهذه المادة في الفصل'; end if;

  insert into public.teaching_assignments(teacher_id,class_id,weekly_periods,academic_year_id,term_id,created_by,subject_id)
  values(p_teacher_id,p_class_id,v_required,p_academic_year_id,p_term_id,auth.uid(),p_subject_id)
  returning id into v_assignment_id;

  if v_role='senior_teacher'::public.app_role then
    perform private.senior_teacher_direct_approve_school(
      v_school_id,p_academic_year_id,p_term_id,
      'إسناد فصل لمعلم وحفظ واعتماد مباشر بواسطة مشرف المادة'
    );
  else
    perform public.ensure_school_submission_in_progress_atomic(v_school_id,p_academic_year_id,p_term_id,'school');
  end if;

  -- v476: تسجيل الإسناد باسم المستخدم
  if auth.uid() is not null and v_role is not null then
    begin
      insert into public.audit_log(actor_profile_id,actor_role,action,entity_type,entity_id,new_data)
      values(auth.uid(),v_role,'teaching_assignment_created','teaching_assignment',v_assignment_id::text,
             jsonb_build_object('teacher_id',p_teacher_id,'class_id',p_class_id,'subject_id',p_subject_id,
                                'weekly_periods',v_required,'term_id',p_term_id,'school_id',v_school_id));
    exception when others then null;
    end;
  end if;

  return jsonb_build_object('id',v_assignment_id,'school_id',v_school_id,'weekly_periods',v_required,'status',case when v_role='senior_teacher'::public.app_role then 'approved' else 'in_progress' end);
exception when unique_violation then
  raise exception using errcode='23505', message='هذا الفصل مسند بالفعل ولا يجوز إسناده لمعلم آخر';
end;
$function$;

CREATE OR REPLACE FUNCTION public.unassign_class_atomic(p_assignment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare v_role public.app_role:=public.current_app_role(); v_row public.teaching_assignments%rowtype; v_school uuid; v_status public.school_status;
begin
 if v_role not in ('admin','senior_teacher') then raise exception 'لا توجد صلاحية لإلغاء الإسناد'; end if;
 select a.* into v_row from public.teaching_assignments a where a.id=p_assignment_id for update;
 if not found then return jsonb_build_object('removed',false); end if;
 select c.school_id into v_school from public.school_classes c where c.id=v_row.class_id;
 delete from public.teaching_assignments where id=p_assignment_id;
 -- v476: تسجيل إلغاء الإسناد باسم المستخدم
 if auth.uid() is not null then
   begin
     insert into public.audit_log(actor_profile_id,actor_role,action,entity_type,entity_id,old_data,new_data)
     values(auth.uid(),v_role,'teaching_assignment_removed','teaching_assignment',p_assignment_id::text,
            jsonb_build_object('teacher_id',v_row.teacher_id,'class_id',v_row.class_id,'subject_id',v_row.subject_id,
                               'weekly_periods',v_row.weekly_periods,'term_id',v_row.term_id),
            jsonb_build_object('school_id',v_school));
   exception when others then null;
   end;
 end if;
 return jsonb_build_object('removed',true,'assignment_id',p_assignment_id,'class_id',v_row.class_id,'teacher_id',v_row.teacher_id,'weekly_periods',v_row.weekly_periods);
end;$function$;
