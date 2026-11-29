import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as DemoEngine from '../../engine.js';
import {CATALOG,ROOMS,idOfScientific,DESTINATIONS,compatibleRooms} from '../../catalog.js';

const temporary=await mkdtemp(path.join(os.tmpdir(),'yoru-normal-unit-'));
after(()=>rm(temporary,{recursive:true,force:true}));
const compiled=await build({stdin:{contents:"export * as E from './engine.js';export * as T from './save-transfer.js';export * as P from './app-profile.js';export * as D from './demo-showcase.js';",resolveDir:fileURLToPath(new URL('../../',import.meta.url))},bundle:true,format:'esm',platform:'node',write:false,define:{__YORU_RELEASE__:'true'}});
const file=path.join(temporary,'normal.mjs');await writeFile(file,compiled.outputFiles[0].text);const {E,T,P,D}=await import(pathToFileURL(file));
const now=1_700_000_000_000,rng=()=>.4,clown=idOfScientific('Amphiprion clarkii');
function normal(){return E.createInitial(now);}

test('normal build is a different save profile with no demo unlocks or samples',()=>{
 const state=normal();assert.equal(P.IS_RELEASE,true);assert.equal(E.SAVE_KEY,P.NORMAL_SAVE_KEY);assert.notEqual(E.SAVE_KEY,DemoEngine.SAVE_KEY);assert.equal(state.settings.demo,false);assert.equal(state.settings.demo_showcase,false);assert.equal(D.showcaseEnabled(state),false);assert.deepEqual(D.showcaseSamples(state),[]);assert.equal(E.canExplore(state,'deep'),false);assert.equal(CATALOG.length,296);assert.equal(ROOMS.length,14);assert.ok(T.prepareImport(state,now).ok);
 const demo=DemoEngine.createInitial(now);assert.equal(demo.settings.demo,true);assert.equal(demo.settings.demo_showcase,true);assert.equal(DemoEngine.SAVE_KEY,'yoru_aquarium_save_v5');
});
test('only a new normal player gets the once-only 30 second guaranteed first fish',()=>{
 const state=normal();assert.equal(E.explorationDuration(state,'coastal'),30_000);const started=E.startExplore(state,'coastal',now);assert.ok(started.ok);assert.equal(started.active.ends_at-now,30_000);assert.equal(started.active.intro,true);assert.equal(started.active.demo,false);assert.equal(state.release_profile.first_exploration_available,false);assert.ok(T.prepareImport(state,now).ok);assert.equal(E.finishExplore(state,now+29_999,rng),null);const result=E.finishExplore(state,now+30_000,rng);assert.equal(result.id,idOfScientific('Trachurus japonicus'));assert.equal(state.fish_instances.length,1);assert.equal(state.fish_instances[0].room,'cold-sea');assert.ok(E.canEnterRoom(state,state.fish_instances[0].room));assert.equal(E.stockInterval(state),3*E.HOUR);
 assert.ok(E.startExplore(state,'coastal',now+30_001).ok);assert.equal(state.exploration.active.ends_at-state.exploration.active.started_at,DESTINATIONS.find(d=>d.id==='coastal').time);
});
test('existing first trips keep their guaranteed species and timestamps across import',()=>{
 const state=normal();E.startExplore(state,'coastal',now);delete state.exploration.active.first_species_id;
 const active=structuredClone(state.exploration.active),prepared=T.prepareImport(state,now+10);
 assert.ok(prepared.ok);assert.deepEqual(prepared.state.exploration.active,active);
 const result=E.finishExplore(prepared.state,active.ends_at,rng);assert.equal(result.id,clown);
 const next=normal();E.startExplore(next,'coastal',now);const checked=T.prepareImport(next,now+10);
 assert.equal(checked.state.exploration.active.first_species_id,E.FIRST_EXPLORATION_SPECIES);
 assert.equal(E.finishExplore(checked.state,now+30_000,rng).id,E.FIRST_EXPLORATION_SPECIES);
 const bad=normal();E.startExplore(bad,'coastal',now);bad.exploration.active.first_species_id='constructor';assert.equal(T.prepareImport(bad,now).ok,false);
});
test('tampered demo flags cannot enable sample adoption, short stock or growth shortcuts',()=>{
 const state=normal();state.settings.demo=true;state.settings.demo_showcase=true;assert.equal(E.demoEnabled(state),false);assert.equal(D.showcaseEnabled(state),false);assert.equal(E.stockInterval(state),3*E.HOUR);assert.equal(E.canExplore(state,'deep'),false);assert.equal(E.demoAdopt(state,clown,'reef',now,rng).ok,false);E.discover(state,clown,'test',now,rng);assert.equal(E.demoGrow(state,state.fish_instances[0].uid,now),false);assert.equal(state.fish_instances[0].growth,0);
});
test('normal imports preserve old UIDs, species, nicknames and active normal timers on a clone',()=>{
 const old=DemoEngine.createInitial(now);old.settings.demo=false;old.settings.demo_showcase=false;DemoEngine.discover(old,clown,'test',now,rng);old.fish_instances[0].nickname='移行する子';old.pending=[];old.exploration.has_explored=true;DemoEngine.startExplore(old,'coastal',now);
 const before=structuredClone(old),prepared=T.prepareImport(old,now+100);assert.ok(prepared.ok);assert.deepEqual(old,before);assert.deepEqual(prepared.state.fish_instances,old.fish_instances);assert.deepEqual(prepared.state.exploration.active,old.exploration.active);assert.equal(prepared.state.release_profile.first_exploration_available,false);
 const freshOld=DemoEngine.createInitial(now);freshOld.settings.demo=freshOld.settings.demo_showcase=false;const imported=T.prepareImport(freshOld,now);assert.ok(imported.ok);E.startExplore(imported.state,'coastal',now);assert.equal(imported.state.exploration.active.ends_at-now,DESTINATIONS.find(d=>d.id==='coastal').time,'an old normal player is not silently enrolled in new pacing');
});
test('v3 and v4 normal migrations do not inherit new-save-only onboarding',()=>{
 for(const [schema,game] of [[1,'yoru-aquarium-web-1'],[2,'yoru-aquarium-web-2']]){
  const old=DemoEngine.createInitial(now);old.schema_version=schema;old.game=game;old.settings.demo=old.settings.demo_showcase=false;
  const before=structuredClone(old),prepared=T.prepareImport(old,now);assert.ok(prepared.ok,`schema ${schema}`);assert.deepEqual(old,before);assert.equal(prepared.state.release_profile.first_exploration_available,false);assert.ok(E.startExplore(prepared.state,'coastal',now).ok);assert.equal(prepared.state.exploration.active.ends_at-now,DESTINATIONS.find(d=>d.id==='coastal').time);
 }
});
test('demo settings, demo history and disguised short timers are rejected, originals untouched',()=>{
 const variants=[DemoEngine.createInitial(now)];
 let state=normal();state.exploration.active={destination:'coastal',started_at:now,ends_at:now+30_000,first:false,demo:true};variants.push(state);
 state=normal();state.exploration.active={destination:'coastal',started_at:now,ends_at:now+60_000,first:false,demo:false};variants.push(state);
 state=normal();state.breeding.timers['reef|real_170']={male:'m',female:'f',demo:false,interval:60_000,next_at:now+60_000};variants.push(state);
 state=normal();state.events=[{name:'fish_obtained',origin:'demo_adopt'}];variants.push(state);
 state=normal();state.release_profile.id='future-unknown';variants.push(state);
 for(const input of variants){const before=structuredClone(input),result=T.prepareImport(input,now);assert.equal(result.ok,false);assert.ok(['demo','timer','profile'].includes(result.reason));assert.deepEqual(input,before);}
});
test('manual transfer and one-deep recovery preserve both normal games without nested snapshots',()=>{
 const current=normal(),other=normal();E.discover(other,clown,'test',now,rng);const prepared=T.prepareImport(other,now);assert.ok(prepared.ok);const next=T.withRecovery(prepared.state,current,now);assert.deepEqual(next.importRecovery.original,current);assert.equal(T.portableState(next).importRecovery,undefined);assert.ok(T.prepareImport(next.importRecovery.original,now).ok);assert.deepEqual(current,normal());
});
test('normal breeding uses the full interval and cannot be skipped even with forged flags',()=>{
 const state=normal(),first=E.discover(state,clown,'test',now,rng),tank=E.createBreedingTank(state,'reef');assert.ok(E.moveFish(state,first.uid,tank.id));E.discover(state,clown,'test',now,rng,tank.id);for(const f of state.fish_instances)f.growth=40;E.refreshBreeding(state,now,rng);const key=Object.keys(state.breeding.timers)[0],timer=state.breeding.timers[key];assert.ok(timer);assert.equal(timer.interval,24*E.HOUR);assert.equal(timer.demo,false);timer.demo=true;state.settings.demo=true;assert.equal(E.skipBreedCheck(state,key,now,rng),false);
});

