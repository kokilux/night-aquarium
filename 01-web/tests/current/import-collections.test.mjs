import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../engine.js';
import {prepareImport} from '../../save-transfer.js';
import {parseTankId} from '../../catalog.js';

const now=1_700_000_000_000;
function fixture(){
 const state=E.createInitial(now),tank=E.createBreedingTank(state,'reef','大切な水槽');
 E.discover(state,'real_170','test',now,()=>.4,tank.id);state.fish_instances[0].nickname='元の名前';
 E.addTankPage(state,tank.id);return state;
}

test('tank definitions and display pages round-trip without being silently rebuilt',()=>{
 const state=fixture(),before=structuredClone(state),result=prepareImport(state,now);
 assert.ok(result.ok);assert.deepEqual(state,before);assert.deepEqual(result.state.breeding_tanks,before.breeding_tanks);assert.deepEqual(result.state.tank_views,before.tank_views);assert.deepEqual(result.state.fish_instances,before.fish_instances);
});

test('malformed tank collections and entries are rejected before forgiving normalization',()=>{
 const edits=[
  s=>{s.breeding_tanks='broken';},s=>{s.breeding_tanks={};},s=>{s.breeding_tanks=[null];},
  s=>{s.breeding_tanks.push(structuredClone(s.breeding_tanks[0]));},
  s=>{s.breeding_tanks[0].habitat='river';},s=>{s.breeding_tanks[0].name=42;},
  s=>{s.breeding_tanks[0].name='名前'.repeat(30);},
  s=>{s.breeding_tanks=[{id:'breed:constructor:1',habitat:'constructor',name:'invalid'}];},
  s=>{s.breeding_tanks=Array.from({length:6},(_,n)=>({id:`breed:reef:${n+1}`,habitat:'reef',name:'水槽'}));},
  s=>{s.tank_views=['broken'];},s=>{s.tank_views.reef=null;},
  s=>{s.tank_views.reef={pages:'broken',active:0};},s=>{s.tank_views.reef={pages:[null],active:0};},
  s=>{s.tank_views.reef={pages:[['constructor']],active:0};},
  s=>{s.tank_views.reef={pages:[Array.from({length:21},(_,i)=>`fish_${i}`)],active:0};},
  s=>{s.tank_views.reef={pages:[[]],active:-1};},s=>{s.tank_views.reef={pages:[[]],active:''};},
  s=>{s.tank_views.reef={pages:[[]],active:2};},
  s=>{s.tank_views['breed:reef:99']={pages:[[]],active:0};},
 ];
 for(const edit of edits){const state=fixture();edit(state);const before=structuredClone(state),result=prepareImport(state,now);assert.equal(result.ok,false,edit.toString());assert.deepEqual(state,before);}
 assert.equal(parseTankId('breed:constructor:1'),null);assert.equal(parseTankId('breed:__proto__:1'),null);
});

test('documented pre-feature saves may omit the two collections without losing fish',()=>{
 for(const [schema,game] of [[3,'yoru-aquarium-web-3'],[2,'yoru-aquarium-web-2'],[1,'yoru-aquarium-web-1']]){
  const state=E.createInitial(now);state.schema_version=schema;state.game=game;
  delete state.breeding_tanks;delete state.tank_views;
  const before=structuredClone(state),result=prepareImport(state,now);assert.ok(result.ok,`schema ${schema}`);assert.deepEqual(state,before);assert.deepEqual(result.state.breeding_tanks,[]);assert.deepEqual(result.state.tank_views,{});
 }
});
