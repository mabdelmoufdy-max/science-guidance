-- Removes the trial RPC only. Does not change teacher data.
drop function if exists public.stop_paid_teacher_v499(uuid,uuid,text);
drop function if exists private.stop_paid_teacher_v499(uuid,uuid,text);
