import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,access,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {createPreviewServer} from '../../preview-server.mjs';
import {createInitial} from '../../engine.js';

async function serverFor(t,options={}){
 const root=await mkdtemp(path.join(tmpdir(),'yoru-preview-auth-')),dataDir=path.join(root,'private');
 await writeFile(path.join(root,'index.html'),'public shell');
 const server=createPreviewServer({root,dataDir,...options});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(root,{recursive:true,force:true});});
 const url=`http://127.0.0.1:${server.address().port}`;
 const raw=(file,options={})=>new Promise((resolve,reject)=>{const req=http.request(url,{path:file,...options},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode}));});req.on('error',reject);req.end();});
 return {server,url,dataDir,raw,request:(file,options)=>fetch(url+file,options)};
}
const csrf={'X-Yoru-Preview':'1'};

test('default preview is static and cannot read or create workspace backups',async t=>{
 const {request,raw,dataDir}=await serverFor(t);
 assert.equal(await(await request('/')).text(),'public shell');
 for(const file of ['/__yoru/preview-save','/__yoru/preview-session'])for(const method of ['GET','POST'])assert.equal((await request(file,{method,headers:csrf})).status,404);
 await assert.rejects(access(dataDir));
 assert.equal((await request('/preview-data/current.json')).status,404);
 assert.equal((await raw('/',{headers:{Host:'attacker.invalid'}})).status,403);
});

test('opt-in backup requires a strong token, authentication and same-origin CSRF checks',async t=>{
 assert.throws(()=>createPreviewServer({backupEnabled:true}),/strong YORU_PREVIEW_TOKEN/);
 assert.throws(()=>createPreviewServer({backupEnabled:true,token:'1'}),/strong YORU_PREVIEW_TOKEN/);
 const token=randomBytes(32).toString('hex'),headers={...csrf,Authorization:`Bearer ${token}`};
 const {request,dataDir,url}=await serverFor(t,{backupEnabled:true,token});
 const state=createInitial(1_700_000_000_000),body=JSON.stringify({baseRevision:0,state});
 for(const method of ['GET','POST'])assert.equal((await request('/__yoru/preview-save',{method,headers:{...csrf,'Content-Type':'application/json'},...(method==='POST'?{body}:{})})).status,401);
 assert.equal((await request('/__yoru/preview-save',{headers:{...headers,Authorization:'Bearer wrong'}})).status,401);
 assert.equal((await request('/__yoru/preview-save',{headers:{...headers,Origin:'https://attacker.invalid'}})).status,403);
 await assert.rejects(access(dataDir));
 assert.equal((await request('/__yoru/preview-session',{method:'POST',headers:{...csrf,Authorization:'Bearer wrong'}})).status,401);
 const session=await request('/__yoru/preview-session',{method:'POST',headers:{...headers,Origin:url,'X-Forwarded-Proto':'https'}});
 assert.equal(session.status,200);const cookie=session.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);assert.match(cookie,/; Secure/);assert.ok(!cookie.includes(token));
 const cookieHeaders={...csrf,Cookie:cookie.split(';')[0]};
 assert.equal((await request('/__yoru/preview-save',{headers:cookieHeaders})).status,200);
 assert.equal((await request('/__yoru/preview-save',{method:'POST',headers:{...cookieHeaders,'Content-Type':'application/json'},body})).status,200);
 const bytes=await readFile(path.join(dataDir,'current.json'),'utf8');assert.ok(!bytes.includes(token));
 assert.equal((await request('/__yoru/preview-save',{method:'POST',headers:{...csrf,'Content-Type':'application/json'},body})).status,401);
 assert.equal(await readFile(path.join(dataDir,'current.json'),'utf8'),bytes);
 const corrupt='private corrupt sentinel';await writeFile(path.join(dataDir,'current.json'),corrupt);
 assert.equal((await request('/__yoru/preview-save',{headers})).status,503);
 assert.equal((await request('/__yoru/preview-save',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body})).status,503);
 assert.equal(await readFile(path.join(dataDir,'current.json'),'utf8'),corrupt);
});

test('optional write receipts round-trip without replacing authentication or CAS protection',async t=>{
 const token=randomBytes(32).toString('hex'),headers={...csrf,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
 const {request,dataDir}=await serverFor(t,{backupEnabled:true,token}),state=createInitial(1_700_000_000_000);
 const write=body=>request('/__yoru/preview-save',{method:'POST',headers,body:JSON.stringify(body)});
 assert.equal((await write({baseRevision:0,state})).status,200,'old clients need no receipt');
 assert.equal((await(await request('/__yoru/preview-save',{headers})).json()).writeId,undefined);
 const writeId='17b6cc5a-3a91-49f6-8fc6-7f40f08b627b',ack=await write({baseRevision:1,state,writeId});assert.equal(ack.status,200);assert.equal((await ack.json()).writeId,writeId);
 assert.equal((await(await request('/__yoru/preview-save',{headers})).json()).writeId,writeId);const bytes=await readFile(path.join(dataDir,'current.json'),'utf8');
 assert.equal((await write({baseRevision:1,state,writeId})).status,409,'a matching receipt does not bypass compare-and-swap');
 assert.equal((await request('/__yoru/preview-save',{method:'POST',headers:{...csrf,'Content-Type':'application/json'},body:JSON.stringify({baseRevision:2,state,writeId})})).status,401,'a receipt is not authentication');
 for(const invalid of [null,{},'bad','x'.repeat(500)])assert.equal((await write({baseRevision:2,state,writeId:invalid})).status,400);
 assert.equal(await readFile(path.join(dataDir,'current.json'),'utf8'),bytes);
});

test('explicit preview hosts work and malformed request targets cannot terminate the server',async t=>{
 const {request,raw,url}=await serverFor(t,{allowedHosts:['preview.test','*.e2b.app']});
 for(const host of ['preview.test','3000-workspace.e2b.app'])assert.equal((await raw('/',{headers:{Host:host}})).status,200);
 assert.equal((await raw('/',{headers:{Host:'preview.test.attacker.invalid'}})).status,403);
 const status=await new Promise((resolve,reject)=>{const req=http.get(url,{path:'http://['},response=>{response.resume();response.on('end',()=>resolve(response.statusCode));});req.on('error',reject);});
 assert.equal(status,400);assert.equal((await request('/')).status,200);
});
