const cacheName='boxcheck-05-r1'
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(['./','192.png','512.png','app.webmanifest'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(self.registration.scope)||url.pathname.endsWith('.apk'))return
 if(e.request.mode==='navigate')e.respondWith(fetch(e.request).then(async r=>{
 if(r.ok){const c=await caches.open(cacheName);await c.put('./',r.clone())}
 return r
 }).catch(()=>caches.match('./')))
 else e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
}

