"""تشغيل الجزء الفعلي من الواجهة مع محاكاة بيانات البوابة دون شبكة."""
from pathlib import Path
from playwright.sync_api import sync_playwright

src = Path("vercel-portal/index.html").read_text()
def section(start, end):
    pos = src.index(start)
    return src[pos:src.index(end, pos)]

html = '<!doctype html><html lang="ar" dir="rtl"><head>' + section("<style>", "<noscript>")
js = section("  function h(tag, a)", "\n  }\n") + "\n  }\n"
js += section("  async function ttFetch()", "  function ttTotals(")
js += section("  function T_dirty()", "\n  }\n") + "\n  }\n"
js += """
const root=document.querySelector('#app'), TT_DAYS=[6,0,1,2,3,4];
const S={auth:{},view:'timetable'}, calls=[];
const option={class_name:'فصل تجريبي',grade_label:'الأول',subject:'علوم',school_id:'s',
  assignment_id:'old',claim_version:'v',key:'class:subject',owner:'معلم تجريبي',periods:4,requested:true};
let transferred=false;
async function rpc(fn,args){
  if(fn!=='teacher_portal_smart_week')throw Error(fn);
  calls.push(args.p_action);
  if(args.p_action==='claim'){
    const a=args.p_data;
    if(a.revision!=='r'||a.assignment!=='old'||a.school!=='s'||a.claim_version!=='v')throw Error('payload');
    await new Promise(resolve=>setTimeout(resolve,50));
    transferred=true;
    return {ok:true,assignment_id:'new'};
  }
  return {ok:true,open:true,name:'اختبار',revision:'r',requests:[],slots:[],
    assignments:transferred?[{...option,assignment_id:'new'}]:[],options:transferred?[]:[option]};
}
function render(){root.replaceChildren(smartWeek(S.tt))}
ttFetch().then(render);
"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in [320,390]:
        page=browser.new_page(viewport={'width':width,'height':800},offline=True)
        page.set_default_timeout(3000)
        page.set_content(html+'<script>'+js+'</script></body></html>')
        page.get_by_text('+ استلام فصل جديد',exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth && document.dir==='rtl'")
        page.get_by_text('استلام الفصل الآن',exact=True).evaluate("e=>{e.click();e.click()}")
        page.get_by_text('تم استلام الفصل',exact=True).wait_for()
        assert page.evaluate('calls')==['get','claim','get']
        assert page.evaluate("S.tt.grid.size===0 && !!S.tt.byId.new")
        assert page.locator('.sw-class').count()==1
        print('OK RTL, double click, refreshed assignment, empty grid',width)
    browser.close()
