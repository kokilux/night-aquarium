// Real normal/demo artifacts and synthetic saves in isolated browser contexts.
// No debug API, player data, shared preview backend or save reset is used.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,webkit}=require('playwright');
const {inspectLayout,resizeForLayout}=require('../fixtures/ui-layout.cjs');

(async()=>{
 const C=await import('../../catalog.js'),E=await import('../../engine.js');
 const {NORMAL_SAVE_KEY}=await import('../../app-profile.js');
 const {formatReference}=await import('../../size-classes.js');
 const root=path.resolve(__dirname,'../..'),now=Date.now(),errors=[],normalRequests=[];
 const output=path.join(root,'test-results','collection-progression');fs.mkdirSync(output,{recursive:true});
 const server=http.createServer((request,response)=>{
  const pathname=new URL(request.url,'http://test.invalid').pathname,profile=pathname.startsWith('/normal/')?'normal':pathname.startsWith('/demo/')?'demo':null;
  const file=profile?pathname.slice(profile.length+2)||'index.html':'';
  if(!profile||!['GET','HEAD'].includes(request.method)||!['index.html','sw.js','manifest.webmanifest'].includes(file)){response.writeHead(404).end();return;}
  response.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':'text/html; charset=utf-8','Cache-Control':'no-store'});
  response.end(fs.readFileSync(path.join(root,profile==='normal'?'app-dist':'.',file)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,engine=process.env.BROWSER_ENGINE||'chromium';
 assert.ok(['chromium','webkit'].includes(engine));
 let browser,navAudits=0;
 function fresh(intro=false){
  const seed=E.createInitial(now);seed.started=true;seed.settings.demo=seed.settings.demo_showcase=false;
  seed.settings.bgm=seed.settings.sfx=false;seed.settings.text_size='larger';
  seed.release_profile={id:'normal-v1',first_exploration_available:intro};return seed;
 }
 async function open(seed,profile='normal',{clock=false}={}){
  const context=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:'block',locale:'ja-JP',reducedMotion:'reduce'}),page=await context.newPage();
  page.setDefaultTimeout(12_000);page.on('pageerror',error=>errors.push(error.message));
  if(profile==='normal')page.on('request',request=>normalRequests.push(request.url()));
  if(clock)await page.clock.install({time:now});else await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(({seed,key})=>{
   if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
  },{seed,key:profile==='normal'?NORMAL_SAVE_KEY:E.SAVE_KEY});
  await page.goto(origin+'/'+profile+'/');await page.locator('[data-action=start]').click();await page.locator('.room-grid').waitFor();
  return {page,context};
 }
 const go=(page,screen)=>page.locator(`.nav-item[data-screen=${screen}]`).click();
 const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),NORMAL_SAVE_KEY);
 const values=locator=>locator.evaluateAll(items=>items.map(item=>item.value));
 const roomIds=locator=>locator.evaluateAll(items=>items.map(item=>item.dataset.room));
 async function checkRoomChoices(page,state){
  const rooms=E.availableRooms(state).map(r=>r.id),tanks=E.availableTanks(state).map(r=>r.id);
  await go(page,'home');assert.deepEqual(await roomIds(page.locator('.room-card')),rooms);
  assert.equal(await page.locator('.room-card.locked,.home-guide,[data-action=open-light],[data-action=set-light]').count(),0);
  assert.deepEqual(await roomIds(page.locator('.breeding-tank-list [data-room]')),state.breeding_tanks.filter(t=>tanks.includes(t.id)).map(t=>t.id));
  await go(page,'dex');assert.deepEqual(await values(page.locator('#dex-habitat-select option')),['すべて',...rooms]);
  assert.deepEqual(await values(page.locator('#dex-sort-select option')),['number','name','found']);
  if(rooms.length){
   await go(page,'home');await page.locator('[data-action=open-breeding-create]').click();
   assert.deepEqual(await page.locator('[data-action=create-breeding]').evaluateAll(items=>items.map(item=>item.dataset.habitat)),rooms);
   await page.locator('.sheet-close').click();await page.locator(`.room-card[data-room="${rooms[0]}"]`).click();
   assert.deepEqual(await roomIds(page.locator('.room-switch-chip')),tanks);
  }else{await go(page,'home');assert.equal(await page.locator('.breeding-home').count(),0);}
 }
 async function importState(page,state){
  await go(page,'settings');await page.locator('#save-import-file').setInputFiles({name:'synthetic-progression.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});
  await page.locator('[data-action=commit-import]').click();
 }
 async function checkExplore(page,state){
  await go(page,'explore');
  if(await page.locator('[data-action=journey-home]').count())await page.locator('[data-action=journey-home]').click();
  assert.deepEqual(await page.locator('[data-action=explore-start]').evaluateAll(items=>items.map(item=>item.dataset.id)),C.DESTINATIONS.map(d=>d.id));
  for(const d of C.DESTINATIONS)assert.equal(await page.locator(`[data-action=explore-start][data-id="${d.id}"]`).isDisabled(),!E.canExplore(state,d.id)||!!state.exploration.active||state.exploration.stock<=0,d.id);
  assert.match(await page.locator('.director-progress-head strong').innerText(),new RegExp(`Lv\\.${E.directorLevel(state)}$`));
 }
 async function navLayout(page){
  assert.deepEqual(await inspectLayout(page),[]);
  const result=await page.locator('.bottom-nav').evaluate(nav=>{
   const buttons=[...nav.querySelectorAll('button')];
   return {active:buttons.filter(b=>b.getAttribute('aria-current')==='page').length,targets:buttons.map(b=>{
    const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {width:r.width,height:r.height,reachable:b===hit||b.contains(hit)};
   })};
  });
  assert.equal(result.active,1);assert.equal(result.targets.length,4);
  for(const target of result.targets){assert.ok(target.width>=44&&target.height>=44);assert.equal(target.reachable,true);}
  navAudits++;
 }
 try{
  browser=await ({chromium,webkit}[engine]).launch({headless:true,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const first=await open(fresh(true),'normal',{clock:true}),page=first.page;
  assert.equal(await page.locator('.room-card,.breeding-home,.home-guide').count(),0);
  assert.doesNotMatch(await page.locator('#app').innerText(),/はじめての[３3]ステップ|仲間に、会いにいこう。|03 なでる/);
  await page.screenshot({path:path.join(output,engine+'-new-home.png')});
  await checkRoomChoices(page,await saved(page));await checkExplore(page,await saved(page));
  assert.match(await page.locator('.first-journey-note').innerText(),/30秒/);
  assert.match(await page.locator('.director-progress').innerText(),/川.*Lv\.2.*あと10種/s);
  await page.screenshot({path:path.join(output,engine+'-explore-locked.png')});
  await page.locator('.pool-details summary').click();assert.match(await page.locator('.pool-copy').innerText(),/初回はマアジが100%/);
  await page.locator('[data-action=explore-start][data-id=coastal]').click();
  assert.equal(await page.locator('.nav-status').count(),1);let state=await saved(page);
  assert.equal(state.exploration.active.ends_at-state.exploration.active.started_at,30_000);
  await page.clock.fastForward(31_000);await page.locator('[data-action=ack-pending]').click();
  state=await saved(page);assert.equal(state.fish_instances[0].species_id,E.FIRST_EXPLORATION_SPECIES);
  assert.equal(await page.locator('.nav-status').count(),0);assert.equal(await page.locator('.home-guide,[data-action=open-light]').count(),0);
  await checkRoomChoices(page,state);assert.deepEqual(E.availableRooms(state).map(r=>r.id),['cold-sea']);
  const uid=state.fish_instances[0].uid;await page.reload();await page.locator('[data-action=start]').click();
  assert.equal((await saved(page)).fish_instances[0].uid,uid);await checkRoomChoices(page,await saved(page));
  await first.context.close();
  console.log('PROGRESSION: empty home, coastal-only first trip, 30s encounter, discovery opens room/breeding/filter together; UID survives reload');

  const milestones=await open(fresh()),m=milestones.page;
  for(const count of [9,10,19,20,29,30,39,40,59,60]){
   const seed=fresh();seed.exploration.has_explored=true;seed.dex.discovered=C.CATALOG.slice(0,count).map(sp=>sp.id);
   await importState(m,seed);await checkExplore(m,seed);await checkRoomChoices(m,seed);
  }
  await checkExplore(m,await saved(m));await m.screenshot({path:path.join(output,engine+'-explore-unlocked.png')});
  await go(m,'dex');await m.locator('#dex-habitat-select').selectOption(E.availableRooms(await saved(m))[0].id);
  await importState(m,fresh());await go(m,'dex');
  assert.equal(await m.locator('#dex-habitat-select').inputValue(),'すべて');assert.equal(await m.locator('.dex-cell').count(),296,'a stale room filter is cleared after importing less progress');
  await milestones.context.close();
  console.log('PROGRESSION: exact 9/10, 19/20, 29/30, 39/40, 59/60 gates; deep last; every room selector uses the same discovery rule');

  // Cross a milestone through a real returning trip, not just imported totals.
  const nine=fresh();nine.dex.discovered=C.CATALOG.filter(sp=>sp.id!==E.FIRST_EXPLORATION_SPECIES&&compatibleColdOnly(sp)).slice(0,9).map(sp=>sp.id);
  function compatibleColdOnly(sp){const rooms=C.compatibleRooms(sp);return rooms.length===1&&rooms[0]==='cold-sea';}
  assert.equal(nine.dex.discovered.length,9);assert.ok(E.startExplore(nine,'coastal',now).ok);
  const crossing=await open(nine,'normal',{clock:true}),c=crossing.page;await go(c,'explore');
  await c.clock.fastForward(C.DESTINATIONS.find(d=>d.id==='coastal').time+1000);
  await c.locator('[data-action=ack-pending]').click();
  while(await c.locator('[data-action=ack-pending]').count())await c.locator('[data-action=ack-pending]').click();
  assert.equal(E.currentDiscoveredCount(await saved(c)),10);await checkExplore(c,await saved(c));
  assert.equal(await c.locator('[data-action=explore-start][data-id=river]').isEnabled(),true);
  assert.match(await c.locator('.director-progress-head strong').innerText(),/Lv\.2/);await crossing.context.close();

  const old=fresh();old.exploration.has_explored=true;old.tank.light='blue';
  const small=E.discover(old,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4);
  const deepId=C.idOfScientific('Macropinna microstoma'),deep=E.discover(old,deepId,'test',now,()=>.4);
  const whale=E.discover(old,C.idOfScientific('Balaenoptera musculus'),'test',now,()=>.4);
  const coldTank=E.createBreedingTank(old,'cold-sea','引き継いだ沿岸の仲間'),deepTank=E.createBreedingTank(old,'deep','引き継いだ深海の仲間');
  assert.ok(E.moveFish(old,small.uid,coldTank.id));assert.ok(E.moveFish(old,deep.uid,deepTank.id));
  const mate=E.invitePartner(old,deep.uid,now,()=>.4);assert.ok(mate.ok);
  old.breeding_tanks.push({id:'breed:reef:1',habitat:'reef',name:'未解放の空き水槽'});
  for(const fish of old.fish_instances){fish.size=1.123456789;fish.growth=50;}
  E.refreshBreeding(old,now,()=>.4);old.dex.discovered=[];old.pending=[];
  old.exploration.active={destination:'deep',started_at:now,ends_at:now+6*E.HOUR,first:false,demo:false};
  const resumed=await open(old),r=resumed.page;await checkRoomChoices(r,old);
  assert.equal(await r.locator('[data-room="breed:reef:1"]').count(),0);
  await go(r,'home');assert.deepEqual(await roomIds(r.locator('.breeding-tank-list [data-room]')),[coldTank.id,deepTank.id]);
  const units=new Set();
  for(const room of [coldTank.id,'large-cold-sea']){
   await r.locator(`[data-action=quick-room][data-room="${room}"],.room-card[data-room="${room}"]`).first().click();
   await r.locator('[data-action=open-size-compare]').click();
   const expected=old.fish_instances.filter(f=>E.displayRoom(f)===room).map(f=>formatReference(C.BY_ID[f.species_id].referenceCm*f.size));
   const labels=await r.locator('.compare-info>small').allTextContents();assert.equal(labels.length,expected.length);
   for(const [i,label] of labels.entries()){assert.ok(label.endsWith('約 '+expected[i]),label);assert.match(expected[i],/^\d+(?:\.\d{1,2})?(cm|m)$/);units.add(expected[i].endsWith('cm')?'cm':'m');}
   await r.screenshot({path:path.join(output,engine+'-size-'+(room===coldTank.id?'cm':'m')+'.png')});
   await r.locator('.sheet-close').click();await go(r,'home');
  }
  assert.deepEqual([...units].sort(),['cm','m']);
  assert.ok(old.fish_instances.some(f=>f.uid===whale.uid));
  await r.locator(`.breeding-tank-list [data-room="${coldTank.id}"]`).click();
  await r.locator('[data-action=open-collection]').click();await r.locator('.collection-subject[data-action=fish]').first().click();
  await r.locator('[data-action=move-dialog]').click();
  assert.deepEqual(await roomIds(r.locator('.move-option')),['cold-sea',coldTank.id]);await r.locator('.sheet-close').click();
  state=await saved(r);assert.deepEqual(state.fish_instances,old.fish_instances);assert.deepEqual(state.exploration.active,old.exploration.active);assert.deepEqual(state.breeding.timers,old.breeding.timers);assert.deepEqual(state.breeding_tanks,old.breeding_tanks);assert.equal(state.tank.light,'blue');
  await checkExplore(r,state);assert.match(await r.locator('.director-progress-head strong').innerText(),/Lv\.1/);
  await r.locator('[data-action=journey-watch]').click();assert.match(await r.locator('.journey-heading').innerText(),/深海/);
  await resumed.context.close();
  console.log('PROGRESSION: occupied legacy rooms remain reachable; empty locked breeding tank is retained but hidden; pending deep trip/timers/light/individual sizes unchanged; cm and m have <=2 decimals');

  const layout=await open(fresh(true)),p=layout.page;
  for(const text of ['normal','large','larger']){
   await go(p,'settings');await p.locator(`[data-action=set-setting][data-key=text_size][data-value=${text}]`).click();
   for(const viewport of [{width:320,height:640},{width:1280,height:900},{width:844,height:390}]){
    await resizeForLayout(p,viewport);
    for(const screen of ['home','explore','dex','settings']){await go(p,screen);await navLayout(p);}
   }
  }
  await p.locator('.nav-item[data-screen=dex]').focus();await p.keyboard.press('Enter');assert.ok(await p.locator('#dex-search').isVisible());
  await p.screenshot({path:path.join(output,engine+'-menu-landscape.png')});await layout.context.close();
  const showcase=E.createInitial(now),demo=await open(showcase,'demo');
  assert.equal(await demo.page.locator('.room-card').count(),14);await go(demo.page,'explore');
  assert.equal(await demo.page.locator('[data-action=explore-start]:enabled').count(),6);assert.match(await demo.page.locator('.director-progress-head strong').innerText(),/Lv\.1/);
  assert.equal(await demo.page.locator('.home-guide,[data-action=open-light]').count(),0);await demo.context.close();
  assert.deepEqual(errors,[]);assert.ok(!normalRequests.some(url=>url.includes('__yoru')));
  console.log(`PROGRESSION: ${engine}, ${navAudits} page/viewport/text navigation audits; 44px targets, single current item, keyboard activation, no checklist/light UI; demo showcase still opens all 14 rooms/6 destinations without level rewards`);
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
