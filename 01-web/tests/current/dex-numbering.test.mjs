import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as C from '../../catalog.js';
import {DEX_GROUPS,compareDex,dexGroup} from '../../dex-order.js';
import {filterCatalog} from '../../progress.js';
import * as E from '../../engine.js';
import {prepareImport,portableState} from '../../save-transfer.js';
import {FIXTURE_TIME,supportedSaveCases,assertSupportedMigration} from '../fixtures/supported-saves.mjs';

const ranks=['common','rare','epic','legendary','mythic'];
const sourceFiles=['real-catalog-data.json',...['curated-provisional','reviewed-second','curated-217','curated-219','curated-220','curated-222','curated-223','curated-224','curated-226','curated-228','curated-229'].map(name=>`expansion-216/${name}.json`)];

test('dex numbers are the fixed global 1..296 order: visitor group, ascending rarity, then taxonomy',()=>{
 const ordered=[...C.CATALOG].sort(compareDex);
 assert.deepEqual(ordered.map(sp=>sp.number),Array.from({length:C.CATALOG.length},(_,i)=>i+1));
 assert.deepEqual(C.DEX_CATALOG,ordered);
 for(const [i,sp] of ordered.entries()){
  assert.equal(C.idFor(i+1),sp.id);
  assert.ok(ranks.includes(sp.rarity),sp.id);
  if(i===0)continue;
  const previous=ordered[i-1];
  assert.ok(DEX_GROUPS.findIndex(g=>g.id===dexGroup(previous))<=DEX_GROUPS.findIndex(g=>g.id===dexGroup(sp)));
  if(dexGroup(previous)===dexGroup(sp))assert.ok(ranks.indexOf(previous.rarity)<=ranks.indexOf(sp.rarity),`${previous.name} -> ${sp.name}`);
 }
 // Rarity belongs INSIDE a visitor group, not ahead of the group itself.
 const fish=C.CATALOG.find(sp=>dexGroup(sp)==='fish'&&sp.rarity==='mythic');
 const commonMammal=C.CATALOG.find(sp=>dexGroup(sp)==='mammal'&&sp.rarity==='common');
 assert.ok(compareDex(fish,commonMammal)<0);
 // Taxonomy, rather than Japanese name/old number, still breaks equal-rarity ties.
 const relative=C.CATALOG.find(sp=>sp.scientific==='Amphiprion clarkii');
 assert.ok(compareDex({...relative,id:'not-in-taxonomy-a',scientific:'Test a',number:900},{...relative,id:'not-in-taxonomy-b',scientific:'Test b',number:1})<0);
});

test('renumbering preserves every source identity and property, source files and gameplay iteration order',async()=>{
 const original=(await Promise.all(sourceFiles.map(async file=>JSON.parse(await readFile(new URL('../../data/'+file,import.meta.url),'utf8'))))).flat();
 assert.equal(original.length,C.CATALOG.length);
 assert.deepEqual(C.CATALOG.map(sp=>sp.id),original.map(sp=>sp.id),'do not reorder exploration pools or deterministic picks');
 for(const [i,sp] of C.CATALOG.entries()){
  const {sourceNumber,number,...rest}=sp;
  assert.equal(sourceNumber,original[i].number,sp.id);
  assert.deepEqual({...rest,number:sourceNumber},original[i],sp.id);
  assert.equal(C.BY_ID[sp.id],sp);
  assert.equal(C.DEX_CATALOG[number-1],sp);
 }
 assert.ok(C.CATALOG.some(sp=>sp.number!==sp.sourceNumber),'display numbers must actually change');
});

test('number search uses the new fixed numbers for every species, even after filtering or changing discovery state',()=>{
 const state=E.createInitial(FIXTURE_TIME);state.settings.demo_showcase=false;
 for(const sp of C.CATALOG){
  for(const query of [String(sp.number),'#'+String(sp.number).padStart(3,'0'),'No. '+sp.number]){
   const found=filterCatalog(state,{query});
   assert.deepEqual(found.map(s=>s.id),[sp.id]);
   assert.equal(found[0].number,sp.number);
  }
  assert.equal(filterCatalog(state,{query:String(sp.number),status:'known'}).length,0);
  state.dex.discovered.push(sp.id);
  assert.equal(filterCatalog(state,{query:String(sp.number),status:'known'})[0]?.number,sp.number);
 }
 assert.equal(filterCatalog(state,{query:'００１'})[0].id,C.idFor(1));
 const before=structuredClone(state);
 for(const room of C.ROOMS)for(const sp of filterCatalog(state,{biome:room.id}))assert.equal(C.idFor(sp.number),sp.id);
 assert.deepEqual(state,before,'searching and filtering never rewrite saved IDs');
 assert.deepEqual(filterCatalog(state,{query:'000'}),[]);
 assert.deepEqual(filterCatalog(state,{query:'297'}),[]);
});

test('pre-renumbering synthetic schema 1/2/3 saves keep acquired individuals, archives, layout and timers',async()=>{
 for(const fixture of await supportedSaveCases()){
  const before=structuredClone(fixture.state),result=prepareImport(fixture.text,FIXTURE_TIME);
  assert.ok(result.ok,fixture.file);
  assertSupportedMigration(result.state,fixture);
  assert.deepEqual(fixture.state,before,'raw save stays untouched');
  const exported=portableState(result.state),second=prepareImport(JSON.stringify(exported),FIXTURE_TIME);
  assert.ok(second.ok,fixture.file);
  assert.deepEqual(second.state.fish_instances,exported.fish_instances);
  assert.deepEqual(second.state.exploration.active,exported.exploration.active);
  assert.deepEqual(second.state.dex.discovered,exported.dex.discovered);
 }
});
