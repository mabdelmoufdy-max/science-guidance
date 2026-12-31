/* بيانات وهمية بالكامل لمعاينة v512 (بحث المعلم في صفحة المدرسة) — أسماء مدارس مخترعة، ولا اتصال بأي قاعدة بيانات */
(function(){
const P=new URLSearchParams(location.search),ROLE=P.get('role')||'gc',FAIL=(P.get('fail')||'').split(','),DONE=P.get('done')==='1';
const role={admin:'admin',gc:'stage_coordinator',coord:'stage_coordinator',sup:'supervisor',sup2:'supervisor',first:'first_supervisor'}[ROLE];
const NAME={admin:'مدير النظام',gc:'سامي عبد الرحمن علي',coord:'هدى محمود حسن',sup:'كريم فؤاد السيد',sup2:'نادية صلاح الدين عمر',first:'أ/ عادل منصور إبراهيم'}[ROLE];
const sid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
/* [رقم، اسم، مرحلة، فصول معلنة، فصول مدخلة، موجه، مسند ثابت (فصول)، مسند أجر، حالة الاعتماد] */
let S=[[1,'النور الابتدائية','ابتدائي',6,6,91,6,0,'approved'],[2,'الأمل الابتدائية','ابتدائي',8,8,91,5,1,'approved'],[3,'الزهور الابتدائية','ابتدائي',5,0,91,0,0,'in_progress'],[4,'الربيع الابتدائية','ابتدائي',6,6,91,4,2,'pending_manager_approval'],
[5,'المستقبل الإعدادية','إعدادي',9,9,92,6,1,'approved'],[6,'الفجر الإعدادية بنات','إعدادي',7,7,92,7,0,'approved'],[7,'السلام الإعدادية','إعدادي',10,10,92,7,3,'pending_manager_approval'],[8,'الشروق الإعدادية','إعدادي',6,6,92,3,1,'returned_for_edit'],[9,'النيل الإعدادية بنين','إعدادي',8,8,92,8,0,'approved'],
[10,'الوادي الثانوية','ثانوي عام',6,6,93,4,0,'approved'],[11,'الحرية الثانوية بنات','ثانوي عام',5,5,93,5,0,'approved'],[12,'الصناعية التجريبية','ثانوي صناعي',7,7,93,6,0,'approved']];
['النخيل','الياسمين','البستان','الواحة','الكوثر','الريحان','الصفاء','الأندلس','الأمل الجديد','الأمل المشتركة','النور الجديدة','الربيع','المروج','الضياء','الفردوس','الرواد','الأصيل','الينبوع','الهدى','النسيم','الشاطئ','الجزيرة','اللؤلؤة','المرجان','الياقوت','البدر','الهلال','النجوم','السنابل','الزيتون','التفوق','الإبداع'].forEach((n,i)=>S.push([20+i,n+(i%3===0?' تعليم أساسي':i%3===1?' ع بنات':' ع')+' الإعدادية','إعدادي',i%4?3:4,3,92,i%5?3:1,0,i%3?'approved':'in_progress']));
if(DONE)S=S.map(x=>[...x.slice(0,4),x[3],x[5],x[3],0,'approved']);
if(ROLE==='gc'||ROLE==='first')S.forEach(x=>x[8]='approved');
if(ROLE==='coord')S=S.filter(x=>x[2]==='إعدادي');if(ROLE==='sup')S=S.filter(x=>x[5]===92);if(ROLE==='sup2')S=S.filter(x=>x[5]===93);
const sups=[[91,'ليلى أحمد فهمي'],[92,'كريم فؤاد السيد'],[93,'نادية صلاح الدين عمر']].map(([i,full_name])=>({id:sid(i),profile_id:i===92?'U':null,full_name,phone:'01000000000',job_title:'موجه',employment_grade:'خبير',appointment_date:'2000-09-01',work_start_date:'2000-09-05',active:true}));
const sch=S.map(x=>({id:sid(x[0]),name:x[1],stage:x[2],class_count:x[3],supervisor_id:sid(x[5]),status:x[8],school_type:null,gender_type:'مشترك',address:'عنوان',phone:'0960000000',manager_profile_id:null,aggregate_with_school_id:null,approval_authority:'supervisor',row_version:1}));
const names=['منى سعيد حسن','أحمد فتحي علي','سلوى كمال محمد','ياسر جابر أحمد','رضا شعبان عمر','هالة نبيل فوزي','طارق عماد سالم','إيمان رمضان جمعة','وليد حسين رشاد','نهى عادل صبري','ماجد يوسف لطفي','دعاء حمدي بكر'];
const T=[],classes=[],asg=[],roster=[],tt=[];let tn=0;
S.forEach((x,si)=>{
 const [n,name,stage,,have,,perm,paid]=x,per=stage==='ابتدائي'?3:stage.startsWith('ثانوي')?5:4,ids=[];
 for(let c=0;c<have;c++){const id=sid(5000+n*50+c);ids.push(id);classes.push({id,school_id:sid(n),term_id:'TR',grade:['الأول','الثاني','الثالث'][c%3],class_name:`${c%3+1}/${Math.floor(c/3)+1}`,class_subject_requirements:[{weekly_periods:per,subject_id:'sc'}]})}
 const mk=(wt,cls,extra={})=>{const id=sid(100+ ++tn),load=cls.length*per,nm=names[tn%names.length]+(tn>12?' '+['الشريف','البدري','النجار','الفقي'][tn%4]:'');
  T.push({id,full_name:nm,civil_id:'29001012700'+String(tn).padStart(3,'0'),phone:tn%5?'0100000'+String(1000+tn):null,job_title:wt==='paid'?'معلم بالأجر':'معلم أول',appointment_date:`20${String(10+tn%14).padStart(2,'0')}-09-01`,work_start_date:!DONE&&tn%6===0?null:'2012-09-05',home_school_id:sid(n),work_type:wt,active:true,is_senior_teacher:false,row_version:1});
  cls.forEach(c=>asg.push({class_id:c,teacher_id:id,weekly_periods:per,subject_id:'sc'}));
  roster.push({teacher_id:id,id,full_name:nm,civil_id:'29001012700'+String(tn).padStart(3,'0'),work_type:wt,active:true,home_school_id:sid(n),home_school_name:name,scope_school_id:sid(n),scope_school_name:name,scope_school_stage:stage,school_relation:'home',weekly_target:wt==='paid'?null:20,teaching_periods:load,global_teaching_periods:load,supervision_periods:0,global_supervision_periods:0,workload_status:'مكتمل',job_title:'معلم أول',phone:'0100'});
  tt.push({teacher_id:id,teacher_name:nm,school_id:sid(n),school_name:name,stage,is_home_school:true,work_type:wt,phone:tn%5?'0100000'+String(1000+tn):null,required:load,entered:DONE?load:load&&tn%7===0?0:load&&tn%5===0?load-2:load})};
 for(let i=0;i<perm;i+=4)mk('permanent',ids.slice(i,Math.min(i+4,perm)));
 if(paid)mk('paid',ids.slice(perm,perm+paid));
 if(!DONE&&(si===1||si===7))mk('permanent',[]);if(!DONE&&n===6)mk('paid',[]);
});
const subs=sch.map(s=>({school_id:s.id,status:s.status,term_id:'TR'}));
const leaveReq=DONE||!['sup','coord'].includes(ROLE)?[]:[{id:sid(700),teacher:'سلوى كمال محمد',school:'السلام الإعدادية',type:'رعاية طفل',from:'2027-01-01',to:'2027-06-30',source:'portal_teacher',assignments:[{class:'1/1',periods:4,school:'السلام الإعدادية'}]}];
const db={schools:sch,teacher_records:T,supervisors:sups,school_submissions:subs,academic_years:[{id:'Y',label:'2026/2027',is_active:true}],terms:[{id:'TR',academic_year_id:'Y',name:'الفصل الدراسي الأول',is_active:true}],
 profiles:[{id:'U',civil_id:'x',full_name:NAME,phone:null,role,must_change_password:false,is_active:true}],supervisor_school_subjects:[],
 data_completion_changes:!DONE&&ROLE==='admin'?[1,2].map(i=>({id:i,entity_type:'teacher',entity_id:T[i].id,field_name:'phone',status:'pending_admin_approval',changed_at:'2026-12-28'})):[],
 teacher_financial_guidance:DONE?[]:[{teacher_id:T[0].id,full_name:T[0].full_name,school_name:S[0][1],leave_status:'renewed',effective_to:'2027-01-10',academic_year_id:'Y',work_type:'permanent'}],
 announcements:[{message:'اجتماع الموجهين يوم الأحد القادم بمقر التوجيه.',audience:'all',created_at:'2026-12-27'}],school_classes:classes,teaching_assignments:asg};
db.coordinator_school_approvals=sch.filter((x,i)=>i%3===1).map(x=>({school_id:x.id,approved_at:'2026-11-01',academic_year_id:'Y'}));
db.teacher_financial_guidance=T.filter(t=>t.work_type!=='paid').map((t,i)=>({teacher_id:t.id,civil_id:t.civil_id,full_name:t.full_name,work_type:'permanent',job_title:t.job_title,home_school_id:t.home_school_id,school_name:sch.find(x=>x.id===t.home_school_id).name,stage:sch.find(x=>x.id===t.home_school_id).stage,academic_year_id:'Y',leave_type:i%2?null:'رعاية طفل',leave_status:i%2?null:'renewed',effective_from:i%2?null:'2026-10-01',effective_to:i%2?null:'2027-06-30'}));
db.teacher_long_leaves=db.teacher_financial_guidance.filter(x=>x.leave_type).map(x=>({teacher_id:x.teacher_id,effective_from:x.effective_from,effective_to:x.effective_to,leave_type:x.leave_type}));
window.__fake={db,log:[],role};
const err=(message,code)=>({data:null,error:{message,code}});
function from(t){
 const f=[];let op='select',payload=null,one=false,head=false,rng=null,lim=0;
 const run=()=>{
  if(op!=='select')window.__fake.log.push({op,table:t,payload});
  if(FAIL.includes('completion')&&t==='data_completion_changes')return err('TypeError: Failed to fetch');
  let rows=(db[t]||[]).filter(r=>f.every(fn=>fn(r)));const count=rows.length;if(rng)rows=rows.slice(rng[0],rng[1]+1);if(lim)rows=rows.slice(0,lim);
  return {data:head?null:one?(rows[0]||null):rows.map(r=>({...r})),error:null,count};
 };
 const h={then:(a,b)=>new Promise(r=>setTimeout(()=>r(run()),5)).then(a,b)};
 const api=new Proxy(h,{get(o,k){if(k==='then')return o.then;if(k==='catch'||k==='finally')return undefined;
  return (...a)=>{if(k==='select'){if(a[1]?.head)head=true}else if(['insert','update','upsert','delete'].includes(k)){op=k;payload=a[0]}
   else if(k==='eq')f.push(r=>!(a[0] in r)||r[a[0]]===a[1]);else if(k==='not')f.push(r=>a[1]!=='is'||r[a[0]]!=null);else if(k==='in')f.push(r=>!(a[0] in r)||a[1].includes(r[a[0]]));
   else if(k==='single'||k==='maybeSingle')one=true;else if(k==='range')rng=a;else if(k==='limit')lim=a[0];return api}}});
 return api;
}
const ds=()=>({hierarchy:{schools:sch,teachers:roster,sups},classes,teacher_records:T,school_teacher_rosters:roster,rules:[],assignments:asg,aug_ref:[],oct_ref:[]});
/* v512: مدرسة وهمية كاملة: 18 فصلًا و7 معلمين وجدول (school=5)، ومدرسة بلا جدول (school=6)، وثانوي بمادتين (school=10) */
const TW={};
(function(){
 const mk=(n,stage,tnames,plan,slots,two)=>{const cl=[],as=[],sl=[],te=tnames.map((nm,i)=>{const id=sid(9000+n*20+i);const t={id,teacher_id:id,full_name:nm,civil_id:'0000000000000'+i,phone:'0100000000'+i,work_type:nm.includes('جابر')?'paid':'permanent',active:true,home_school_id:sid(n),scope_school_id:sid(n),school_relation:'home',weekly_target:21,job_title:'معلم',source_reference:null};T.push(t);return t});
  for(let g=0;g<3;g++)for(let c=1;c<=6;c++){const id=sid(8000+n*50+g*6+c);cl.push({id,school_id:sid(n),term_id:'TR',stage,grade:['الأول','الثاني','الثالث'][g],class_name:`${g+1}/${c}`,grade_order:g,class_subject_requirements:two?[{weekly_periods:4,curriculum_subjects:{subject_name:'فيزياء'}},{weekly_periods:3,curriculum_subjects:{subject_name:'كيمياء'}}]:[{weekly_periods:4,curriculum_subjects:{subject_name:'علوم'}}]})}
  const byName=x=>cl.find(c=>c.class_name===x);
  plan.forEach(([ti,cs,sub,per],k)=>cs.forEach((x,j)=>{const c=byName(x),id=sid(7000+n*100+k*10+j);as.push({id,class_id:c.id,teacher_id:te[ti].id,subject_name:sub||'علوم',weekly_periods:per||4,stage,grade:c.grade,class_name:c.class_name});
   if(slots)for(let p=0;p<2;p++){const day=(ti+j*2+p*2)%5,per0=1+((j*2+ti)%3)*2;for(const q of [per0,per0+1])if(!sl.some(s=>s.teacher_id===te[ti].id&&s.weekday===day&&s.period_number===q))sl.push({assignment_id:id,class_id:c.id,teacher_id:te[ti].id,school_id:sid(n),weekday:day,period_number:q})}}));
  for(let i=classes.length;i--;)if(classes[i].school_id===sid(n))classes.splice(i,1);classes.push(...cl);
  TW[sid(n)]={teachers:te,assignments:as,slots:sl,config:{operating_days:[0,1,2,3,4],periods_per_day:7,revision:1},can_manage:true};};
 const N=['ماهر شفيق صالح','إسراء منصور أحمد','شيرين أشرف عابد','سميرة فؤاد إسماعيل','رجب توفيق أحمد','أحمد سعيد لطفي','وليد جابر سالم'];
 mk(5,'إعدادي',N,[[0,['3/1','3/2','3/3','3/4','3/5']],[1,['1/4','1/5','1/6']],[2,['2/4','2/5']],[3,['2/1','2/2','2/6']],[4,['1/1','1/2']],[5,['1/3']]],true);
 mk(6,'إعدادي',N.slice(0,4),[[3,['2/1','2/2']],[1,['1/1']]],false);
 mk(10,'ثانوي عام',['سميرة فؤاد إسماعيل','ماهر شفيق صالح'],[[0,['1/1','1/2'],'فيزياء',4],[1,['1/1','1/2'],'كيمياء',3]],true,true);
 sch.forEach(x=>x.supervisors={id:x.supervisor_id,full_name:'كريم فؤاد السيد'});
})();
const RPC={get_teacher_timetable_workspace:a=>TW[a.p_school_id]||{teachers:[],assignments:[],slots:[],config:{operating_days:[0,1,2,3,4],periods_per_day:7},can_manage:true},get_school_teacher_roster:a=>roster.filter(r=>r.scope_school_id===a.p_school_id),get_school_teacher_rosters:a=>a.p_school_ids.map(id=>({school_id:id,roster:roster.filter(r=>r.scope_school_id===id)})),smart_week_progress:()=>[],my_app_roles:()=>[{role}],my_coordinator_scope:()=>({general:ROLE==='gc',is_gc:ROLE==='gc',stages:[]}),my_capabilities:()=>({role,blocked:[],widened:ROLE==='gc'?[{code:'cross.move_schools'}]:[]}),
 get_reports_dataset:ds,get_dashboard_dataset:ds,timetable_progress:()=>FAIL.includes('tt')?null:tt,long_leave_requests_pending:()=>leaveReq,dup_ignore_list:()=>[],
 get_dashboard_stats:()=>({metrics:[['المستخدمون',51],['المدارس',sch.length],['الفصول',classes.length],['المعلمون الأساسيون',T.filter(t=>t.work_type!=='paid').length],['المعلمون بالأجر',T.filter(t=>t.work_type==='paid').length],['الموجهون',3]].map(([label,value])=>({label,value}))}),
 admin_digest_latest:()=>({id:sid(800),created_at:'2026-12-27T08:00:00Z',seen_at:null,data:{week:{sessions:84,users:19,actions:212},signals:[{level:'warn',title:'حسابات بلا دخول',count:2,items:[]}]}})};
window.supabase={createClient(){return {from,
 rpc(n,a){window.__fake.log.push({op:'rpc',table:n,payload:a});const res=()=>FAIL.includes('tt')&&n==='timetable_progress'||FAIL.includes('leave')&&n==='long_leave_requests_pending'?err('TypeError: Failed to fetch'):({data:RPC[n]?RPC[n](a||{}):null,error:null});const p={then:(x,y)=>new Promise(r=>setTimeout(()=>r(res()),P.get('slow')?4000:5)).then(x,y),abortSignal(){return p},single(){return p},maybeSingle(){return p},eq(){return p},order(){return p},range(){return p},select(){return p}};return p},
 auth:{getSession:async()=>({data:{session:{user:{id:'U'},access_token:'x'}},error:null}),getUser:async()=>({data:{user:{id:'U'}},error:null}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({error:null})},
 functions:{invoke:async()=>({data:null,error:null})},storage:{from(){return new Proxy({},{get:()=>async()=>({data:null,error:null})})}},channel(){const c={on(){return c},subscribe(){return c},unsubscribe(){}};return c},removeChannel(){}}}};
sessionStorage.setItem('science_guidance_active_role',role);

if(P.get('page'))addEventListener('load',()=>{const t=setInterval(()=>{if(document.getElementById('content')&&typeof go==='function'){clearInterval(t);setTimeout(()=>go(P.get('page')),300)}},150)});

/* مشاهد جاهزة للصور: ?scene=entry|entryPicked|filter|filterPicked|form|formPicked|edit|leave|leave2|tt|stat|sup */
const SC=P.get('scene');if(SC)addEventListener('load',()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),fire=(e,t)=>e.dispatchEvent(new Event(t,{bubbles:true}));
 const until=async f=>{for(let i=0;i<120;i++){const x=f();if(x)return x;await wait(100)}};
 const search=(sel,t,pick)=>{const w=sel&&sel.closest('.v511-wrap');if(!w||t==='none')return;const i=w.querySelector('.v511-q');i.click();i.value=t;fire(i,'input');if(pick)w.querySelector('.v375-opt').click()};
 const T=P.get('q')??'الأمل';
 (async()=>{
  if(SC.startsWith('entry')){const R=await until(()=>document.getElementById('seHost')?.shadowRoot?.getElementById('grpSel')&&document.getElementById('seHost').shadowRoot);const g=R.getElementById('grpSel');g.value='إعدادي';fire(g,'change');await wait(200);search(R.getElementById('schSel'),T,SC==='entryPicked')}
  if(SC.startsWith('filter')){await until(()=>document.getElementById('v98School'));await wait(1200);search(document.getElementById('v98School'),T,SC==='filterPicked')}
  if(SC.startsWith('form')){await until(()=>document.getElementById('v98School'));await wait(800);await v503AddTeacher();const g=document.getElementById('v503Stage');g.value='إعدادي';fire(g,'change');await wait(300);search(document.getElementById('v503School'),T,SC==='formPicked')}
  if(SC==='edit'){await until(()=>document.getElementById('v98School'));await wait(800);await openCreateUser();await wait(300);const r=document.querySelector('#modal [name=role]');r.value='school_manager';fire(r,'change');search(document.querySelector('#modal [name=school_id]'),T)}
  if(SC.startsWith('leave')){await until(()=>document.getElementById('v98School'));await wait(800);await openLongLeaveCenter();await wait(300);v180LeaveSetTab(SC==='leave'?'week':'byTeacher');await wait(800);search(document.querySelector(SC==='leave'?'.v415-f select[data-school-pick]':'.v410-panel select[data-school-pick]'),T)}
  if(SC==='dossier'){await until(()=>document.getElementById('v98School')||document.querySelector('#content select[data-school-pick]'));await wait(700);v98SetSchool(sid(+(P.get('school')||5)));const t=await until(()=>document.querySelector('#content .v110-dossier table.table')&&document.querySelector('#content [data-filter-type=search]'));await wait(300);
   if(P.get('q')){t.value=P.get('q');fire(t,'input');await wait(400)}if(P.get('clear')){document.querySelector('#content .auto-filter-reset').click()}
   const H=[...document.querySelectorAll('.v110-dossier h3')].find(h=>h.textContent.includes(P.get('to')||'إدارة الفصول'));H.closest('section').scrollIntoView();window.scrollBy(0,-90)}
  if(SC==='tt'){await until(()=>document.querySelector('#v306Page select'));await wait(500);search(document.querySelector('#v306Page select[data-school-pick]'),T)}
  if(SC==='stat'){await until(()=>typeof currentPage!=='undefined'&&currentPage==='statistics');await wait(800);statisticsOpenReport('teachersComprehensive');await wait(1200);const g=document.getElementById('statisticsFilterStage');g.value='إعدادي';fire(g,'change');await wait(1000);search(document.getElementById('statisticsFilterSchool'),T)}
  if(SC==='sup'){await until(()=>document.querySelector('#content select[data-school-pick]'));await wait(500);search(document.querySelector('#content select[data-school-pick]'),T)}
 })()});
})();
