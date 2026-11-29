// Real generated demo/normal/atlas HTML, disposable contexts and synthetic
// saves only. WebGL is deliberately denied: this audits layout, not GPU quality.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,webkit}=require('playwright');
const {inspectLayout,settleLayout,resizeForLayout}=require('../fixtures/ui-layout.cjs');

(async()=>{
 const C=await import('../../catalog.js'),E=await import('../../engine.js');
 const {NORMAL_SAVE_KEY}=await import('../../app-profile.js');
 const {portableState,withRecovery}=await import('../../save-transfer.js');
 const root=path.resolve(__dirname,'../..'),now=Date.now(),failures=[],pageErrors=[];
 const output=path.join(root,'test-results','responsive-ui');fs.mkdirSync(output,{recursive:true});
 const views=[{width:320,height:640},{width:375,height:812},{width:430,height:900},{width:1280,height:900},{width:844,height:390}];
 const defaultView={width:390,height:844};
 const server=http.createServer((request,response)=>{
  const pathname=new URL(request.url,'http://test.invalid').pathname;
  const profile=['normal','demo','atlas'].find(p=>pathname.startsWith('/'+p+'/'));
  const file=profile?pathname.slice(profile.length+2)||'index.html':'';
  const allowed=profile==='atlas'?['DESIGN_GALLERY.html']:['index.html','manifest.webmanifest','sw.js'];
  if(!profile||!['GET','HEAD'].includes(request.method)||!allowed.includes(file)){response.writeHead(404).end();return;}
  const directory=profile==='normal'?'app-dist':'.';
  response.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':'text/html; charset=utf-8','Cache-Control':'no-store'});
  response.end(fs.readFileSync(path.join(root,directory,file)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const engine=process.env.BROWSER_ENGINE||'chromium';assert.ok(['chromium','webkit'].includes(engine));
 const browser=await ({chromium,webkit}[engine]).launch({headless:true,...(engine==='chromium'?{args:['--no-sandbox']}: {})});
 let audited=0,screenshots=0;
 function base(demo=false){
  const seed=E.createInitial(now);seed.started=true;seed.settings.demo=seed.settings.demo_showcase=demo;seed.settings.text_size='larger';
  seed.settings.bgm=seed.settings.sfx=false;seed.exploration.has_explored=true;
  seed.tutorial={explore:true,discover:true,pet:true};
  if(!demo)seed.release_profile={id:'normal-v1',first_exploration_available:false};
  return seed;
 }
 function populated(demo){
  const seed=base(demo);
  for(const [i,sp] of C.CATALOG.entries())E.discover(seed,sp.id,'test',now+i,()=>.4);
  const breeding=E.createBreedingTank(seed,'cold-sea','WWWWWWWWWWWWWWWWWWWWWWWW');
  const id=E.FIRST_EXPLORATION_SPECIES;
  for(const [i,room] of ['cold-sea','cold-sea',breeding.id,breeding.id].entries())E.discover(seed,id,'test',now+1000+i,()=>.4,room);
  for(const f of seed.fish_instances){f.growth=50;f.satiety=80;}
  const first=seed.fish_instances.find(f=>f.species_id===id);first.nickname='WWWWWWWWWWWW';
  seed.fish_instances.push({...structuredClone(first),uid:'ui-archived-only',species_id:'future_ui_layout_001',placed:false});
  seed.dex.discovered.push('future_ui_layout_001');
  seed.materials=25;seed.tank.inventory=['plants','rock','sand'];seed.tank.quantities={plants:5,rock:3,sand:3};
  E.ensureTankViews(seed);E.refreshBreeding(seed,now);seed.pending=[];
  return {seed:withRecovery(seed,base(demo),now),breeding,id,first};
 }
 async function pageWith(seed,profile,{remote=null}={}){
  const context=await browser.newContext({viewport:defaultView,serviceWorkers:'block',locale:'ja-JP',reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(12_000);page.on('pageerror',error=>pageErrors.push(error.message));
  await page.clock.setFixedTime(new Date(now));
  if(remote)await page.route('**/__yoru/preview-save',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({exists:true,revision:2,savedAt:now,state:remote})}));
  await page.addInitScript(({seed,key})=>{
   localStorage.setItem(key,JSON.stringify(seed));
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
  },{seed,key:profile==='normal'?NORMAL_SAVE_KEY:E.SAVE_KEY});
  await page.goto(origin+'/'+profile+'/');await page.locator('[data-action=start]').waitFor();
  return {page,context};
 }
 async function audit(page,label,sizes=views){
  for(const viewport of sizes){
   await resizeForLayout(page,viewport);
   const issues=await inspectLayout(page);audited++;
   const close=page.locator('.sheet.has-close .sheet-close');
   if(await close.count()&&[320,844].includes(viewport.width)){
    const sheet=page.locator('.sheet'),scroll=await sheet.evaluate(el=>el.scrollTop);
    await sheet.evaluate(el=>{el.scrollTop=el.scrollHeight;});await settleLayout(page);
    const reachable=await close.evaluate(el=>{
     const r=el.getBoundingClientRect(),sheet=el.closest('.sheet').getBoundingClientRect();
     const target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
     return r.top>=sheet.top-1&&r.bottom<=sheet.bottom+1&&(target===el||el.contains(target));
    });
    if(!reachable)issues.push({kind:'unreachable-sticky-close'});
    await sheet.evaluate((el,scroll)=>{el.scrollTop=scroll;},scroll);
   }
   if(issues.length){
    failures.push({label,viewport,issues});
    if(screenshots++<6)await page.screenshot({path:path.join(output,`${label.replace(/[^a-z0-9-]/g,'-')}-${viewport.width}.png`)});
   }
  }
  await resizeForLayout(page,defaultView);
 }
 async function go(page,screen){await page.locator(`.nav-item[data-screen=${screen}]`).click();}
 async function close(page){await page.locator('.sheet-close').click();}
 async function importDialog(page,seed){
  await page.locator('#save-import-file').setInputFiles({name:'synthetic-backup-'+('W'.repeat(120))+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(portableState(seed)))});
  await page.locator('[data-action=commit-import]').waitFor();
 }
 try{
  for(const profile of ['normal','demo']){
   const {seed,breeding,id,first}=populated(profile==='demo'),{page,context}=await pageWith(seed,profile);
   await audit(page,profile+'-title');await page.locator('[data-action=start]').click();
   await audit(page,profile+'-home');
   await page.locator('[data-action=material-info]').click();await audit(page,profile+'-material');await close(page);
   await page.locator('[data-action=open-breeding-create]').click();await audit(page,profile+'-breeding-create');await close(page);
   for(const room of C.ROOMS){
    await page.locator(`.room-card[data-room="${room.id}"]`).click();await audit(page,profile+'-tank-'+room.id);
    await go(page,'home');
   }
   await page.locator(`.breeding-tank-list [data-room="${breeding.id}"]`).first().click();
   await page.locator('[data-action=breed-panel]').click();await audit(page,profile+'-breeding-pairs');await go(page,'home');
   await page.locator('.room-card[data-room=cold-sea]').click();
   await page.locator('[data-action=view-mode][data-mode=follow]').click();await audit(page,profile+'-follow');
   await page.locator('[data-action=toggle-food-picker]').click();await audit(page,profile+'-food-picker');
   for(const food of ['auto','plankton','insects','seafood','plants','special']){
    const control=page.locator(`[data-action=select-food][data-food="${food}"]`);
    if(await control.count()){await control.click();await audit(page,profile+'-food-'+food,[views[0],views[3]]);}
   }
   await page.locator('[data-action=open-collection]').click();await audit(page,profile+'-collection');
   await page.locator('.collection-subject[data-action=fish]').first().click();await audit(page,profile+'-individual');
   await page.locator('.species-fold summary').click();await audit(page,profile+'-individual-facts');
   await page.locator('[data-action=move-dialog]').click();await audit(page,profile+'-move');await close(page);
   await page.locator('[data-action=decor]').click();await audit(page,profile+'-decor');
   await page.locator('[data-action=layout]').click();await audit(page,profile+'-layout');await close(page);
   await page.locator('[data-action=open-size-compare]').click();await audit(page,profile+'-size-compare');await close(page);
   await go(page,'dex');
   await page.locator('[data-action=moments]').first().click();await audit(page,profile+'-moments');await close(page);
   const numbers=await page.locator('.dex-cell .number').allTextContents();
   assert.deepEqual(numbers,C.DEX_CATALOG.map(sp=>String(sp.number).padStart(3,'0')));
   await audit(page,profile+'-dex');
   for(const sort of ['number','name','found']){
    await page.locator('#dex-sort-select').selectOption(sort);
    await page.locator('#dex-search').fill(String(C.BY_ID[id].number));
    assert.equal(await page.locator('.dex-cell').getAttribute('data-id'),id);
    assert.equal(await page.locator('.dex-cell .number').innerText(),String(C.BY_ID[id].number).padStart(3,'0'));
    await audit(page,profile+'-dex-'+sort,[views[0],views[3]]);
   }
   await page.locator('.dex-cell').click();await audit(page,profile+'-species');
   assert.equal(await page.locator('.detail-number').innerText(),'NO. '+String(C.BY_ID[id].number).padStart(3,'0'));
   await page.locator(`.roster-item[data-uid="${first.uid}"]`).click();
   assert.equal(await page.locator('.detail-number').innerText(),'NO. '+String(C.BY_ID[id].number).padStart(3,'0'));
   // The 3D long-press opens this roster; reuse its existing back route without
   // adding a debug API or depending on GPU hit-testing in a layout-only suite.
   await page.evaluate(id=>{const b=document.createElement('button');b.dataset.action='back-roster';b.dataset.id=id;document.querySelector('.sheet').append(b);b.click();},id);
   await audit(page,profile+'-roster');await close(page);
   await go(page,'explore');await audit(page,profile+'-explore');
   await page.locator('.pool-details').evaluateAll(elements=>elements.forEach(el=>{el.open=true;}));await audit(page,profile+'-explore-pools');
   await page.locator('[data-action=explore-start][data-id=coastal]').click();await audit(page,profile+'-journey');
   await page.locator('[data-action=journey-home]').click();await audit(page,profile+'-explore-active');
   await go(page,'settings');await page.locator('.archive-box').evaluateAll(elements=>elements.forEach(el=>{el.open=true;}));
   await audit(page,profile+'-settings');
   await page.locator('[data-action=graphics-info]').click();await audit(page,profile+'-graphics');await close(page);
   if(profile==='normal'){await page.locator('[data-action=data-policy]').click();await audit(page,'normal-privacy');await close(page);}
   await page.locator('[data-action=reset-confirm]').click();await audit(page,profile+'-reset-confirm');await close(page); // NEVER reset.
   await importDialog(page,seed);await audit(page,profile+'-import-confirm');await close(page); // NEVER replace here.
   await page.locator('[data-action=restore-confirm]').click();await audit(page,profile+'-restore-confirm');await close(page); // NEVER restore.
   // Exercise the actual settings control, rather than only overriding CSS.
   for(const value of ['normal','large']){
    await page.locator(`[data-action=set-setting][data-key=text_size][data-value=${value}]`).click();await audit(page,profile+'-settings-'+value);
    for(const screen of ['home','dex','explore']){await go(page,screen);await audit(page,profile+'-'+screen+'-'+value,[views[0],views[3]]);}
    await go(page,'home');await page.locator('.room-card[data-room=cold-sea]').click();await audit(page,profile+'-tank-'+value,[views[0],views[3]]);await go(page,'settings');
   }
   await context.close();
   console.log(`UI: ${profile} all screens, 14 rooms, breeding, detail/roster, controls and save confirmations audited`);
  }
  const empty=base(false),unknown=await pageWith(empty,'normal');
  await unknown.page.locator('[data-action=start]').click();await audit(unknown.page,'normal-new-home');
  assert.equal(await unknown.page.locator('.room-card').count(),0);assert.equal(await unknown.page.locator('.breeding-home').count(),0);
  await go(unknown.page,'explore');await audit(unknown.page,'normal-new-explore');
  assert.equal(await unknown.page.locator('[data-action=explore-start]:enabled').count(),1);
  await go(unknown.page,'dex');await unknown.page.locator('#dex-search').fill('001');await unknown.page.locator('.dex-cell').click();await audit(unknown.page,'normal-undiscovered-species');
  assert.match(await unknown.page.locator('.sheet').innerText(),/まだ出会っていない/);await close(unknown.page);
  await unknown.page.locator('#dex-search').fill('not-a-known-species');await audit(unknown.page,'normal-empty-search');
  assert.equal(await unknown.page.locator('.dex-cell').count(),0);await unknown.context.close();

  const remembered=base(false);remembered.dex.discovered=[E.FIRST_EXPLORATION_SPECIES];
  const quiet=await pageWith(remembered,'normal');await quiet.page.locator('[data-action=start]').click();
  await quiet.page.locator('.room-card[data-room=cold-sea]').click();await audit(quiet.page,'normal-empty-tank');await quiet.context.close();

  // A UI-only synthetic read response, not an authentication or backup test.
  const local=base(true),remote=base(true);remote.materials=7;
  const conflict=await pageWith(local,'demo',{remote});
  await conflict.page.locator('[data-action=backup-conflict]').first().click();await audit(conflict.page,'demo-backup-conflict');await conflict.context.close();

  // Both a normal fish notification and a long aggregated notification.
  for(const summary of [false,true]){
   const seed=base(false),result=E.discover(seed,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4);
   seed.pending=summary?[{type:'summary',count:9876,counts:{birth:1234,discovery:8642}}]:[{type:'discovery',result}];
   const item=await pageWith(seed,'normal');await item.page.locator('[data-action=start]').click();await item.page.locator('[data-action=ack-pending]').waitFor();await audit(item.page,summary?'normal-pending-summary':'normal-pending-fish');await item.context.close();
  }
  const atlasContext=await browser.newContext({viewport:defaultView,locale:'ja-JP',serviceWorkers:'block'}),atlas=await atlasContext.newPage();atlas.on('pageerror',error=>pageErrors.push(error.message));
  await atlas.goto(origin+'/atlas/DESIGN_GALLERY.html');await audit(atlas,'atlas',[...views,{width:768,height:1024}]);
  assert.deepEqual(await atlas.locator('.card-top>span:first-child').allTextContents(),C.DEX_CATALOG.map(sp=>String(sp.number).padStart(3,'0')));
  assert.match(await atlas.locator('[data-kind=environment]').innerText(),/14/);
  for(const query of ['1','００１','No. 1']){
   await atlas.locator('#search').fill(query);assert.equal(await atlas.locator('.card').count(),1);
   await atlas.locator('.card').click();assert.match(await atlas.locator('#detail-over').innerText(),/^NO\. 001/);await audit(atlas,'atlas-detail');
   await atlas.locator('.dialog').evaluate(el=>{el.scrollTop=el.scrollHeight;});await settleLayout(atlas);
   assert.ok(await atlas.locator('#close').evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el;}));await atlas.locator('#close').click();
  }
  await atlas.locator('#search').fill('');await atlas.locator('#size').selectOption('environment');await audit(atlas,'atlas-filtered');await atlasContext.close();
  fs.writeFileSync(path.join(output,'layout-findings.json'),JSON.stringify(failures,null,2));
  for(const finding of failures)console.error(finding.label,finding.viewport,finding.issues);
  assert.deepEqual(pageErrors,[],'no uncaught errors in audited pages');
  assert.deepEqual(failures,[],'no hidden panel overflow, overlapping controls or unreachable close buttons');
  console.log(`UI: ${engine}, ${audited} viewport/state checks passed (320/375/430/1280px + landscape; all three text sizes; demo, normal and atlas)`);
 }finally{
  for(const context of browser.contexts())await context.close();await browser.close();await new Promise(resolve=>server.close(resolve));
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
