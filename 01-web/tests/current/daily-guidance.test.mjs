import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../engine.js';
import * as P from '../../progress.js';
import {BY_ID,CATALOG,compatibleRooms} from '../../catalog.js';
import {prepareImport} from '../../save-transfer.js';
const now=1_700_000_000_000;
const initial=()=>{const s=E.createInitial(now);s.settings.demo=s.settings.demo_showcase=false;return s;};

test('a supported archive-only normal save receives today’s fish instead of consuming a failed gift',()=>{
 const old=initial();old.tutorial.discover=true;old.dex.discovered=['retired_gift_species'];
 old.fish_instances=[{uid:'synthetic_retired_gift',species_id:'retired_gift_species',room:'current',growth:12}];
 const imported=prepareImport(old,now);assert.ok(imported.ok);const s=imported.state,result=E.todayFish(s,now,()=>.4);
 assert.equal(result.ok,true);assert.equal(result.type,'fish');assert.ok(BY_ID[result.id]);
 assert.equal(s.daily.today_fish_claimed,true);assert.equal(s.pending.at(-1).result.uid,result.uid);assert.ok(prepareImport(s,now).ok);
 assert.deepEqual(E.todayFish(s,now,()=>.4),{ok:false,reason:'claimed'});
});

test('daily candidates match actual open habitats, not the broader display biome',()=>{
 const base=initial();E.discover(base,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4);
 assert.ok(CATALOG.some(sp=>sp.biome===BY_ID[E.FIRST_EXPLORATION_SPECIES].biome&&!compatibleRooms(sp).includes('cold-sea')),'fixture exposes the broad-biome mismatch');
 for(let i=0;i<200;i++){
  const s=structuredClone(base),result=E.todayFish(s,now,()=>i/200);
  assert.ok(result.ok);assert.equal(result.type,'fish');assert.ok(compatibleRooms(BY_ID[result.id]).includes('cold-sea'),`gift ${result.id} skipped discovery progression`);
 }
});

test('care guidance uses exhibit water and sends a compatible freshwater animal in a brackish tank to the actionable feeding target',()=>{
 const s=initial(),sp=CATALOG.find(sp=>sp.water==='fresh'&&compatibleRooms(sp).includes('estuary-north'));
 const result=E.discover(s,sp.id,'test',now,()=>.4,'estuary-north'),fish=s.fish_instances.find(f=>f.uid===result.uid);fish.care.satiety=10;
 const suggestion=P.nextSuggestion(s,now);
 assert.equal(suggestion.kind,'care');assert.equal(suggestion.room,'estuary-north');assert.equal(suggestion.water,E.tankDefinition(s,suggestion.room).water);
 assert.equal(suggestion.water,'brackish');assert.equal(suggestion.uid,fish.uid);assert.equal(E.feed(s,now,suggestion.room,suggestion.water,'auto').ok,true);
 s.fish_instances[0].care.satiety=10;s.daily.fed_by_tank['estuary-north:brackish']=2;
 assert.equal(P.nextSuggestion(s,now).kind,'collection','an exhausted exhibit must not be offered under the species’ different water key');
});

test('care guidance identifies the hungriest individual, even after it is assigned to a later page',()=>{
 const s=initial(),first=E.discover(s,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4),second=E.discover(s,E.FIRST_EXPLORATION_SPECIES,'test',now,()=>.4);
 s.fish_instances.find(f=>f.uid===first.uid).care.satiety=15;s.fish_instances.find(f=>f.uid===second.uid).care.satiety=5;
 E.addTankPage(s,'cold-sea');E.addTankPage(s,'cold-sea');assert.ok(E.assignFishPage(s,second.uid,'cold-sea',2));
 const before=structuredClone(s),suggestion=P.nextSuggestion(s,now);assert.equal(suggestion.uid,second.uid);assert.equal(suggestion.count,2);assert.equal(suggestion.lowest,5);
 assert.deepEqual(s,before,'read-only guidance must not move fish or advance timers');
});

test('catalog discovery order is stable through imports and duplicates, with undiscovered species last',()=>{
 assert.equal(typeof P.sortCatalog,'function','share the actual UI sorting logic instead of duplicating it in a test');
 const s=initial(),a=CATALOG.find(sp=>sp.number===180),b=CATALOG.find(sp=>sp.number===5),c=CATALOG.find(sp=>sp.number===90);
 s.dex.discovered=['retired_sort_species',a.id,b.id,a.id];
 const input=[c,a,b],before=[...input];
 assert.deepEqual(P.sortCatalog(s,input,'found').map(sp=>sp.id),[a.id,b.id,c.id]);
 assert.deepEqual(input,before,'sorting must not mutate caller arrays');
 assert.deepEqual(P.sortCatalog(s,input,'number').map(sp=>sp.number),[5,90,180]);
 // Duplicate discovery records are invalid imports, but the pure sorter must
 // still be deterministic if handed one. Round-trip a valid, unique record.
 const portable=structuredClone(s);portable.dex.discovered=[...new Set(portable.dex.discovered)];
 const imported=prepareImport(portable,now);assert.ok(imported.ok);
 assert.deepEqual(P.sortCatalog(imported.state,input,'found').map(sp=>sp.id),[a.id,b.id,c.id]);
 assert.equal(P.sortCatalog(s,input.filter(sp=>sp.id!==b.id),'found')[0].number,180,'filtering never renumbers species');
});
