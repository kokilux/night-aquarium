import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createReleaseServer} from '../../tools/serve-release.mjs';
import {RELEASE_FILES} from '../../tools/build-release.mjs';

async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'yoru-static-normal-'));
 for(const file of RELEASE_FILES){await mkdir(path.dirname(path.join(root,file)),{recursive:true});await writeFile(path.join(root,file),`public:${file}`);}
 for(const file of ['main.js','preview-data/current.json','.env']){await mkdir(path.dirname(path.join(root,file)),{recursive:true});await writeFile(path.join(root,file),'private-synthetic-sentinel');}
 const server=createReleaseServer({root});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(root,{recursive:true,force:true});});
 const origin=`http://127.0.0.1:${server.address().port}`;
 const raw=(target,options={})=>new Promise((resolve,reject)=>{
  const request=http.request(origin,{path:target,...options},response=>{
   let body='';response.setEncoding('utf8');response.on('data',chunk=>body+=chunk);
   response.on('end',()=>resolve({status:response.statusCode,body,headers:response.headers}));
  });request.on('error',reject);request.end();
 });
 return {raw};
}

test('normal static viewer rejects malformed URLs without an unhandled rejection or process termination',async t=>{
 const {raw}=await fixture(t);
 for(const target of ['http://[','http://%','http://[::1','http://user@:80/']){
  assert.equal((await raw(target)).status,400,target);
  assert.equal((await raw('/')).body,'public:index.html','server stays available after every invalid request');
 }
});

test('normal static viewer accepts the preview host but serves only reviewed artifacts with safe methods',async t=>{
 const {raw}=await fixture(t);
 const home=await raw('/',{headers:{Host:'3002-synthetic-preview.e2b.app'}});
 assert.equal(home.status,200);assert.equal(home.headers['content-type'],'text/html; charset=utf-8');assert.equal(home.headers['x-content-type-options'],'nosniff');
 assert.equal(home.headers['cache-control'],'no-store');
 for(const file of RELEASE_FILES)assert.equal((await raw('/'+file)).body,`public:${file}`);
 const head=await raw('/index.html',{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.body,'');
 for(const file of ['/main.js','/preview-data/current.json','/.env','/__yoru/preview-save','/__yoru/preview-session','/%2e%2e/main.js','/assets/%2e%2e/main.js'])assert.equal((await raw(file)).status,404,file);
 for(const method of ['POST','PUT','DELETE','OPTIONS']){const result=await raw('/',{method});assert.equal(result.status,405);assert.equal(result.headers.allow,'GET, HEAD');}
 assert.equal((await raw('/')).body,'public:index.html');
});
