v488Pages.schoolsPage = async function schoolsPage(){
 const [schoolRes,classRes,supervisorRes,v268MgrRes]=await Promise.all([
  sb.from('schools').select('id,name,stage,school_type,gender_type,address,phone,class_count,supervisor_id,manager_profile_id,status,approval_authority').order('name'),
  sb.from('school_classes').select('school_id').eq('term_id',activeTerm.id),
  sb.from('supervisors').select('id,full_name,active').order('full_name'),
  sb.from('school_manager_contact').select('school_id,manager_name,manager_phone')
 ]);
 window.V268_MGR={};(v268MgrRes.data||[]).forEach(r=>window.V268_MGR[r.school_id]=r);
 if(schoolRes.error)return `<div class="error">${esc(schoolRes.error.message)}</div>`;
 if(classRes.error)return `<div class="error">${esc(classRes.error.message)}</div>`;
 if(supervisorRes.error)return `<div class="error">${esc(supervisorRes.error.message)}</div>`;

 const v206Links=await v161AggregateLinks();
 const schools=v161MergeSchools(v98FilterSchoolRows(v97SchoolRows(schoolRes.data)),v206Links); // v206: المدرسة المربوطة (فترتان) سطر واحد
 const allSupervisors=supervisorRes.data||[];
 const supervisorById=new Map(allSupervisors.map(sp=>[String(sp.id),sp]));
 const detailedClassCounts={};
 (classRes.data||[]).forEach(row=>{detailedClassCounts[row.school_id]=(detailedClassCounts[row.school_id]||0)+1});
 const schoolRows=schools||[];
 const visibleClassCount=school=>Math.max(Number(school.class_count||0),Number(detailedClassCounts[school.id]||0));
 const totalClasses=schoolRows.reduce((sum,school)=>sum+visibleClassCount(school),0);
 const schoolsWithClasses=schoolRows.filter(school=>visibleClassCount(school)>0).length;

 const canAssign=['admin','stage_coordinator'].includes(profile.role);
 const canEdit=['admin','stage_coordinator'].includes(profile.role);
 const canConfigure=['admin'].includes(profile.role);

 const sups=allSupervisors.filter(sp=>sp.active!==false);

 const title=profile.role==='supervisor'
   ?'مدارسي'
   :profile.role==='stage_coordinator'
     ?'مدارس المرحلة'
     :(['school_manager','senior_teacher','teacher'].includes(profile.role)?'بيانات المدرسة':'المدارس');

 return `<div class="page-head">
   <div>
     <h2>${title}</h2>
     <p>اسم المدرسة والمرحلة بيانات هوية محمية؛ الإضافة والحذف وتعديل الاسم متاحة لمدير النظام فقط.</p>
   </div>
   <div class="actions">
    <button class="btn secondary" onclick="v179ExportReport('summaryPlan','الخطة التشغيلية')">تصدير Excel — الخطة التشغيلية</button>
    <button class="btn secondary" onclick="v179ExportReport('school','تقرير المدارس')">تصدير Excel — النتائج المفلترة</button>
    <button class="btn secondary" onclick="openSchoolsSummaryPlanReport()">طباعة الخطة التشغيلية</button>
    ${profile.role==='admin'?'<button class="btn primary" onclick="schoolForm()">+ إضافة مدرسة</button>':''}
   </div>
 </div>

 <div class="stats report-kpis">
   <div class="stat-card"><div class="stat-label">المدارس الظاهرة</div><div class="stat-value">${schoolRows.length}</div></div>
   <div class="stat-card"><div class="stat-label">إجمالي الفصول</div><div class="stat-value">${totalClasses}</div></div>
   <div class="stat-card"><div class="stat-label">مدارس مسجل لها فصول</div><div class="stat-value">${schoolsWithClasses}</div></div>
   <div class="stat-card"><div class="stat-label">تحتاج إدخال الفصول</div><div class="stat-value">${schoolRows.length-schoolsWithClasses}</div></div>
 </div>

 <div class="card">
   <div class="table-wrap">
     <table class="table">
       <thead>
         <tr>
           <th>المدرسة</th>
           <th>المرحلة</th>

           <th>عدد الفصول</th>
           <th>الموجه</th>
           <th>جهة الاعتماد</th>
           <th>الحالة</th>
           ${canEdit?'<th>إدارة</th>':''}
         </tr>
       </thead>
       <tbody>
         ${(schools||[]).map(sc=>{
           const assignedSupervisor=sc.supervisor_id?supervisorById.get(String(sc.supervisor_id)):null;
           const supName=assignedSupervisor?.full_name||'غير مسندة';

           let supervisorCell=`<div class="school-supervisor-display"><b class="${assignedSupervisor?'':'muted'}">${esc(supName)}</b>${canAssign?`<button type="button" class="btn secondary school-supervisor-change no-print" onclick="editSchoolForm('${sc.id}')">تغيير</button>`:''}</div>`;

           return `<tr>
             <td><b>${esc(sc.name)}</b>${v268MgrLine(sc)}</td>
             <td>${esc(sc.stage)}</td>

             <td><b>${visibleClassCount(sc)}</b></td>
             <td>${supervisorCell}</td>
             <td>
               <span class="badge info">${approvalAuthorityLabel(sc.approval_authority)}</span>
             </td>
             <td>${statusBadge(sc.status)}</td>
             ${canEdit
               ? `<td>
                    <button class="btn secondary" onclick="editSchoolForm('${sc.id}')">تعديل البيانات</button>
                    ${profile.role==='admin'
                      ? ` <button class="btn secondary" onclick="renameSchoolForm('${sc.id}',${handlerArg(sc.name)})">الاسم</button>
                          <button class="btn danger" onclick="confirmDeleteSchool('${sc.id}',${handlerArg(sc.name)})">حذف</button>`
                      : ''
                    }
                  </td>`
               : ''
             }
           </tr>`;
         }).join('') || `<tr><td colspan="${canEdit?8:7}">لا توجد مدارس.</td></tr>`}
       </tbody>
     </table>
   </div>
 </div>`;
};

