v488Pages.usersPage = async function usersPage(){
 const [profilesRes,rolesRes]=await Promise.all([
  sb.from('profiles').select('id,civil_id,full_name,phone,role,is_active,created_at').order('created_at',{ascending:false}),
  sb.from('user_roles').select('profile_id,role,is_active').eq('is_active',true)
 ]);
 const users=profilesRes.data||[];
 if(profilesRes.error){console.error('usersPage profiles:',profilesRes.error);toast('تعذر تحميل الحسابات، أعد المحاولة');}
 if(rolesRes.error)console.warn('usersPage roles:',rolesRes.error);
 const rolesByProfile=new Map();
 for(const r of (rolesRes.data||[])){if(!rolesByProfile.has(r.profile_id))rolesByProfile.set(r.profile_id,[]);rolesByProfile.get(r.profile_id).push(r.role)}
 return `<div class="page-head"><div><h2>الحسابات</h2><p>مدير النظام يدير الحسابات، بما فيها الموجه الأول ومنسقو المراحل والموجهون ومديرو المدارس، ويمكنه إعادة كلمة المرور عند نسيانها.</p></div><button class="btn primary" onclick="openCreateUser('admin')">+ حساب جديد</button></div><div class="card"><div class="notice" style="margin-bottom:12px">الحساب الجديد يحصل على كلمة مرور مؤقتة عشوائية قوية وفريدة. وعند إعادة التعيين يولّد النظام كلمة مؤقتة جديدة، ويُجبر المستخدم على تغييرها بعد الدخول.</div><div class="table-wrap"><table class="table"><thead><tr><th>الاسم</th><th>الرقم القومي</th><th>الدور</th><th>الهاتف</th><th>الحالة</th><th>كلمة المرور</th></tr></thead><tbody>${users.map(u=>{const activeRoles=rolesByProfile.get(u.id)||[];const roleHtml=(activeRoles.map(r=>`<span class="chip">${esc(ROLE_LABELS[r]||r)}</span>`).join(''))||esc(ROLE_LABELS[u.role]||u.role||'');return `<tr><td><b>${esc(u.full_name)}</b></td><td>${esc(u.civil_id)}</td><td>${roleHtml}</td><td>${esc(u.phone||'')}</td><td>${u.is_active?'<span class="badge ok">نشط</span>':'<span class="badge danger">موقوف</span>'}</td><td>${u.id===profile.id?'<span class="muted">الحساب الحالي</span>':`<button class="btn secondary" onclick="confirmAdminPasswordReset('${u.id}',${handlerArg(u.full_name)})">Reset</button>`}</td></tr>`}).join('')||'<tr><td colspan="6">لا توجد حسابات.</td></tr>'}</tbody></table></div></div>`
};

