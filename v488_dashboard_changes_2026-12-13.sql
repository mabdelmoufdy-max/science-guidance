-- المرحلة الثانية. لا تُحفظ بيانات أو بصمات على الخادم.
begin;
create function public.get_dashboard_changes(p_term_id uuid,p_known jsonb)
returns jsonb language sql stable security invoker
set search_path to 'pg_catalog','private','public','pg_temp'
as $function$
with scoped as materialized (
 select public.get_dashboard_dataset(p_term_id) as data
 where auth.uid() is not null
 and private.current_app_role()::text in ('admin','supervisor','first_supervisor','stage_coordinator')
), parts as materialized (
 select e.key,e.value,encode(sha256(convert_to(e.value::text,'UTF8')),'hex') as fingerprint
 from scoped cross join lateral jsonb_each(scoped.data) e
)
select case when count(*)>0 then jsonb_build_object(
 'hashes',jsonb_object_agg(key,fingerprint),
 'changed',coalesce(jsonb_object_agg(key,value) filter(where (p_known->>key) is distinct from fingerprint),'{}'::jsonb)
) end from parts
$function$;
revoke all on function public.get_dashboard_changes(uuid,jsonb) from public,anon;
grant execute on function public.get_dashboard_changes(uuid,jsonb) to authenticated;
commit;
