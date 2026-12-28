// Siempre pide primero la versión nueva; la copia guardada se usa solo sin conexión.
const CACHE='ferres';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  const propio=u.origin===location.origin,libreria=['cdnjs.cloudflare.com','cdn.jsdelivr.net'].includes(u.hostname);
  if(e.request.method!=='GET'||!(propio||libreria))return; // mapas y calles van directo
  e.respondWith(fetch(propio?new Request(e.request.url,{cache:'no-cache'}):e.request)
    .then(r=>{if(r.ok){const copia=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copia))}return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())));
});
