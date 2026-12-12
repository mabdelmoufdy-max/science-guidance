-- v481: رقم هاتف ثانٍ للمعلم (اختياري) والدخول للبوابة بأي رقم من الرقمين — 2026-12-12
-- لا يغيّر أي رقم مسجّل. يضيف العمود phone2، ويعدّل دوال التحقق الأربع فقط:
--   private.tp_check            (بوابة المعلم وكل دوال teacher_portal_* للمعلم، والبيانات والإجازات والجدول)
--   private.tp_sup_check        (إرسال المشرف من البوابة)
--   private.tp_sup_view_check   (دخول المشرف/مسؤول البيانات للبوابة ودوال teacher_portal_sup_*)
--   private.teacher_self_verify (teacher_self_lookup / teacher_self_update)
-- الاسترجاع: rollback_v481_teacher_second_phone_2026-12-12.sql

begin;

alter table public.teacher_records add column if not exists phone2 text;
alter table public.teacher_records drop constraint if exists teacher_records_phone2_format;
alter table public.teacher_records add constraint teacher_records_phone2_format
  check (phone2 is null or phone2 ~ '^01[0125][0-9]{8}$');
comment on column public.teacher_records.phone2 is 'v481: هاتف ثانٍ اختياري؛ الدخول للبوابة يقبل phone أو phone2';

-- الحفظ من «تعديل بيانات المعلم» (تحديث مباشر خاضع لسياسات RLS الحالية مثل phone)
grant update (phone2) on public.teacher_records to authenticated;

create or replace function private.tp_check(p_civil text, p_phone text)
 returns jsonb language plpgsql security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  v_civil text := private.tp_digits(p_civil);
  v_phone text := right(private.tp_digits(p_phone), 10);
  t public.teacher_records;
  v_fail int; v_fifth timestamptz; v_glob int; v_db_phone text; v_db_phone2 text;
begin
  if v_civil !~ '^[0-9]{14}$' then return jsonb_build_object('status','bad_civil'); end if;
  if v_phone !~ '^1[0125][0-9]{8}$' then return jsonb_build_object('status','bad_phone'); end if;

  select count(*), (array_agg(created_at order by created_at desc))[5]
    into v_fail, v_fifth
    from public.teacher_portal_attempts
   where civil_id = v_civil and not ok and created_at > now() - interval '15 minutes';
  if v_fail >= 5 then
    return jsonb_build_object('status','locked',
      'minutes', greatest(1, ceil(extract(epoch from (v_fifth + interval '15 minutes' - now())) / 60)::int));
  end if;

  select count(*) into v_glob from public.teacher_portal_attempts
   where not ok and created_at > now() - interval '10 minutes';
  if v_glob > 600 then return jsonb_build_object('status','busy'); end if;

  if random() < 0.02 then
    delete from public.teacher_portal_attempts where created_at < now() - interval '6 months';
  end if;

  select * into t from public.teacher_records where civil_id = v_civil and active limit 1;
  if not found then
    insert into public.teacher_portal_attempts(civil_id, ok, reason) values (v_civil, false, 'no_match');
    return jsonb_build_object('status','no_match','remaining', greatest(0, 4 - v_fail));
  end if;

  v_db_phone  := right(private.tp_digits(t.phone), 10);
  v_db_phone2 := right(private.tp_digits(t.phone2), 10);
  if v_db_phone = '' and v_db_phone2 = '' then
    -- معلم بلا تليفون مسجّل: يُسمح بالدخول بالرقم المدني فقط لعرض الاسم والمدرسة (وضع محدود)
    return jsonb_build_object('status','ok','teacher_id', t.id,'limited', true);
  end if;
  -- v481: أي رقم من الرقمين (v_phone صحيح الشكل فلا يطابق خانة فارغة)
  if v_phone <> v_db_phone and v_phone <> v_db_phone2 then
    insert into public.teacher_portal_attempts(civil_id, ok, reason) values (v_civil, false, 'no_match');
    return jsonb_build_object('status','no_match','remaining', greatest(0, 4 - v_fail));
  end if;

  delete from public.teacher_portal_attempts where civil_id = v_civil and not ok;
  perform pg_catalog.set_config('app.portal_actor_teacher', t.id::text, true);
  perform pg_catalog.set_config('app.portal_actor_kind', 'teacher', true);
  return jsonb_build_object('status','ok','teacher_id', t.id,'limited', false);
