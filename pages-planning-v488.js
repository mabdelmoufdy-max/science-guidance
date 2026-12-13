v488Pages.statisticsPage = async function statisticsPage({force=false}={}){
 try{
  const {data:sourceData,error}=await cachedRead(`page:reports:dataset:${activeTerm.id}`,async signal=>{return await v161AggregateResult(await v162ReportsDatasetRaw({force}));},{ttl:45000,force});
  if(error)throw error;
  const data=v97FilterDataset(sourceData);
  if(statisticsSelectedReport){const cfg=STATISTICS_REPORTS[statisticsSelectedReport];if(cfg)return statisticsReportDetail(cfg,data);statisticsSelectedReport='';}
  const h=data?.hierarchy||{},schools=Array.isArray(h.schools)?h.schools:[],scopeTeachers=v91ScopeRows(data),teachers=v91UniqueGlobalTeachers(scopeTeachers,Array.isArray(h.teachers)?h.teachers:[]);
  const classes=Array.isArray(data?.classes)?data.classes:[],teacherRecords=Array.isArray(data?.teacher_records)?data.teacher_records:[],rules=Array.isArray(data?.rules)?data.rules:[],assignments=Array.isArray(data?.assignments)?data.assignments:[];
  const plan=buildOperationalSchoolPlanData({schools,classes,teachers:teacherRecords,schoolTeacherRosters:scopeTeachers,rules,assignments,periodLabel:[activeYear?.label,activeTerm?.name].filter(Boolean).join(' — ')}),st=plan.stats||{};
  return `<div class="statistics-center">
   <div class="page-head"><div><h2>الإحصائيات</h2><p>مركز التقارير الجاهزة للطباعة.</p></div></div>
   <div class="statistics-mini-summary">
    <div class="stat-card"><div class="stat-label">المدارس</div><div class="stat-value">${schools.length}</div></div>
    <div class="stat-card"><div class="stat-label">المعلمين</div><div class="stat-value">${teachers.length}</div></div>
    <div class="stat-card"><div class="stat-label">العجز</div><div class="stat-value">${reportNumber(st.remainingDeficit)}</div><div class="stat-foot">حصة أسبوعيًا</div></div>
    <div class="stat-card"><div class="stat-label">الزيادة</div><div class="stat-value">${reportNumber(st.surplus)}</div><div class="stat-foot">حصة أسبوعيًا</div></div>
   </div>
   <div class="statistics-section-caption"><h3>التقارير</h3><small>اختر تقريرًا لتحديد النطاق والطباعة</small></div>
   <div class="statistics-report-grid">${['schools','teachers','classes','deficitSurplus','workload','supervisors','schoolsComprehensive',...(canViewFinancialGuidanceReport()?['financialGuidance']:[])].map(statisticsReportCard).join('')}</div>
  </div>`;
 }catch(error){return `<div class="page-head"><div><h2>الإحصائيات</h2></div></div><div class="notice danger">تعذر تحميل مركز التقارير: ${esc(error?.message||error)}</div>`}
};