test('normal offline breeding cannot create a save rejected by its own loader',()=>{
 const state=normal(),habitats=['reef','beach','river','cold-sea','warm-sea'];
 // This synthetic stress fixture has already discovered each habitat's resident.
 state.dex.discovered=[...new Set(habitats.map(h=>CATALOG.find(sp=>compatibleRooms(sp).includes(h)).id))];
 const tanks=new Map(habitats.map(h=>[h,E.createBreedingTank(state,h).id]));
 const species=CATALOG.filter(sp=>sp.kind!=='environment'&&compatibleRooms(sp).some(h=>tanks.has(h))).slice(0,170);
 assert.equal(species.length,170);
 for(const sp of species){const room=tanks.get(compatibleRooms(sp).find(h=>tanks.has(h)));E.discover(state,sp.id,'test',now,rng,room);E.discover(state,sp.id,'test',now,rng,room);}
 for(const fish of state.fish_instances){fish.growth=50;fish.care.satiety=100;}
 state.pending=[];E.refreshBreeding(state,now,()=>0);assert.ok(T.prepareImport(state,now).ok);
 E.refreshBreeding(state,now+73*E.HOUR,()=>0);
 assert.equal(state.fish_instances.length,850);assert.equal(state.pending.length,500);
 const total=state.pending.reduce((n,p)=>n+(p.type==='summary'?Object.values(p.counts).reduce((a,b)=>a+b,0):1),0);assert.equal(total,510);
 const checked=T.prepareImport(JSON.stringify(state),now+73*E.HOUR);assert.ok(checked.ok);assert.deepEqual(checked.state.fish_instances,state.fish_instances);assert.deepEqual(checked.state.pending,state.pending);
});

