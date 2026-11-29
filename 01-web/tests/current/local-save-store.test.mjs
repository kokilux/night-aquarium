import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalSaveStore} from '../../local-save-store.js';

function fixture(raw='old'){
 const values=new Map(raw===null?[]:[['normal',raw]]);let writes=0,fail=false,deny=false;
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{if(fail)throw Error('quota');writes++;values.set(key,value);}};
 const store=new LocalSaveStore({key:'normal',getStorage:()=>{if(deny)throw Error('denied');return storage;}});
 return {store,values,writes:()=>writes,fail:value=>fail=value,deny:value=>deny=value};
}

test('normal persistence reads/writes only its key and advances a known baseline',()=>{
 const f=fixture();f.values.set('demo','private-demo');assert.equal(f.store.read(),'old');assert.ok(f.store.write('new'));assert.ok(f.store.write('next'));assert.equal(f.values.get('normal'),'next');assert.equal(f.values.get('demo'),'private-demo');assert.equal(f.store.expected,'next');
});
test('a competing update blocks before write, retaining both strings for export',()=>{
 const f=fixture();f.store.read();f.values.set('normal','other');assert.equal(f.store.write('local'),false);assert.equal(f.writes(),0);assert.equal(f.store.expected,'old');assert.equal(f.store.externalRaw,'other');assert.equal(f.store.status,'conflict');assert.equal(f.store.retry(),false);
});
test('a second new tab cannot overwrite the first writer of an initially empty key',()=>{
 const f=fixture(null);f.store.read();f.values.set('normal','first-writer');assert.equal(f.store.write('second-writer'),false);assert.equal(f.values.get('normal'),'first-writer');
});
test('storage events for this key or clear() detect changes, unrelated keys do not block',()=>{
 const f=fixture();f.store.read();f.store.notice({key:'demo'});assert.equal(f.store.blocked,false);f.values.delete('normal');f.store.notice({key:null});assert.equal(f.store.blocked,true);assert.equal(f.store.status,'conflict');assert.equal(f.store.externalRaw,null);assert.equal(f.store.write('replacement'),false);
});
test('stale queued events do not block when the actual storage still matches',()=>{
 const f=fixture();f.store.read();f.store.write('latest');f.store.notice({key:'normal',newValue:'old-event'});assert.equal(f.store.blocked,false);
});
test('failed writes preserve old data and require an explicit retry',()=>{
 const f=fixture();f.store.read();f.fail(true);assert.equal(f.store.write('local'),false);assert.equal(f.store.status,'write-failed');assert.equal(f.values.get('normal'),'old');f.fail(false);assert.equal(f.store.write('local'),false);assert.ok(f.store.retry());assert.ok(f.store.write('local'));
});
test('retry after a quota failure still refuses a newly competing save',()=>{
 const f=fixture();f.store.read();f.fail(true);f.store.write('local');f.fail(false);f.values.set('normal','other');assert.equal(f.store.retry(),false);assert.equal(f.store.status,'conflict');assert.equal(f.values.get('normal'),'other');
});
test('unreadable and malformed saves are never reset by a write or retry',()=>{
 const f=fixture('bad-json');f.store.read();f.store.protect();assert.equal(f.store.write('initial'),false);assert.equal(f.store.retry(),false);assert.equal(f.values.get('normal'),'bad-json');
 const unavailable=fixture();unavailable.deny(true);assert.throws(()=>unavailable.store.read(),/denied/);assert.equal(unavailable.store.write('initial'),false);assert.equal(unavailable.store.retry(),false);
});
test('loss of storage access during a session stops subsequent writes',()=>{
 const f=fixture();f.store.read();f.deny(true);assert.equal(f.store.write('local'),false);assert.equal(f.store.status,'unavailable');assert.equal(f.values.get('normal'),'old');
});
