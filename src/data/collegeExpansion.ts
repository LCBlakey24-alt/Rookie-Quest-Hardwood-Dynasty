import { collegeTeams, collegeConferences, type CollegeTeam, type CollegePlayer, type CollegeClass } from './collegeTeams';
import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type { Player } from '../types/basketball';

/** Explicit, fictional new-recipe only. The legacy 96-campus generator and IDs stay untouched. */
export const COLLEGE_EXPANSION = 'fictional-di-men-2026-v2' as const;
export const divisionConferences = collegeConferences.flatMap((region, index) =>
  ['East', 'West'].map((side, half) => ({ id: 'division-' + (index*2+half+1), label: region+' '+side,
    region, size: [8,10,12,14][index%4] })));
const given = ['Alden','Amari','Arden','Bryce','Caleb','Camren','Darius','Devon','Eli','Emmett','Ezra','Harlan','Isaac','Jalen','Jasper','Jonah','Julian','Kieran','Leland','Marlon','Miles','Nico','Nolan','Omar','Quincy','Rafael','Rowan','Silas','Theo','Tobias','Trent','Xavier'];
const family = ['Ashmore','Bexley','Cavell','Dunridge','Ellery','Fairmere','Granville','Harcroft','Ingleby','Jarrow','Kenswick','Larkwell','Millward','Nettleford','Ormsley','Pemberly','Quillan','Ravensby','Somerfield','Ternwell','Underbank','Valehurst','Westmoor','Yarwell'];
const suffixes = ['Cedar Institute','River Academy','Summit College','Stonebridge College','Northfield Institute','Oakridge College','Pinecrest Institute'];
const positions = ['PG','SG','SF','PF','C'] as const;
const styles: Player['archetype'][] = ['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector','Sixth Man','Slasher','Lockdown Defender','Glass Cleaner','Playmaking Big'];
export type DivisionPlayer = CollegePlayer & { birthYear:number; birthBeforeSeptember:boolean; firstEnrollmentYear:number; highSchoolClassYear:number; seasonsUsed:number };
export type DivisionSchool = Omit<CollegeTeam,'roster'> & { divisionConferenceId:string; roster:DivisionPlayer[] };

export function collegeEligibilityRemaining(p:Pick<DivisionPlayer,'birthYear'|'birthBeforeSeptember'|'firstEnrollmentYear'|'seasonsUsed'>, year:number, exhaustedBefore2026=false) {
  if (![p.birthYear,p.firstEnrollmentYear,p.seasonsUsed,year].every(Number.isInteger) || p.seasonsUsed<0 || exhaustedBefore2026 || year<p.firstEnrollmentYear) return 0;
  // Autumn academic-year resolution; no exception or academic certification inferred.
  const ageStart=p.birthYear+19+(p.birthBeforeSeptember?0:1);
  const ageRemaining=Math.max(0, Math.min(p.firstEnrollmentYear,ageStart)+5-year);
  const oldRemaining=Math.max(0, Math.min(4-p.seasonsUsed,p.firstEnrollmentYear+5-year));
  return p.firstEnrollmentYear<=2026?Math.max(oldRemaining,ageRemaining):ageRemaining;
}
export function mayEnterDomesticDraft(p:Pick<DivisionPlayer,'birthYear'|'highSchoolClassYear'>, draftYear:number) {
  return Number.isInteger(draftYear)&&Number.isInteger(p.birthYear)&&Number.isInteger(p.highSchoolClassYear)&&
    draftYear-p.birthYear>=19&&draftYear-p.highSchoolClassYear>=1;
}

export function divisionSchools(seed:number, season=1, departures:readonly {playerId:string; season:number}[]=[]):DivisionSchool[] {
  if (!Number.isSafeInteger(seed)||!Number.isInteger(season)||season<1||season>40) throw new Error('Unsupported division recipe');
  const old=collegeTeams(1,seed);
  const declared=new Map(departures.map(d=>[d.playerId,d.season]));
  return divisionConferences.flatMap((conf,i)=>{
    const towns=old.filter(t=>t.conference===conf.region);
    return Array.from({length:conf.size},(_,slot)=>{
      const template=towns[(slot+i%2*3)%towns.length];
      const id='division-men-'+(i+1)+'-'+(slot+1);
      const key=(label:string)=>seededDrawKey(seed+':'+id,label);
      const name=template.city+' '+suffixes[Math.floor(slot/6)+i%2*3]+' '+(i%2===0?'East':'West');
      const reputation=54+key('reputation')%40;
      const roster=Array.from({length:10},(_,j):DivisionPlayer=>{
        let entry=1-j%4;
        const pid=(e:number)=>id+'-p'+(j+1)+'-e'+e;
        const meta=(e:number)=>{
          const year=2025+e;
          const birthYear=year-18-(seededDrawKey(seed+':'+pid(e),'age')%2);
          const birthBeforeSeptember=seededDrawKey(seed+':'+pid(e),'birthday')%12<8;
          return {birthYear,birthBeforeSeptember,firstEnrollmentYear:year,highSchoolClassYear:year,seasonsUsed:0};
        };
        for(let y=1;y<=season;y++){
          const p=meta(entry);
          if((y>1&&(declared.get(pid(entry))??Infinity)<y) || !collegeEligibilityRemaining({...p,seasonsUsed:y-entry},2025+y)) entry=y;
        }
        const playerId=pid(entry), p=meta(entry);
        const n=(label:string)=>seededDrawKey(seed+':'+playerId,label);
        const year=Math.min(4,season-entry+1) as CollegeClass;
        const overall=Math.min(90,58+Math.floor((reputation-54)/6)+(j<5?4:0)+(season-entry)*2+n('ability')%12);
        // Common-name recombination, no real person database. Identity is the unique player ID.
        return {...seedShootingRatings({id:playerId,name:given[n('given')%given.length]+' '+family[n('family')%family.length],
          position:positions[j%5],age:2025+season-p.birthYear,role:j<5?'Starter':'Rotation',archetype:styles[j],
          overall,potential:Math.min(99,overall+5+n('growth')%13),morale:69+n('morale')%17,form:63+n('form')%16}),
          ...p,seasonsUsed:season-entry,classYear:year,entrySeason:entry};
      });
      // Deliberately no inherited crest URL or official school identity.
      return {...template,id,name,shortName:('D'+(i+1)+'-'+(slot+1)),identity:conf.label,divisionConferenceId:conf.id,
        reputation,roster,logoUrl:undefined,legacyStory:'Fictional programme in '+conf.label+'.'};
    });
  });
}
