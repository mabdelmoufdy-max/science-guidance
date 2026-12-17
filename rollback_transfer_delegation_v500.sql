-- إزالة الدالة فقط، دون تغيير بيانات المعلمين.
begin;
drop function if exists public.transfer_delegation_v500(uuid,uuid,uuid,text);
drop function if exists private.transfer_delegation_v500(uuid,uuid,uuid,text);
commit;