v488Pages.teachersPage = async function teachersPage({force=false}={}){
 let scopeSchool=null;
 const schoolScopedRole=['senior_teacher','school_manager','supervisor'].includes(profile.role);
 const allSchools=v142SupervisorAllMode()?v97SchoolRows(await supervisorOwnedSchoolsV75()):null;
 if(schoolScopedRole&&!allSchools)scopeSchool=await mySchool();
 const scopeSchoolId=scopeSchool?.id||null;
 const cacheKey=`page:teachers:${profile.id}:${profile.role}:${allSchools?`all:${allSchools.map(s=>s.id).join(',')}`:(scopeSchoolId||'all')}:${activeTerm?.id||'no-term'}`;
 const {data:teachersRaw,error}=await cachedRead(cacheKey,async signal=>{
   if(allSchools)return await v142ReadSchoolRosters(allSchools,signal);
   if(schoolScopedRole){
     if(!scopeSchoolId||!activeTerm?.id)return {data:[],error:null};
     let q=sb.rpc('get_school_teacher_roster',{p_school_id:scopeSchoolId,p_term_id:activeTerm.id});
     q=abortable(q,signal);return await q;
   }
   const result=await v162ReportsDatasetRaw({force});
   return result.error?result:{data:v91ScopeRows(result.data),error:null}
 },{ttl:30000,force});
 if(error)return `<div class="error">${esc(error.message)}</div>`;
 const teachers=(Array.isArray(teachersRaw)?teachersRaw:[]).filter(t=>v97StageMatches(v97TeacherStage(t,t._v142School||scopeSchool))&&v98SchoolMatches(scopeSchool?.id||v91ScopeSchoolId(t))&&v329Ok(scopeSchool?.id||v91ScopeSchoolId(t)));await v277Ready();v277Sort(teachers,t=>t.teacher_id,t=>t.full_name);if(typeof v298OneRowPerTeacher==='function'&&!v98School())v298OneRowPerTeacher(teachers);v341Counts=Object.assign(v341Count(teachers),{rev:v97StageRevision,key:v97StageKey()});if(v341Value())teachers.splice(0,teachers.length,...teachers.filter(v341Ok)); // v341: حالة المعلم
 const canAdd=['supervisor','senior_teacher'].includes(profile.role),canEdit=TEACHER_ACTION_ROLES.edit.includes(profile.role),canDelegate=TEACHER_ACTION_ROLES.delegate.includes(profile.role);
 const scopeNotice=allSchools?`<div class="notice info"><b>نطاق العرض: كل مدارسي (${allSchools.length})</b> — يظهر معلمو كل مدرسة والمنتدبون إليها، والمنتدب جزئيًا يظهر في المدرستين.</div>`:schoolScopedRole?(scopeSchool?`<div class="notice info"><b>نطاق العرض: ${esc(scopeSchool.name)}</b> — يظهر معلمو المدرسة والمنتدبون إليها فقط، وتطبق قاعدة الإشراف بحسب مدرسة العمل الحالية.</div>`:`<div class="notice warn">لا توجد مدرسة مرتبطة بالحساب.</div>`):'';
 const relationLabel=t=>{
   if(!schoolScopedRole){const relation=v91SchoolRelationText(t);return `${esc(t.scope_school_name||t.home_school_name||'—')}${relation?`<div class="cell-sub">${esc(relation)}</div>`:''}`;}
   const sc=t._v142School||scopeSchool;
   if(t.school_relation==='delegated_in_partial')return `${esc(sc?.name||'المدرسة')}<div class="cell-sub">منتدب من مدرسة ${esc(t.delegation_from_school_name||t.home_school_name||'أخرى')}</div>`;
   if(t.school_relation==='delegated_in_full')return `${esc(sc?.name||'المدرسة')}<div class="cell-sub">منتدب كليًا من مدرسة ${esc(t.delegation_from_school_name||t.home_school_name||'أخرى')}</div>`;
   if(t.school_relation==='delegated_out_partial')return `${esc(sc?.name||t.home_school_name||'المدرسة')}<div class="cell-sub">منتدب جزئيًا إلى ${esc(t.delegation_to_school_name||'مدرسة أخرى')}</div>`;
   return esc(sc?.name||t.home_school_name||'—');
 };
 const rowActions=t=>{
   if(v419Get(t.teacher_id))return `<td><div class="actions" style="gap:5px;flex-wrap:wrap">${v419Badge(t.teacher_id)}${canEdit?`<button class="btn secondary" onclick="editTeacherForm('${t.teacher_id}')">تعديل</button>`:''}<button class="btn secondary" onclick="v419OpenLeave('${t.teacher_id}')">تفاصيل الإجازة</button><button class="btn secondary" title="بيان الحالة الإلكتروني" onclick="v435Print('${t.teacher_id}')">🖨 بيان الحالة</button></div></td>`; // v419
   if(!canEdit)return '';
   const ownTeacher=profile.role!=='senior_teacher'||t.is_home_school!==false;
   const editBtn=ownTeacher?`<button class="btn secondary" onclick="editTeacherForm('${t.teacher_id}')">تعديل</button>`:'';
   const delegateBtn=canDelegate&&ownTeacher?`<button class="btn primary" title="فتح نموذج إضافة انتداب للمعلم" onclick="openTeacherDelegationForm('${t.teacher_id}')">إضافة انتداب</button>`:'';
   const stmtBtn=`<button class="btn secondary" title="بيان الحالة الإلكتروني (طباعة / صورة / PDF)" onclick="v435Print('${t.teacher_id}')">🖨 بيان الحالة</button>`; // v439
   const delegatedBadge=!ownTeacher?`<span class="badge info">منتدب للمدرسة</span>`:'';
   const cancelDelegBtn=TEACHER_ACTION_ROLES.cancelDelegation.includes(profile.role)&&String(t.school_relation||'').startsWith('delegated_')?`<button class="btn secondary" title="إنهاء الانتداب النشط وإعادة ربط المعلم بمدرسته الأصلية" onclick="adminCancelDelegationForm('${t.teacher_id}')">إلغاء الانتداب</button>`:'';
   const stopPaidBtn=TEACHER_ACTION_ROLES.stopPaid.includes(profile.role)&&ownTeacher&&(profile.role!=='supervisor'||t.is_home_school!==false)&&isPaidTeacher(t)?`<button class="btn danger" title="إيقاف معلم الأجر (لا يُحذف سجله)" onclick="v205StopPaidTeacher('${t.teacher_id}')">إيقاف معلم الأجر</button>`:''; // v205
   return `<td><div class="actions" style="gap:5px;flex-wrap:wrap">${editBtn}${delegateBtn}${stmtBtn}${cancelDelegBtn}${stopPaidBtn}${delegatedBadge}</div></td>`;
 };
 let specMap=new Map(),cadreMap=new Map();
 try{const sp=await cachedRead(`page:teachers:specialty:${profile.id}:${profile.role}:${activeTerm?.id||'no-term'}`,async()=>({data:await v103ReadAll(()=>sb.from('teacher_records').select('id,specialty,cadre_specialty').eq('active',true).order('id')),error:null}),{ttl:30000,force});specMap=new Map((sp?.data||[]).filter(r=>r.specialty).map(r=>[String(r.id),r.specialty]));cadreMap=new Map((sp?.data||[]).filter(r=>r.cadre_specialty).map(r=>[String(r.id),r.cadre_specialty]));}catch(_e){}
 return `<div class="page-head"><div><h2>${profile.role==='stage_coordinator'?'معلمو المرحلة':profile.role==='supervisor'?'معلمو مدارسي':profile.role==='teacher'?'بيانات المعلم':(['school_manager','senior_teacher'].includes(profile.role)?'معلمو المدرسة':'المعلمون')}</h2><p>تحدد الدرجة الوظيفية النصاب القانوني. ويُسند الإشراف تلقائيًا للأعلى درجة ثم الأقدم في تاريخ الدرجة ثم استلام العمل ثم التعيين. الرقم القومي ثابت.</p></div>${canAdd?`<button class="btn primary" onclick="${profile.role==='senior_teacher'?'seniorTeacherAddTeacherForm()':'teacherAccountForm()'}">+ إضافة معلم</button>`:''}</div>${scopeNotice}${canDelegate?`<div class="notice info"><b>صلاحية الانتداب المباشر مفعلة لدور ${esc(ROLE_LABELS[profile.role]||profile.role)}.</b> المعلم المنتدب إلى المدرسة يظهر ضمن كادرها ويمكن إسناد الفصول له، مع الاحتفاظ بمدرسته الأصلية كسجل أصلي.</div>`:''}<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>المعلم</th><th>الرقم القومي</th><th>المدرسة / حالة الانتداب</th><th>النوع</th><th>الدرجة الوظيفية</th><th>التخصص</th><th>التخصص على الكادر</th><th>الإشراف</th><th>الإجمالي</th><th>النصاب / الحد</th><th>العجز</th><th>الزيادة</th><th>الحالة</th>${canEdit?'<th>إدارة</th>':''}</tr></thead><tbody>${teachers.map(t=>`<tr><td><b>${esc(t.full_name)}</b>${String(t.school_relation||'').startsWith('delegated_in_')?'<div class="cell-sub">منتدب للمدرسة</div>':''}</td><td><b>${esc(t.civil_id)}</b></td><td>${relationLabel(t)}</td><td>${t.work_type==='paid'?'بالأجر':'ثابت'}</td><td>${esc(t.job_title||'')}</td><td>${esc(specMap.get(String(t.teacher_id))||'—')}</td><td>${esc(cadreMap.get(String(t.teacher_id))||'—')}</td><td>${v130SupervisionCell(t)}</td><td>${v130TotalCell(t)}</td><td>${esc(workloadTargetLabel(t))}</td><td>${workloadDeficitLabel(t)}</td><td>${workloadSurplusLabel(t)}</td><td>${workloadStatusBadge(t)}</td>${rowActions(t)}</tr>`).join('')||`<tr><td colspan="14">لا يوجد معلمون أو منتدبون إلى ${allSchools?'مدارسك':'هذه المدرسة'}.</td></tr>`}</tbody></table></div></div>`;
};

