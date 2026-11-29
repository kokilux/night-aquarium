// Save-free public-shell fixtures: nested scopes, both profiles and offline isolation.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const {renderServiceWorker,serviceWorkerRevision,SHELL_FILES}=await import('../../tools/service-worker.mjs');
 const template=fs.readFileSync(path.resolve(__dirname,'../../sw.template.js'),'utf8'),phase={a:'one',b:'one'},scopes={a:'/a/',b:'/a/:nested/'};
 const publicFiles=SHELL_FILES.filter(file=>file!=='./').map(file=>file.slice(2));
 let profile='demo';
 const worker=name=>renderServiceWorker({template,profile,version:'2.29.0',revision:serviceWorkerRevision(new Map([['index.html',name+phase[name]]])),publicFiles});
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://test.invalid'),match=Object.entries(scopes).sort((a,b)=>b[1].length-a[1].length).find(([,scope])=>url.pathname.startsWith(scope));
  if(!match){res.writeHead(404).end();return;}
  const [name,scope]=match,file=url.pathname.slice(scope.length);
  res.setHeader('Cache-Control','no-store');
  if(file==='sw.js'){res.setHeader('Content-Type','text/javascript');res.end(worker(name));return;}
  if(file.startsWith('__yoru/')||file==='unknown.json'){res.setHeader('Content-Type','application/json');res.end('{"private":"not for cache"}');return;}
  if(file==='manifest.webmanifest'){res.setHeader('Content-Type','application/manifest+json');res.end('{"name":"Test","start_url":"./"}');return;}
  if(file.startsWith('assets/icon-')){res.setHeader('Content-Type','image/png');res.end(fs.readFileSync(path.resolve(__dirname,'../../',file)));return;}
  if(!['','index.html','yoru-no-suizokukan.html'].includes(file)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<h1>${name}:${phase[name]}</h1><script>navigator.serviceWorker.register('./sw.js').catch(()=>{});</script>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(profile of ['demo','normal']){
  phase.a=phase.b='one';const context=await browser.newContext({serviceWorkers:'allow'}),a=await context.newPage(),b=await context.newPage();
  await a.goto(origin+scopes.a);await a.evaluate(()=>navigator.serviceWorker.ready);await a.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await a.evaluate(async()=>{await(await caches.open('night-aquarium-v-legacy-sentinel')).put('/legacy',new Response('legacy'));await(await caches.open('yoru-normal:unrelated-scope:sentinel')).put('/normal',new Response('normal'));});
  await b.goto(origin+scopes.b);await b.evaluate(()=>navigator.serviceWorker.ready);await b.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const before=await a.evaluate(()=>caches.keys()),prefix='yoru-'+profile+':'+encodeURIComponent(origin+scopes.a)+':';
  await a.evaluate(async()=>{for(const file of ['./__yoru/preview-save','./__yoru/preview-session','./unknown.json'])await fetch(file);});
  const cached=await a.evaluate(async()=>{const urls=[];for(const name of await caches.keys())for(const request of await(await caches.open(name)).keys())urls.push(request.url);return urls;});
  assert.ok(!cached.some(url=>url.includes('__yoru')||url.includes('unknown.json')));
  phase.a='two';await a.evaluate(async()=>{window.oldController=navigator.serviceWorker.controller;await(await navigator.serviceWorker.getRegistration()).update();});
  await a.waitForFunction(()=>navigator.serviceWorker.controller!==window.oldController);
  const after=await a.evaluate(()=>caches.keys());assert.ok(before.filter(name=>!name.startsWith(prefix)).every(name=>after.includes(name)));assert.ok(after.some(name=>name.startsWith(prefix)&&!before.includes(name)));
  await context.setOffline(true);await a.goto(origin+scopes.a+'?source=offline');await b.reload();
  assert.equal(await a.locator('h1').innerText(),'a:two');assert.equal(await b.locator('h1').innerText(),'b:one');
  assert.equal(await a.evaluate(()=>fetch('./__yoru/preview-save').then(()=>true,()=>false)),false);
  console.log(`PWA ${profile}: parent and colon-prefixed nested scopes, same-version content update, normal/legacy cache retention, API bypass and offline query navigation OK`);
  await context.close();
  }
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
