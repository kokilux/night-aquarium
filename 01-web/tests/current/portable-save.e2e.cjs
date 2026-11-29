// Cross-engine UI/local-save smoke on the real normal artifact, using synthetic data.
// WebGL is deliberately denied here; GPU/rendering acceptance belongs to separate tests.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const playwright=require('playwright');
(async()=>{
 const engine=process.env.BROWSER_ENGINE||'chromium';assert.ok(['chromium','webkit'].includes(engine));
 const E=await import('../../engine.js'),{NORMAL_SAVE_KEY:key}=await import('../../app-profile.js'),{RELEASE_FILES}=await import('../../tools/build-release.mjs');
 const root=path.resolve(__dirname,'../..'),dist=path.join(root,'app-dist'),allowed=new Set(RELEASE_FILES),now=Date.now(),errors=[],requests=[];
 const seed=E.createInitial(now);seed.started=true;seed.settings.demo=seed.settings.demo_showcase=false;seed.settings.text_size='larger';
 const result=E.discover(seed,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4);seed.fish_instances[0].nickname='移行したマアジ';seed.exploration.has_explored=true;E.startExplore(seed,'coastal',now);seed.pending=[{type:'summary',counts:{birth:510}}];
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://test.invalid');requests.push(url.pathname);
  if(!url.pathname.startsWith('/normal/')){res.writeHead(404).end();return;}
  const file=url.pathname.slice('/normal/'.length)||'index.html';if(!allowed.has(file)){res.writeHead(404).end();return;}
  const type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.json':'application/json'}[path.extname(file)];
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(fs.readFileSync(path.join(dist,file)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser,page;
 try{
  browser=await playwright[engine].launch({headless:true,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const context=await browser.newContext({viewport:{width:320,height:740},serviceWorkers:'block',acceptDownloads:true});page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.clock.install({time:now});await page.clock.pauseAt(now);
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
  const start=async()=>{await page.locator('[data-action=start]').click();await page.locator('.room-grid').waitFor();};
  const settings=()=>page.locator('.nav-item[data-screen=settings]').click();
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const upload=state=>page.locator('#save-import-file').setInputFiles({name:'synthetic-normal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});
  await page.goto(`http://127.0.0.1:${server.address().port}/normal/`);await start();assert.equal(await page.locator('.home-guide').count(),0);assert.equal(await page.locator('.room-card').count(),0);assert.ok(await page.locator('.exhibit-empty').isVisible());await settings();
  const before=await page.evaluate(key=>localStorage.getItem(key),key),bad=structuredClone(seed);bad.tank_views=['malformed'];await upload(bad);
  await page.locator('.transfer-notice').waitFor();assert.equal(await page.locator('[data-action=commit-import]').count(),0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);
  for(const [destination,duration] of [['coastal',3*E.HOUR],['deep',3*E.HOUR],['deep',6*E.HOUR-1],['reef',3*E.HOUR]]){
   const shortened=structuredClone(seed);shortened.exploration.active.destination=destination;shortened.exploration.active.ends_at=shortened.exploration.active.started_at+duration;await upload(shortened);
   assert.match(await page.locator('.transfer-notice').innerText(),/短縮タイマー/);assert.equal(await page.locator('[data-action=commit-import]').count(),0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);
  }
  await upload(seed);await page.locator('[data-action=commit-import]').click();assert.match(await page.locator('.modal-heading').innerText(),/たくさんのできごと/);assert.match(await page.locator('.modal-copy').innerText(),/510件/);await page.locator('[data-action=ack-pending]').click();
  assert.equal((await saved()).fish_instances[0].uid,result.uid);assert.deepEqual((await saved()).exploration.active,seed.exploration.active);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
  await page.reload();await start();await settings();assert.equal((await saved()).fish_instances[0].nickname,'移行したマアジ');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=export-current]').first().click()]);const portable=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
  assert.equal(portable.fish_instances[0].uid,result.uid);assert.equal(portable.importRecovery,undefined);assert.deepEqual(portable.exploration.active,seed.exploration.active);
  await page.locator('[data-action=restore-confirm]').click();await page.locator('[data-action=restore-import]').click();assert.equal((await saved()).fish_instances.length,0);
  assert.ok(!requests.some(url=>url.includes('__yoru')));assert.deepEqual(errors,[]);
  console.log(`${engine.toUpperCase()}: 320px large text, malformed import refusal, summary UI, confirm/import, UID/timer preservation, reload, export and undo OK (fallback graphics; not device/GPU certification)`);
 }catch(error){if(page){fs.mkdirSync(path.join(root,'test-results'),{recursive:true});await page.screenshot({path:path.join(root,'test-results',engine+'-smoke-failure.png')}).catch(()=>{});}throw error;}
 finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
