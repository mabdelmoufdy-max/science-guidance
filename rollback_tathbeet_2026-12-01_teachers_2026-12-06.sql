-- استرجاع إضافة 7 معلمين مثبتين (كشف 1/12/2026) وانتدابهم + تحويل اسماء حسن محمود إلى ثابت (2026-12-06)
-- يُشغَّل من SQL Editor: https://supabase.com/dashboard/project/xehjwzszhsaqdqmcatum/sql/new
-- 1) اسماء حسن محمود تعود معلمة بالأجر
update teacher_records set work_type='paid' where civil_id='30207242702105';
-- 2) إيقاف انتداب المعلمين السبعة ثم حذف سجلاتهم (بلا فصول مسندة وقت الإضافة)
update delegations set active=false where teacher_id in (select id from teacher_records where source_reference='كشف تثبيت 1/12/2026');
delete from teacher_school_assignments where teacher_id in (select id from teacher_records where source_reference='كشف تثبيت 1/12/2026');
delete from delegations where teacher_id in (select id from teacher_records where source_reference='كشف تثبيت 1/12/2026');
delete from teacher_records where source_reference='كشف تثبيت 1/12/2026';
-- 3) إشراف الشهيد شحات تعليم اساسي بالكلالسة: كان لآمنه سعيد أمين أحمد قبل الإضافة؛ يُعاد بإعادة حساب النظام تلقائيًا بعد الحذف.
