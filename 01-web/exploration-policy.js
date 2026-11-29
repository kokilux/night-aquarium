// Shared by migration and normal-import validation. An old name is not a
// blanket three-hour bypass: it inherits its explicit destination's minimum.
import {DESTINATIONS} from './catalog.js';
export const LEGACY_EXPLORATION_DESTINATIONS=Object.freeze({
 coast:'open-ocean',fresh:'river',
 'cold-sea':'open-ocean','warm-sea':'open-ocean',
 'large-cold-sea':'open-ocean','large-warm-sea':'open-ocean',
 beach:'coastal',reef:'coastal',
 'estuary-tropical':'estuary','estuary-north':'estuary'
});
const durations=new Map(DESTINATIONS.map(destination=>[destination.id,destination.time]));
export function canonicalExplorationDestination(id){
 if(durations.has(id))return id;
 return Object.prototype.hasOwnProperty.call(LEGACY_EXPLORATION_DESTINATIONS,id)?LEGACY_EXPLORATION_DESTINATIONS[id]:null;
}
export function normalExplorationMinimumMs(id){return durations.get(canonicalExplorationDestination(id))??null;}
