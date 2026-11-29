// Local demo server. Workspace backup is explicitly opt-in and authenticated.
// Normal/public builds never connect to this service. Never distribute its data.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {prepareImport,MAX_IMPORT_BYTES} from './save-transfer.js';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const API='/__yoru/preview-save',SESSION='/__yoru/preview-session',COOKIE='yoru_preview_session';
const files=new Map([
 ['/','index.html'],['/index.html','index.html'],['/yoru-no-suizokukan.html','yoru-no-suizokukan.html'],
 ['/sw.js','sw.js'],['/manifest.webmanifest','manifest.webmanifest'],['/DESIGN_GALLERY.html','DESIGN_GALLERY.html'],
 ['/assets/icon-192.png','assets/icon-192.png'],['/assets/icon-512.png','assets/icon-512.png']
]);
const types={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.png':'image/png','.webmanifest':'application/manifest+json; charset=utf-8'};
// Optional UUID receipt: old records remain readable; this never authenticates.
const validWriteId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const equal=(a,b)=>typeof a==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));

export function createPreviewServer({root=ROOT,dataDir=path.join(ROOT,'preview-data'),backupEnabled=false,token,allowedHosts=[]}={}){
 if(backupEnabled&&(typeof token!=='string'||!/^[A-Za-z0-9_-]{32,256}$/.test(token)))throw Error('Enabled preview backup requires a strong YORU_PREVIEW_TOKEN (32–256 hex/base64url characters)');
 const save=path.join(dataDir,'current.json'),previous=path.join(dataDir,'previous.json');
 const session=backupEnabled?createHmac('sha256',token).update('yoru-preview-session-v1').digest('base64url'):'';
 const hosts=allowedHosts.map(host=>host.trim().toLowerCase()).filter(Boolean);
 function hostAllowed(header){
  if(!header)return true;
  const h=String(header).trim().toLowerCase(),name=h.startsWith('[')?h.slice(1,h.indexOf(']')):h.split(':')[0];
  if(['localhost','127.0.0.1','::1'].includes(name))return true;
  return hosts.some(entry=>entry.startsWith('*.')?name.endsWith(entry.slice(1)):name===entry||h===entry);
 }
 function sameOrigin(req){
  if(!req.headers.origin)return true;
  try{const origin=new URL(req.headers.origin);return ['http:','https:'].includes(origin.protocol)&&origin.host.toLowerCase()===String(req.headers.host).toLowerCase();}catch{return false;}
 }
 function bearer(req){return req.headers.authorization?.startsWith('Bearer ')?req.headers.authorization.slice(7):null;}
 function authenticated(req){
  const cookie=String(req.headers.cookie||'').split(';').map(value=>value.trim()).find(value=>value.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
  return equal(bearer(req),token)||equal(cookie,session);
 }
 function send(res,status,body,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(body));}
 function readRecord(){
  let raw;try{raw=fs.readFileSync(save,'utf8');}catch(error){if(error.code==='ENOENT')return null;throw error;}
  const record=JSON.parse(raw),checked=prepareImport(record?.state);
  if(!Number.isSafeInteger(record?.revision)||record.revision<1||!Number.isFinite(record.savedAt)||!checked.ok||(record.writeId!==undefined&&!validWriteId(record.writeId)))throw Error('Protected unreadable preview backup');
  return {revision:record.revision,savedAt:record.savedAt,state:checked.state,...(record.writeId?{writeId:record.writeId}:{})};
 }
 function atomicWrite(file,text){
  fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
  const temp=path.join(dataDir,`.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  let fd;
  try{fd=fs.openSync(temp,'wx',0o600);fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);}
  finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp);}catch{}}
 }
 function applySave(res,body){
  // POST reads also bypass old workers that cached every GET.
  if(body?.op==='read'){try{const record=readRecord();return send(res,200,record?{exists:true,...record}:{exists:false,revision:0});}catch{return send(res,503,{error:'protected-backup'});}}
  if(!body||!Number.isSafeInteger(body.baseRevision)||body.baseRevision<0)return send(res,400,{error:'invalid-revision'});
  if(body.writeId!==undefined&&!validWriteId(body.writeId))return send(res,400,{error:'invalid-write-id'});
  const checked=prepareImport(body.state);if(!checked.ok)return send(res,400,{error:'invalid-save'});
  let current;try{current=readRecord();}catch{return send(res,503,{error:'protected-backup'});}
  const revision=current?.revision||0;
  if(body.baseRevision!==revision)return send(res,409,{exists:!!current,...(current||{revision:0})});
  const next={revision:revision+1,savedAt:Date.now(),state:checked.state,...(body.writeId?{writeId:body.writeId}:{})};
  try{if(current)atomicWrite(previous,JSON.stringify(current));atomicWrite(save,JSON.stringify(next));}
  catch(error){console.error('Preview save failed:',error.message);return send(res,503,{error:'write-failed'});}
  return send(res,200,{exists:true,revision:next.revision,savedAt:next.savedAt,...(next.writeId?{writeId:next.writeId}:{})});
 }
 return http.createServer((req,res)=>{
  if(!hostAllowed(req.headers.host))return send(res,403,{error:'host'});
  let pathname;try{pathname=new URL(req.url,'http://preview.invalid').pathname;}catch{return send(res,400,{error:'url'});}
  if(pathname===API||pathname===SESSION){
   if(!backupEnabled)return send(res,404,{error:'backup-disabled'});
   // Authentication, host/origin checks and the CSRF header are independent.
   if(req.headers['x-yoru-preview']!=='1'||!sameOrigin(req))return send(res,403,{error:'preview-only'});
   if(pathname===SESSION){
    if(req.method!=='POST')return send(res,405,{error:'method'});
    if(!equal(bearer(req),token))return send(res,401,{error:'authentication-required'});
    const secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https';
    return send(res,200,{authenticated:true},{'Set-Cookie':`${COOKIE}=${session}; HttpOnly; SameSite=Strict; Path=/${secure?'; Secure':''}`});
   }
   if(!authenticated(req))return send(res,401,{error:'authentication-required'});
   if(req.method==='GET'){
    try{const record=readRecord();return send(res,200,record?{exists:true,...record}:{exists:false,revision:0});}catch{return send(res,503,{error:'protected-backup'});}
   }
   if(req.method!=='POST'||!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return send(res,405,{error:'method'});
   let total=0,parts=[],done=false;
   req.on('data',chunk=>{if(done)return;total+=chunk.length;if(total>MAX_IMPORT_BYTES){done=true;parts=[];send(res,413,{error:'too-large'});return;}parts.push(chunk);});
   req.on('end',()=>{if(done)return;try{applySave(res,JSON.parse(Buffer.concat(parts).toString('utf8')));}catch{return send(res,400,{error:'invalid-json'});}});
   req.on('error',()=>{if(!res.headersSent)send(res,400,{error:'read-failed'});});return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const relative=files.get(pathname);if(!relative){res.writeHead(404,{'Cache-Control':'no-store'}).end('Not found');return;}
  try{
   const preferred=path.join(root,relative),source=relative==='index.html'&&!fs.existsSync(preferred)?path.join(root,'yoru-no-suizokukan.html'):preferred;
   const data=fs.readFileSync(source);res.writeHead(200,{'Content-Type':types[path.extname(relative)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(503,{'Cache-Control':'no-store'}).end('File not available');}
 });
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const port=Number(process.env.PORT||3000),host=process.env.HOST||'127.0.0.1';
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
 const backupEnabled=process.env.YORU_PREVIEW_BACKUP==='1';
 const server=createPreviewServer({backupEnabled,token:process.env.YORU_PREVIEW_TOKEN,dataDir:path.resolve(process.env.YORU_PREVIEW_DATA_DIR||path.join(ROOT,'preview-data')),allowedHosts:(process.env.YORU_PREVIEW_HOSTS||'').split(',')});
 server.listen(port,host,()=>console.log(`Yoru preview listening on ${host}:${port}; workspace backup ${backupEnabled?'enabled (authentication required)':'disabled (browser-local saves only)'}`));
}
