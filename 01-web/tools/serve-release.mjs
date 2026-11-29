// Static normal-build viewer: no backup API, source serving, uploads or save files.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {RELEASE_FILES} from './build-release.mjs';
const root=fileURLToPath(new URL('../app-dist/',import.meta.url)),allowed=new Set(RELEASE_FILES);
const port=Number(process.env.PORT||3001);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
await readFile(path.join(root,'build-info.json')).catch(()=>{throw Error('Run npm run build:release first');});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.png':'image/png'};
http.createServer(async(request,response)=>{
 const pathname=new URL(request.url,'http://static.invalid').pathname,file=pathname==='/'?'index.html':pathname.slice(1);
 if(!['GET','HEAD'].includes(request.method)){response.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
 if(!allowed.has(file)){response.writeHead(404).end('Not found');return;}
 try{const bytes=await readFile(path.join(root,file));response.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});response.end(request.method==='HEAD'?undefined:bytes);}
 catch(_){response.writeHead(404).end('Not found');}
}).listen(port,'0.0.0.0',()=>console.log(`Normal game static viewer listening on 0.0.0.0:${port} (no server-side saves)`));
