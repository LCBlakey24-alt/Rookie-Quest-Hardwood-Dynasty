import type { Player, Position, PlayerArchetype } from '../types/basketball';
import { courtPositions, adjacentPositions, secondaryPositions } from './positionFamiliarity';
import { physicalObservation } from './scoutingAttributes';

export const scoutArchetypes: readonly PlayerArchetype[] = ['Floor General','Sharpshooter','Slasher','Lockdown Defender','Rim Protector','Stretch Big','Glass Cleaner','Two-Way Wing','Playmaking Big','Sixth Man','Veteran Leader','Raw Prospect'];
export type ScoutBrief = {
 minAge?:number; maxAge?:number; primary?:Position; secondary?:Position;
 minHeight?:number; maxHeight?:number; minWeight?:number; maxWeight?:number;
 minWingspan?:number; maxWingspan?:number; archetype?:PlayerArchetype; maxAnnualWage?:number;
};
const numericLimits = { minAge:[16,60],maxAge:[16,60],minHeight:[140,260],maxHeight:[140,260],
 minWeight:[45,200],maxWeight:[45,200],minWingspan:[140,280],maxWingspan:[140,280],maxAnnualWage:[1,100_000_000] } as const;
export type ScoutNumberKey=keyof typeof numericLimits;
export const scoutNumberKeys=Object.keys(numericLimits) as ScoutNumberKey[];
export function validateScoutBrief(input:ScoutBrief|undefined):boolean {
 if(input===undefined)return true;
 if(!input||typeof input!=='object'||Array.isArray(input))return false;
 if(Object.keys(input).some(k=>!scoutNumberKeys.includes(k as ScoutNumberKey)&&!['primary','secondary','archetype'].includes(k)))return false;
 for(const key of scoutNumberKeys){const n=input[key]; const [lo,hi]=numericLimits[key];
  if(n!==undefined&&(!Number.isSafeInteger(n)||n<lo||n>hi))return false;}
 if(input.primary!==undefined&&!courtPositions.includes(input.primary))return false;
 if(input.secondary!==undefined&&!courtPositions.includes(input.secondary))return false;
 if(input.primary!==undefined&&input.primary===input.secondary)return false;
 if(input.archetype!==undefined&&!scoutArchetypes.includes(input.archetype))return false;
 return ([[input.minAge,input.maxAge],[input.minHeight,input.maxHeight],[input.minWeight,input.maxWeight],[input.minWingspan,input.maxWingspan]] as const)
  .every(([lo,hi])=>lo===undefined||hi===undefined||lo<=hi);
}
export const hasScoutBrief=(brief:ScoutBrief|undefined)=>!!brief&&Object.values(brief).some(v=>v!==undefined);
export type BriefEvidence={status:'matches'|'possible'; notes:string[]; secondary?:Position[]};
const inRange=(value:number,min?:number,max?:number)=>(min===undefined||value>=min)&&(max===undefined||value<=max);
/** Called only when a paid scout returns. Filter on observed facts/bands, not exact hidden attributes.
 * A four-week report can establish the game's adjacent secondary readiness; shorter trips record an unverified lead.
 */
export function scoutBriefEvidence(player:Player, wage:number, weeks:number, brief:ScoutBrief):BriefEvidence|null {
 if(!validateScoutBrief(brief))return null;
 if(!inRange(player.age,brief.minAge,brief.maxAge)||brief.primary&&player.position!==brief.primary||
   brief.archetype&&player.archetype!==brief.archetype||brief.maxAnnualWage!==undefined&&wage>brief.maxAnnualWage)return null;
 const notes:string[]=[];let possible=false;
 let secondary:Position[]|undefined;
 if(brief.secondary){
  if(!adjacentPositions(player.position).includes(brief.secondary))return null;
  if(weeks>=4){secondary=secondaryPositions(player);if(!secondary.includes(brief.secondary))return null;
    notes.push('Secondary role observed: '+brief.secondary);}
  else{possible=true;notes.push('Secondary role '+brief.secondary+' still needs verification');}
 }
 const specs=[['Height',brief.minHeight,brief.maxHeight],['Weight',brief.minWeight,brief.maxWeight],['Wingspan',brief.minWingspan,brief.maxWingspan]] as const;
 if(specs.some(([,lo,hi])=>lo!==undefined||hi!==undefined)){
  const frame=physicalObservation(player).find(group=>group.title==='Frame')?.rows??[];
  for(const [label,lo,hi] of specs){
   if(lo===undefined&&hi===undefined)continue;
   const observed=frame.find(([name])=>name===label)?.[1];
   const match=observed?.match(/^(\d+)–(\d+) (cm|kg)$/);
   if(!match){possible=true;notes.push(label+': unverified');continue;}
   // Use coarse scout observation, not exact physical profile. A boundary-straddling observation remains a lead.
   let low=Number(match[1]),high=Number(match[2]);
   if(weeks<4){low=Math.floor(low/10)*10;high=low+10;}
   if(lo!==undefined&&high<lo||hi!==undefined&&low>hi)return null;
   const full=inRange(low,lo,hi)&&inRange(high,lo,hi);
   if(!full)possible=true;
   notes.push(label+': '+low+'–'+high+' '+match[3]+(full?'':' (boundary needs checking)'));
  }
 }
 if(brief.archetype)notes.push('Observed style: '+brief.archetype);
 if(brief.maxAnnualWage!==undefined)notes.push('Current recorded wage meets ceiling; signing demand may differ');
 return {status:possible?'possible':'matches',notes,...(secondary?{secondary}:{} )};
}
