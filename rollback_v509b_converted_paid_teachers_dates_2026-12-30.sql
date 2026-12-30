-- v509b: يعيد المسمى وتاريخ التعيين وتاريخ الاستلام لثمانية معلمين تحولوا من أجر إلى أساسي (ديسمبر 2026).
-- يعتمد على private.v509b_backup_converted_paid (لا يُحذف). المتوقع عند النجاح: UPDATE 8
update public.teacher_records t
set job_title = k.job_title, appointment_date = k.appointment_date, work_start_date = k.work_start_date
from private.v509b_backup_converted_paid k
where k.id = t.id;