v488Pages.supervisorsPage = async function supervisorsPage(){
 if(profile?.role==='supervisor')return v270MyProfilePage();
 const fullAccess=supervisorDirectoryCanViewFull();
 let sups=[],error=null;
 if(fullAccess){
  ({data:sups,error}=await sb.from('supervisors').select('id,profile_id,civil_id,full_name,phone,job_title,employment_grade,appointment_date,work_start_date,assignment_status,active,profile:profiles!supervisors_profile_id_fkey(full_name,civil_id,phone,is_active),supervisor_stage_assignments(stage,active),stage_coordinator_assignments(stage,active)').order('full_name'));
 }else if(['school_manager','senior_teacher','teacher'].includes(profile.role)){
  const school=await mySchool();
  if(school?.supervisor_id){
   ({data:sups,error}=await sb.from('supervisors').select('id,full_name,phone,profile:profiles!supervisors_profile_id_fkey(full_name,phone)').eq('id',school.supervisor_id).order('full_name'));
  }else sups=[];
 }else if(profile.role==='supervisor'){
  ({data:sups,error}=await sb.from('supervisors').select('id,full_name,phone,profile:profiles!supervisors_profile_id_fkey(full_name,phone)').eq('profile_id',profile.id).order('full_name'));
 }else sups=[];
 if(error)return `<div class="error">${esc(error.message)}</div>`;
 const canEdit=fullAccess&&profile.role==='admin',canCreate=fullAccess&&['admin'].includes(profile.role);
 const rows=(sups||[]).filter(s=>!fullAccess||(s.supervisor_stage_assignments||[]).some(a=>a.active));supervisorDirectoryRows=rows;supervisorDirectoryPermissions={canEdit,canCreate};
 if(supervisorDirectoryActiveId&&!rows.some(s=>String(s.id)===supervisorDirectoryActiveId))supervisorDirectoryActiveId='';
 const pageTitle=profile.role==='stage_coordinator'?'موجهو المرحلة':(fullAccess?'الموجهون':'الموجه المسؤول');
 const activeRow=rows.find(s=>String(s.id)===supervisorDirectoryActiveId);
 if(!fullAccess){
  return `<div class="page-head supervisors-directory-head"><div><h2>${pageTitle}</h2><p>تظهر لك بيانات التواصل المسموح بها فقط: اسم الموجه ورقم الهاتف.</p></div></div>
   ${rows.length?`<div class="supervisor-search-sticky">
    <div class="supervisor-search-toolbar"><input id="supervisorDirectorySearch" type="search" autocomplete="off" oninput="scheduleSupervisorDirectoryFilter()" placeholder="ابحث باسم الموجه أو رقم الهاتف..."><button class="btn secondary" type="button" onclick="loadPage()">تحديث</button></div>
    <div class="supervisor-search-help"><span>بيانات التواصل فقط.</span><span class="supervisor-search-count" id="supervisorDirectoryCount">${rows.length} من ${rows.length}</span></div>
    <div class="supervisor-compact-header supervisor-contact-header" role="row" aria-label="بيانات التواصل مع الموجه"><span role="columnheader">اسم الموجه</span><span role="columnheader">رقم الهاتف</span></div>
   </div>
   <div class="supervisor-directory-details ${activeRow?'':'hidden'}" id="supervisorDirectoryDetails">${activeRow?supervisorDirectoryDetailsMarkup(activeRow):''}</div>
   <div class="supervisor-compact-list supervisor-contact-list" role="table" aria-label="بيانات التواصل مع الموجه">${rows.map(s=>{
    const name=supervisorDirectoryName(s),phone=supervisorDirectoryPhone(s),search=[name,phone].join(' ');
    return `<button type="button" role="row" class="supervisor-compact-row supervisor-contact-row ${supervisorDirectoryActiveId===String(s.id)?'selected':''}" data-supervisor-id="${s.id}" data-search="${esc(search)}" onclick="openSupervisorDirectoryDetails('${s.id}')" aria-label="فتح بيانات التواصل مع الموجه ${esc(name)}"><span class="supervisor-compact-name" role="cell" title="${esc(name)}">${esc(name)}</span><span class="supervisor-compact-phone" role="cell">${esc(phone||'—')}</span></button>`;
   }).join('')}</div>
   <div class="supervisor-directory-empty hidden" id="supervisorDirectoryEmpty">لا توجد نتائج مطابقة للبحث.</div>`:`<div class="notice">لم يتم ربط موجه مسؤول بمدرستك حتى الآن.</div>`}`;
 }
 const accountCount=rows.filter(s=>s.profile_id).length,withoutAccount=rows.length-accountCount;
 return `<div class="page-head supervisors-directory-head"><div><h2>${pageTitle}</h2><p>ابحث عن الموجه ثم اضغط على صفه لفتح بياناته الوظيفية وحالة حساب الدخول.</p></div>${canCreate?'<button class="btn primary" onclick="openCreateUser()">+ إضافة حساب موجه</button>':''}</div>
  <div class="supervisor-directory-summary" aria-label="ملخص الموجهين">
   <div class="supervisor-summary-card"><span>إجمالي الموجهين</span><b>${rows.length}</b></div>
   <div class="supervisor-summary-card accounts"><span>حسابات الدخول المرتبطة</span><b>${accountCount}</b></div>
   <div class="supervisor-summary-card pending"><span>بدون حساب دخول</span><b>${withoutAccount}</b></div>
  </div>
  <div class="supervisor-search-sticky">
   <div class="supervisor-search-toolbar"><input id="supervisorDirectorySearch" type="search" autocomplete="off" oninput="scheduleSupervisorDirectoryFilter()" placeholder="ابدأ بكتابة اسم الموجه أو الرقم القومي أو الهاتف..."><button class="btn secondary" type="button" onclick="loadPage()">تحديث البيانات</button></div>
   <div class="supervisor-search-help"><span>البحث يعمل أثناء الكتابة دون الحاجة إلى الضغط على زر.</span><span class="supervisor-search-count" id="supervisorDirectoryCount">${rows.length} من ${rows.length}</span></div>
   <div class="supervisor-compact-header v136-3col" role="row" aria-label="عناوين بيانات الموجهين"><span role="columnheader">اسم الموجه</span><span role="columnheader">الهاتف</span><span role="columnheader">الحساب</span></div>
  </div>
  <div class="supervisor-directory-details ${activeRow?'':'hidden'}" id="supervisorDirectoryDetails">${activeRow?supervisorDirectoryDetailsMarkup(activeRow):''}</div>
  <div class="supervisor-compact-list" role="table" aria-label="قائمة الموجهين">${rows.map(s=>{
   const name=supervisorDirectoryName(s),civil=supervisorDirectoryCivil(s),phone=supervisorDirectoryPhone(s),stages=supervisorDirectoryStages(s),coordinator=supervisorDirectoryIsCoordinator(s);
   const search=[name,civil,phone,s.job_title,s.employment_grade,s.assignment_status,coordinator?'منسق مرحلة':'موجه',s.profile_id?'حساب مفعل':'بدون حساب دخول'].join(' ');
   return `<button type="button" role="row" class="supervisor-compact-row v136-3col ${supervisorDirectoryActiveId===String(s.id)?'selected':''}" data-supervisor-id="${s.id}" data-search="${esc(search)}" onclick="openSupervisorDirectoryDetails('${s.id}')" aria-label="فتح بيانات الموجه ${esc(name)}"><span class="supervisor-compact-name" role="cell" title="${esc(name)}">${esc(name)}</span><span class="supervisor-compact-phone" role="cell">${esc(phone||'—')}</span><span role="cell">${supervisorDirectoryAccountPill(s,true)}</span></button>`;
  }).join('')}</div>
  <div class="supervisor-directory-empty ${rows.length?'hidden':''}" id="supervisorDirectoryEmpty">لا توجد نتائج مطابقة للبحث.</div>
  <div class="notice" style="margin-top:12px"><b>السجل الوظيفي للموجه مستقل عن حساب الدخول، والرقم القومي هو مفتاح الهوية.</b><br><span class="report-prepared-by">${esc(reportIssuerText())}</span></div>`;
};

