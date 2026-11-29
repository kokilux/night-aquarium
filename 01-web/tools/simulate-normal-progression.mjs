// Reproducible synthetic cohorts using the actual compiled normal game engine.
// No saved JSON input, player data, server, real clock, or balance mutation.
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
process.env.TZ='UTC';
const root=fileURLToPath(new URL('../',import.meta.url)),temporary=await mkdtemp(path.join(os.tmpdir(),'yoru-normal-simulation-'));
try{
 const compiled=await build({stdin:{contents:"export * as E from './engine.js';export {DESTINATIONS} from './catalog.js';",resolveDir:root},bundle:true,format:'esm',platform:'node',write:false,define:{__YORU_RELEASE__:'true'}});
 const file=path.join(temporary,'model.mjs');await writeFile(file,compiled.outputFiles[0].text);const {E,DESTINATIONS}=await import(pathToFileURL(file));
 const trials=200,days=14,visitHours=[8,14,20],start=Date.UTC(2026,0,1),cohorts=new Map([1,3,7,14].map(day=>[day,[]])),deep=[];
 const rngFor=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 for(let seed=1;seed<=trials;seed++){
  const rng=rngFor(seed),state=E.createInitial(start+8*E.HOUR);state.started=true;let turn=0,unlockedAt=null;
  E.startExplore(state,'coastal',start+8*E.HOUR);E.refresh(state,start+8*E.HOUR+30_000,rng);state.pending=[];
  for(let day=0;day<days;day++){
   for(const hour of visitHours){
    const now=start+day*24*E.HOUR+hour*E.HOUR+30_000;E.refresh(state,now,rng);
    if(state.tutorial.discover&&!state.daily.today_fish_claimed)E.todayFish(state,now,rng);
    if(unlockedAt===null&&E.canExplore(state,'deep'))unlockedAt=(now-start)/(24*E.HOUR);
    if(!state.exploration.active&&state.exploration.stock>0){const available=DESTINATIONS.filter(d=>E.canExplore(state,d.id));E.startExplore(state,available[turn++%available.length].id,now);}
    state.pending=[];
   }
   cohorts.get(day+1)?.push(E.currentDiscoveredCount(state));
  }
  if(unlockedAt!==null)deep.push(unlockedAt);
 }
 const summary=values=>{const sorted=[...values].sort((a,b)=>a-b);return {p10:sorted[Math.floor((sorted.length-1)*.1)],median:sorted[Math.floor((sorted.length-1)*.5)],p90:sorted[Math.floor((sorted.length-1)*.9)],min:sorted[0],max:sorted.at(-1)};};
 console.log(JSON.stringify({profile:'normal-v1',trials,seeds:[1,trials],days,assumptions:{timezone:'UTC',visits:visitHours.map(hour=>`${hour}:00:30`),firstEncounter:'wait 30 seconds once at coastal',directorLevel:`one level per ${E.DIRECTOR_LEVEL_SIZE} unique official discoveries; start at 1`,unlockOrder:DESTINATIONS.map(d=>({destination:d.id,level:E.explorationUnlockLevel(d.id),discoveries:d.unlock})),exploration:'one active trip, rotate unlocked destinations, no skips',dailyGift:'claim once per day',excluded:['breeding','purchases','targeted exploration spots','player judgement and retention']},discoveredAtDay:Object.fromEntries([...cohorts].map(([day,values])=>[day,summary(values)])),deepUnlockedByDay14:{players:deep.length,total:trials,...(deep.length?{day:summary(deep)}:{})},warning:'Synthetic pacing evidence only, not user testing or a promise of individual outcomes. This simulation does not modify parameters, saves or player data.'},null,2));
}finally{await rm(temporary,{recursive:true,force:true});}