test('normal imports enforce each destination minimum, including coastal four hours and deep six hours',()=>{
 for(const destination of DESTINATIONS)for(const duration of [0,30_000,3*E.HOUR,destination.time-1,destination.time,destination.time+2*E.HOUR]){
  const state=normal();state.release_profile.first_exploration_available=false;state.exploration.has_explored=true;state.exploration.active={destination:destination.id,started_at:now,ends_at:now+duration,first:false,demo:false};
  const before=structuredClone(state),prepared=T.prepareImport(state,now);assert.equal(prepared.ok,duration>=destination.time,`${destination.id}: ${duration}`);assert.deepEqual(state,before);
  if(prepared.ok)assert.deepEqual(prepared.state.exploration.active,before.exploration.active);else assert.equal(prepared.reason,'timer');
 }
 for(const destination of ['constructor','__proto__','unknown']){
  const state=normal();state.exploration.active={destination,started_at:now,ends_at:now+24*E.HOUR,first:false,demo:false};assert.equal(T.prepareImport(state,now).ok,false);
 }
});

test('explicit legacy aliases use the mapped destination minimum, preserving longer old normal timers',()=>{
 const aliases={coast:'open-ocean',fresh:'river','cold-sea':'open-ocean','warm-sea':'open-ocean','large-cold-sea':'open-ocean','large-warm-sea':'open-ocean',beach:'coastal',reef:'coastal','estuary-tropical':'estuary','estuary-north':'estuary'};
 for(const [old,destination] of Object.entries(aliases)){
  const minimum=DESTINATIONS.find(d=>d.id===destination).time;
  for(const duration of [minimum-1,minimum,minimum+2*E.HOUR]){
   const state=normal();delete state.release_profile;state.exploration.has_explored=true;state.exploration.active={destination:old,started_at:now,ends_at:now+duration,first:false,demo:false};
   const before=structuredClone(state),prepared=T.prepareImport(state,now);assert.equal(prepared.ok,duration>=minimum,`${old} -> ${destination}`);assert.deepEqual(state,before);
   if(prepared.ok)assert.deepEqual(prepared.state.exploration.active,{...before.exploration.active,destination});else assert.equal(prepared.reason,'timer');
  }
 }
});

test('only the explicitly marked legitimate normal intro gets the exact thirty-second exception',()=>{
 const good=normal();E.startExplore(good,'coastal',now);assert.ok(T.prepareImport(good,now).ok);
 const edits=[s=>{delete s.release_profile;},s=>{delete s.exploration.active.intro;},s=>{s.exploration.active.intro='true';},s=>{s.exploration.active.first=false;},s=>{s.release_profile.first_exploration_available=true;},s=>{s.exploration.active.destination='reef';},s=>{s.exploration.active.ends_at--;},s=>{s.exploration.active.ends_at++;},s=>{s.exploration.active.demo=true;}];
 for(const edit of edits){const state=structuredClone(good);edit(state);const before=structuredClone(state),result=T.prepareImport(state,now);assert.equal(result.ok,false,edit.toString());assert.ok(['timer','demo'].includes(result.reason));assert.deepEqual(state,before);}
 const before=structuredClone(good),prepared=T.prepareImport(good,now+1);assert.deepEqual(good,before);assert.deepEqual(prepared.state.exploration.active,before.exploration.active);
});
