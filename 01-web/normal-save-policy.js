import {NORMAL_PROFILE,FIRST_EXPLORATION_MS} from './app-profile.js';
import {canonicalExplorationDestination,normalExplorationMinimumMs} from './exploration-policy.js';

// Accident prevention, not anti-cheat or proof of a save's provenance. Never
// convert demo progress/timers implicitly. Validate BEFORE forgiving migration.
export function normalSaveIssue(state){
 if(state?.settings?.demo!==false||state?.settings?.demo_showcase!==false)return 'demo';
 const profile=state.release_profile;
 if(profile!==undefined&&(!profile||profile.id!==NORMAL_PROFILE||typeof profile.first_exploration_available!=='boolean'))return 'profile';
 const active=state.exploration?.active;
 if(active){
  if(active.demo!==false)return 'demo';
  const duration=active.ends_at-active.started_at,minimum=normalExplorationMinimumMs(active.destination);
  if(minimum===null||!Number.isFinite(duration)||(active.intro!==undefined&&typeof active.intro!=='boolean'))return 'timer';
  if(active.intro===true){
   // Only the explicit once-only normal onboarding may be shorter. Old normal
   // first trips without this marker keep their full duration, not a new bonus.
   if(!profile||active.first!==true||profile.first_exploration_available||canonicalExplorationDestination(active.destination)!==active.destination||duration!==FIRST_EXPLORATION_MS)return 'timer';
  }else if(duration<minimum)return 'timer';
 }
 for(const timer of Object.values(state.breeding?.timers||{})){
  if(timer?.demo!==false)return 'demo';
  if(!Number.isFinite(timer.interval)||timer.interval<24*3_600_000)return 'timer';
 }
 // Old demo settings can have been switched off without removing their history.
 if(Array.isArray(state.events)&&state.events.some(event=>event?.demo===true||event?.origin==='demo_adopt'||event?.name==='demo_grow'))return 'demo';
 return null;
}
