// Loaded only by the disposable browser-test runner, never by shipped HTML.
// No storage dump, response bodies, request headers, URL queries or fragments.
const fs=require('node:fs'),path=require('node:path');
const directory=process.env.YORU_DIAGNOSTICS_DIR;
if(directory){
 fs.mkdirSync(directory,{recursive:true});
 const log=message=>{try{fs.appendFileSync(path.join(directory,'browser.log'),message+'\n');}catch{ /* Keep the test's real result. */ }};
 const publicURL=value=>{try{const url=new URL(value);return url.origin+url.pathname;}catch{return '(unavailable)';}};
 let contexts=0,pages=0;
 const instrumented=new WeakSet();
 function watchPage(page,contextId){
  if(instrumented.has(page))return;instrumented.add(page);const id=++pages;page.yoruDiagnosticId=id;
  page.on('pageerror',error=>log(`context ${contextId} page ${id} error: ${error.message}`));
  page.on('crash',()=>log(`context ${contextId} page ${id} crashed`));
  page.on('console',message=>{if(['warning','error'].includes(message.type()))log(`context ${contextId} page ${id} ${message.type()}: ${message.text()}`);});
  page.on('requestfailed',request=>log(`${request.method()} ${publicURL(request.url())}: ${request.failure()?.errorText}`));
 }
 function watchContext(context){
  if(instrumented.has(context))return;instrumented.add(context);const id=++contexts;
  context.on('page',page=>watchPage(page,id));for(const page of context.pages())watchPage(page,id);
  let closing=false;const close=context.close.bind(context);
  context.close=async(...args)=>{
   if(!closing){closing=true;for(const page of context.pages()){
    log(`context ${id} page ${page.yoruDiagnosticId} final: ${publicURL(page.url())}`);
    await page.screenshot({path:path.join(directory,`context-${id}-page-${page.yoruDiagnosticId}.png`),timeout:5000}).catch(error=>log(`screenshot unavailable: ${error.message}`));
   }}
   return close(...args);
  };
 }
 for(const [name,type] of Object.entries(require('playwright'))){
  if(!['chromium','webkit'].includes(name))continue;
  const launch=type.launch.bind(type);type.launch=async(...args)=>{
   const browser=await launch(...args);log(`${name} ${browser.version()}`);
   const newContext=browser.newContext.bind(browser);browser.newContext=async(...args)=>{const context=await newContext(...args);watchContext(context);return context;};
   const newPage=browser.newPage.bind(browser);browser.newPage=async(...args)=>{const page=await newPage(...args);watchContext(page.context());watchPage(page,contexts);return page;};
   const close=browser.close.bind(browser);browser.close=async(...args)=>{for(const context of browser.contexts())await context.close().catch(error=>log(`context close: ${error.message}`));return close(...args);};
   return browser;
  };
 }
}
