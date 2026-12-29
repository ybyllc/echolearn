const cacheName='echolearn-static-v4';
const assets=['./','index.html','courses.js','app.js','offline.js','icons.js','study.js','diagnosis.js','library.js','style.css','icon.svg','store.jpg','coffee.jpg','gas.jpg','lesson1.m4a','lesson2.m4a','lesson3.m4a'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets.map(a=>new Request(a,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.delete('echolearn-static-v3')])));
async function serve(req){
 const cache=await caches.open(cacheName);
 const res=await cache.match(req,{ignoreSearch:true});
 if(!res)return fetch(req);
 const range=req.headers.get('range');
 if(!range)return res;
 const match=/^bytes=(\d+)-(\d*)$/.exec(range);
 if(!match)return fetch(req);
 const blob=await res.blob(),start=Number(match[1]),end=Math.min(blob.size-1,match[2]?Number(match[2]):Infinity);
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
 return new Response(blob.slice(start,end+1),{status:206,headers:{
 'Content-Type':'audio/mp4','Accept-Ranges':'bytes','Content-Length':String(end-start+1),
 'Content-Range':'bytes '+start+'-'+end+'/'+blob.size}});
}
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(serve(e.request));
});
