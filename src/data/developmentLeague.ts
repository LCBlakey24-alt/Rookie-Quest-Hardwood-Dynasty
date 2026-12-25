import { nablClubs } from './nabl';
import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type {Player,Team} from '../types/basketball';

export const DEVELOPMENT_FORMAT_VERSION='north-american-development-2026-v1' as const;
export type DevelopmentRegion='Central'|'East'|'South'|'West';
export type DevelopmentConference='East'|'West';
export type DevelopmentClub=Team&{parentClubId:string|null;region:DevelopmentRegion;conference:DevelopmentConference};
// Fictional clubs attached to existing fictional parent IDs, not copied real
// database, roster or brand. Source-backed structural region counts only.
const regions:Record<DevelopmentRegion,readonly string[]>={
 Central:['cle','den','min','det','ind','mia','chi','mil'],
 East:['was','atl','phi','cha','brk','bos','tor','nyk'],
 South:['sat','nol','mem','independent','okc','orl','hou','dal'],
 West:['lag','por','slc','lan','sfo','sac','phx'],
};
const east=new Set(['was','cle','atl','phi','den','cha','nol','brk','bos','det','ind','orl','tor','nyk','chi','mil']);
const positions=['PG','SG','SF','PF','C'] as const;
const archetypes:Player['archetype'][]=['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector','Sixth Man','Slasher','Lockdown Defender','Glass Cleaner','Raw Prospect'];
const given=['Alden','Micah','Rowan','Ellis','Jonah','Noel','Kellan','Rafi','Elias','Ronan','Caleb','Asher','Remy','Darian','Marcus','Reuben'];
const family=['Avery','Baxter','Quinn','Sutton','Travers','Ives','Parker','Reyes','Ellison','Foster','Lang','McCrae','Nash','Walker','Rhodes','Okafor','Vance'];
export function developmentClubs(seed:number,season:number):DevelopmentClub[]{
 if(!Number.isSafeInteger(seed)||!Number.isSafeInteger(season)||season<1)throw Error('Invalid development cohort');
 return Object.entries(regions).flatMap(([label,slots])=>slots.map((slot,i)=>{
  const region=label as DevelopmentRegion, parent=nablClubs.find(c=>c.id==='nabl-'+slot);
  if(slot!=='independent'&&!parent)throw Error('Missing fictional parent');
  // nabl- prefix uses existing 48-minute pro rotation, no separate senior league entry.
  const id='nabl-dev-'+slot,city=parent?.city??'Albuquerque',name=parent?city+' '+parent.nickname+' Development':'Albuquerque Ranges';
  const roster=Array.from({length:10},(_,j)=>{
   const pid=id+'-s'+season+'-p'+(j+1);
   const d=(k:string)=>seededDrawKey(seed+':'+pid,k);
   const age=j<7?18+d('age')%7:25+d('age')%9;
   const overall=54+(j<5?7:0)+d('rating')%13;
   return seedShootingRatings({id:pid,name:given[d('name')%given.length]+' '+family[d('family')%family.length],
    age,position:positions[j%5],role:j<5?'Starter':j<8?'Rotation':'Prospect',archetype:archetypes[j],
    overall,potential:Math.min(94,overall+(age<24?8+d('growth')%12:d('growth')%6)),morale:70,form:67,fatigue:0});
  });
  return {id,name,city,shortName:parent?parent.shortName+'D':'ABQD',nation:parent?.city==='Toronto'?'Canada':'United States',
   primaryColor:parent?.primaryColor??'#476A59',secondaryColor:'#ECEAE5',parentClubId:parent?.id??null,region,conference:east.has(slot)?'East':'West',
   identity:'Fictional professional development club',foundedYear:2010+i,championships:0,historicPlayers:[],legacyStory:'Development pathway',
   playStyle:'Balanced Team Basketball',reputation:48,record:{wins:0,losses:0},roster} satisfies DevelopmentClub;
 }));
}
