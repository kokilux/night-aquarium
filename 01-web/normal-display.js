// Build-time replacement for demo-showcase: only acquired individuals, no samples.
import {BY_ID,parseTankId} from './catalog.js';
import {displayRoom,waterGroup,fishSection} from './engine.js';
export const showcaseEnabled=()=>false;
export const showcaseSamples=()=>[];
export const showcaseByUid=()=>null;
export function roomDisplay(state,room){return state.fish_instances.filter(f=>BY_ID[f.species_id]&&displayRoom(f)===room&&(f.placed!==false||BY_ID[f.species_id].kind==='environment'));}
export function waterDisplay(state,room,water,section=null){const estuary=(parseTankId(room)?.habitat||'').startsWith('estuary-');return roomDisplay(state,room).filter(f=>(estuary||waterGroup(BY_ID[f.species_id])===water)&&(!section||fishSection(f)===section));}
