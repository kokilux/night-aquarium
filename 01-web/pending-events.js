// Notifications are presentation, never the source of acquired fish or rewards.
// Bound the modal queue while retaining a count of every overflow notification.
export const MAX_PENDING_EVENTS=500;
export const PENDING_SUMMARY_TYPES=Object.freeze(['birth','discovery','today','award','evolution','other']);
const types=new Set(PENDING_SUMMARY_TYPES);

export function compactPending(state){
 if(state.pending.length<=MAX_PENDING_EVENTS)return false;
 // Keep the first card stable, including while its modal is already visible.
 const overflow=state.pending.splice(MAX_PENDING_EVENTS-1),counts={};
 const add=(type,n)=>{counts[type]=Math.min(Number.MAX_SAFE_INTEGER,(counts[type]||0)+n);};
 for(const event of overflow){
  if(event.type==='summary')for(const [type,n] of Object.entries(event.counts))add(type,n);
  else add(types.has(event.type)?event.type:'other',1);
 }
 state.pending.push({type:'summary',counts});
 return true;
}

export function queuePending(state,event,{front=false}={}){
 if(front)state.pending.unshift(event);else state.pending.push(event);
 compactPending(state);
}
