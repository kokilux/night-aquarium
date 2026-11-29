// Real normal artifact, static subpath hosting, disposable contexts/synthetic saves.
// No development debug interface, preview server, real players or real save folders.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');

(async()=>{
 const E=await import('../../engine.js'),{NORMAL_SAVE_KEY:key}=await import('../../app-profile.js');
 const {RELEASE_FILES}=await import('../../tools/build-release.mjs');
 const {DESTINATIONS,idOfScientific}=await import('../../catalog.js');
 const dist=path.resolve(__dirname,'../../app-dist'),allowed=new Set(RELEASE_FILES),requests=[],errors=[],externalRequests=[];
 const walk=(dir,prefix='')=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name),prefix+entry.name+'/'):[prefix+entry.name]).sort();
 assert.deepEqual(walk(dist),[...RELEASE_FILES].sort());
 const info=JSON.parse(fs.readFileSync(path.join(dist,'build-info.json'),'utf8'));
 assert.equal(info.profile,'normal-v1');assert.equal(info.species,296);assert.equal(info.rooms,14);assert.equal(info.native,false);
 for(const [file,metadata] of Object.entries(info.files)){const bytes=fs.readFileSync(path.join(dist,file));assert.equal(metadata.bytes,bytes.length);assert.equal(metadata.sha256,createHash('sha256').update(bytes).digest('hex'));}
 const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
 assert.ok(!html.includes('/__yoru/'));assert.ok(!html.includes('yoru_preview_backup_meta'));assert.ok(!html.includes('preview-token'));assert.ok(!html.includes('yoru_preview_session'));assert.ok(!/window\.__game\s*=/.test(html));
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://test.invalid').pathname;requests.push({path:pathname,method:req.method});
  const prefix=['/normal/','/second-copy/'].find(prefix=>pathname.startsWith(prefix));
  if(!prefix||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return;}
  const file=pathname.slice(prefix.length)||'index.html';if(!allowed.has(file)){res.writeHead(404).end();return;}
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.json':'application/json'};
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:fs.readFileSync(path.join(dist,file)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`,url=origin+'/normal/';let browser;
 const contexts=[];
 try{
  for(const file of ['preview-data/current.json','.env','package.json','engine.js','preview-server.mjs'])assert.equal((await fetch(url+file)).status,404);
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-webgl']});
  async function context(){const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow',acceptDownloads:true});contexts.push(context);context.on('request',request=>{if(!request.url().startsWith(origin+'/')&&!/^(data:|blob:)/.test(request.url()))externalRequests.push(request.url());});return context;}
  async function pageIn(context){const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));return page;}
  const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  async function start(page){await page.locator('[data-action=start]').click();await page.locator('.room-grid').waitFor();}
  async function settings(page){await page.locator('.nav-item[data-screen=settings]').click();}
  async function download(page,selector){const [download]=await Promise.all([page.waitForEvent('download'),page.locator(selector).first().click()]);return fs.readFileSync(await download.path(),'utf8');}
  async function importFile(page,state,name='normal.json'){await page.locator('#save-import-file').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});}
  function normalSeed(){const seed=E.createInitial(Date.now());seed.settings.demo=seed.settings.demo_showcase=false;seed.started=true;return seed;}

  // On the same origin, old demo data is neither read, changed, nor used.
  const a=await context(),page=await pageIn(a),demoRaw=JSON.stringify(E.createInitial(Date.now()));
  await page.addInitScript(({demoKey,demoRaw})=>{
   if(!sessionStorage.getItem('seeded')){localStorage.setItem(demoKey,demoRaw);sessionStorage.setItem('seeded','1');}
   const get=Storage.prototype.getItem;window.testReads=[];
   Storage.prototype.getItem=function(key){window.testReads.push(key);return get.call(this,key);};
  },{demoKey:E.SAVE_KEY,demoRaw});
  await page.clock.install();await page.goto(url);await start(page);
  assert.equal(await page.evaluate(()=>typeof window.__game),'undefined');
  assert.equal(await page.locator('.room-card').count(),0);assert.equal(await page.locator('[data-action=open-breeding-create]').count(),0);assert.ok(await page.locator('.exhibit-empty').isVisible());
  assert.equal(await page.locator('[data-key=demo],[data-key=demo_showcase],[data-action=skip],[data-action=adopt-showcase]').count(),0);
  assert.equal(await page.evaluate(demoKey=>window.testReads.includes(demoKey),E.SAVE_KEY),false);
  assert.equal(await page.evaluate(demoKey=>localStorage.getItem(demoKey),E.SAVE_KEY),demoRaw);
  let state=await saved(page);assert.equal(state.settings.demo,false);assert.equal(state.settings.demo_showcase,false);assert.equal(state.fish_instances.length,0);
  assert.equal(await page.locator('.home-guide,[data-action=open-light],[data-action=set-light]').count(),0);
  await page.locator('.nav-item[data-screen=explore]').click();
  assert.match(await page.locator('.first-journey-note').innerText(),/30秒/);
  assert.equal(await page.locator('[data-action=explore-start]:enabled').count(),1);
  assert.match(await page.locator('.director-progress').innerText(),/Lv.1/);
  await page.locator('[data-action=explore-start][data-id=coastal]').click();state=await saved(page);assert.equal(state.exploration.active.ends_at-state.exploration.active.started_at,30_000);
  await page.clock.fastForward(31_000);await page.locator('[data-action=ack-pending]').click();
  state=await saved(page);const fish=state.fish_instances[0];assert.equal(fish.species_id,idOfScientific('Trachurus japonicus'));assert.equal(fish.room,'cold-sea');assert.equal(state.fish_instances.length,1);
  await page.waitForFunction(()=>{const canvas=document.querySelector('canvas.aquarium-canvas');if(!canvas)return false;const gl=canvas.getContext('webgl2');if(!gl||gl.isContextLost())return false;const sample=document.createElement('canvas');sample.width=sample.height=16;const context=sample.getContext('2d');context.drawImage(canvas,0,0,16,16);return context.getImageData(0,0,16,16).data.some((v,i)=>i%4===3&&v>0);});
  await page.locator('.nav-item[data-screen=home]').click();
  assert.equal(await page.locator('.room-card[data-room=cold-sea]').getAttribute('class').then(value=>value.includes('locked')),false);
  await page.locator('.room-card[data-room=cold-sea]').click();assert.equal((await saved(page)).fish_instances[0].uid,fish.uid);
  await page.reload();await start(page);await page.locator('.room-card[data-room=cold-sea]').click();
  assert.equal((await saved(page)).fish_instances[0].uid,fish.uid);
  console.log('NORMAL: first horse mackerel remains reachable from home and after reload without unlocking the reef');
  await page.locator('.nav-item[data-screen=explore]').click();await page.locator('[data-action=explore-start][data-id=coastal]').click();state=await saved(page);
  assert.equal(state.exploration.active.ends_at-state.exploration.active.started_at,DESTINATIONS.find(d=>d.id==='coastal').time);
  await settings(page);const portable=JSON.parse(await download(page,'[data-action=export-current]'));
  assert.equal(portable.fish_instances[0].uid,fish.uid);assert.equal(portable.importRecovery,undefined);
  await page.locator('[data-action=data-policy]').click();assert.match(await page.locator('.sheet').innerText(),/クラウド同期/);await page.locator('[data-action=close-modal]').first().click();
  await page.setViewportSize({width:320,height:640});
  await page.locator('[data-action=set-setting][data-key=text_size][data-value=larger]').click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
  assert.ok(await page.locator('#screen-content').evaluate(el=>el.scrollWidth<=el.clientWidth));
  assert.ok((await page.locator('.ticket-pill').boundingBox()).height>=44);
  console.log('NORMAL: 320px / largest in-game text has no horizontal overflow; primary header touch target is at least 44px');
  // No query-string override and even an injected demo toggle cannot enable it.
  await page.evaluate(()=>{const b=document.createElement('button');b.dataset.action='toggle-setting';b.dataset.key='demo';document.querySelector('#app').append(b);b.click();b.remove();});assert.equal((await saved(page)).settings.demo,false);
  console.log('NORMAL: demo separation, once-only first 30s + guaranteed fish, second full trip, real WebGL2 pixels, export, privacy and runtime gates OK');

  // Another browser installation is independent; transfer is explicit and undo survives reload.
  const b=await context(),other=await pageIn(b);await other.clock.install();await other.clock.pauseAt(new Date(Date.now()+1000));await other.goto(url+'?demo=true');await start(other);await settings(other);
  assert.equal((await saved(other)).fish_instances.length,0);await importFile(other,portable);await other.locator('[data-action=close-modal]').first().click();assert.equal((await saved(other)).fish_instances.length,0,'cancel import is non-mutating');
  await importFile(other,portable);await other.locator('[data-action=commit-import]').click();
  assert.equal((await saved(other)).fish_instances[0].uid,fish.uid);assert.deepEqual((await saved(other)).exploration.active,portable.exploration.active);
  await other.reload();await start(other);await settings(other);assert.ok((await saved(other)).importRecovery.original);
  await other.locator('[data-action=restore-confirm]').click();await other.locator('[data-action=restore-import]').click();assert.equal((await saved(other)).fish_instances.length,0);
  const beforeReject=await other.evaluate(key=>localStorage.getItem(key),key);
  await importFile(other,JSON.parse(demoRaw),'demo.json');await other.locator('.transfer-notice').waitFor();assert.match(await other.locator('.transfer-notice').innerText(),/デモ/);assert.equal(await other.locator('[data-action=commit-import]').count(),0);assert.equal(await other.evaluate(key=>localStorage.getItem(key),key),beforeReject);
  const disguised=normalSeed();disguised.exploration.active={destination:'coastal',started_at:Date.now(),ends_at:Date.now()+30_000,demo:false,first:false};await importFile(other,disguised);assert.equal(await other.locator('[data-action=commit-import]').count(),0);assert.equal(await other.evaluate(key=>localStorage.getItem(key),key),beforeReject);
  console.log('NORMAL: separate browser stores, cancel/confirm import, active timer + UID preservation, reload + undo, demo/short-timer refusal OK');

  // Real storage events between pages stop the stale tab; no simulated event needed.
  const competing=await pageIn(b);await competing.clock.install();await competing.clock.pauseAt(new Date(Date.now()+1000));await competing.goto(url);await start(competing);
  await other.locator('[data-save-health] [role=alert]').waitFor();const newest=await competing.evaluate(key=>localStorage.getItem(key),key);
  await other.locator('[data-action=toggle-setting][data-key=sfx]').click();assert.equal(await competing.evaluate(key=>localStorage.getItem(key),key),newest);
  const localConflict=JSON.parse(await download(other,'[data-action=export-current]'));assert.equal(localConflict.settings.sfx,false);
  const externalConflict=await download(other,'[data-action=export-external]');assert.equal(externalConflict,newest);
  await competing.evaluate(key=>localStorage.removeItem(key),key);await other.waitForFunction(()=>document.querySelector('[data-save-health]').textContent.includes('削除'));assert.equal(await other.evaluate(key=>localStorage.getItem(key),key),null);
  console.log('NORMAL: actual multi-tab update/deletion events stop writes and both versions can be exported (best-effort, not a cross-process lock)');

  // Quota failure never replaces previous bytes or falsely claims successful saving.
  const quota=await context(),quotaPage=await pageIn(quota),oldRaw=JSON.stringify(normalSeed());
  await quotaPage.addInitScript(({key,oldRaw})=>{localStorage.setItem(key,oldRaw);const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('test quota','QuotaExceededError');return set.call(this,k,v);};},{key,oldRaw});
  await quotaPage.goto(url);await start(quotaPage);assert.equal(await quotaPage.evaluate(key=>localStorage.getItem(key),key),oldRaw);assert.match(await quotaPage.locator('[data-save-health]').innerText(),/保存できません/);assert.equal(JSON.parse(await download(quotaPage,'[data-action=export-current]')).started,true);
  await quotaPage.locator('[data-action=retry-local-save]').click();assert.equal(await quotaPage.evaluate(key=>localStorage.getItem(key),key),oldRaw);
  const corrupt=await context(),corruptPage=await pageIn(corrupt),bad='{"private-test-sentinel":';
  await corruptPage.addInitScript(({key,bad})=>localStorage.setItem(key,bad),{key,bad});await corruptPage.goto(url);assert.match(await corruptPage.locator('[data-save-health]').innerText(),/読み取れない/);assert.equal(await download(corruptPage,'[data-action=export-protected]'),bad);await start(corruptPage);await settings(corruptPage);assert.ok(await corruptPage.locator('[data-action=select-import]').isDisabled());assert.ok(await corruptPage.locator('[data-action=reset-confirm]').isDisabled());assert.equal(await corruptPage.evaluate(key=>localStorage.getItem(key),key),bad);
  console.log('NORMAL: write failure + explicit retry, corrupt raw export, disabled overwrite/reset and persistent warnings OK');

  // Same-origin second install cannot delete a different scope's caches.
  const offline=await context(),offlinePage=await pageIn(offline);await offlinePage.goto(url);await start(offlinePage);
  assert.equal(await offlinePage.evaluate(async()=> (await navigator.serviceWorker.ready).scope),url);await offlinePage.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await offlinePage.evaluate(async()=>{await(await caches.open('night-aquarium-v-demo-sentinel')).put('./demo-marker',new Response('demo'));});
  const copy=await pageIn(offline);await copy.goto(origin+'/second-copy/');await copy.evaluate(async()=>navigator.serviceWorker.ready);assert.ok((await copy.evaluate(()=>caches.keys())).includes('night-aquarium-v-demo-sentinel'));
  const scopes=await copy.evaluate(async()=> (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope));assert.ok(scopes.includes(url));assert.ok(scopes.includes(origin+'/second-copy/'));
  await offline.setOffline(true);await offlinePage.reload();await start(offlinePage);assert.equal((await saved(offlinePage)).settings.demo,false);
  console.log('NORMAL: scoped PWA, independent cache namespaces and offline saved-game reload OK');

  const denied=await context(),deniedPage=await pageIn(denied);
  await deniedPage.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...options){return type==='webgl2'?null:original.call(this,type,...options);};});
  await deniedPage.goto(url);await start(deniedPage);await settings(deniedPage);await deniedPage.locator('[data-action=graphics-info]').click();assert.match(await deniedPage.locator('[data-graphics-report]').inputValue(),/試行3/);assert.equal((await saved(deniedPage)).settings.demo,false);
  assert.ok(!requests.some(r=>r.path.includes('__yoru')||r.method==='POST'));assert.deepEqual(externalRequests,[],'no unsolicited third-party network requests');assert.deepEqual(errors,[]);
  console.log('NORMAL: denied WebGL diagnostics remain usable without a reset; no backup/API requests or uncaught page errors');
 }finally{for(const context of contexts)await context.close().catch(()=>{});if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
