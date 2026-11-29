// Static hand-authored synthetic inputs: never generated from today's engine.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
export const FIXTURE_TIME=1_700_000_000_000;
export async function supportedSaveCases(){
 const cases=JSON.parse(await readFile(new URL('./saves/cases.json',import.meta.url),'utf8'));
 return Promise.all(cases.map(async entry=>{const text=await readFile(new URL('./saves/'+entry.file,import.meta.url),'utf8');return {...entry,text,state:JSON.parse(text)};}));
}
export function assertSupportedMigration(state,fixture){
 const source=fixture.state;assert.equal(state.schema_version,3);assert.equal(state.game,'yoru-aquarium-web-3');
 assert.deepEqual(state.fish_instances.map(f=>f.species_id),fixture.species);assert.deepEqual(state.fish_instances.map(f=>f.room),fixture.rooms);
 for(let n=0;n<source.fish_instances.length;n++)for(const key of ['uid','nickname','growth','size','hue_shift','obtained_at','growth_updated_at','affinity','custom_legacy_note'])assert.deepEqual(state.fish_instances[n][key],source.fish_instances[n][key],fixture.file+':'+key);
 assert.equal(state.exploration.active.destination,fixture.destination);for(const key of ['started_at','ends_at','first','demo'])assert.equal(state.exploration.active[key],source.exploration.active[key]);
 assert.deepEqual(state.tank.layouts,source.tank.layouts);assert.equal(state.materials,source.materials);
 if(fixture.original)assert.deepEqual(state[fixture.original].original,source);
 if(source.breeding)assert.deepEqual(state.breeding.timers,source.breeding.timers);
 if(source.breeding_tanks)assert.deepEqual(state.breeding_tanks,source.breeding_tanks);
 if(source.tank_views)for(const [id,view] of Object.entries(source.tank_views))assert.deepEqual(state.tank_views[id],view);
}
