-- استرجاع v490: يحذف دالة التعديل المباشر للمعيّنين الجدد فقط.
-- التعديلات التي حفظها المعلمون لا تُسترجع تلقائيًا؛ قيمها القديمة في audit_log (action='teacher_portal_new_teacher_edit', old_data).
-- يُشغَّل من SQL Editor: https://supabase.com/dashboard/project/xehjwzszhsaqdqmcatum/sql/new
drop function if exists public.teacher_portal_new_teacher_edit(text, text, jsonb);
