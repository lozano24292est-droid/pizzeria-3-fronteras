const V='p3f-v8';
const ASSETS=['./','index.html','css/styles.css','js/config.js','js/icons.js','js/db.js','js/ui.js','js/pos.js','js/caja.js','js/admin.js','js/app.js','img/logo.webp','img/icon-192.png','manifest.webmanifest'];
// Instala siempre desde la red (cache:'reload') para no guardar copias viejas de la caché HTTP.
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(ASSETS.map(a=>fetch(a,{cache:'reload'}).then(r=>{if(!r.ok)throw new Error(a);return c.put(a,r)})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Red primero revalidando siempre (no-cache); sin internet usa la copia guardada.
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET'||new URL(r.url).origin!==location.origin) return;
  e.respondWith(fetch(r.url,{cache:'no-cache'}).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(r,c))}return res}).catch(()=>caches.match(r,{ignoreSearch:true})));
});