v488Pages.supervisorHealthPage = async function supervisorHealthPage(){
 if(profile.role!=='admin')return '<div class="error">هذه الشاشة متاحة لمدير النظام فقط.</div>';
 const checks=[];const add=(name,ok,detail)=>checks.push({name,ok,detail});
 try{const {data,error}=await sb.rpc('get_reports_dataset',{p_term_id:activeTerm.id});add('قاعدة البيانات والتقارير',!error,error?.message||`تم تحميل ${data?.hierarchy?.schools?.length||0} مدرسة.`)}catch(e){add('قاعدة البيانات والتقارير',false,e.message)}
 try{const {data,error}=await sb.from('schools').select('id,name,supervisor_id,status').order('name');let subjSet=new Set();try{const ssr=await sb.from('supervisor_school_subjects').select('school_id').eq('active',true);if(!ssr.error)subjSet=new Set((ssr.data||[]).map(r=>r.school_id))}catch(e){}const unassigned=(data||[]).filter(s=>!s.supervisor_id&&!subjSet.has(s.id)).length;add('ربط المدارس بالموجهين',!error,error?.message||`${(data||[]).length} مدرسة — غير مسندة: ${unassigned}`)}catch(e){add('ربط المدارس بالموجهين',false,e.message)}
 try{const {data,error}=await sb.from('school_submissions').select('id,school_id,status,row_version').eq('term_id',activeTerm.id);add('دورة الاعتماد',!error,error?.message||`${(data||[]).length} عملية اعتماد للفصل الحالي.`)}catch(e){add('دورة الاعتماد',false,e.message)}
 const reportFns=['openReportById','openSchoolReport','openSchoolsSummaryPlanReport','openReportPreview'];add('محرك التقارير',reportFns.every(n=>typeof window[n]==='function'),reportFns.map(n=>`${n}:${typeof window[n]==='function'?'✓':'✗'}`).join(' '));
 const linkFns=['go','supervisorSchoolQuickView','previewApprovalDistribution','approveSchool','returnSchool'];add('الروابط والإجراءات',linkFns.every(n=>typeof window[n]==='function'),linkFns.map(n=>`${n}:${typeof window[n]==='function'?'✓':'✗'}`).join(' '));
 const navOk=(NAV.supervisor||[]).every(([id])=>['dashboard','alerts','completion','supervisors','schools','teachers','classes','assignments','supervisorMap','approval','budget','statistics','reports','teacherTimetable'].includes(id));add('تنقل شاشة الموجه',navOk,`${(NAV.supervisor||[]).length} تبويبات معرفة.`);
 const allOk=checks.every(c=>c.ok);window.__supervisorHealthChecks=checks;
 return `<div class="page-head"><div><h2>فحص شاشة الموجّه</h2><p>Health Check سريع للبيانات، الاعتماد، التقارير، الروابط والتنقل.</p></div><div class="actions"><button class="btn secondary" onclick="reloadCurrentPage()">إعادة الفحص</button><span class="badge ${allOk?'ok':'danger'}">${allOk?'سليم':'يحتاج مراجعة'}</span></div></div><div class="supervisor-health-grid">${checks.map(c=>`<div class="health-card"><div class="health-name"><span class="health-dot ${c.ok?'ok':'fail'}"></span>${esc(c.name)}</div><div class="health-detail">${esc(c.detail)}</div></div>`).join('')}</div><div class="notice ${allOk?'ok':'warn'}" style="margin-top:12px"><b>${allOk?'اجتاز الفحص الأساسي.':'يوجد فحص واحد أو أكثر لم يجتز.'}</b> هذا الفحص لا يستبدل اختبار المستخدم الفعلي، لكنه يكشف الأعطال البنيوية بعد أي تحديث.</div>`;
};

v488Pages.dataCompletionPage = async function dataCompletionPage(){
 const data=await loadCompletionData(),pmap=completionPendingMap(data.changes),allRows=completionEntityRows(data);
 const missing=allRows.filter(r=>completionEntityMissing(r)>0),pendingRows=allRows.filter(r=>completionRowPendingCount(r,pmap)>0);
 const pendingChanges=data.changes.filter(x=>x.status==='pending_admin_approval');
 let rows=completionTab==='all'?allRows:completionTab==='pending'?pendingRows:missing;
 const adminApproval=profile.role==='admin'?`<div class="card completion-approval"><div class="card-title"><div><h3>طلبات تعديل تنتظر اعتماد مدير النظام</h3><p class="muted">القيمة الجديدة ظاهرة في النظام، ويمكن اعتمادها أو رفضها وإرجاع القيمة السابقة.</p></div><button class="btn ok" ${pendingChanges.length?'':'disabled'} onclick="reviewAllCompletionChanges('approve')">${v97Stage()?'اعتماد الكل بجميع المراحل':'اعتماد الكل'}</button></div>${pendingChanges.map(c=>completionChangeHtml(c,allRows)).join('')||'<div class="notice ok">لا توجد تعديلات معلقة.</div>'}</div>`:'';
 return `<div class="completion-page"><div class="page-head"><div><h2>استكمال البيانات</h2><p>استكمل الحقول الناقصة مباشرة. تعديل أي بيان مكتمل يُسجل ويظهر بعلامة انتظار الاعتماد حتى يراجعه مدير النظام.</p></div></div><div class="completion-summary"><div class="card"><b>${missing.length}</b><span>سجلات بها نواقص</span></div><div class="card"><b>${pendingChanges.length}</b><span>تعديلات بانتظار الاعتماد</span></div><div class="card"><b>${data.schools.length}</b><span>مدارس في نطاقك</span></div><div class="card"><b>${data.teachers.length}</b><span>معلمون في نطاقك</span></div></div>${adminApproval}<div class="completion-toolbar"><button class="btn secondary ${completionTab==='missing'?'active':''}" onclick="setCompletionTab('missing')">🔴 الناقص</button><button class="btn secondary ${completionTab==='pending'?'active':''}" onclick="setCompletionTab('pending')">🟡 انتظار الاعتماد</button><button class="btn secondary ${completionTab==='all'?'active':''}" onclick="setCompletionTab('all')">كل البيانات</button></div><div class="completion-grid">${rows.map(r=>completionCardHtml(r,pmap)).join('')||'<div class="card notice ok">لا توجد بيانات في هذه الحالة.</div>'}</div><div class="card" style="margin-top:12px"><h3>سجل التغييرات الأخير</h3>${data.changes.slice(0,30).map(c=>`<div class="completion-change-row"><b>${esc(completionFieldLabel(c.entity_type,c.field_name))}</b> - ${esc(ROLE_LABELS[c.changed_by_role]||c.changed_by_role)} - ${new Date(c.changed_at).toLocaleString('ar-EG')}<br><small>${esc(c.old_value||'فارغ')} ← ${esc(c.new_value||'')}</small> <span class="badge ${c.status==='pending_admin_approval'?'warn':c.status==='rejected'?'danger':'ok'}">${esc(completionStatusLabel(c.status))}</span></div>`).join('')||'<p class="muted">لا يوجد سجل تغييرات بعد.</p>'}</div></div>`;
};

