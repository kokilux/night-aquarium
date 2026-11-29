import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import * as E from '../../engine.js';
import * as T from '../../save-transfer.js';
import {FIXTURE_TIME as now,supportedSaveCases,assertSupportedMigration} from '../fixtures/supported-saves.mjs';

const temporary=await mkdtemp(path.join(tmpdir(),'yoru-supported-migration-'));after(()=>rm(temporary,{recursive:true,force:true}));
const compiled=await build({stdin:{contents:"export * as E from './engine.js';export * as T from './save-transfer.js';",resolveDir:fileURLToPath(new URL('../../',import.meta.url))},bundle:true,format:'esm',platform:'node',write:false,define:{__YORU_RELEASE__:'true'}});
const file=path.join(temporary,'normal.mjs');await writeFile(file,compiled.outputFiles[0].text);const normal=await import(pathToFileURL(file));

for(const fixture of await supportedSaveCases())test(`supported ${fixture.version} static fixture: clone, identities, archived data, timers, layouts and round trips`,()=>{
 for(const modules of [{E,T},normal]){
  const before=structuredClone(fixture.state),prepared=modules.T.prepareImport(fixture.state,now);assert.ok(prepared.ok,`${fixture.file}: ${JSON.stringify(prepared)}`);assert.equal(prepared.version,fixture.version);assert.deepEqual(fixture.state,before);assertSupportedMigration(prepared.state,fixture);
  assert.deepEqual(modules.T.prepareImport(fixture.text,now),prepared,'JSON and object inputs use the same non-mutating path');
  if(modules===normal)assert.equal(prepared.state.release_profile.first_exploration_available,false);
  if(fixture.version!=='v3')for(let n=0;n<before.fish_instances.length;n++)if(['sp_039','sp_030','future_test_777'].includes(before.fish_instances[n].species_id))assert.deepEqual(prepared.state.fish_instances[n],before.fish_instances[n]);
  assert.equal(prepared.state.pending.length,before.pending.length);
  const replacement=modules.T.withRecovery(prepared.state,modules.E.createInitial(now),now),portable=modules.T.portableState(replacement);assert.equal(portable.importRecovery,undefined);
  const again=modules.T.prepareImport(JSON.stringify(portable),now);assert.ok(again.ok);assertSupportedMigration(again.state,fixture);assert.deepEqual(again.state.pending,prepared.state.pending);
 }
});

test('historical decoration scopes remain inert preserved data, not newly editable tanks',async()=>{
 const fixture=(await supportedSaveCases())[2];
 for(const scope of ['constructor:marine','__proto__:fresh','current:invalid','estuary:marine','unknown:brackish']){
  const source=structuredClone(fixture.state);source.tank.layouts[scope]={'plants:0':{x:0,z:0,rotation:0}};const before=structuredClone(source);assert.equal(T.prepareImport(source,now).ok,false,scope);assert.deepEqual(source,before);
 }
});

test('supported normal fixtures never implicitly convert demo state or shortened timers',async()=>{
 for(const fixture of await supportedSaveCases())for(const change of [s=>{s.settings.demo=true;},s=>{s.events.push({name:'fish_obtained',origin:'demo_adopt'});},s=>{s.exploration.active.ends_at=s.exploration.active.started_at+30_000;}]){
  const source=structuredClone(fixture.state);change(source);const before=structuredClone(source),result=normal.T.prepareImport(source,now);assert.equal(result.ok,false);assert.ok(['demo','timer'].includes(result.reason));assert.deepEqual(source,before);
 }
});
