import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as DemoEngine from '../../engine.js';
import * as DemoProgress from '../../progress.js';
import {CATALOG,ROOMS,DESTINATIONS,POOLS,BY_ID,compatibleRooms,idOfScientific} from '../../catalog.js';
import {formatReference} from '../../size-classes.js';
import {FIXTURE_TIME,supportedSaveCases,assertSupportedMigration} from '../fixtures/supported-saves.mjs';

const temporary=await mkdtemp(path.join(tmpdir(),'yoru-collection-progress-'));
after(()=>rm(temporary,{recursive:true,force:true}));
const compiled=await build({stdin:{contents:"export * as E from './engine.js';export * as P from './progress.js';export * as T from './save-transfer.js';",resolveDir:fileURLToPath(new URL('../../',import.meta.url))},bundle:true,format:'esm',platform:'node',write:false,define:{__YORU_RELEASE__:'true'}});
const file=path.join(temporary,'normal.mjs');await writeFile(file,compiled.outputFiles[0].text);
const normal=await import(pathToFileURL(file)),now=FIXTURE_TIME,rng=()=>.4;
const modes=[['normal',normal.E,normal.P],['demo without showcase',DemoEngine,DemoProgress]];
function initial(E){const s=E.createInitial(now);s.settings.demo_showcase=false;return s;}
const idsForRoom=room=>CATALOG.filter(sp=>compatibleRooms(sp).includes(room)).map(sp=>sp.id);

test('exploration is ordered coastal, river, lake, estuary, open ocean, deep; durations and candidate pools stay intact',()=>{
 assert.deepEqual(DESTINATIONS.map(d=>[d.id,d.unlock,d.time,d.demo]),[
  ['coastal',0,14_400_000,45_000],['river',10,10_800_000,30_000],['lake',20,10_800_000,30_000],
  ['estuary',30,10_800_000,30_000],['open-ocean',40,10_800_000,30_000],['deep',60,21_600_000,60_000]
 ]);
 assert.equal(new Set(Object.values(POOLS).flat()).size,CATALOG.length);
 // Every threshold can be reached from earlier destinations alone, not from a
 // circular dependency on the very destination being unlocked.
 const reachable=new Set([normal.E.FIRST_EXPLORATION_SPECIES]);
 for(const d of DESTINATIONS){assert.ok(reachable.size>=d.unlock,d.id);for(const id of POOLS[d.id])reachable.add(id);}
});

for(const [label,E,P] of modes){
 test(`${label}: director levels count unique official discoveries only and unlock at exact boundaries`,()=>{
  const s=initial(E);
  assert.deepEqual(DESTINATIONS.filter(d=>E.canExplore(s,d.id)).map(d=>d.id),['coastal']);
  assert.equal(E.DIRECTOR_LEVEL_SIZE,10);
  for(const count of [0,1,9,10,19,20,29,30,39,40,49,50,59,60,296]){
   s.dex.discovered=CATALOG.slice(0,count).map(sp=>sp.id);
   // Duplicate entries and archived identities must not inflate a level.
   if(count)s.dex.discovered.push(s.dex.discovered[0]);
   s.dex.discovered.push('legacy_progress_archived','future_progress_archived');
   const before=structuredClone(s);
   assert.equal(E.directorLevel(s),1+Math.floor(count/10));
   for(const d of DESTINATIONS){assert.equal(E.canExplore(s,d.id),count>=d.unlock,`${count}: ${d.id}`);assert.equal(E.explorationUnlockLevel(d.id),1+d.unlock/10);}
   assert.deepEqual(s,before,'availability is read-only, not a saved XP migration');
  }
  assert.equal(E.canExplore(s,'constructor'),false);assert.equal(E.explorationUnlockLevel('unknown'),null);
 });
 test(`${label}: locked exploration and breeding creation are rejected without spending tickets or changing a save`,()=>{
  for(const destination of DESTINATIONS.filter(d=>d.id!=='coastal')){
   const s=initial(E),before=structuredClone(s),result=E.startExplore(s,destination.id,now);
   assert.deepEqual(result,{ok:false,reason:'locked'});assert.deepEqual(s,before);
  }
  const s=initial(E),before=structuredClone(s);
  assert.deepEqual(E.availableRooms(s),[]);assert.deepEqual(E.availableTanks(s),[]);
  for(const room of ROOMS){assert.equal(E.canEnterRoom(s,room.id),false);assert.equal(E.createBreedingTank(s,room.id),null);assert.deepEqual(P.filterCatalog(s,{biome:room.id}),[]);}
  assert.deepEqual(s,before);
 });
 test(`${label}: discovering a compatible organism unlocks only its habitats and their breeding choices, independently of old collection thresholds`,()=>{
  for(const room of ROOMS){
   const s=initial(E),id=idsForRoom(room.id)[0],sp=BY_ID[id];
   const result=E.discover(s,id,'test',now,rng);assert.ok(result.ok);
   const expected=compatibleRooms(sp);
   assert.deepEqual(E.availableRooms(s).map(r=>r.id),ROOMS.filter(r=>expected.includes(r.id)).map(r=>r.id));
   assert.equal(E.canEnterRoom(s,room.id),true,room.id);
   assert.ok(P.filterCatalog(s,{biome:room.id}).some(x=>x.id===id));
   const tank=E.createBreedingTank(s,room.id);assert.ok(tank?.id,room.id);
   assert.equal(E.canEnterRoom(s,tank.id),true);
   assert.ok(E.availableTanks(s).some(t=>t.id===tank.id));
   assert.equal(E.moveFish(s,result.uid,tank.id),true);
   assert.equal(s.fish_instances[0].species_id,id);
  }
 });
 test(`${label}: an occupied old tank stays reachable even with a missing discovery record; hidden empty breeding definitions are retained`,()=>{
  const s=initial(E),species=idOfScientific('Trachurus japonicus');
  E.discover(s,species,'test',now,rng);const tank=E.createBreedingTank(s,'cold-sea','引き継いだ水槽');
  assert.ok(E.moveFish(s,s.fish_instances[0].uid,tank.id));s.dex.discovered=[];
  // An older empty tank is data to preserve, not an excuse to unlock its habitat.
  s.breeding_tanks.push({id:'breed:deep:1',habitat:'deep',name:'まだ静かな水槽'});
  const before=structuredClone(s);
  assert.equal(E.directorLevel(s),1);assert.ok(E.canEnterRoom(s,'cold-sea'));assert.ok(E.canEnterRoom(s,tank.id));
  assert.equal(E.canEnterRoom(s,'deep'),false);assert.equal(E.canEnterRoom(s,'breed:deep:1'),false);
  assert.deepEqual(E.availableTanks(s).map(t=>t.id),['cold-sea',tank.id]);
  assert.deepEqual(s,before);
  E.discover(s,idsForRoom('deep')[0],'test',now+1,rng);
  assert.ok(E.availableTanks(s).some(t=>t.id==='breed:deep:1'));
 });
}

