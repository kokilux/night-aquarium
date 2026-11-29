import test from 'node:test';
import assert from 'node:assert/strict';
import {compactPending,queuePending,MAX_PENDING_EVENTS} from '../../pending-events.js';
import * as E from '../../engine.js';
import {prepareImport} from '../../save-transfer.js';

const now=1_700_000_000_000;
const count=state=>state.pending.reduce((n,p)=>n+(p.type==='summary'?Object.values(p.counts).reduce((a,b)=>a+b,0):1),0);

test('overflow notifications retain their total and the visible first card without touching acquired fish',()=>{
 const fish=[{uid:'untouched'}],state={pending:[],fish_instances:fish};
 const first={type:'birth',result:{type:'fish',id:'real_170',uid:'first'}};
 queuePending(state,first);
 for(let i=1;i<5000;i++)queuePending(state,{type:i%2?'birth':'award',threshold:10});
 assert.equal(state.pending.length,MAX_PENDING_EVENTS);assert.equal(state.pending[0],first);assert.equal(count(state),5000);assert.equal(state.fish_instances,fish);
 queuePending(state,{type:'today',result:{type:'material'}},{front:true});
 assert.equal(state.pending[0].type,'today');assert.equal(count(state),5001);assert.equal(state.pending.length,MAX_PENDING_EVENTS);
 assert.equal(compactPending(state),false);
});

test('large pre-fix notification queues import on a clone and keep every individual',()=>{
 const state=E.createInitial(now);E.discover(state,'real_170','test',now,()=>.4);
 state.pending=Array.from({length:900},()=>({type:'birth',result:{type:'fish',id:'real_170',uid:state.fish_instances[0].uid}}));
 const before=structuredClone(state),result=prepareImport(state,now);
 assert.ok(result.ok);assert.deepEqual(state,before);assert.deepEqual(result.state.fish_instances,before.fish_instances);
 assert.equal(result.state.pending.length,MAX_PENDING_EVENTS);assert.equal(count(result.state),900);
 assert.ok(prepareImport(JSON.stringify(result.state),now).ok);
});

test('malformed notifications cannot be hidden in a compacted overflow tail',()=>{
 for(const last of [null,{type:'summary',counts:{birth:-1}},{type:'summary',counts:{constructor:1}},{type:'summary',counts:{}},{type:'award',threshold:'bad'}]){
  const state=E.createInitial(now);state.pending=Array.from({length:MAX_PENDING_EVENTS},()=>({type:'award',threshold:10}));state.pending.push(last);
  const before=structuredClone(state);assert.equal(prepareImport(state,now).ok,false);assert.deepEqual(state,before);
 }
});
