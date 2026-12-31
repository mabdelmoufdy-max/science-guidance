-- استرجاع v517: يعيد الدالتين لعرض السبت–الخميس دائمًا. يعتمد على private.v517_backup_functions (لا يُحذف).
do $r$
declare b record; n int := 0;
begin
  for b in select def from private.v517_backup_functions loop execute b.def; n := n + 1; end loop;
  if n <> 2 then raise exception 'v517: النسخة الاحتياطية غير كاملة (%)', n; end if;
end $r$;
-- الدالة المساعدة private.v517_school_days تبقى بلا استعمال ولا صلاحيات.
