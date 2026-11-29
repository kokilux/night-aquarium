// Normal-game artifact only. Does not build over the demo or touch save folders.
import {build} from 'esbuild';
import {readFile,writeFile,mkdir,rm,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {CATALOG,ROOMS} from '../catalog.js';
import {NORMAL_PROFILE} from '../app-profile.js';

export const RELEASE_STATIC_FILES=Object.freeze(['assets/icon-192.png','assets/icon-512.png','THIRD_PARTY_NOTICES.txt','licenses/three-LICENSE.txt','licenses/esbuild-LICENSE.txt','licenses/playwright-LICENSE.txt']);
export const RELEASE_FILES=Object.freeze(['index.html','yoru-no-suizokukan.html','manifest.webmanifest','sw.js','build-info.json',...RELEASE_STATIC_FILES]);
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function buildRelease(root=ROOT){
 root=await realpath(root);const output=path.join(root,'app-dist');
 // Resolve only reviewed public inputs; never walk/copy a source directory.
 async function publicFile(relative){const file=path.join(root,relative),stat=await lstat(file);if(!stat.isFile()||await realpath(file)!==file)throw Error(`Unsafe public input: ${relative}`);return readFile(file);}
 const replacements={'./preview-backup.js':'local-backup.js','./demo-showcase.js':'normal-display.js'};
 const compiled=await build({absWorkingDir:root,entryPoints:['main.js'],bundle:true,minify:true,format:'iife',write:false,target:['es2020'],legalComments:'none',define:{__YORU_RELEASE__:'true'},plugins:[{name:'normal-distribution',setup(builder){builder.onResolve({filter:/^\.\/(preview-backup|demo-showcase)\.js$/},args=>({path:path.join(root,replacements[args.path])}));}}]});
 const bundle=compiled.outputFiles[0].text.replaceAll('</script','<\\/script');
 if(bundle.includes('/__yoru/')||bundle.includes('yoru_preview_backup_meta')||/window\.__game\s*=/.test(bundle))throw Error('Development-only code leaked into the normal bundle');
 const template=(await publicFile('template.html')).toString(),license=(await publicFile('licenses/three-LICENSE.txt')).toString(),thumbs=(await publicFile('model-thumbs.json')).toString();
 const gallery=(await publicFile('assets/night-gallery.webp')).toString('base64'),habitat=(await publicFile('assets/reef-habitat.webp')).toString('base64');
 let html=template.replace('%%THREE_LICENSE%%',()=>license).replace('%%GALLERY_DATA%%',()=>`data:image/webp;base64,${gallery}`).replace('%%HABITAT_DATA%%',()=>`data:image/webp;base64,${habitat}`).replace('%%MODEL_THUMBS%%',()=>thumbs).replace('%%APP_BUNDLE%%',()=>bundle);
 html=html.replace('<head>','<head>\n<meta name="yoru-distribution" content="normal-v1">');
 if(/%%[A-Z_]+%%/.test(html))throw Error('Unresolved HTML template marker');
 const manifest=JSON.parse((await publicFile('manifest.webmanifest')).toString());manifest.id='./';manifest.description='ログインなし、端末内保存の通常ゲーム。機種変更はJSONで手動移行。';
 const files=new Map([['index.html',Buffer.from(html)],['yoru-no-suizokukan.html',Buffer.from(html)],['manifest.webmanifest',Buffer.from(JSON.stringify(manifest))]]);
 for(const file of RELEASE_STATIC_FILES)files.set(file,await publicFile(file));
 const revision=hash(html).slice(0,16);
 // Scope-specific caches cannot delete another copy of the demo/normal game.
 files.set('sw.js',Buffer.from(`const PREFIX='yoru-normal:'+self.registration.scope+':',CACHE=PREFIX+${JSON.stringify(revision)};
const FILES=${JSON.stringify(['./','./index.html','./yoru-no-suizokukan.html','./manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png'])};
const ALLOWED=new Set(FILES.map(file=>new URL(file,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(FILES);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||!ALLOWED.has(event.request.url))return;event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const response=await fetch(event.request);if(response.ok)await cache.put(event.request,response.clone());return response;}catch(_){return await cache.match(event.request)||new Response('初回はオンラインで開いてください。',{status:503});}})());});
`));
 const pkg=JSON.parse((await publicFile('package.json')).toString());
 files.set('build-info.json',Buffer.from(JSON.stringify({profile:NORMAL_PROFILE,sourceVersion:pkg.version,species:CATALOG.length,rooms:ROOMS.length,native:false,files:Object.fromEntries([...files].map(([file,bytes])=>[file,{bytes:bytes.length,sha256:hash(bytes)}]))},null,2)));
 // All inputs/builds validated before replacing a previous, generated artifact.
 await rm(output,{recursive:true,force:true});
 for(const [relative,bytes] of files){const file=path.join(output,relative);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,bytes);}
 console.log(`Normal game: ${files.size} allowlisted files, ${CATALOG.length} species / ${ROOMS.length} rooms -> ${output}`);return output;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)await buildRelease();
