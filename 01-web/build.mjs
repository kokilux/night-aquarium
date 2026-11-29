import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {PAGES_FILES} from './tools/package-pages.mjs';
import {renderServiceWorker,serviceWorkerRevision} from './tools/service-worker.mjs';

await build({entryPoints:['main.js'],bundle:true,minify:true,format:'iife',outfile:'game.bundle.js',target:['es2020'],legalComments:'none',define:{__YORU_RELEASE__:'false'}});
const template=await readFile('template.html','utf8'),license=await readFile('licenses/three-LICENSE.txt','utf8'),thumbs=await readFile('model-thumbs.json','utf8');
const gallery=(await readFile('assets/night-gallery.webp')).toString('base64'),habitat=(await readFile('assets/reef-habitat.webp')).toString('base64'),app=(await readFile('game.bundle.js','utf8')).replaceAll('</script','<\\/script');
const result=template.replace('%%THREE_LICENSE%%',()=>license).replace('%%GALLERY_DATA%%',()=>`data:image/webp;base64,${gallery}`).replace('%%HABITAT_DATA%%',()=>`data:image/webp;base64,${habitat}`).replace('%%MODEL_THUMBS%%',()=>thumbs).replace('%%APP_BUNDLE%%',()=>app);
await writeFile('index.html',result);await writeFile('yoru-no-suizokukan.html',result);
await import('./tools/generate-gallery.mjs');
await import('./tools/generate-real-docs.mjs');
// Both content and version identify a build; two copies never share an eviction prefix.
const publicFiles=PAGES_FILES.filter(file=>file!=='sw.js'),files=new Map(await Promise.all(publicFiles.map(async file=>[file,await readFile(file)])));
const {version}=JSON.parse(await readFile('package.json','utf8')),revision=serviceWorkerRevision(files);
await writeFile('sw.js',renderServiceWorker({template:await readFile('sw.template.js','utf8'),profile:'demo',version,revision,publicFiles}));
console.log(`Built demo HTML and scope-isolated public shell (${version}:${revision})`);