test('demo showcase still opens every room and destination without granting discoveries or director levels',()=>{
 const s=DemoEngine.createInitial(now),before=structuredClone(s);
 assert.equal(DemoEngine.availableRooms(s).length,ROOMS.length);
 for(const d of DESTINATIONS)assert.equal(DemoEngine.canExplore(s,d.id),true);
 assert.equal(DemoEngine.directorLevel(s),1);assert.deepEqual(s,before);
});

test('valid old normal trips finish at now-locked destinations without changing their IDs, duration or guaranteed fish',()=>{
 const E=normal.E;
 for(const destination of ['open-ocean','deep','river']){
  const s=initial(E);s.exploration.has_explored=true;s.release_profile.first_exploration_available=false;
  s.exploration.active={destination,started_at:now,ends_at:now+DESTINATIONS.find(d=>d.id===destination).time,first:true,first_species_id:E.FIRST_EXPLORATION_SPECIES,demo:false};
  const before=structuredClone(s),result=normal.T.prepareImport(s,now);
  assert.ok(result.ok);assert.deepEqual(s,before);assert.deepEqual(result.state.exploration.active,before.exploration.active);
  assert.equal(E.canExplore(result.state,destination),false);
  assert.equal(E.finishExplore(result.state,before.exploration.active.ends_at,rng).id,E.FIRST_EXPLORATION_SPECIES);
  assert.equal(result.state.fish_instances[0].room,'cold-sea');assert.ok(E.canEnterRoom(result.state,'cold-sea'));
 }
});

test('progression and visibility changes preserve synthetic schema 1/2/3 saves, individuals, archives, tank definitions and timers',async()=>{
 for(const fixture of await supportedSaveCases()){
  const before=structuredClone(fixture.state),result=normal.T.prepareImport(fixture.text,now);
  if(!result.ok){assert.equal(result.reason,'demo');continue;}
  assertSupportedMigration(result.state,fixture);
  const snapshot=structuredClone(result.state);
  normal.E.directorLevel(result.state);normal.E.availableTanks(result.state);
  for(const d of DESTINATIONS)normal.E.canExplore(result.state,d.id);
  assert.deepEqual(result.state,snapshot);assert.deepEqual(fixture.state,before);
 }
});

test('reference sizes display at most two decimal places in centimetres and metres, without rounding saved individual sizes',()=>{
 for(const [cm,expected] of [[12.345678,'12.35cm'],[.987654,'.99cm'],[99.999,'100cm'],[123.45678,'1.23m'],[2500.1234,'25m'],[30,'30cm']])assert.equal(formatReference(cm),expected.startsWith('.')?'0'+expected:expected);
 for(const cm of [0,-1,NaN,Infinity,'unknown'])assert.equal(formatReference(cm),'不明');
 for(const sp of CATALOG.filter(sp=>sp.kind!=='environment'))for(const variation of [.85,.987654321,1.123456789,1.15]){
  const value=sp.referenceCm*variation;
  assert.match(formatReference(value),/^\d+(?:\.\d{1,2})?(?:cm|m)$/);
  assert.equal(value,sp.referenceCm*variation);
 }
});
