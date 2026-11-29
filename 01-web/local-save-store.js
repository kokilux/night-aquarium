// Browser-local persistence only. No reset, network, auto-merge or key migration.
// Compare-before-write + storage events are best effort, NOT a cross-process lock.
export class LocalSaveStore{
 constructor({getStorage,key}){this.getStorage=getStorage;this.key=key;this.expected=null;this.externalRaw=null;this.status='unread';this.blocked=false;}
 read(){
  try{this.expected=this.getStorage().getItem(this.key);this.status='ready';return this.expected;}
  catch(error){this.status='unavailable';this.blocked=true;throw error;}
 }
 protect(){this.status='invalid';this.blocked=true;}
 check(){
  if(['unread','invalid','unavailable'].includes(this.status))return false;
  try{
   const current=this.getStorage().getItem(this.key);
   if(current!==this.expected){this.externalRaw=current;this.status='conflict';this.blocked=true;return false;}
   return !this.blocked;
  }catch(_){this.status='unavailable';this.blocked=true;return false;}
 }
 write(raw){
  if(!this.check())return false;
  try{
   this.getStorage().setItem(this.key,raw);this.expected=raw;this.status='ready';return true;
  }catch(_){this.status='write-failed';this.blocked=true;return false;}
 }
 retry(){
  // Never accept a new baseline or resolve a conflict by retrying.
  if(this.status!=='write-failed')return false;
  this.blocked=false;this.status='ready';return this.check();
 }
 notice(event){if(event.key===this.key||event.key===null)this.check();}
}
