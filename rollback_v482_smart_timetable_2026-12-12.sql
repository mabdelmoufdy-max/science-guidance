-- إيقاف الواجهة الجديدة مع الاحتفاظ بالمسودات والطلبات في private.
drop function if exists public.smart_week_progress(uuid);
drop function if exists public.teacher_portal_smart_week(text,text,text,jsonb);
