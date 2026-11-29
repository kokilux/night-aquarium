// Distribution is chosen at build time, never by a URL or a saved switch.
export const IS_RELEASE=typeof __YORU_RELEASE__!=='undefined'&&__YORU_RELEASE__===true;
export const NORMAL_PROFILE='normal-v1';
export const NORMAL_SAVE_KEY='yoru_aquarium_normal_v1';
export const FIRST_EXPLORATION_MS=30_000;

// Accident prevention, not anti-cheat or proof of a save's provenance. Never
// convert demo progress/timers implicitly. Validate BEFORE forgiving migration.
export function normalSaveIssue(state){
 if(state?.settings?.demo!==false||state?.settings?.demo_showcase!==false)return 'demo';
 const profile=state.release_profile;
 if(profile!==undefined&&(!profile||profile.id!==NORMAL_PROFILE||typeof profile.first_exploration_available!=='boolean'))return 'profile';
 const active=state.exploration?.active;
 if(active){
  if(active.demo!==false)return 'demo';
  const duration=active.ends_at-active.started_at;
  if(active.intro===true){
   if(!profile||active.first!==true||profile.first_exploration_available||duration!==FIRST_EXPLORATION_MS)return 'timer';
  }else if(!Number.isFinite(duration)||duration<3*3_600_000)return 'timer';
 }
 for(const timer of Object.values(state.breeding?.timers||{})){
  if(timer?.demo!==false)return 'demo';
  if(!Number.isFinite(timer.interval)||timer.interval<24*3_600_000)return 'timer';
 }
 // Old demo settings can have been switched off without removing their history.
 if(Array.isArray(state.events)&&state.events.some(event=>event?.demo===true||event?.origin==='demo_adopt'||event?.name==='demo_grow'))return 'demo';
 return null;
}
