-- v491 (2026-12-16): تغيير المدرسة الأصلية للمعلم يلغي إسناد فصوله في المدرسة القديمة تلقائيًا
-- (الفصل الدراسي النشط فقط) إلا إن كان منتدبًا إليها انتدابًا ساريًا. حصص جدوله تُحذف بالتتالي.
-- يعمل لأي طريقة تغيير (البرنامج، البوابة، أمر مباشر) ويسجّل في audit_log.
-- الجزء 1: إصلاح عبير محمود ابو النجا (4 فصول في «الحلة ع»، 16 حصة).
-- الجزء 2: المشغّل الدائم.
begin;

-- ===== الجزء 1 =====
-- SQL Editor بلا مستخدم مسجّل: الاستثناء الضيّق القائم (v305) لتحديث إعداد جدول المدرسة عند حذف حصص الجدول
select set_config('app.tp_timetable','on',true);
with gone as (
  delete from public.teaching_assignments ta
  using public.school_classes c
  where c.id = ta.class_id
    and ta.teacher_id = (select id from public.teacher_records where full_name = 'عبير محمود ابو النجا' and active)
    and c.school_id = 'a427709e-4f09-40be-aebc-a8fb2f93a01c'
  returning ta.*, c.class_name
)
insert into public.audit_log(action, entity_type, entity_id, old_data, new_data, actor_role)
select 'v491_fix_abeer_old_school_assignments', 'teacher_records', (select teacher_id from gone limit 1),
       jsonb_build_object('school','الحلة ع','assignments', jsonb_agg(to_jsonb(gone))),
       jsonb_build_object('removed', count(*)), null
from gone having count(*) > 0;

-- ===== الجزء 2 =====
create or replace function private.v491_move_clears_assignments()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare v_rows jsonb; v_n int; v_slots int; v_prev text;
begin
  if old.home_school_id is null or old.home_school_id is not distinct from new.home_school_id then
    return null;
  end if;
  -- منتدب إلى المدرسة القديمة انتدابًا ساريًا: تبقى فصوله فيها
  if exists (select 1 from public.delegations d
             where d.teacher_id = new.id and d.to_school_id = old.home_school_id and d.active) then
    return null;
  end if;

  select count(*) into v_slots
  from public.teacher_timetable_slots s
  join public.teaching_assignments ta on ta.id = s.assignment_id
  join public.school_classes c on c.id = ta.class_id
  join public.terms t on t.id = ta.term_id and t.is_active
  where ta.teacher_id = new.id and c.school_id = old.home_school_id;

  -- بلا مستخدم مسجّل (أمر مباشر/خدمة): نفس الاستثناء الضيّق (v305) ثم يُعاد كما كان.
  -- بمستخدم مسجّل: يُفحص حقه في جدول المدرسة القديمة كما في حذف الإسناد من البرنامج.
  v_prev := current_setting('app.tp_timetable', true);
  if auth.uid() is null then perform set_config('app.tp_timetable','on',true); end if;

  with gone as (
    delete from public.teaching_assignments ta
    using public.school_classes c, public.terms t
    where c.id = ta.class_id and t.id = ta.term_id and t.is_active
      and ta.teacher_id = new.id and c.school_id = old.home_school_id
    returning ta.*, c.class_name
  )
  select jsonb_agg(to_jsonb(gone)), count(*) into v_rows, v_n from gone;

  if auth.uid() is null then perform set_config('app.tp_timetable', coalesce(v_prev,''), true); end if;

  if v_n > 0 then
    insert into public.audit_log(actor_profile_id, action, entity_type, entity_id, old_data, new_data, actor_role)
    values (auth.uid(), 'assignments_cleared_on_move', 'teacher_records', new.id,
            jsonb_build_object('old_school_id', old.home_school_id, 'assignments', v_rows, 'timetable_slots', v_slots),
            jsonb_build_object('new_school_id', new.home_school_id, 'removed', v_n),
            private.current_app_role()::text);
  end if;
  return null;
end
$fn$;

revoke all on function private.v491_move_clears_assignments() from public, anon, authenticated;

drop trigger if exists trg_v491_move_clears_assignments on public.teacher_records;
create trigger trg_v491_move_clears_assignments
  after update of home_school_id on public.teacher_records
  for each row
  when (old.home_school_id is distinct from new.home_school_id)
  execute function private.v491_move_clears_assignments();

-- تحقق: يجب أن يعيد 0 (لا معلم عليه حصص خارج مدرسته الأصلية ومدارس انتدابه)
select count(*) as remaining_orphan_assignments
from public.teaching_assignments ta
join public.school_classes c on c.id = ta.class_id
join public.teacher_records tr on tr.id = ta.teacher_id
join public.terms t on t.id = ta.term_id and t.is_active
where c.school_id is distinct from tr.home_school_id
  and not exists (select 1 from public.delegations d where d.teacher_id = tr.id and d.to_school_id = c.school_id and d.active);

commit;
