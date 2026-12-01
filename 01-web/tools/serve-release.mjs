// Static normal-build viewer: no backup API, source serving, uploads or save files.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {RELEASE_FILES} from './build-release.mjs';
const ROOT=fileURLToPath(new URL('../app-dist/',import.meta.url)),allowed=new Set(RELEASE_FILES);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.png':'image/png'};

// Importing the factory must not bind a port or require a generated build.
// Tests use a temporary synthetic artifact, never a developer's save folder.
export function createReleaseServer({root=ROOT}={}){
 return http.createServer(async(request,response)=>{
  if(!['GET','HEAD'].includes(request.method)){response.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
  let pathname;try{pathname=new URL(request.url,'http://static.invalid').pathname;}
  catch{response.writeHead(400).end('Bad request');return;}
  const file=pathname==='/'?'index.html':pathname.slice(1);
  if(!allowed.has(file)){response.writeHead(404).end('Not found');return;}
  try{const bytes=await readFile(path.join(root,file));response.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});response.end(request.method==='HEAD'?undefined:bytes);}
  catch(_){response.writeHead(404).end('Not found');}
 });
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const port=Number(process.env.PORT||3001);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
 await readFile(path.join(ROOT,'build-info.json')).catch(()=>{throw Error('Run npm run build:release first');});
 createReleaseServer().listen(port,'0.0.0.0',()=>console.log(`Normal game static viewer listening on 0.0.0.0:${port} (no server-side saves)`));
}
