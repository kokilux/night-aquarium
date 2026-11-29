// Supported save-schema upgrades, not a claim to run every historical release.
// Real current demo/normal artifacts, static synthetic fixtures and two origins.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const {supportedSaveCases,FIXTURE_TIME,assertSupportedMigration}=await import('../fixtures/supported-saves.mjs');
 const {PAGES_FILES}=await import('../../tools/package-pages.mjs'),{RELEASE_FILES}=await import('../../tools/build-release.mjs');
 const {NORMAL_SAVE_KEY}=await import('../../app-profile.js'),E=await import('../../engine.js');
 const root=path.resolve(__dirname,'../..'),requests=[];
 async function serve(directory,files){
  const allowed=new Set(files),server=http.createServer((req,res)=>{
   const file=new URL(req.url,'http://test.invalid').pathname.slice(1)||'index.html';requests.push({directory,file});
   if(!allowed.has(file)){res.writeHead(404).end();return;}
   const type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.json':'application/json'}[path.extname(file)]||'text/plain';
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(fs.readFileSync(path.join(directory,file)));
  });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return {server,url:`http://127.0.0.1:${server.address().port}/`};
 }
 const source=await serve(path.join(root,'dist'),PAGES_FILES),destination=await serve(path.join(root,'app-dist'),RELEASE_FILES);let browser;
 async function preparePage(context){
  const page=await context.newPage();await page.clock.install({time:FIXTURE_TIME});await page.clock.pauseAt(FIXTURE_TIME);return page;
 }
 async function start(page){await page.locator('[data-action=start]').click();await page.locator('.room-grid').waitFor();}
 async function acknowledge(page){for(let n=0;n<5&&await page.locator('[data-action=ack-pending]').count();n++)await page.locator('[data-action=ack-pending]').click();assert.equal(await page.locator('[data-action=ack-pending]').count(),0);}
 const settings=page=>page.locator('.nav-item[data-screen=settings]').click();
 async function download(page,action){const [file]=await Promise.all([page.waitForEvent('download'),page.locator(`[data-action=${action}]`).first().click()]);return fs.readFileSync(await file.path());}
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const fixture of await supportedSaveCases()){
   const context=await browser.newContext({serviceWorkers:'allow',acceptDownloads:true,viewport:{width:390,height:844}}),errors=[];
   try{
    context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
    await context.addInitScript(()=>{const native=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:native.call(this,type,...args);};});
    const old=await preparePage(context);await old.addInitScript(({origin,key,text})=>{if(location.origin===origin&&!sessionStorage.getItem('fixture-seeded')){localStorage.setItem(key,text);sessionStorage.setItem('fixture-seeded','1');}},{origin:new URL(source.url).origin,key:fixture.key,text:fixture.text});
    await old.goto(source.url);await old.evaluate(()=>navigator.serviceWorker.ready);await old.waitForFunction(()=>!!navigator.serviceWorker.controller);
    let state=await old.evaluate(()=>window.__game.getState());assertSupportedMigration(state,fixture);assert.equal(state.pending.length,fixture.state.pending.length);
    if(fixture.key!==E.SAVE_KEY)assert.equal(await old.evaluate(key=>localStorage.getItem(key),fixture.key),fixture.text);
    await start(old);await acknowledge(old);await settings(old);
    const original=await download(old,fixture.original?'export-'+fixture.original:'export-current');
    if(fixture.original)assert.deepEqual(JSON.parse(original),fixture.state);
    const portable=JSON.parse(await download(old,'export-current'));assertSupportedMigration(portable,fixture);assert.equal(portable.pending.length,0);
    await context.setOffline(true);await old.reload();await start(old);assertSupportedMigration(await old.evaluate(()=>window.__game.getState()),fixture);await context.setOffline(false);

    // No automatic cross-origin access: select a JSON file, cancel once, then
    // explicitly confirm replacing the independent normal game's local save.
    const normal=await preparePage(context);await normal.goto(destination.url);await start(normal);await settings(normal);
    const saved=()=>normal.evaluate(key=>JSON.parse(localStorage.getItem(key)),NORMAL_SAVE_KEY),raw=()=>normal.evaluate(key=>localStorage.getItem(key),NORMAL_SAVE_KEY);
    assert.equal((await saved()).fish_instances.length,0);const before=await raw();
    const upload=buffer=>normal.locator('#save-import-file').setInputFiles({name:fixture.file,mimeType:'application/json',buffer});
    await upload(original);await normal.locator('[data-action=close-modal]').first().click();assert.equal(await raw(),before);
    await upload(original);await normal.locator('[data-action=commit-import]').click();assertSupportedMigration(await saved(),fixture);assert.equal((await saved()).release_profile.first_exploration_available,false);
    const pending=(await saved()).pending.length;await acknowledge(normal);assert.equal((await saved()).pending.length,0);
    const after=await saved();assertSupportedMigration(after,fixture);assert.deepEqual(after.importRecovery.original.fish_instances,[]);
    await settings(normal);assertSupportedMigration(JSON.parse(await download(normal,'export-current')),fixture);
    await normal.evaluate(()=>navigator.serviceWorker.ready);await normal.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await context.setOffline(true);await normal.reload();await start(normal);assertSupportedMigration(await saved(),fixture);assert.equal((await saved()).pending.length,0,'read rewards are not replayed after offline reload');await settings(normal);
    await normal.locator('[data-action=restore-confirm]').click();await normal.locator('[data-action=restore-import]').click();assert.equal((await saved()).fish_instances.length,0);
    // Reading/exporting the source never changes its original older key.
    if(fixture.key!==E.SAVE_KEY)assert.equal(await old.evaluate(key=>localStorage.getItem(key),fixture.key),fixture.text);
    assert.deepEqual(errors,[]);console.log(`UPGRADE ${fixture.version}: supported local-key migration, ${pending} pending records, source JSON, explicit cross-origin normal import/cancel/undo, identities/timers/layouts and offline reload OK`);
   }finally{await context.close();}
  }
  assert.ok(!requests.some(request=>request.directory.endsWith('app-dist')&&request.file.includes('__yoru')));
 }finally{if(browser)await browser.close();await Promise.all([source,destination].map(({server})=>new Promise(resolve=>server.close(resolve))));}
})().catch(error=>{console.error(error);process.exitCode=1;});
