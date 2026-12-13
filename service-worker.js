// v230: فتح فوري — صفحة البرنامج تُعرض فورًا من نسخة محفوظة على الجهاز، وتُحدَّث النسخة في الخلفية عند كل فتح
// (والبرنامج نفسه يتحقق بعد التحميل فيُظهر شريط «نسخة جديدة» إن نُشر إصدار أحدث).
// v473: العمل بلا إنترنت (قراءة فقط) — يُحفظ أيضًا ملف مكتبة supabase-js الثابت الإصدار (وإلا لا يعمل البرنامج بلا نت)
// وملفات النطاق نفسه (manifest والأيقونات). بيانات Supabase لا تمر من هنا؛ تحفظها طبقة القراءة داخل البرنامج.
const SHELL='sg-shell-v2';
const keyOf=u=>{const x=new URL(u);return x.origin+x.pathname.replace(/index\.html$/,'')};
const LIB=/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@\d+\.\d+\.\d+/;
// الملفات ذات رقم الإصدار لا تتغير. نحتفظ بها للعمل بلا اتصال.
const assets=['login-v488.webp','report-v488.webp','pages-directory-v488.js','pages-management-v488.js','pages-planning-v488.js']
 .map(file=>new URL(file,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(SHELL);
 await Promise.all(assets.map(async url=>{
  if(!await cache.match(url))await cache.add(new Request(url,{cache:'no-cache',priority:'low'}));
 }));
 await self.skipWaiting();
})()));
// الصفحة تطلب حفظ نفسها بعد تسجيل العامل (الزيارة الأولى لا يعترضها العامل)
self.addEventListener('message',e=>{
  const d=e.data;
  if(!d||d.type!=='cache-page'||typeof d.url!=='string')return;
  e.waitUntil((async()=>{
    try{
      const u=new URL(d.url);
      if(u.origin!==self.location.origin)return;
      const res=await fetch(u.origin+u.pathname,{cache:'no-cache'});
      if(res&&res.ok&&res.type==='basic'&&(res.headers.get('content-type')||'').includes('text/html'))await (await caches.open(SHELL)).put(keyOf(d.url),res);
    }catch(err){}
  })());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('sg-shell-')&&k!==SHELL)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(LIB.test(req.url)||assets.includes(req.url)){
    // المكتبة ثابتة الإصدار: من الجهاز أولًا ثم الشبكة (وتُحفظ عند أول نجاح)
    e.respondWith((async()=>{
      const cache=await caches.open(SHELL),cached=await cache.match(req.url);
      if(cached)return cached;
      const res=await fetch(req);
      if(res&&(res.ok||res.type==='opaque'))await cache.put(req.url,res.clone());
      return res;
    })());
    return;
  }
  if(url.origin!==self.location.origin)return;
  if(req.mode!=='navigate'){
    // التحقق اليدوي عند العودة يحتاج إلى الاستجابة الحالية.
    if(req.cache==='no-cache' && /\/(?:index\.html)?$/.test(url.pathname)){
      e.respondWith((async()=>{
        const res=await fetch(req);
        if(res.ok&&(res.headers.get('content-type')||'').includes('text/html'))
          await (await caches.open(SHELL)).put(keyOf(req.url),res.clone());
        return res;
      })());
      return;
    }
    // ملفات النطاق نفسه (manifest، أيقونات…): من الجهاز فورًا وتُحدَّث في الخلفية
    if(/\/(?:rest|auth|functions)\/v1\//.test(url.pathname))return;
    e.respondWith((async()=>{
      const cache=await caches.open(SHELL),cached=await cache.match(req.url);
      const net=fetch(req).then(async res=>{if(res&&res.ok&&res.type==='basic')await cache.put(req.url,res.clone());return res});
      if(cached){e.waitUntil(net.catch(()=>{}));return cached}
      try{return await net}catch(err){return Response.error()}
    })());
    return;
  }
  const key=keyOf(req.url);
  e.respondWith((async()=>{
    const cache=await caches.open(SHELL),cached=await cache.match(key);
    const net=fetch(req,{cache:'no-cache'}).then(async res=>{
      if(res&&res.ok&&res.type==='basic'&&(res.headers.get('content-type')||'').includes('text/html')){
        await cache.put(key,res.clone());
        const client=e.resultingClientId&&await self.clients.get(e.resultingClientId);
        if(client)client.postMessage({type:'sg-refreshed'});
      }
      return res;
    });
    if(cached){e.waitUntil(net.catch(()=>{}));return cached}
    try{return await net}catch(err){return Response.error()}
  })());
});
