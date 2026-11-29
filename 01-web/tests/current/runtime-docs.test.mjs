import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {CATALOG,ROOMS,DESTINATIONS,BY_ID} from '../../catalog.js';
import {FIRST_EXPLORATION_SPECIES,HOUR,explorationUnlockLevel} from '../../engine.js';

const root=fileURLToPath(new URL('../../',import.meta.url)),repository=path.dirname(root),run=promisify(execFile);
const text=relative=>readFile(path.join(root,relative),'utf8');

test('runtime pin, npm enforcement, lockfile and both workflows describe the same supported Node',async()=>{
 const pin=(await text('../.nvmrc')).trim(),[major,minor]=pin.split('.').map(Number);assert.match(pin,/^\d+\.\d+\.\d+$/);assert.equal(major,22);assert.ok(minor>=13);
 const pkg=JSON.parse(await text('package.json')),lock=JSON.parse(await text('package-lock.json'));
 assert.equal(pkg.engines.node,'^22.13.0 || >=24.0.0');assert.deepEqual(pkg.engines,lock.packages[''].engines);assert.equal(pkg.version,lock.packages[''].version);assert.match(await text('.npmrc'),/^engine-strict=true\s*$/);
 for(const name of ['pages','release-check']){
  const workflow=await text(`../.github/workflows/${name}.yml`);assert.match(workflow,/node-version-file: \.nvmrc/);assert.ok(!/\bnode-version:/.test(workflow));assert.ok(workflow.includes("'.nvmrc'"),'runtime-only changes must trigger validation');
 }
 for(const file of ['README.md','../README.md','GITHUB_PAGES.md'])assert.ok((await text(file)).includes(pin),file);
});

test('current generated care/species documents are reproducible and match live counts, starter and durations',async t=>{
 const temporary=await mkdtemp(path.join(tmpdir(),'yoru-current-docs-'));t.after(()=>rm(temporary,{recursive:true,force:true}));
 await run(process.execPath,[path.join(root,'tools/generate-real-docs.mjs')],{cwd:temporary});
 const care=await text('CARE_AND_BREEDING.md'),species=await text('SPECIES_REVIEW.md'),pkg=JSON.parse(await text('package.json')),animals=CATALOG.filter(sp=>sp.kind!=='environment');
 for(const file of ['CARE_AND_BREEDING.md','SPECIES_REVIEW.md'])assert.equal(await readFile(path.join(temporary,file),'utf8'),await text(file),`${file} is stale: run npm run care:docs`);
 assert.ok(care.includes(`Web ${pkg.version}`));assert.ok(care.includes(`動物${animals.length}・環境${CATALOG.length-animals.length}`));assert.ok(care.includes(`${ROOMS.length}展示室`));assert.ok(care.includes(BY_ID[FIRST_EXPLORATION_SPECIES].name));
 for(const destination of DESTINATIONS)assert.ok(care.includes(`| ${destination.name} | ${destination.time/HOUR}時間 | ${destination.demo/1000}秒 | Lv.${explorationUnlockLevel(destination.id)}（発見${destination.unlock}種） |`));
 assert.equal(care.split('\n').filter(line=>/^\| \d+ \|/.test(line)).length,animals.length);assert.equal(species.split('\n').filter(line=>/^\| \d+ \|/.test(line)).length,CATALOG.length);
 assert.ok(!care.includes('Web 2.13'));assert.ok(!care.includes('環境10種'));assert.ok(species.includes('生成時に外部資料を再照合したものではありません'));
});

test('current onboarding and compatibility links resolve without requiring retired ZIPs',async()=>{
 const documents=['README.md','../README.md','VERIFICATION.md','GITHUB_PAGES.md','docs/SAVE_COMPATIBILITY.md','tests/fixtures/saves/README.md','tests/archive-retired/README.md'];
 for(const file of documents){
  const source=await text(file);
  for(const [,link] of source.matchAll(/\]\(([^)]+)\)/g)){
   if(/^(https?:|#)/.test(link))continue;
   const target=path.resolve(path.dirname(path.join(root,file)),link.split('#')[0]);assert.ok(target.startsWith(repository+path.sep)||target===repository);
   await readFile(target).catch(error=>{throw Error(`${file} -> ${link}: ${error.message}`);});
  }
 }
});
