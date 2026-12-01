import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as Demo from '../../engine.js';
import * as Transfer from '../../save-transfer.js';

const temporary=await mkdtemp(path.join(tmpdir(),'yoru-capacity-tests-'));
after(()=>rm(temporary,{recursive:true,force:true}));
const compiled=await build({stdin:{contents:"export * as E from './engine.js';export * as T from './save-transfer.js';",resolveDir:fileURLToPath(new URL('../../',import.meta.url))},bundle:true,format:'esm',platform:'node',write:false,define:{__YORU_RELEASE__:'true'}});
const file=path.join(temporary,'normal.mjs');await writeFile(file,compiled.outputFiles[0].text);
const normal=await import(pathToFileURL(file)),now=1_700_000_000_000;
const modes=[['demo',Demo,Transfer],['normal',normal.E,normal.T]];
function fillArchive(s,count){for(let i=s.fish_instances.length;i<count;i++)s.fish_instances.push({uid:'capacity_archive_'+i,species_id:'retired_capacity_species',room:'current',growth:0});}
for(const [label,E,T] of modes){
 test(`${label}: an in-flight first encounter at the global save cap keeps old individuals and returns an explicit capacity item`,()=>{
  const s=E.createInitial(now);s.settings.demo_showcase=false;fillArchive(s,T.MAX_SAVED_INSTANCES);
  const original=structuredClone(s.fish_instances);assert.ok(T.prepareImport(s,now).ok);
  assert.ok(E.startExplore(s,'coastal',now).ok);const result=E.finishExplore(s,s.exploration.active.ends_at,()=>.4);
  assert.deepEqual(result,{ok:true,type:'material',amount:1,reason:'capacity'});
  assert.deepEqual(s.fish_instances,original);assert.equal(s.materials,1);assert.equal(E.currentDiscoveredCount(s),0);
  assert.ok(T.prepareImport(JSON.stringify(s),now).ok,'a reward must not invalidate the game’s own save');
  assert.equal(s.pending[0].result.reason,'capacity');
 });
 test(`${label}: direct discovery fills the last slot but never creates a 4097th individual`,()=>{
  const s=E.createInitial(now);fillArchive(s,T.MAX_SAVED_INSTANCES-1);
  assert.equal(E.discover(s,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4).type,'fish');
  const before=structuredClone(s.fish_instances),nextId=s.next_fish_id;
  assert.equal(E.discover(s,E.FIRST_EXPLORATION_SPECIES,'test',now+1,()=>{throw Error('a rejected allocation must not roll individual attributes');}).reason,'capacity');
  assert.equal(s.next_fish_id,nextId);assert.deepEqual(s.fish_instances,before);assert.equal(s.fish_instances.length,T.MAX_SAVED_INSTANCES);
  assert.ok(T.prepareImport(s,now).ok);
 });
 test(`${label}: a partner request at capacity spends neither cubes nor the first free invitation`,()=>{
  const s=E.createInitial(now),first=E.discover(s,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4);fillArchive(s,T.MAX_SAVED_INSTANCES);s.materials=3;
  const before=structuredClone(s);assert.deepEqual(E.invitePartner(s,first.uid,now,()=>.4),{ok:false,reason:'capacity'});assert.deepEqual(s,before);
  s.breeding.partnerGiftUsed=true;const paid=structuredClone(s);
  assert.deepEqual(E.invitePartner(s,first.uid,now,()=>.4),{ok:false,reason:'capacity'});assert.deepEqual(s,paid);
 });
 test(`${label}: competing breeding pairs share the last free slot and never write an unloadable offline save`,()=>{
  const s=E.createInitial(now),ids=[E.FIRST_EXPLORATION_SPECIES,'real_170'];s.materials=1;
  for(const id of ids){const result=E.discover(s,id,'test',now,()=>.4);assert.ok(E.invitePartner(s,result.uid,now,()=>.4).ok);}
  const tank=E.createBreedingTank(s,'cold-sea'),reef=E.createBreedingTank(s,'reef');
  for(const f of s.fish_instances){assert.ok(E.moveFish(s,f.uid,f.species_id===ids[0]?tank.id:reef.id));f.growth=50;f.care.satiety=100;}
  E.refreshBreeding(s,now,()=>0);const timerSnapshot=structuredClone(s.breeding.timers);
  fillArchive(s,T.MAX_SAVED_INSTANCES-1);const oldIds=s.fish_instances.map(f=>f.uid),due=Math.max(...Object.values(timerSnapshot).map(t=>t.next_at));
  assert.deepEqual(T.prepareImport(s,now).state.breeding.timers,timerSnapshot,'loading must not restart an in-flight timer');
  assert.equal(E.refreshBreeding(s,due-1,()=>{throw Error('too early for a breeding roll');}),false);
  assert.deepEqual(s.breeding.timers,timerSnapshot);
  E.refreshBreeding(s,due,()=>0);
  assert.equal(s.fish_instances.length,T.MAX_SAVED_INSTANCES);assert.ok(oldIds.every(uid=>s.fish_instances.some(f=>f.uid===uid)));
  assert.equal(Object.values(s.breeding.timers).filter(t=>t.last_result==='capacity').length,1);
  assert.ok(T.prepareImport(JSON.stringify(s),due).ok);assert.ok(E.breedingStatus(s,reef.id,'marine',due).some(info=>info.reason==='capacity'));
  assert.equal(s.pending.filter(p=>p.type==='birth').length,1,'no phantom second birth notification');
  for(const [key,timer] of Object.entries(s.breeding.timers))assert.equal(timer.next_at,timerSnapshot[key].next_at+timer.interval);
 });
 test(`${label}: the daily capacity fallback is claimable once, reloadable, and never fabricates a new discovery`,()=>{
  const s=E.createInitial(now);s.settings.demo_showcase=false;s.tutorial.discover=true;fillArchive(s,T.MAX_SAVED_INSTANCES);
  const before=structuredClone(s.fish_instances);
  assert.deepEqual(E.todayFish(s,now,()=>.4),{ok:true,type:'material',amount:1,reason:'capacity'});
  assert.equal(s.daily.today_fish_claimed,true);assert.equal(s.materials,1);assert.deepEqual(s.fish_instances,before);assert.deepEqual(s.dex.discovered,[]);
  assert.deepEqual(E.todayFish(s,now,()=>.4),{ok:false,reason:'claimed'});assert.equal(s.materials,1);assert.ok(T.prepareImport(s,now).ok);
 });
 test(`${label}: environment discoveries also respect the total saved-individual limit`,()=>{
  const s=E.createInitial(now);fillArchive(s,T.MAX_SAVED_INSTANCES);const before=structuredClone(s.fish_instances);
  assert.equal(E.discover(s,E.ENV_ANEMONE,'test',now,()=>.4).reason,'capacity');
  assert.deepEqual(s.fish_instances,before);assert.deepEqual(s.dex.discovered,[]);assert.ok(T.prepareImport(s,now).ok);
 });
}

test('demo sample adoption at capacity changes neither the sample, the discovery record nor materials',()=>{
 const s=Demo.createInitial(now);fillArchive(s,Transfer.MAX_SAVED_INSTANCES);const before=structuredClone(s);
 assert.deepEqual(Demo.demoAdopt(s,Demo.FIRST_EXPLORATION_SPECIES,'cold-sea',now,()=>.4),{ok:false,reason:'capacity'});
 assert.deepEqual(s,before);
});
