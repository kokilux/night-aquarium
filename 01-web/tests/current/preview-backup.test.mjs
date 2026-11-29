import test from 'node:test';import assert from 'node:assert/strict';
import * as E from '../../engine.js';import {withRecovery} from '../../save-transfer.js';import {PreviewBackup,PREVIEW_META_KEY} from '../../preview-backup.js';
const now=1700000000000;
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),get:k=>m.get(k)};}
function response(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});}
function server(){let record=null,offline=false;return {
 setOffline(x){offline=x;},get:()=>structuredClone(record),
 async fetch(_url,opts){if(offline)throw Error('offline');const body=JSON.parse(opts.body);if(body.op==='read')return response(record?{exists:true,...record}:{exists:false,revision:0});
  const rev=record?.revision||0;if(body.baseRevision!==rev)return response(record?{exists:true,...record}:{exists:false,revision:0},409);
  record={revision:rev+1,savedAt:now+rev,state:structuredClone(body.state),...(body.writeId?{writeId:body.writeId}:{})};return response({exists:true,revision:record.revision,savedAt:record.savedAt,...(record.writeId?{writeId:record.writeId}:{})});}
 };}
function client(srv,initial,hasInitial=true,ls=storage()){
 let state=initial,had=hasInitial;const b=new PreviewBackup({getState:()=>state,hasLocal:()=>had,blocked:()=>false,storage:ls,fetcher:srv.fetch.bind(srv),replaceState:(incoming,opts)=>{state=opts.preserveCurrent?withRecovery(incoming,state):structuredClone(incoming);had=true;return true;}});
 return {b,ls,get:()=>state,set:s=>{state=s;had=true;b.changed();},stop:()=>clearTimeout(b.timer)};
}
function fish(name,id='real_170'){const s=E.createInitial(now);s.started=true;E.discover(s,id,'test',now,()=>.4);s.pending=[];s.fish_instances[0].nickname=name;return s;}

test('preview backup restores new origins and pauses safely when offline edits conflict with a newer backup',async()=>{
 const srv=server(),a=client(srv,fish('元の子'));await a.b.connect();await a.b.flush();assert.equal(srv.get().state.fish_instances[0].nickname,'元の子');
 const b=client(srv,E.createInitial(now),false);await b.b.connect();assert.equal(b.get().fish_instances[0].nickname,'元の子');assert.equal(b.b.revision,1);
 srv.setOffline(true);const offline=b.get();offline.fish_instances[0].nickname='オフラインの子';b.set(offline);await b.b.flush();assert.equal(b.b.status,'offline');assert.equal(JSON.parse(b.ls.get(PREVIEW_META_KEY)).dirty,true);
 srv.setOffline(false);const online=a.get();online.fish_instances[0].nickname='別の端末の子';a.set(online);await a.b.flush();assert.equal(srv.get().revision,2);
 await b.b.connect();assert.equal(b.b.status,'conflict');assert.equal(b.get().fish_instances[0].nickname,'オフラインの子');assert.equal(srv.get().state.fish_instances[0].nickname,'別の端末の子');
 assert.equal(b.b.chooseRemote(),true);assert.equal(b.get().fish_instances[0].nickname,'別の端末の子');assert.equal(b.get().importRecovery.original.fish_instances[0].nickname,'オフラインの子');
 a.stop();b.stop();
});

test('CAS conflict after another client writes never overwrites either state',async()=>{
 const srv=server(),a=client(srv,fish('最初'));await a.b.connect();await a.b.flush();const b=client(srv,E.createInitial(now),false);await b.b.connect();
 const first=a.get();first.fish_instances[0].nickname='先に更新';a.set(first);await a.b.flush();
 const second=b.get();second.fish_instances[0].nickname='あとから更新';b.set(second);await b.b.flush();assert.equal(b.b.status,'conflict');assert.equal(srv.get().state.fish_instances[0].nickname,'先に更新');assert.equal(b.get().fish_instances[0].nickname,'あとから更新');
 assert.equal(b.b.chooseLocal(),true);await b.b.flush();assert.equal(srv.get().state.fish_instances[0].nickname,'あとから更新');a.stop();b.stop();
});

test('writes that happen during a network request are sent in a subsequent revision',async()=>{
 const srv=server(),c=client(srv,fish('一回目'));await c.b.connect();let release;const original=c.b.fetcher;
 c.b.fetcher=async(url,opts)=>{const body=JSON.parse(opts.body);if(body.op!=='read'&&!release)await new Promise(r=>release=r);return original(url,opts);};
 const pending=c.b.flush();await Promise.resolve();const next=c.get();next.fish_instances[0].nickname='二回目';c.set(next);release();await pending;assert.equal(c.b.dirty,true);await c.b.flush();assert.equal(srv.get().state.fish_instances[0].nickname,'二回目');assert.equal(srv.get().revision,2);c.stop();
});