v488Pages.classesPage = async function classesPage(options={}){
 const s=await mySchool();if(!s)return '<div class="notice">لا توجد مدرسة مرتبطة بالحساب.</div>';
 const {data:classes,error}=await sb.from('school_classes')
   .select('id,stage,grade,class_name,science_periods,grade_order,teaching_assignments(id),class_subject_requirements(id,weekly_periods,subject_id,curriculum_subjects(subject_name,sort_order))')
   .eq('school_id',s.id).eq('term_id',activeTerm.id).order('grade_order').order('class_name');
 if(error)return `<div class="error">${esc(error.message)}</div>`;
 return v279ClassesMarkup(s,classes||[],arguments[0]||{}); // v279: الخطة أ
};

v488Pages.myAssignmentsPage = async function myAssignmentsPage(){
 const {data:t,error:te}=await myTeacherRecord('id,full_name,civil_id,job_title,work_type,home_school_id,is_senior_teacher');
 if(te)return `<div class="notice danger">تعذر قراءة السجل المهني للمعلم.</div>`;
 if(!t)return `<div class="page-head"><div><h2>حصصي وفصولي</h2><p>الدور التعليمي مفعل لهذا الحساب.</p></div></div><div class="card"><div class="notice warn"><b>الدور مفعل، لكن سجل المعلم لم يُربط بعد.</b><br>يلزم تحديد المدرسة الأصلية والرقم القومي والبيانات الوظيفية مرة واحدة، وبعدها ستظهر الحصص والفصول والنصاب هنا تلقائيًا.</div></div>`;
 const {data:a}=await sb.from('teaching_assignments').select('weekly_periods,curriculum_subjects(subject_name),school_classes(stage,grade,class_name,schools(name))').eq('teacher_id',t.id).eq('term_id',activeTerm.id);
 const {data:w}=await sb.from('teacher_workload_summary').select(TEACHER_WORKLOAD_FIELDS).eq('teacher_id',t.id).maybeSingle();
 const ws=w||{teaching_periods:0,supervision_periods:0,total_counted_periods:0};
 return `<div class="page-head"><div><h2>حصصي وفصولي</h2><p>عرض فقط.</p></div></div>
 <div class="grid4"><div class="card stat-card"><div class="stat-label">الرقم القومي</div><div class="stat-value" style="font-size:22px">${esc(t.civil_id)}</div></div><div class="card stat-card"><div class="stat-label">تدريس</div><div class="stat-value">${ws.teaching_periods}</div></div><div class="card stat-card"><div class="stat-label">إشراف</div><div class="stat-value">${ws.supervision_periods}</div></div><div class="card stat-card"><div class="stat-label">الإجمالي</div><div class="stat-value">${ws.total_counted_periods}</div></div></div>
 <div class="notice"><b>النصاب / الحد:</b> ${esc(workloadTargetLabel(ws))} &nbsp; | &nbsp; <b>هدف التدريس بفصول كاملة:</b> ${esc(workloadTeachingTargetLabel(ws))} &nbsp; | &nbsp; <b>العجز:</b> ${workloadDeficitLabel(ws)} &nbsp; | &nbsp; <b>الزيادة:</b> ${workloadSurplusLabel(ws)} &nbsp; | &nbsp; <b>الحالة:</b> ${workloadStatusBadge(ws)}</div>
 <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>المدرسة</th><th>المرحلة</th><th>الصف</th><th>الفصل</th><th>المادة</th><th>الحصص</th></tr></thead><tbody>${(a||[]).filter(x=>v97StageMatches(x.school_classes?.stage)).map(x=>`<tr><td>${esc(x.school_classes?.schools?.name)}</td><td>${esc(x.school_classes?.stage)}</td><td>${esc(gradeLabel(x.school_classes?.stage,x.school_classes?.grade))}</td><td>${esc(x.school_classes?.class_name)}</td><td><b>${esc(x.curriculum_subjects?.subject_name||'')}</b></td><td>${x.weekly_periods}</td></tr>`).join('')||'<tr><td colspan="6">لا توجد حصص مسندة حاليًا.</td></tr>'}</tbody></table></div></div>`
};

