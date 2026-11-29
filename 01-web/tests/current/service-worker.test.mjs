import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {renderServiceWorker,serviceWorkerRevision} from '../../tools/service-worker.mjs';

const template=await readFile(new URL('../../sw.template.js',import.meta.url),'utf8');
const version='2.29.0',revision='a'.repeat(16),publicFiles=['index.html','manifest.webmanifest'];
function worker({scope='https://example.test/a/',profile='demo',revision:rev=revision,shared=new Map(),online=()=>true,privateResponse=()=>false,cacheUnavailable=false}={}){
 const listeners={},key=request=>new URL(typeof request==='string'?request:request.url,scope).href;
 const network=async request=>{if(!online())throw Error('offline');return new Response('public:'+key(request),{headers:{'Cache-Control':privateResponse()?'private':'no-store'}});};
 const storage={
  keys:async()=>[...shared.keys()],delete:async name=>shared.delete(name),
  // No worker may use the origin-global cache lookup, even if another app has a matching URL.
  match:()=>{throw Error('unsafe global cache lookup');},
  async open(name){
   if(cacheUnavailable)throw Error('cache unavailable');
   if(!shared.has(name))shared.set(name,new Map());const entries=shared.get(name);
   return {addAll:async urls=>{for(const url of urls)entries.set(key(url),await network(url));},put:async(request,response)=>entries.set(key(request),response.clone()),match:async request=>entries.get(key(request))?.clone()};
  }
 };
 const self={registration:{scope},clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(type,listener)=>{listeners[type]=listener;}};
 vm.runInNewContext(renderServiceWorker({template,profile,version,revision:rev,publicFiles}),{self,caches:storage,fetch:network,URL,Response,Set,JSON});
 return {
  shared,
  async lifecycle(type){let pending;listeners[type]({waitUntil:value=>{pending=value;}});await pending;},
  async request(url,options){let pending;listeners.fetch({request:new Request(new URL(url,scope),options),respondWith:value=>{pending=value;}});return pending?await pending:null;}
 };
}

test('demo and normal caches are isolated by scope and revision without deleting legacy caches',async()=>{
 const shared=new Map([['night-aquarium-v31',new Map()],['yoru-demo:https://example.test/a/:2.29.0:legacy',new Map()]]),a=worker({shared}),b=worker({shared,scope:'https://example.test/b/',revision:'b'.repeat(16)}),normal=worker({shared,profile:'normal'});
 for(const w of [a,b,normal]){await w.lifecycle('install');await w.lifecycle('activate');}
 const initial=[...shared.keys()];assert.equal(initial.length,5);
 const updated=worker({shared,revision:'c'.repeat(16)});await updated.lifecycle('install');await updated.lifecycle('activate');
 assert.equal(shared.size,5);assert.ok(shared.has('night-aquarium-v31'));assert.ok(shared.has('yoru-demo:https://example.test/a/:2.29.0:legacy'));
 assert.ok(initial.filter(name=>!name.startsWith('yoru-demo:'+encodeURIComponent('https://example.test/a/')+':')).every(name=>shared.has(name)));
 assert.ok([...shared.keys()].some(name=>name.endsWith('c'.repeat(16))));
});

test('a colon-prefixed nested scope remains isolated when its parent installation updates',async()=>{
 for(const profile of ['demo','normal']){
  const shared=new Map(),parent=worker({shared,profile,scope:'https://example.test/a/'});
  await parent.lifecycle('install');await parent.lifecycle('activate');const parentKeys=[...shared.keys()];
  let online=true;const child=worker({shared,profile,scope:'https://example.test/a/:nested/',online:()=>online});
  await child.lifecycle('install');await child.lifecycle('activate');const childKeys=[...shared.keys()].filter(name=>!parentKeys.includes(name));assert.equal(childKeys.length,1);
  const updated=worker({shared,profile,scope:'https://example.test/a/',revision:'d'.repeat(16)});await updated.lifecycle('install');await updated.lifecycle('activate');
  assert.ok(childKeys.every(name=>shared.has(name)),'a valid child URL must not collide with the parent cache prefix');assert.equal(shared.size,2);
  online=false;assert.equal((await child.request('./?offline=1')).status,200);
 }
});

test('only public GETs are handled and offline query-string navigations use this installation cache',async()=>{
 let online=true;const w=worker({online:()=>online});await w.lifecycle('install');await w.lifecycle('activate');
 for(const [url,options] of [['./__yoru/preview-save'],['./__yoru/preview-session'],['./preview-data/current.json'],['./engine.js'],['https://other.test/'],['./',{method:'POST'}],['./',{headers:{Authorization:'Bearer secret'}}]])assert.equal(await w.request(url,options),null,url);
 await w.request('./?source=home');online=false;
 const response=await w.request('./?source=offline');assert.equal(response.status,200);assert.match(await response.text(),/^public:/);
 const urls=[...w.shared.values()].flatMap(entries=>[...entries.keys()]);assert.ok(!urls.some(url=>url.includes('__yoru')||url.includes('preview-data')||url.includes('?')));
});

test('private responses never replace the public cached shell',async()=>{
 let online=true,isPrivate=false;const w=worker({online:()=>online,privateResponse:()=>isPrivate});await w.lifecycle('install');
 const before=await(await w.request('./')).text();isPrivate=true;await w.request('./?private=1');online=false;
 assert.equal(await(await w.request('./')).text(),before);
});

test('an unrelated cache cannot supply an offline response and cache failure cannot block online play',async()=>{
 const shared=new Map([['unrelated',new Map([['https://example.test/a/',new Response('private sentinel')]])]]);
 const offline=worker({shared,online:()=>false});const response=await offline.request('./');assert.equal(response.status,503);assert.ok(!(await response.text()).includes('sentinel'));
 const online=worker({cacheUnavailable:true});assert.equal((await online.request('./')).status,200);
});

test('shell revisions change with content or assets even when the package version stays the same',()=>{
 const a=serviceWorkerRevision(new Map([['index.html','one'],['assets/icon.png','icon']]));
 assert.equal(a,serviceWorkerRevision(new Map([['assets/icon.png','icon'],['index.html','one']])));
 assert.notEqual(a,serviceWorkerRevision(new Map([['index.html','two'],['assets/icon.png','icon']])));
 assert.notEqual(a,serviceWorkerRevision(new Map([['index.html','one'],['assets/icon.png','new icon']])));
 assert.throws(()=>renderServiceWorker({template,profile:'demo',version,revision,publicFiles:['../private.json']}),/public cache path/);
 assert.throws(()=>renderServiceWorker({template:'',profile:'demo',version,revision,publicFiles}),/Missing service worker marker/);
});
