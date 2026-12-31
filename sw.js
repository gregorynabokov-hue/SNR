/* Меняйте VER вместе с файлами оболочки. */
const VER='snr-v1320',FILES=['./','index.html','style.css','interface.css','landscape.js','interface.js','accounts.js','app.js','manifest.json','icon.svg','icon-192.png','icon-512.png'];
const shell=new Set(FILES.map(name=>new URL(name,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(VER);
 await cache.addAll([...shell].map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>/^snr-v\d+$/.test(k)&&k!==VER).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.search='';url.hash='';
 // Защита и для открытых вкладок предыдущей версии после обновления SW.
 if(url.origin!==self.location.origin){
  const allowed=url.origin==='https://snr-os-scenario.gregorynabokov.workers.dev'&&(
   (url.pathname==='/library'&&['GET','PUT'].includes(e.request.method))||
   (url.pathname==='/admin-check'&&e.request.method==='POST')||
   (/^\/files\/[a-zA-Z0-9_-]+$/.test(url.pathname)&&e.request.method==='GET'));
  if(!allowed)e.respondWith(Response.error());
  return;
 }
 if(e.request.method!=='GET')return;
 if(!shell.has(url.href))return;
 e.respondWith(caches.open(VER).then(c=>c.match(url.href)).then(hit=>hit||fetch(e.request)));
});
