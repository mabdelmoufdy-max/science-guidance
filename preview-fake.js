/* بيانات وهمية بالكامل لمعاينة v503 — لا اتصال بأي قاعدة بيانات */
(function(){
const P=new URLSearchParams(location.search),ROLE=P.get('role')||'admin',FAIL=P.get('fail')||'';
const ROLES={admin:'admin',gc:'stage_coordinator',coord:'stage_coordinator',sup:'supervisor',first:'first_supervisor'};
const role=ROLES[ROLE]||'admin';
const sid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const sch=[[1,'مدرسة النور الابتدائية','ابتدائي'],[2,'مدرسة الأمل الابتدائية','ابتدائي'],[3,'مدرسة المستقبل الإعدادية','إعدادي'],[4,'مدرسة الفجر الإعدادية بنات','إعدادي'],[5,'مدرسة الوادي الثانوية','ثانوي عام'],[6,'مدرسة الصنايع التجريبية','ثانوي صناعي']]
 .map(([i,name,stage])=>({id:sid(i),name,stage,school_type:null,gender_type:'مشترك',address:'عنوان تجريبي',phone:null,class_count:4,supervisor_id:sid(91),manager_profile_id:null,aggregate_with_school_id:null,status:'approved',approval_authority:'supervisor',created_at:'2026-09-01',updated_at:'2026-09-01',row_version:1}));
const T=[];const mk=(i,name,s,wt,job)=>T.push({id:sid(100+i),profile_id:null,civil_id:'290010127'+String(i*11111).padStart(5,'0'),full_name:name,phone:'0100000'+String(1000+i),email:null,job_title:job,appointment_date:'2010-09-01',work_start_date:'2010-09-05',grade_acquired_date:'2018-01-01',work_type:wt,home_school_id:sid(s),is_senior_teacher:false,active:true,row_version:1,specialty:'علوم',cadre_specialty:'علوم',qualification:'بكالوريوس علوم وتربية',qualification_year:2009,teacher_code:null,residence:null,created_at:'2026-09-01',updated_at:'2026-09-01'});
mk(1,'معلم تجريبي أول',1,'permanent','معلم أول');mk(2,'معلمة تجريبية ثانية',1,'permanent','معلم');mk(3,'معلم تجريبي ثالث',1,'paid','معلم بالأجر');mk(4,'معلم تجريبي رابع',3,'permanent','معلم خبير');mk(5,'معلمة تجريبية خامسة',5,'permanent','معلم أول (أ)');
const db={schools:sch,teacher_records:T,teacher_school_assignments:[],teacher_responsible_supervisor:[],
 academic_years:[{id:'Y',label:'2026/2027',is_active:true}],terms:[{id:'TR',academic_year_id:'Y',name:'الفصل الدراسي الأول',is_active:true}],
 profiles:[{id:'U',civil_id:'29001012700000',full_name:'مستخدم المعاينة',phone:null,role,must_change_password:false,is_active:true}],
 supervisors:[{id:sid(91),profile_id:'U',full_name:'موجه تجريبي (كيمياء)',active:true},{id:sid(92),profile_id:null,full_name:'موجه تجريبي (فيزياء)',active:true}],
 supervisor_stage_assignments:[{supervisor_id:sid(91),stage:'ثانوي عام',active:true},{supervisor_id:sid(92),stage:'ثانوي صناعي',active:true}],
 stage_coordinator_assignments:(ROLE==='coord'?['ابتدائي']:['ابتدائي','إعدادي','ثانوي عام','ثانوي صناعي']).map(stage=>({profile_id:'U',supervisor_id:sid(91),stage,active:true})),
 workload_rules:[],supervisor_school_subjects:[]};
window.__fake={db,log:[],role};
const norm=v=>String(v||'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();
const err=(message,code)=>({data:null,error:{message,code}});
function roster(s){return T.filter(t=>t.active&&t.home_school_id===s.id).map(t=>({...t,teacher_id:t.id,home_school_name:s.name,home_school_stage:s.stage,scope_school_id:s.id,scope_school_name:s.name,scope_school_stage:s.stage,school_relation:'home',is_home_school:true,teaching_periods:0,supervision_periods:0,leadership_periods:0,total_counted_periods:0,scope_teaching_periods:0,weekly_target:t.job_title==='معلم أول'?22:24,remaining_periods:t.job_title==='معلم أول'?22:24,deficit_periods:t.job_title==='معلم أول'?22:24,surplus_periods:0,workload_status:'عجز',on_renewed_leave:false}))}
let failLink=FAIL==='link'?1:0,failSup=FAIL==='sup'?1:0;
function insert(t,row){
 if(t==='teacher_records'){
  if(FAIL==='blocked')return err('هذا الإجراء موقوف لدورك من مركز التحكم: إضافة معلم','42501');
  if(!/^[23]\d{13}$/.test(row.civil_id))return err('الرقم القومي غير صحيح: يجب أن يكون 14 رقمًا بتاريخ ميلاد ورمز محافظة صحيحين. راجع الرقم وأعد المحاولة.','P0001');
  const d=T.find(x=>x.active&&x.home_school_id===row.home_school_id&&norm(x.full_name)===norm(row.full_name));
  if(d)return err(`يوجد معلم بنفس الاسم في هذه المدرسة (${d.full_name}، رقمه القومي ينتهي بـ ${d.civil_id.slice(-4)}). إن كان نفس الشخص فصحّح رقمه القومي من سجله بدل إضافة سجل جديد.`,'P0001');
  if(T.some(x=>x.civil_id===row.civil_id))return err('duplicate key value violates unique constraint "teacher_records_civil_id_key"','23505');
  if(row.work_type==='paid')row.job_title='معلم بالأجر';
 }
 if(t==='teacher_school_assignments'&&failLink){failLink=0;return err('TypeError: Failed to fetch')}
 if(t==='teacher_responsible_supervisor'&&failSup){failSup=0;return err('TypeError: Failed to fetch')}
 const r={id:sid(1000+Math.floor(Math.random()*9e6)),row_version:1,...row};(db[t]=db[t]||[]).push(r);return {data:[r],error:null};
}
function from(t){
 const f=[];let op='select',payload=null,one=false,head=false,rng=null;
 const run=()=>{
  if(op!=='select')window.__fake.log.push({op,table:t,payload});
  if(op==='insert'||op==='upsert'){const res=insert(t,Array.isArray(payload)?payload[0]:payload);return res.error?res:{data:one?res.data[0]:res.data,error:null}}
  let rows=(db[t]||[]).filter(r=>f.every(fn=>fn(r)));
  if(op==='update'){rows.forEach(r=>Object.assign(r,payload))}
  const count=rows.length;if(rng)rows=rows.slice(rng[0],rng[1]+1);
  return {data:head?null:one?(rows[0]||null):rows.map(r=>({...r})),error:null,count};
 };
 const h={then:(a,b)=>new Promise(r=>setTimeout(()=>r(run()),5)).then(a,b)};
 const api=new Proxy(h,{get(o,k){
  if(k==='then')return o.then;if(k==='catch'||k==='finally')return undefined;
  return (...a)=>{
   if(k==='select'){if(a[1]?.head)head=true}
   else if(['insert','update','upsert','delete'].includes(k)){op=k;payload=a[0]}
   else if(k==='eq')f.push(r=>!(a[0] in r)||r[a[0]]===a[1]);
   else if(k==='in')f.push(r=>!(a[0] in r)||a[1].includes(r[a[0]]));
   else if(k==='single'||k==='maybeSingle')one=true;
   else if(k==='range')rng=a;
   return api}}});
 return api;
}
const RPC={my_app_roles:()=>[{role}],my_coordinator_scope:()=>({general:ROLE==='gc',is_gc:ROLE==='gc',stages:db.stage_coordinator_assignments.map(x=>x.stage)}),my_capabilities:()=>({role,blocked:FAIL==='cap'?[{code:'teacher.add',label:'إضافة معلم'}]:[],widened:[]}),
 get_reports_dataset:()=>({hierarchy:{schools:sch,teachers:sch.flatMap(roster),supervisors:db.supervisors},classes:[],teacher_records:T.filter(t=>t.active),school_teacher_rosters:sch.flatMap(roster),rules:[],assignments:[],aug_ref:[],oct_ref:[]}),
 get_school_teacher_roster:a=>roster(sch.find(s=>s.id===a.p_school_id)),get_school_teacher_rosters:a=>a.p_school_ids.map(id=>({school_id:id,roster:roster(sch.find(s=>s.id===id))})),dup_ignore_list:()=>[],get_dashboard_stats:()=>({metrics:[]})};
window.supabase={createClient(){return {from,
 rpc(n,a){const res=()=>({data:RPC[n]?RPC[n](a||{}):null,error:null});const p={then:(x,y)=>new Promise(r=>setTimeout(()=>r(res()),5)).then(x,y),abortSignal(){return p},single(){return p},maybeSingle(){return p},eq(){return p},order(){return p},range(){return p},select(){return p}};return p},
 auth:{getSession:async()=>({data:{session:{user:{id:'U'},access_token:'x'}},error:null}),getUser:async()=>({data:{user:{id:'U'}},error:null}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({error:null})},
 functions:{invoke:async()=>({data:null,error:null})},storage:{from(){return new Proxy({},{get:()=>async()=>({data:null,error:null})})}},channel(){const c={on(){return c},subscribe(){return c},unsubscribe(){}};return c},removeChannel(){}}}};
sessionStorage.setItem('science_guidance_active_role',role);
addEventListener('load',()=>{const t=setInterval(()=>{if(document.getElementById('content')&&typeof go==='function'){clearInterval(t);if(P.get('page')!=='none')go('teachers')}},150)});
})();