v488Pages.teacherTimetablePage = async function teacherTimetablePage({signal}={}){
 if(!activeTerm?.id)return '<div class="notice">لا توجد فترة دراسية نشطة.</div>';
 const context=v101Context(),target=v458TimetableTarget?.context===context?v458TimetableTarget:null;
 v458TimetableTarget=null;
 const schoolsResult=await abortable(sb.from('schools').select('id,name,stage').order('name'),signal);if(schoolsResult.error)throw schoolsResult.error;
 if(signal?.aborted||context!==v101Context())return '';
 if(target){
  const school=schoolsResult.data?.find(s=>s.id===target.school);
  if(!school)return '<div class="notice warn">المدرسة غير متاحة في نطاقك الحالي.</div>';
  v166Stage=school.stage;v101SchoolId=target.school;v101TeacherId=target.teacher;
 }
 const allSchools=schoolsResult.data||[];if(!allSchools.length)return '<div class="notice">لا توجد مدارس متاحة لعرض الجدول.</div>';
 const v166Stages=[...new Set(allSchools.map(s=>s.stage).filter(Boolean))];if(v166Stage&&!v166Stages.includes(v166Stage))v166Stage='';
 const schools=v166Stage?allSchools.filter(s=>s.stage===v166Stage):allSchools;
 if(!schools.some(s=>s.id===v101SchoolId))v101SchoolId=schools[0].id;
 const selectedSchool=v101SchoolId;
 const {data,error}=await abortable(sb.rpc('get_teacher_timetable_workspace',{p_school_id:selectedSchool,p_term_id:activeTerm.id}),signal);if(error)throw error;
 if(context!==v101Context()||signal?.aborted||(currentPage!=='teacherTimetable'&&!window.__v161EmbedTimetable))return '';
 if(!data.can_manage)data.teachers=(data.teachers||[]).filter(t=>String(t.profile_id||'')===String(profile.id));
 if(target&&!data.teachers?.some(t=>String(t.teacher_id||t.id)===target.teacher)){
  return '<div class="notice warn">جدول هذا المعلم غير متاح في المدرسة المختارة.</div>';
 }
 v101Timetable={...data,school:schools.find(s=>s.id===selectedSchool),context};
 const v166CanAll=!!data.can_manage&&(data.teachers||[]).length>1;
 if(v101TeacherId==='__all__'&&!v166CanAll)v101TeacherId='';
 if(v101TeacherId!=='__all__'&&!data.teachers?.some(t=>String(t.teacher_id||t.id)===v101TeacherId))v101TeacherId=v166CanAll?'__all__':String(data.teachers?.[0]?.teacher_id||data.teachers?.[0]?.id||'');
 v101SetDraft();v101SettingsDirty=false;
 const cfg=data.config,canManage=data.can_manage;
 const v284Days=cfg.operating_days.includes(6)?'من السبت إلى الخميس':'من الأحد إلى الخميس'; // v284
 return `<div class="card v284-bar"><div class="v284-row">${v166Stages.length>1&&canManage?`<div class="field"><label for="v166StageSelect">المرحلة</label><select id="v166StageSelect" onchange="v166ChangeStage(this.value)"><option value="">الكل</option>${v166Stages.map(st=>`<option value="${esc(st)}" ${st===v166Stage?'selected':''}>${esc(st)}</option>`).join('')}</select></div>`:''}<div class="field"><label for="v101SchoolSelect">المدرسة</label><select id="v101SchoolSelect" onchange="v101ChangeSchool(this.value)">${schools.map(s=>`<option value="${s.id}" ${s.id===selectedSchool?'selected':''}>${esc(s.name)} — ${esc(s.stage)}</option>`).join('')}</select></div>
 <div class="field"><label for="v101TeacherSelect">المعلم</label><select id="v101TeacherSelect" onchange="v101ChangeTeacher(this.value)" ${!data.teachers?.length?'disabled':''}>${v166CanAll?`<option value="__all__" ${v101TeacherId==='__all__'?'selected':''}>كل معلمي المدرسة (جدول مجمّع)</option>`:''}${(data.teachers||[]).map(t=>`<option value="${t.teacher_id||t.id}" ${String(t.teacher_id||t.id)===v101TeacherId?'selected':''}>${esc(t.full_name)}${isPaidTeacher(t)?' (بالأجر)':''}</option>`).join('')||'<option>لا يوجد معلمون</option>'}</select></div><span class="v284-sp"></span><button type="button" class="btn secondary" onclick="v101ReloadTimetable()">↻ تحديث</button>${v102CanPrintSchool()?'<button type="button" class="btn primary" onclick="v102PrintSchoolTimetable()">🖨 معاينة وطباعة</button>':''}</div><div class="v284-set"><span>⚙ إعدادات المدرسة: <b>${v284Days}</b> • <b>${esc(cfg.periods_per_day)} حصص يوميًا</b></span>${canManage?'<button type="button" class="btn secondary v284-edit" onclick="v284ToggleSet()">تعديل</button>':''}<span class="v284-sp"></span><span id="v284Badge"></span></div><div id="v284SetEdit" hidden><div class="form-grid"><div class="field"><label for="v101WeekMode">أيام الدراسة</label><select id="v101WeekMode" onchange="v101SettingsDirty=true" ${canManage?'':'disabled'}><option value="sunday" ${cfg.operating_days.includes(6)?'':'selected'}>من الأحد إلى الخميس</option><option value="saturday" ${cfg.operating_days.includes(6)?'selected':''}>من السبت إلى الخميس</option></select></div><div class="field"><label for="v101PeriodCount">عدد الحصص في اليوم</label><input id="v101PeriodCount" type="number" min="1" max="12" step="1" value="${cfg.periods_per_day}" oninput="v101SettingsDirty=true" ${canManage?'':'disabled'}></div></div>
 ${canManage?`<div class="actions"><button type="button" class="btn secondary" onclick="v101SaveSettings(this)">حفظ إعدادات المدرسة</button></div><small class="muted">تطبق الإعدادات على جميع معلمي المدرسة في الفصل الدراسي الحالي.</small>`:''}
 </div>${Number(cfg.revision)===0?'<div class="notice warn">إعدادات المدرسة لم تُحفظ بعد. المعروض مبدئيًا: الأحد إلى الخميس، ٧ حصص في اليوم.</div>':''}</div>
 <section id="v101TeacherArea">${v101TeacherArea()}</section>`;
};

