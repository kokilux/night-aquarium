// Generated public shell only. Never cache API, authenticated or arbitrary GETs.
// Encode scope delimiters: /a/:nested/ must not share its parent's prefix.
// Older raw-scope cache names are retained as legacy caches, not deleted.
const PREFIX='yoru-%%APP_PROFILE%%:'+encodeURIComponent(self.registration.scope)+':',CACHE=PREFIX+'%%APP_VERSION%%:%%APP_REVISION%%';
const PRECACHE=JSON.parse('%%PRECACHE_FILES%%'),FILES=JSON.parse('%%STATIC_FILES%%');
const ALLOWED=new Set(FILES.map(file=>new URL(file,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);await cache.addAll(PRECACHE);await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Legacy origin-global caches and other profiles/scopes are deliberately left alone.
 for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||event.request.headers.has('Authorization'))return;
 const url=new URL(event.request.url);url.search='';url.hash='';
 if(!ALLOWED.has(url.href))return;
 event.respondWith((async()=>{
  let cache;try{cache=await caches.open(CACHE);}catch{ /* Online play still works when CacheStorage is unavailable. */ }
  try{
   const response=await fetch(event.request);
   if(cache&&response.ok&&!response.redirected&&!/\bprivate\b/i.test(response.headers.get('Cache-Control')||'')){
    try{await cache.put(url.href,response.clone());}catch{ /* Cache quota must not discard a successful network response. */ }
   }
   return response;
  }catch{
   try{const saved=cache&&await cache.match(url.href);if(saved)return saved;}catch{ /* Only this installation's current cache is eligible. */ }
   return new Response('オフラインです。初回は接続して開いてください。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
 })());
});
