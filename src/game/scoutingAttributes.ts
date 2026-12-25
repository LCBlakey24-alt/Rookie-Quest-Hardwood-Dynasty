import type { Player } from '../types/basketball';
import { playerSkills, skillLabels, type Skill } from './playerSkills';
import { detailedSkills, spotRatings, handSkills, courtSpots, detailGroups, type CourtSpotId, type DetailedSkills } from './courtSkills';
import { physicalProfileRows } from './physicalProfile';
import { courtTendencies, tendencyLabels, type TendencyKey } from './courtTendencies';
export type AttributeKey = Skill | `spot:${CourtSpotId}` | `detail:${keyof DetailedSkills}` | 'hand:left' | 'hand:right' | `tendency:${TendencyKey}`;
export type AttributeBand={key:AttributeKey;low:number;high:number};
export const coreAttributeKeys=Object.keys(skillLabels) as Skill[];
const detailedKeys=detailGroups.flatMap(group=>Object.keys(group.ratings).map(id=>'detail:'+id)) as AttributeKey[];
const spotKeys=courtSpots.map(({id})=>`spot:${id}` as const);
const handKeys=['hand:left','hand:right'] as const;
export const tendencyKeys=Object.keys(tendencyLabels).map(key=>'tendency:'+key) as AttributeKey[];
export const fullAttributeKeys:readonly AttributeKey[]=[...coreAttributeKeys,...detailedKeys,...spotKeys,...handKeys,...tendencyKeys];
export function attributeRatings(player:Player):Record<AttributeKey,number>{
 const base=playerSkills(player),detail=detailedSkills(player,base),spots=spotRatings(player,base),hands=handSkills(player,base.handle);
 return {...base,...Object.fromEntries(Object.entries(detail).map(([id,value])=>['detail:'+id,value])),
 ...Object.fromEntries(Object.entries(spots).map(([id,value])=>['spot:'+id,value])),
 'hand:left':hands.left,'hand:right':hands.right,...Object.fromEntries(Object.entries(courtTendencies(player)).map(([key,v])=>['tendency:'+key,v]))} as Record<AttributeKey,number>;
}
const clamp=(n:number)=>Math.max(25,Math.min(99,n));
function bias(key:string,width:number){let hash=0;for(const c of key)hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;return hash%(2*width+1)-width;}
export function observeAttributes(player:Player,keys:readonly AttributeKey[],radius:number,seed:string):AttributeBand[]{
 const ratings=attributeRatings(player);
 return [...new Set(keys)].map(key=>{
   const middle=ratings[key]+bias(seed+':'+key,Math.max(1,Math.floor(radius/3)));
   return {key,low:clamp(middle-radius),high:clamp(middle+radius)};
 });
}
export function regionalAttributeKeys(player:Player,weeks:number):readonly AttributeKey[]{
 const relevant:Record<Player['position'],Skill[]>={
 PG:['handle','pass','above','perimeter'],SG:['corner','above','mid','handle'],
 SF:['finish','corner','mid','perimeter'],PF:['paint','finish','protect','defensiveBoard'],C:['finish','protect','offensiveBoard','defensiveBoard']};
 const order=[...new Set([...relevant[player.position],...coreAttributeKeys])];
 return weeks>=8?fullAttributeKeys:weeks>=4?[...order,...detailedKeys,...handKeys,...tendencyKeys]:weeks>=2?order.slice(0,8):order.slice(0,4);
}
export const physicalObservation=(player:Player)=>physicalProfileRows(player,detailedSkills(player,playerSkills(player)),'assessed')
  .filter(group=>!group.title.startsWith('Athleticism'));
export type PhysicalObservation=ReturnType<typeof physicalObservation>;
export function validAttributeBands(bands:unknown):AttributeBand[]{
 if(!Array.isArray(bands))return [];
 const allowed=new Set(fullAttributeKeys);
 return bands.filter(b=>b&&allowed.has(b.key)&&Number.isFinite(b.low)&&Number.isFinite(b.high)&&b.low>=25&&b.high<=99&&b.low<=b.high);
}
