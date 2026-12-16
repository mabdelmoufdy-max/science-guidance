-- استرجاع v491: يزيل المشغّل والدالة فقط.
drop trigger if exists trg_v491_move_clears_assignments on public.teacher_records;
drop function if exists private.v491_move_clears_assignments();
-- إسنادات عبير (أو أي إسناد أزاله المشغّل) محفوظة في audit_log:
--   action in ('v491_fix_abeer_old_school_assignments','assignments_cleared_on_move') → old_data.assignments
-- حصص الجدول المحذوفة لا تُسترجع تلقائيًا (يُعاد إدخالها).
