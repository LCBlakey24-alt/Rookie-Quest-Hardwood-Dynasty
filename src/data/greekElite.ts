import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type { Player, Team } from '../types/basketball';

export const GREEK_ELITE_RECIPE='hellenic-second-tier-2026-v1' as const;
/** Original fictional clubs in Greek localities, no real league identity or player data. */
const identities=[
 ['Athens','Cedar Owls'],['Thessaloniki','Northern Comets'],['Patras','Coral Breakers'],['Volos','Harbour Lynx'],
 ['Larissa','Plain Runners'],['Heraklion','Olive Suns'],['Ioannina','Lake Wardens'],['Kavala','Coastal Hawks'],
 ['Kalamata','Orchard Kings'],['Kozani','Mountain Sparks'],['Serres','Golden Foxes'],['Xanthi','Valley Arrows'],
 ['Chania','Island Tides'],['Corinth','Isthmus Wolves'],['Komotini','Eastern Ravens'],['Chalcis','Bridge Giants'],
] as const;
const colours=['#3079B3','#A34C69','#BD703C','#7259B0','#338874','#AF8B33','#347A91','#7868A5'];
const first=['Alekos','Antonis','Apostolos','Aris','Dion','Elias','Ermis','Filippos','Ilias','Ionas','Lefteris','Markos','Nestor','Nikos','Orestis','Pavlos','Petros','Stavros','Thanos','Vasilis','Theo','Rafael','Adrian','Elliot'];
const family=['Argyros','Vrettis','Pallis','Raptis','Kalogeris','Marinos','Daskas','Sideris','Mylonas','Alevras','Dellis','Lyras','Zevras','Kouris','Kyriazis','Mavros','Petrakis','Skaris','Zervas','Dritsas','Tzimas','Vlachos','Varlas','Frangis'];
const positions=['PG','SG','SF','PF','C'] as const;
const styles:Player['archetype'][]=['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector','Sixth Man','Slasher','Lockdown Defender','Glass Cleaner','Playmaking Big','Veteran Leader','Raw Prospect'];
export function greekEliteOpeningClubs(seed:number):Team[]{
 if(!Number.isSafeInteger(seed))throw Error('Invalid second-tier recipe seed');
 const nameOffset=seededDrawKey(seed,'greek-elite-names')%(first.length*family.length);
 return identities.map(([city,nickname],i)=>{
  const id='hellenic2-'+String(i+1).padStart(2,'0'),base=seededDrawKey(seed+':'+id,'programme')%9;
  const roster=Array.from({length:12},(_,j)=>{
   const pid=id+'-opening-'+(j+1);
   const n=(label:string)=>seededDrawKey(seed+':'+pid,label);
   const age=j>=10?18+n('age')%4:j<3?24+n('age')%10:20+n('age')%11;
   const overall=53+base+(j<5?8:j<10?4:0)+n('ability')%11;
   const nameIndex=(nameOffset+(i*12+j)*37)%(first.length*family.length);
   return seedShootingRatings({id:pid,name:first[nameIndex%first.length]+' '+family[Math.floor(nameIndex/first.length)],
    position:positions[j%5],age,role:j<5?'Starter':j<10?'Rotation':'Prospect',archetype:styles[j],
    overall,potential:Math.min(91,overall+(age<24?7+n('potential')%12:1+n('potential')%7)),morale:69+n('morale')%13,form:64+n('form')%12,fatigue:0});
  });
  return {id,name:city+' '+nickname,city,nickname,shortName:'HE'+String(i+1).padStart(2,'0'),nation:'Greece',
   primaryColor:colours[i%colours.length],secondaryColor:'#EEEDE6',reputation:43+base*3,roster,
   identity:'Fictional Hellenic second-tier club',playStyle:'Balanced Team Basketball',
   foundedYear:1980+i*2,championships:0,historicPlayers:[],legacyStory:'Original fictional second-tier programme',
   record:{wins:0,losses:0}} satisfies Team;
 });
}