test('an exact in-flight write receipt recovers a lost acknowledgment after reload',async()=>{
 const srv=server(),a=client(srv,fish('送信した子'));let reloaded;
 try{
  await a.b.connect();const fetcher=a.b.fetcher;a.b.fetcher=async(url,options)=>{await fetcher(url,options);throw Error('navigation discarded the acknowledgment');};
  await a.b.flush();assert.equal(a.b.status,'offline');const meta=JSON.parse(a.ls.get(PREVIEW_META_KEY));assert.equal(meta.revision,0);assert.equal(meta.writeId,srv.get().writeId);assert.ok(meta.writeId);
  const local=structuredClone(a.get());local.fish_instances[0].nickname='応答を待つ間の進行';local.last_seen=now+1000;
  reloaded=client(srv,local,true,a.ls);await reloaded.b.connect();assert.equal(reloaded.b.status,'ready');assert.equal(reloaded.b.revision,1);assert.equal(reloaded.b.dirty,true);assert.equal(reloaded.get().fish_instances[0].nickname,'応答を待つ間の進行');
  assert.equal(JSON.parse(a.ls.get(PREVIEW_META_KEY)).writeId,undefined);await reloaded.b.flush();assert.equal(srv.get().revision,2);assert.equal(srv.get().state.fish_instances[0].nickname,'応答を待つ間の進行');
 }finally{a.stop();reloaded?.stop();}
});

test('a receipt never authorizes overwriting another writer or skipping a revision',async()=>{
 for(const reuseReceipt of [false,true]){
  const srv=server(),a=client(srv,fish('端末の子'));let reloaded;
  try{
   await a.b.connect();const fetcher=a.b.fetcher;a.b.fetcher=async(url,options)=>{await fetcher(url,options);throw Error('lost acknowledgment');};await a.b.flush();
   const receipt=srv.get().writeId,other=fish('別の保存');await srv.fetch('',{body:JSON.stringify({baseRevision:1,state:other,...(reuseReceipt?{writeId:receipt}:{})})});
   const local=structuredClone(a.get());local.last_seen=now+1000;reloaded=client(srv,local,true,a.ls);await reloaded.b.connect();
   assert.equal(reloaded.b.status,'conflict');assert.equal(reloaded.get().fish_instances[0].nickname,'端末の子');assert.equal(srv.get().state.fish_instances[0].nickname,'別の保存');assert.equal(srv.get().revision,2);
  }finally{a.stop();reloaded?.stop();}
 }
});

test('URL authorization is exchanged once and removed without entering save metadata',async()=>{
 const token='a'.repeat(64),location=new URL('http://preview.test/?view=demo#preview-token='+token+'&tab=home'),ls=storage(),requests=[];let replacement;
 const b=new PreviewBackup({getState:()=>E.createInitial(now),replaceState:()=>false,hasLocal:()=>false,blocked:()=>false,storage:ls,sessionLocation:location,sessionHistory:{state:{kept:true},replaceState:(state,_title,url)=>{replacement={state,url};}},fetcher:async(url,options)=>{requests.push({url,options});return url.endsWith('preview-session')?response({authenticated:true}):response({exists:false,revision:0});}});
 await b.connect();assert.equal(b.status,'ready');assert.equal(b.sessionToken,null);assert.equal(requests[0].options.headers.Authorization,`Bearer ${token}`);assert.equal(requests[1].options.headers.Authorization,undefined);
 assert.deepEqual(replacement,{state:{kept:true},url:'/?view=demo#tab=home'});assert.ok(!ls.get(PREVIEW_META_KEY).includes(token));
 await b.connect();assert.equal(requests.filter(x=>x.url.endsWith('preview-session')).length,1);clearTimeout(b.timer);
});

test('unauthorized and protected-backup responses stop remote access without changing local progress',async()=>{
 for(const [status,body,expected] of [[401,{error:'authentication-required'},'unauthorized'],[503,{error:'protected-backup'},'blocked']]){
  const local=fish('端末のまま'),before=structuredClone(local);let replaced=false;
  const b=new PreviewBackup({getState:()=>local,replaceState:()=>{replaced=true;},hasLocal:()=>true,blocked:()=>false,storage:storage(),fetcher:async()=>response(body,status)});
  await b.connect();assert.equal(b.status,expected);assert.equal(replaced,false);assert.deepEqual(local,before);clearTimeout(b.timer);
 }
});
