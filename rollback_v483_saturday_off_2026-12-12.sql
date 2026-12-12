-- v483 rollback: يعيد «أيام الدراسة» للمدارس التي جُعل السبت فيها إجازة يوم 2026-12-12
-- (117 مدرسة كانت كلها {6,0,1,2,3,4}، محفوظة في private.v483_operating_days_backup).
begin;
select set_config('app.tp_timetable','on',true);
update public.school_timetable_config c set operating_days=b.operating_days
  from private.v483_operating_days_backup b
 where c.school_id=b.school_id and c.term_id=b.term_id;
commit;