v488Pages.v270MyProfilePage = async function v270MyProfilePage(){
 v270Me=null;
 const profileId=profile.id;
 const {data:row,error:lookupError}=await sb.from('supervisors').select('id').eq('profile_id',profileId).eq('active',true).limit(1).maybeSingle();
 if(lookupError)return `<div class="error">${esc(lookupError.message)}</div>`;
 if(!row)return '<div class="page-head"><h2>بياناتي</h2></div><div class="notice">لا يوجد سجل موجه مرتبط بحسابك. تواصل مع مدير النظام.</div>';
 const {data:m,error}=await v441Get(row.id);
 if(error)return `<div class="error">${esc(error.message)}</div>`;
 if(profile?.id!==profileId||profile.role!=='supervisor')return '';
 v270Me=m;
 return `<div class="page-head"><div><h2>بياناتي</h2><p>صحيفة أحوال الموجه</p></div><div class="actions"><button class="btn primary" type="button" onclick="v270EditForm()">تعديل بياناتي</button><button class="btn secondary" type="button" onclick="v270PrintCard()">🖨 طباعة صحيفة الأحوال</button></div></div>
 ${v441Card(m)}
 <div class="card" style="margin-top:14px"><h3>تغيير كلمة المرور</h3><form id="v270PwForm" onsubmit="v270ChangePassword(event)" autocomplete="off"><div class="form-grid"><div class="field"><label>كلمة المرور الحالية</label><input name="current" type="password" autocomplete="current-password" required></div><div class="field"><label>كلمة المرور الجديدة</label><input name="password" type="password" minlength="8" autocomplete="new-password" required></div><div class="field"><label>تأكيد كلمة المرور الجديدة</label><input name="confirm" type="password" minlength="8" autocomplete="new-password" required></div></div><div class="actions"><button class="btn primary">تغيير كلمة المرور</button></div></form></div>`;
};
