const CACHE='accident-web-public-v25';
const FILES=['./','./index.html','./style.css?v=11','./renderer.js?v=13','./lab.js?v=11','./lab.css?v=11','./minimal-lab.css?v=2','./traffic.css?v=4','./spring-buttons.css?v=2','./refined.css?v=2','./spring-buttons.js?v=1','./traffic.js?v=1','./crash.js?v=1','./traffic-scene.js?v=3','./weather.js?v=11','./model.js','./model.json','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith('accident-web-public-')||k==='accident-web-v11')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const networkFirst=e.request.mode==='navigate'||/\.(css|js)$/.test(url.pathname);
 e.respondWith(caches.open(CACHE).then(async cache=>networkFirst?fetch(e.request,{cache:'no-cache'}).catch(()=>cache.match(e.request)):(await cache.match(e.request))||fetch(e.request)));
});