end $function$;

create or replace function private.tp_sup_check(p_civil text, p_phone text, p_code text)
 returns jsonb language plpgsql security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  v_civil text := private.tp_digits(p_civil);
  v_phone text := right(private.tp_digits(p_phone), 10);
  v_code text := coalesce(private.tp_digits(p_code), '');
  v_tid uuid; v_name text; v_school uuid;
  v_fail int; v_fifth timestamptz; v_glob int;
begin
  if v_civil !~ '^[0-9]{14}$' then return jsonb_build_object('status','bad_civil'); end if;
  if v_phone !~ '^1[0125][0-9]{8}$' then return jsonb_build_object('status','bad_phone'); end if;

  select count(*), (array_agg(created_at order by created_at desc))[5]
    into v_fail, v_fifth
    from public.teacher_portal_attempts
   where civil_id = v_civil and not ok and created_at > now() - interval '15 minutes';
  if v_fail >= 5 then
    return jsonb_build_object('status','locked',
      'minutes', greatest(1, ceil(extract(epoch from (v_fifth + interval '15 minutes' - now())) / 60)::int));
  end if;

  select count(*) into v_glob from public.teacher_portal_attempts
   where not ok and created_at > now() - interval '10 minutes';
  if v_glob > 600 then return jsonb_build_object('status','busy'); end if;

  select t.id, t.full_name, t.home_school_id into v_tid, v_name, v_school
    from public.teacher_records t
   where t.civil_id = v_civil and t.active and t.is_senior_teacher and t.home_school_id is not null
     and v_phone in (right(private.tp_digits(t.phone), 10), right(private.tp_digits(t.phone2), 10))  -- v481
     -- كود المعلم: إن كان للمشرف كود مسجّل وجب أن يطابقه؛ وإن لم يكن له كود مسجّل لا يُشترط
     and (coalesce(private.tp_digits(t.teacher_code), '') = '' or private.tp_digits(t.teacher_code) = v_code)
   limit 1;

  if v_tid is null then
    insert into public.teacher_portal_attempts(civil_id, ok, reason) values (v_civil, false, 'sup_no_match');
    return jsonb_build_object('status','no_match','remaining', greatest(0, 4 - v_fail));
  end if;

  delete from public.teacher_portal_attempts where civil_id = v_civil and not ok;
  return jsonb_build_object('status','ok','school_id', v_school, 'teacher_id', v_tid, 'name', v_name);
end $function$;

create or replace function private.tp_sup_view_check(p_civil text, p_phone text, p_code text)
 returns jsonb language plpgsql security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  v_civil text := private.tp_digits(p_civil);
  v_phone text := right(private.tp_digits(p_phone), 10);
  v_tid uuid; v_name text; v_school uuid; v_kind text;
  v_fail int; v_fifth timestamptz; v_glob int;
