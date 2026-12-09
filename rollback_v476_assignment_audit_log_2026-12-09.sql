-- استرجاع v476: يعيد الدالتين كما كانتا قبل التعديل حرفيًا (منسوختين من قاعدة البيانات 2026-12-09).
-- أسطر السجل التي كُتبت بعد v476 تبقى في audit_log (لا تُحذف).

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
 return jsonb_build_object('removed',true,'assignment_id',p_assignment_id,'class_id',v_row.class_id,'teacher_id',v_row.teacher_id,'weekly_periods',v_row.weekly_periods);
end;$function$;