v488Pages.incomingDataPage = async function incomingDataPage(){
 if(profile.role!=='admin')return '<div class="notice danger">هذه الشاشة متاحة لمدير النظام فقط.</div>';
 let d;
 try{d=await intakeApi({action:'list'})}catch(e){return `<div class="notice danger">${esc(e.message)}</div>`}
 window.__incomingData=d;
 const isSchool=intakeTab==='school';
 const all=isSchool?v97SchoolRows(d.schools):(d.supervisors||[]);
 const rows=intakeFilterRows(all);
 const counts=isSchool?all.reduce((out,r)=>(out[r.status]=(out[r.status]||0)+1,out),{}):d.supervisor_counts;
 const statusOptions=[['all','كل الحالات'],['received','وارد'],['under_review','قيد المراجعة'],['approved_for_import','جاهز للترحيل'],['rejected','مرفوض'],['imported','تم الترحيل']];
 const stats=[
  ['وارد',intakeCount(counts,'received')],
  ['قيد المراجعة',intakeCount(counts,'under_review')],
  ['جاهز للترحيل',intakeCount(counts,'approved_for_import')],
  ['مرفوض',intakeCount(counts,'rejected')],
  ['تم الترحيل',intakeCount(counts,'imported')]
 ];
 const schoolRows=rows.map(r=>`<tr>
   <td><b>${esc(r.school_name)}</b><div class="cell-sub">${esc(r.reference_code)}</div></td>
   <td>${esc(r.stage||'—')}</td><td>${esc(r.academic_year_label)}<div class="cell-sub">${esc(r.term_name)}</div></td>
   <td>${r.revision_no}</td><td>${intakeStatusBadge(r.status)}</td><td>${intakeDate(r.created_at)}</td>
   <td><button class="btn secondary" onclick="openIncomingDetails('school','${r.id}')">مراجعة التفاصيل</button></td>
  </tr>`).join('');
 const supRows=rows.map(r=>`<tr>
   <td><b>${esc(r.full_name)}</b><div class="cell-sub">${esc(r.civil_id)} • ${esc(r.reference_code)}</div></td>
   <td>${esc(r.role_type==='first_supervisor'?'الموجه الأول للعلوم':'موجه علوم')}</td>
   <td>${(r.stages||[]).map(x=>`<span class="chip">${esc(x)}</span>`).join('')||'—'}</td>
   <td>${r.school_count||0}</td><td>${r.revision_no}</td><td>${intakeStatusBadge(r.status)}</td><td>${intakeDate(r.created_at)}</td>
   <td><button class="btn secondary" onclick="openIncomingDetails('supervisor','${r.id}')">مراجعة التفاصيل</button></td>
  </tr>`).join('');
 return `<div class="page-head"><div><h2>البيانات الواردة</h2><p>منطقة مراجعة مستقلة. الاعتماد لا يغيّر بيانات النظام؛ التغيير يحدث فقط عند الضغط على «ترحيل إلى النظام».</p></div><button class="btn secondary" onclick="reloadCurrentPage()">تحديث</button></div>
 <div class="intake-tabs">
  <button class="intake-tab ${isSchool?'active':''}" onclick="setIntakeTab('school')">المدارس <span class="badge">${d.schools?.length||0}</span></button>
  <button class="intake-tab ${!isSchool?'active':''}" onclick="setIntakeTab('supervisor')">الموجهون <span class="badge">${d.supervisors?.length||0}</span></button>
 </div>
 <div class="stats intake-stats">${stats.map(x=>`<div class="stat-card"><div class="stat-label">${x[0]}</div><div class="stat-value">${x[1]}</div></div>`).join('')}</div>
 <div class="card"><div class="card-title"><h3>${isSchool?'طلبات المدارس':'طلبات الموجهين'}</h3><select class="compact-select" onchange="setIntakeStatus(this.value)">${statusOptions.map(o=>`<option value="${o[0]}" ${intakeStatus===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
 <div class="table-wrap"><table class="table"><thead>${isSchool?'<tr><th>المدرسة</th><th>المرحلة</th><th>الفترة</th><th>المراجعة</th><th>الحالة</th><th>الاستلام</th><th>الإجراء</th></tr>':'<tr><th>الموجه</th><th>الصفة</th><th>المراحل</th><th>المدارس</th><th>المراجعة</th><th>الحالة</th><th>الاستلام</th><th>الإجراء</th></tr>'}</thead>
 <tbody>${isSchool?(schoolRows||'<tr><td colspan="7">لا توجد طلبات بهذه الحالة.</td></tr>'):(supRows||'<tr><td colspan="8">لا توجد طلبات بهذه الحالة.</td></tr>')}</tbody></table></div></div>`;
};

v488Pages.approvalPage = async function approvalPage(){
 if(['admin','supervisor','stage_coordinator'].includes(profile.role)){
  let center=await loadApprovalCenterData();
  let expected=0;try{expected=Number(sessionStorage.getItem('approval_expected_mine_v70')||0)}catch{}
  if(expected>0&&center.counts.mine===0){
   await new Promise(r=>setTimeout(r,120));
   center=await loadApprovalCenterData();
  }
  try{sessionStorage.removeItem('approval_expected_mine_v70')}catch{}
  __approvalCenter=center;
  const c=center.counts;
  return `<div class="approval-center">
   <div class="page-head"><div><h2>مركز الاعتماد</h2><p>${v291Monitor()?'الاعتماد لموجه المدرسة وحده. يمكنك متابعة المدارس وإعادة أي مدرسة للتعديل مع ذكر السبب، ولو بعد اعتمادها.':'كل العدادات والطلبات تعتمد نفس محرك الحالة والصلاحيات.'}</p></div><div class="actions"><button class="btn secondary" onclick="refreshCurrentPage({invalidate:['approvals','dashboard','alerts']})">تحديث</button></div></div>
   ${expected>0&&c.mine===0?`<div class="notice warn approval-consistency">تمت إعادة قراءة الطلبات تلقائيًا بسبب اختلاف سابق بين العداد والقائمة.</div>`:''}
   <div class="approval-center-summary">
    <button class="approval-filter-card mine ${__approvalFilter==='mine'?'active':''}" data-filter="mine" onclick="approvalSetFilter('mine')"><b>${c.mine}</b><span>${v291Monitor()?'بانتظار اعتماد الموجه':'ينتظر اعتمادي'}</span></button>
    <button class="approval-filter-card other ${__approvalFilter==='other'?'active':''}" data-filter="other" onclick="approvalSetFilter('other')"><b>${c.other}</b><span>${v291Monitor()?'معتمدة':'بانتظار جهة أخرى'}</span></button>
    <button class="approval-filter-card returned ${__approvalFilter==='returned'?'active':''}" data-filter="returned" onclick="approvalSetFilter('returned')"><b>${c.returned}</b><span>معاد للتعديل</span></button>
   </div>
   <div id="approvalCenterBody">${approvalCenterBodyHtml(center,__approvalFilter)}</div>
  </div>`;
 }
 const s=await mySchool();if(!s)return '<div class="notice">لا توجد مدرسة مرتبطة بالحساب.</div>';
 const {data:sub}=await sb.from('school_submissions').select(SCHOOL_SUBMISSION_FIELDS).eq('school_id',s.id).eq('term_id',activeTerm.id).maybeSingle();
 const {data:sum}=await schoolTeacherRosterFor(s.id);
 const approver=approvalAuthorityLabel(s.approval_authority);
 if(profile.role==='senior_teacher'){
  const {data:classes,error:cErr}=await sb.from('school_classes').select('id').eq('school_id',s.id).eq('term_id',activeTerm.id);if(cErr)return `<div class="notice danger">تعذر قراءة الفصول.</div>`;
  const classIds=(classes||[]).map(x=>x.id);let assigned=[];
  if(classIds.length){const {data:a,error:aErr}=await sb.from('teaching_assignments').select('class_id').in('class_id',classIds).eq('term_id',activeTerm.id);if(aErr)return `<div class="notice danger">تعذر قراءة توزيع الفصول.</div>`;assigned=a||[]}
  const assignedCount=new Set((assigned||[]).map(x=>x.class_id)).size,totalClasses=classIds.length,remaining=Math.max(0,totalClasses-assignedCount),hasData=assignedCount>0;
  const packageState=sub?.status==='pending_manager_approval'?'مرسلة وتنتظر الاعتماد':sub?.status==='approved'?'تم اعتمادها':sub?.status==='returned_for_edit'?'معادة للتعديل':hasData?'مسودة جاهزة للمعاينة والإرسال':'لا توجد بيانات مسندة بعد';
  const actionHtml=hasData?`<button class="btn primary" onclick="submitSchool('${s.id}',${sub?.row_version??'null'})">إرسال البيانات الحالية للاعتماد</button>`:`<button class="btn secondary" onclick="go('assignments')">إسناد فصل لمعلم</button><button class="btn primary" disabled>إرسال للاعتماد</button>`;
  return `<div class="page-head"><div><h2>إرسال بيانات المدرسة للاعتماد</h2><p>تظهر حزمة الاعتماد بمجرد وجود أي إسناد، ويمكن إرسال البيانات الحالية إلى <b>${approver}</b> دون اشتراط اكتمال جميع الفصول.</p></div></div><div class="card"><div class="card-title"><h3>${esc(s.name)}</h3><span class="badge info">جهة الاعتماد: ${approver}</span></div><div class="grid4"><div class="stat-card"><div class="stat-label">الحالة</div><div>${statusBadge(sub?.status||s.status)}</div></div><div class="stat-card"><div class="stat-label">عدد المعلمين</div><div class="stat-value">${sum?.length||0}</div></div><div class="stat-card"><div class="stat-label">الفصول المسندة</div><div class="stat-value">${assignedCount}/${totalClasses}</div></div><div class="stat-card"><div class="stat-label">ملف الاعتماد</div><div style="font-weight:800;margin-top:8px">${esc(packageState)}</div></div></div>${hasData?`<div class="notice info">ملف الاعتماد متاح الآن ويحتوي على البيانات المسجلة حاليًا: <b>${assignedCount}</b> فصلًا مسندًا من أصل ${totalClasses}. ${remaining?`يتبقى ${remaining} فصلًا ويمكن استكمالها لاحقًا إذا أعيد الملف للتعديل.`:'تم توزيع جميع الفصول.'}</div>`:`<div class="notice warn">لا توجد إسنادات بعد. بمجرد إسناد أول فصل سيظهر ملف الاعتماد تلقائيًا.</div>`}</div><div class="actions">${actionHtml}</div>`;
 }
 const authorized=profile.role==='school_manager'&&s.approval_authority==='school_manager'&&sub?.submitted_by!==profile.id;
 const {data:teachers}=await schoolTeacherRosterFor(s.id);return `<div class="page-head"><div><h2>اعتماد بيانات المدرسة</h2><p>جهة الاعتماد المحددة لهذه المدرسة: <b>${approver}</b>.</p></div></div>${!authorized?'<div class="notice warn">الاعتماد النهائي لهذه المدرسة مسند إلى موجه المدرسة. يمكنك متابعة البيانات فقط.</div>':''}<div class="card"><h3>${esc(s.name)}</h3><div class="notice">الحالة: ${esc(STATUS_LABELS[sub?.status||s.status]||'')}</div><div class="table-wrap"><table class="table"><thead><tr><th>المعلم</th><th>الدرجة الوظيفية</th><th>الإجمالي</th><th>النصاب / الحد</th><th>العجز</th><th>الزيادة</th><th>الحالة</th></tr></thead><tbody>${(teachers||[]).map(t=>`<tr><td>${esc(t.full_name)}</td><td>${esc(t.job_title||'')}</td><td>${t.total_counted_periods}</td><td>${esc(workloadTargetLabel(t))}</td><td>${workloadDeficitLabel(t)}</td><td>${workloadSurplusLabel(t)}</td><td>${workloadStatusBadge(t)}</td></tr>`).join('')}</tbody></table></div></div><div class="actions"><button class="btn ok" onclick="approveSchool('${sub?.id||''}',${sub?.row_version??'null'})" ${!authorized||!sub||sub.status!=='pending_manager_approval'?'disabled':''}>اعتماد نهائي</button><button class="btn danger" onclick="returnSchool('${sub?.id||''}',${sub?.row_version??'null'})" ${!authorized||!sub||sub.status!=='pending_manager_approval'?'disabled':''}>إعادة للتعديل</button></div>`
};

v488Pages.v288Page = async function v288Page(){
 if(profile?.role!=='admin')return '<div class="notice warn">هذه الشاشة لمدير النظام فقط.</div>';
 const [ar,sr]=await Promise.all([
  sb.from('paid_teacher_applications').select('*').order('created_at',{ascending:false}),
  sb.from('schools').select('id,name,stage').order('name')
 ]);
 if(ar.error)return `<div class="notice danger">تعذّر تحميل الطلبات: ${esc(ar.error.message)}</div>`;
 if(sr.error)return `<div class="notice danger">تعذّر تحميل المدارس: ${esc(sr.error.message)}</div>`;
 V288.schools=sr.data||[];V288.pick=new Map(V288.schools.map(x=>[v288Lbl(x),x.id]));
 const byCivil=new Map();
 (ar.data||[]).forEach(a=>{const k=v288Digits(a.civil_id)||a.id,p=byCivil.get(k);if(!p||String(a.updated_at||a.created_at||'')>String(p.updated_at||p.created_at||''))byCivil.set(k,a)});
 const list=[...byCivil.values()];
 if(!list.length){
  const v=await sb.rpc('paid_teacher_is_viewer');
  if(v.data===false)return '<div class="notice warn">حسابك غير مسجّل ضمن من يحق لهم عرض طلبات معلمي الأجر.</div>';
 }
 V288.apps=new Map(list.map(a=>[a.id,a]));
 V288.tr=new Map();
 const civils=[...new Set(list.map(a=>v288Digits(a.civil_id)).filter(Boolean))];
 for(let i=0;i<civils.length;i+=100){
  const r=await sb.from('teacher_records').select('id,civil_id,full_name,work_type,home_school_id,active').in('civil_id',civils.slice(i,i+100));
  if(r.error)return `<div class="notice danger">تعذّر مطابقة الطلبات مع المعلمين: ${esc(r.error.message)}</div>`;
  (r.data||[]).forEach(t=>V288.tr.set(v288Digits(t.civil_id),t));
 }
 const rows=list.map(a=>({a,st:v288Status(a)})).sort((x,y)=>(x.st.added-y.st.added)||String(y.a.created_at||'').localeCompare(String(x.a.created_at||'')));
 const added=rows.filter(r=>r.st.added).length;
 const body=rows.map((r,i)=>{const a=r.a;return `<tr><td>${i+1}</td><td><b>${esc(a.full_name||'—')}</b></td><td>${esc(a.civil_id||'')}</td><td>${esc(a.phone||'')}</td><td>${esc(a.basic_name||'—')}<div class="cell-sub">${esc(a.basic_major||'')}</div></td><td>${esc(v288AppSchool(a)||'—')}</td><td>${esc(String(a.created_at||'').slice(0,10))}</td><td>${r.st.html}</td><td><div class="actions" style="gap:5px;flex-wrap:wrap"><button class="btn secondary" type="button" onclick="v288Open('${a.id}')">عرض</button></div>${r.st.added?'':`<div class="v288-add"><input type="search" class="v288-school" list="v288SchoolListPage" placeholder="اكتب اسم المدرسة للبحث" autocomplete="off" aria-label="المدرسة"><button class="btn primary" type="button" onclick="v288QuickAdd('${a.id}',this)">إضافة إلى البرنامج</button></div>`}</td></tr>`}).join('');
 return `<div class="page-head"><div><h2>طلبات معلمي الأجر</h2><p>الطلبات الواردة من نموذج التقدم للتعاقد. «إضافة إلى البرنامج» تنشئ بطاقة معلم بالأجر في المدرسة التي تختارها، ولا تتكرر الإضافة لرقم قومي موجود.</p></div></div>
 <div class="grid4" style="margin:10px 0"><div class="card stat-card"><div class="stat-label">إجمالي الطلبات</div><div class="stat-value">${rows.length}</div></div><div class="card stat-card"><div class="stat-label">في البرنامج</div><div class="stat-value">${added}</div></div><div class="card stat-card"><div class="stat-label">غير مضاف</div><div class="stat-value">${rows.length-added}</div></div></div>
 <div class="card"><div class="table-wrap"><table class="table" id="v288Table"><thead><tr><th>م</th><th>الاسم</th><th>الرقم القومي</th><th>الهاتف</th><th>المؤهل / التخصص</th><th>المدرسة في الطلب</th><th>تاريخ الطلب</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>${body||'<tr><td colspan="9">لا توجد طلبات.</td></tr>'}</tbody></table></div><datalist id="v288SchoolListPage">${V288.schools.map(x=>`<option value="${esc(v288Lbl(x))}"></option>`).join('')}</datalist></div>`;
};

v488Pages.v294Page = async function v294Page(){
 if(profile?.role!=='admin')return '<div class="notice warn">هذه الشاشة لمدير النظام فقط.</div>';
 try{await v294Load()}catch(e){return `<div class="notice danger">تعذّر تحميل المتصلين: ${esc(e.message||e)}</div>`}
 V294.q='';V352.err='';if(V352.tab!=='online')await v352Load();v294Ping(true);v294StartAuto();
 return `<div class="page-head"><div><h2>المتصلون الآن</h2></div><div class="actions"><button class="btn secondary" type="button" onclick="v352Refresh()">تحديث</button></div></div>
 <div class="card" id="v352Wrap">${v352Inner()}</div>`;
};

v488Pages.v355Page = async function v355Page(){
 if(profile?.role!=='admin')return '<div class="notice warn">هذه الشاشة لمدير النظام فقط.</div>';
 try{await v355Load();V355.err=''}catch(e){V355.err=e.message||String(e)}
 V355.sel=null;if(V355.tab==='audit')V355.audit.loaded=false;
 const out=`<div class="page-head"><div><h2>مركز التحكم</h2><div class="cell-sub">الحسابات والصلاحيات والنطاق والتدقيق — مدير النظام فقط</div></div><div class="actions"><button class="btn secondary" type="button" onclick="v355Refresh()">تحديث</button></div></div>
 <div class="card v355" id="v355Wrap">${v355Inner()}</div>`;
 if(V355.tab==='audit')setTimeout(()=>v355AuditLoad(true),0);
 return out;
};

v488Pages.v392Page = async function v392Page(){
 if(!['admin','stage_coordinator'].includes(profile?.role))return '<div class="notice warn">هذه الشاشة لمدير النظام ومنسق المرحلة فقط.</div>';
 try{await v392Load()}catch(e){V392.err='تعذّر تحميل الصحائف: '+(e.message||e)}
 return `<div class="page-head"><div><h2>صحائف الأحوال</h2><div class="cell-sub">صحيفة الأحوال الإلكترونية للمعلم — ${profile?.role==='stage_coordinator'?'يرفعها المعلم من بوابة المعلمين أو ترفعها أنت بدلًا منه':'يرفعها المعلم من بوابة المعلمين'}</div></div><div class="actions"><button class="btn secondary" type="button" onclick="v396Report()">📄 تقرير</button><button class="btn secondary" type="button" onclick="v401Report()">📄 تقرير الفروق</button><button class="btn secondary" type="button" onclick="v392Refresh()">تحديث</button></div></div>
 <div class="card v392" id="v392Wrap">${v392Inner()}</div>`;
};