begin
  if v_civil !~ '^[0-9]{14}$' then return jsonb_build_object('status','bad_civil'); end if;
  if v_phone !~ '^1[0125][0-9]{8}$' then return jsonb_build_object('status','bad_phone'); end if;

  select count(*), (array_agg(created_at order by created_at desc))[5]
    into v_fail, v_fifth
    from public.teacher_portal_attempts
   where civil_id = v_civil and not ok and created_at > now() - interval '15 minutes';
  if v_fail >= 5 then
    return jsonb_build_object('status','locked',
      'minutes', greatest(1, ceil(extract(epoch from (v_fifth + interval '15 minutes' - now())) / 60)::int));
  end if;

  select count(*) into v_glob from public.teacher_portal_attempts
   where not ok and created_at > now() - interval '10 minutes';
  if v_glob > 600 then return jsonb_build_object('status','busy'); end if;

  select t.id, t.full_name,
         case when exists (select 1 from public.school_supervisor_choice c1 where c1.teacher_id = t.id) then (select c.school_id from public.school_supervisor_choice c where c.teacher_id = t.id order by c.chosen_at desc limit 1) when t.is_senior_teacher and t.home_school_id is not null then t.home_school_id else coalesce(o.school_id, t.home_school_id) end,
         case when exists (select 1 from public.school_supervisor_choice c1 where c1.teacher_id = t.id) or (t.is_senior_teacher and t.home_school_id is not null) then 'sup' when o.teacher_id is not null then 'officer' else 'solo' end
    into v_tid, v_name, v_school, v_kind
    from public.teacher_records t
    left join public.school_data_officer o on o.teacher_id = t.id
   where t.civil_id = v_civil and t.active
     and v_phone in (right(private.tp_digits(t.phone), 10), right(private.tp_digits(t.phone2), 10))  -- v481
     and ((t.is_senior_teacher and t.home_school_id is not null) or exists (select 1 from public.school_supervisor_choice c1 where c1.teacher_id = t.id) or o.teacher_id is not null or private.v377_solo_permanent(t.id))
   order by t.is_senior_teacher desc
   limit 1;

  if v_tid is null then
    insert into public.teacher_portal_attempts(civil_id, ok, reason) values (v_civil, false, 'sup_no_match');
    return jsonb_build_object('status','no_match','remaining', greatest(0, 4 - v_fail));
  end if;

  delete from public.teacher_portal_attempts where civil_id = v_civil and not ok;
  perform pg_catalog.set_config('app.portal_actor_teacher', v_tid::text, true);
  perform pg_catalog.set_config('app.portal_actor_kind', v_kind, true);
  return jsonb_build_object('status','ok','school_id', v_school, 'teacher_id', v_tid, 'name', v_name, 'kind', v_kind);
end $function$;

create or replace function private.teacher_self_verify(p_civil_id text, p_phone text)
 returns public.teacher_records language plpgsql security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare t public.teacher_records; v_civil text:=regexp_replace(coalesce(p_civil_id,''),'\D','','g'); v_phone text:=right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10); v_fail int;
  v_p1 text; v_p2 text;
begin
  if v_civil !~ '^\d{14}$' then raise exception 'الرقم المدني يجب أن يكون 14 رقمًا'; end if;
  select count(*) into v_fail from public.teacher_self_update_log where civil_id=v_civil and not ok and created_at>now()-interval '15 minutes';
  if v_fail>=5 then raise exception 'محاولات كثيرة غير صحيحة. حاول بعد 15 دقيقة'; end if;
  select * into t from public.teacher_records where civil_id=v_civil and active limit 1;
  if not found then
    insert into public.teacher_self_update_log(civil_id,ok,reason) values(v_civil,false,'not_found');
    raise exception 'لا يوجد معلم مسجل بهذا الرقم المدني. راجع مشرف المادة';
  end if;
  v_p1 := right(regexp_replace(coalesce(t.phone,''),'\D','','g'),10);
  v_p2 := right(regexp_replace(coalesce(t.phone2,''),'\D','','g'),10);
  -- v481: إن سُجّل أي رقم وجب أن يطابق أحدهما
  if (v_p1<>'' or v_p2<>'') and not ((v_p1<>'' and v_p1=v_phone) or (v_p2<>'' and v_p2=v_phone)) then
    insert into public.teacher_self_update_log(teacher_id,civil_id,ok,reason) values(t.id,v_civil,false,'phone_mismatch');
    raise exception 'رقم الهاتف غير مطابق للمسجل. اكتب الهاتف المسجل لدى المدرسة';
  end if;
  return t;
end $function$;

commit;