v488Pages.supDistributionPage = async function supDistributionPage(){
 if(!V202_ROLES.includes(profile?.role))return '<div class="error">هذه الشاشة لمنسق المرحلة ومدير النظام فقط.</div>';
 const stages=await v202Stages();
 const {data:sups}=await sb.from('supervisors').select('id,full_name,active,supervisor_stage_assignments(stage,active)').order('full_name');
 v202State={stage:stages.length===1?stages[0]:'',q:'',sup:'',loaded:false,schools:[],sups:sups||[],stages};
 const stageOpts=(stages.length>1?['<option value="">الكل</option>']:[]).concat(stages.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`)).join('');
 return `<div class="page-head"><div><h2>توزيع الموجهين</h2><p>اختر المرحلة أو المدرسة (أو «الكل») ثم اضغط «عرض المدارس». لتغيير موجه مدرسة اختره من قائمتها.</p></div></div>
 <div class="card v202-filters">
  <div class="field"><label>المرحلة</label><select id="v202Stage" onchange="v202State.stage=this.value;v202FillSupFilter()">${stageOpts||'<option value="">—</option>'}</select></div>
  <div class="field"><label>المدرسة</label><input id="v202Q" placeholder="اكتب جزءًا من اسم المدرسة، أو اتركه فارغًا للكل" oninput="v202State.q=this.value" onkeydown="if(event.key==='Enter')v202Load()"></div>
  <div class="field"><label>الموجه</label><select id="v202Sup" onchange="v202State.sup=this.value">${v202SupFilterOptions()}</select></div>
  <div class="v202-go"><button class="btn primary" onclick="v202Load()">عرض المدارس</button></div>
 </div>
 <div id="v202Out"><div class="notice info">لم تُعرض المدارس بعد.</div></div>`;
};

v488Pages.v236SchoolEntryPage = async function v236SchoolEntryPage(){
 if(!V236_ROLES.includes(profile?.role))return '<div class="error">هذه الشاشة لمدير النظام ومنسق المرحلة والموجه فقط.</div>';
 setTimeout(()=>window.seMountSchoolEntry&&window.seMountSchoolEntry(),0);
 return '<div id="seHost"></div>';
};

v488Pages.v306Page = async function v306Page({force=false}={}){
 let rows;try{rows=await v306Load(!!force);await v306LoadSup()}catch(e){return `<div class="error">تعذر تحميل إنجاز الجداول: ${esc(e?.message||e)}</div>`}
 return `<div class="page-head"><div><h2>إنجاز إدخال الجداول</h2><p>من أدخل جدوله الفعلي ومن لم يكمله — للمتابعة والتذكير.</p></div><div class="actions"><button type="button" class="btn secondary" onclick="v306Back()">← رجوع</button><button type="button" class="btn secondary" onclick="refreshCurrentPage({invalidate:['page:timetableProgress']});v306Cache=null">تحديث</button></div></div>${['admin','stage_coordinator','supervisor','first_supervisor'].includes(profile?.role)?'<section><button type="button" class="btn primary" onclick="v482Open(this)">متابعة المراجعة والتذكيرات</button><div id="week482" hidden></div></section>':''}<div id="v306Page">${v306PageInner(rows)}</div>`;
};
