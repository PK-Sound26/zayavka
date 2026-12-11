var V='zayavka-v13';
var FILES=['./','index.html','style.css','app.js','engine.js','sections.js','docx-export.js','catalog-snapshot.js','vendor/docx.iife.js','manifest.webmanifest','icon-192.png','apple-touch-icon.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(FILES);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x!==V;}).map(function(x){return caches.delete(x);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){
  var u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // сеть первой (чтобы обновления доходили), при отсутствии связи — из кэша
  e.respondWith(fetch(e.request,{cache:'no-store'}).then(function(r){var c=r.clone();caches.open(V).then(function(x){x.put(e.request,c);});return r;}).catch(function(){return caches.match(e.request).then(function(m){return m||caches.match('index.html');});}));
});
