import { build } from 'esbuild';import {readFile,writeFile} from 'node:fs/promises';
await build({entryPoints:['main.js'],bundle:true,minify:true,format:'iife',outfile:'game.bundle.js',target:['es2020'],legalComments:'none',define:{__YORU_RELEASE__:'false'}});
const template=await readFile('template.html','utf8');const license=await readFile('licenses/three-LICENSE.txt','utf8');const thumbs=await readFile('model-thumbs.json','utf8');const gallery=(await readFile('assets/night-gallery.webp')).toString('base64');const habitat=(await readFile('assets/reef-habitat.webp')).toString('base64');const app=(await readFile('game.bundle.js','utf8')).replaceAll('</script','<\\/script');
let result=template.replace('%%THREE_LICENSE%%',()=>license).replace('%%GALLERY_DATA%%',()=>`data:image/webp;base64,${gallery}`).replace('%%HABITAT_DATA%%',()=>`data:image/webp;base64,${habitat}`).replace('%%MODEL_THUMBS%%',()=>thumbs).replace('%%APP_BUNDLE%%',()=>app);
await writeFile('index.html',result);await writeFile('yoru-no-suizokukan.html',result);
// Service worker is generated from the tracked template so the precache name
// always matches the release version; old versions are evicted on activate.
const swTemplate=await readFile('sw.template.js','utf8');const {version}=JSON.parse(await readFile('package.json','utf8'));
if(!swTemplate.includes('%%APP_VERSION%%'))throw new Error('sw.template.js lost its %%APP_VERSION%% placeholder');
await writeFile('sw.js',swTemplate.replaceAll('%%APP_VERSION%%',()=>version));
console.log('Built both offline-ready HTML files and sw.js (cache night-aquarium-v'+version+')');await import('./tools/generate-gallery.mjs');

await import('./tools/generate-real-docs.mjs');
