// Real built UIs, isolated synthetic saves, and deliberately denied WebGL.
// Tests follow the saved UID/page rather than instance order or a debug API.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,webkit}=require('playwright');

(async()=>{
 const E=await import('../../engine.js'),C=await import('../../catalog.js'),T=await import('../../save-transfer.js');
 const {NORMAL_SAVE_KEY}=await import('../../app-profile.js');
 const root=path.resolve(__dirname,'../..'),now=Date.now(),errors=[],normalRequests=[];
 const output=path.join(root,'test-results','reward-navigation');fs.mkdirSync(output,{recursive:true});
 const server=http.createServer((request,response)=>{
  const pathname=new URL(request.url,'http://test.invalid').pathname,profile=pathname.startsWith('/normal/')?'normal':pathname.startsWith('/demo/')?'demo':null;
  const file=profile?pathname.slice(profile.length+2)||'index.html':'';
  if(!profile||!['GET','HEAD'].includes(request.method)||!['index.html','sw.js','manifest.webmanifest'].includes(file)){response.writeHead(404).end();return;}
  response.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':'text/html; charset=utf-8','Cache-Control':'no-store'});
  response.end(fs.readFileSync(path.join(root,profile==='normal'?'app-dist':'.',file)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,engine=process.env.BROWSER_ENGINE||'chromium';
 assert.ok(['chromium','webkit'].includes(engine));let browser;
 const key=profile=>profile==='normal'?NORMAL_SAVE_KEY:E.SAVE_KEY;
 function fresh(profile='normal'){
  const s=E.createInitial(now);s.started=true;s.settings.demo=profile==='demo';s.settings.demo_showcase=false;
  s.settings.bgm=s.settings.sfx=false;s.release_profile={id:'normal-v1',first_exploration_available:false};return s;
 }
 function separated(profile,room='cold-sea',species=E.FIRST_EXPLORATION_SPECIES){
  const s=fresh(profile),a=E.discover(s,species,'test',now,()=>.4,room),b=E.discover(s,species,'test',now,()=>.4,room);
  E.addTankPage(s,room);E.addTankPage(s,room);assert.ok(E.assignFishPage(s,b.uid,room,2));E.setActivePage(s,room,0);
  s.fish_instances[0].care.satiety=100;s.fish_instances[1].care.satiety=10;s.pending=[];
  return {s,a,b};
 }
 async function open(seed,profile='normal'){
  assert.ok(T.prepareImport(seed,now).ok,'synthetic input must pass the real import validator');
  const context=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:'block',locale:'ja-JP',reducedMotion:'reduce'}),page=await context.newPage();
  page.setDefaultTimeout(12_000);page.on('pageerror',error=>errors.push(error.message));
  if(profile==='normal')page.on('request',request=>normalRequests.push(request.url()));
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(({seed,key})=>{
   if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
  },{seed,key:key(profile)});
  await page.goto(origin+'/'+profile+'/');await page.locator('[data-action=start]').click();await page.locator('.room-grid').waitFor();
  return {page,context};
 }
 const saved=(page,profile='normal')=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key(profile));
 const go=(page,screen)=>page.locator(`.nav-item[data-screen=${screen}]`).click();
 async function assertTarget(page,uid,room,pageNumber=3){
  assert.equal(await page.locator('#room-scene').getAttribute('data-room'),room);
  assert.equal(await page.locator('.tank-pagination>span').innerText(),`${pageNumber} / 3`);
  assert.deepEqual(await page.locator('.fish-list .fish-chip').evaluateAll(items=>items.map(item=>item.dataset.uid)),[uid]);
 }
 try{
  browser=await ({chromium,webkit}[engine]).launch({headless:true,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  for(const profile of ['normal','demo']){
   const welcome=separated(profile);welcome.s.welcome_back={since:now-E.HOUR,at:now,items:[{kind:'growth',uid:welcome.b.uid,stage:1}]};
   let {page,context}=await open(welcome.s,profile);
   await page.locator(`.welcome-item[data-uid="${welcome.b.uid}"]`).click();await assertTarget(page,welcome.b.uid,'cold-sea');
   assert.deepEqual((await saved(page,profile)).fish_instances,welcome.s.fish_instances,'navigation does not alter individuals');
   assert.deepEqual((await saved(page,profile)).tank_views['cold-sea'].pages,welcome.s.tank_views['cold-sea'].pages,'custom placement is not repacked');
   await context.close();

   for(const type of ['discovery','birth']){
    const pending=separated(profile);pending.s.pending=[{type,result:{ok:true,type:'fish',id:E.FIRST_EXPLORATION_SPECIES,uid:pending.b.uid}}];
    ({page,context}=await open(pending.s,profile));await page.locator('[data-action=ack-pending][data-route=tank]').click();
    await assertTarget(page,pending.b.uid,'cold-sea');assert.deepEqual((await saved(page,profile)).pending,[]);await context.close();
   }

   const estuarySpecies=C.CATALOG.find(sp=>sp.water==='fresh'&&C.compatibleRooms(sp).includes('estuary-north'));
   const care=separated(profile,'estuary-north',estuarySpecies.id);({page,context}=await open(care.s,profile));
   const suggestion=page.locator('[data-action=suggestion-care]');assert.equal(await suggestion.getAttribute('data-water'),'brackish');
   await suggestion.click();await assertTarget(page,care.b.uid,'estuary-north');
   assert.equal(await page.locator('#room-scene').getAttribute('data-water'),'brackish');
   await page.locator('[data-action=feed]').click();const fed=await saved(page,profile);
   assert.equal(fed.daily.fed_by_tank['estuary-north:brackish'],1);
   assert.equal(fed.fish_instances.find(f=>f.uid===care.a.uid).care.satiety,100,'a fish on a different page was not fed');
   assert.equal(fed.fish_instances.find(f=>f.uid===care.b.uid).care.satiety,45,'the hungry target was fed on its own page');
   await page.screenshot({path:path.join(output,engine+'-'+profile+'-care-page.png')});await context.close();

   const sorting=fresh(profile),species=[180,5,90].map(number=>C.CATALOG.find(sp=>sp.number===number));sorting.dex.discovered=species.map(sp=>sp.id);
   ({page,context}=await open(sorting,profile));await go(page,'dex');await page.locator('#dex-status-select').selectOption('known');await page.locator('#dex-sort-select').selectOption('found');
   assert.deepEqual(await page.locator('.dex-cell').evaluateAll(items=>items.map(item=>item.dataset.id)),species.map(sp=>sp.id));
   assert.deepEqual(await page.locator('.dex-cell .number').allTextContents(),['180','005','090'],'sorting never renumbers the dex');
   await page.locator('#dex-search').fill('No.180');assert.equal(await page.locator('.dex-cell .number').innerText(),'180');
   await page.locator('[data-action=clear-dex-search]').click();await page.locator('#dex-sort-select').selectOption('number');
   assert.deepEqual(await page.locator('.dex-cell .number').allTextContents(),['005','090','180']);await context.close();
   console.log(`GUIDANCE: ${profile}, welcome/discovery/birth target assigned page 3; estuary uses exhibit water and feeds only the hungry page; chronological sort preserves display numbers`);
  }

  const archived=fresh();archived.tutorial.discover=true;archived.dex.discovered=['retired_daily_browser'];
  archived.fish_instances=[{uid:'archived_daily_browser',species_id:'retired_daily_browser',room:'current',growth:11}];
  let {page,context}=await open(archived);await page.locator('[data-action=today]').click();
  await page.locator('[data-action=ack-pending][data-route=tank]').waitFor();let result=await saved(page);
  assert.equal(result.daily.today_fish_claimed,true);assert.equal(result.fish_instances.length,2);assert.equal(result.fish_instances[1].species_id,E.FIRST_EXPLORATION_SPECIES);
  assert.deepEqual(result.fish_instances[0],archived.fish_instances[0]);await context.close();

  const full=fresh();full.fish_instances=Array.from({length:T.MAX_SAVED_INSTANCES},(_,i)=>({uid:'capacity_browser_'+i,species_id:'retired_capacity_browser',room:'current',growth:0}));
  assert.ok(E.startExplore(full,'coastal',now-4*E.HOUR).ok);
  ({page,context}=await open(full));
  assert.match(await page.locator('[role=dialog] .modal-copy').innerText(),/4,096/);
  assert.equal(await page.locator('[data-action=ack-pending]').getAttribute('data-route'),'');
  await page.locator('[data-action=ack-pending]').click();result=await saved(page);
  assert.deepEqual(result.fish_instances,full.fish_instances);assert.equal(result.materials,1);assert.equal(result.dex.discovered.length,0);assert.ok(T.prepareImport(result,now).ok);
  await go(page,'settings');const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=export-current]').click()]);
  const exported=JSON.parse(fs.readFileSync(await download.path(),'utf8'));assert.ok(T.prepareImport(exported,now).ok);assert.deepEqual(exported.fish_instances,full.fish_instances);
  await page.reload();await page.locator('[data-action=start]').click();result=await saved(page);assert.deepEqual(result.fish_instances,full.fish_instances);assert.equal(result.materials,1);
  await context.close();
  assert.deepEqual(errors,[]);assert.ok(!normalRequests.some(url=>url.includes('__yoru')));
  console.log(`GUIDANCE: ${engine}, archive-only daily gift recovers; full normal trip becomes an explicit cube, all 4096 old UIDs survive export/reload; normal requests never contact the preview API`);
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
