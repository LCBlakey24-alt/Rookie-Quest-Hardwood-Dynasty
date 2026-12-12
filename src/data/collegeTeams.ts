import { collegeSupportingColours } from './clubSupportingColours';
import { entrantPortrait } from '../game/portraitCohorts';
import type { CareerPortraits } from '../game/careerPortraits';
import { clubCrestImage } from '../game/clubCrests';
import { seededDrawKey } from '../game/competitionRules';
import { createSeasonFixtures } from './fixtures';
import { seedShootingRatings } from '../game/playerSkills';
import type { Fixture, Player, Team } from '../types/basketball';

const campuses = {
  'Atlantic Coast': 'Portland ME|Providence|Hartford|Albany|Newark|Wilmington',
  'Mid-Atlantic': 'Pittsburgh|Harrisburg|Baltimore|Richmond|Norfolk|Roanoke',
  'Carolina Piedmont': 'Raleigh|Greensboro|Winston-Salem|Charlotte|Greenville SC|Columbia',
  'Southern Tide': 'Charleston|Savannah|Jacksonville|Orlando|Tampa|Gainesville',
  'Gulf States': 'Mobile|Birmingham|Montgomery|Pensacola|New Orleans|Baton Rouge',
  'Appalachian': 'Lexington|Louisville|Knoxville|Chattanooga|Asheville|Huntington',
  'Great Lakes': 'Detroit|Grand Rapids|Toledo|Cleveland|Buffalo|Erie',
  'Midwest': 'Chicago|Peoria|Indianapolis|Fort Wayne|South Bend|Evansville',
  'Upper Lakes': 'Milwaukee|Madison|Green Bay|Duluth|Minneapolis|Fargo',
  'Prairie': 'Des Moines|Omaha|Sioux Falls|Lincoln|Topeka|Wichita',
  'Crossroads': 'St. Louis|Kansas City|Springfield MO|Tulsa|Oklahoma City|Little Rock',
  'Lone Star': 'Dallas|Fort Worth|Austin|San Antonio|Houston|El Paso',
  'Mountain': 'Denver|Colorado Springs|Salt Lake City|Ogden|Boise|Missoula',
  'Southwest': 'Albuquerque|Santa Fe|Phoenix|Tucson|Las Vegas|Reno',
  'Pacific South': 'San Diego|Long Beach|Irvine|Fresno|Bakersfield|Santa Barbara',
  'Pacific North': 'Sacramento|Oakland|Eugene|Portland OR|Salem|Spokane',
} as const;
export const collegeConferences = Object.keys(campuses) as Array<keyof typeof campuses>;
export const collegeClassLabels = ['Freshman','Sophomore','Junior','Senior'] as const;
const given = 'Aaron|Adrian|Amari|Andre|Ashton|Blake|Brandon|Bryce|Caleb|Cam|Carter|Cedric|Cole|Damon|Darius|Devin|Eli|Elijah|Evan|Felix|Griffin|Isaac|Jamal|Jalen|Jared|Jeremy|Jonah|Jordan|Julian|Kendrick|Kyle|Leon|Malik|Marcus|Micah|Miles|Nate|Nolan|Omar|Parker|Quincy|Rafael|Reed|Riley|Samir|Tariq|Theo|Trent|Tyler|Victor|Zane'.split('|');
const families = 'Adams|Allen|Avery|Banks|Baxter|Bennett|Boone|Brooks|Calder|Carter|Cross|Davis|Dawson|Ellis|Emery|Finch|Ford|Foster|Gaines|Graves|Hall|Harris|Hayes|Hill|Holt|Irwin|James|King|Lane|Lewis|Mason|Mills|Moore|Nash|Owens|Parker|Perry|Reed|Reyes|Rhodes|Robins|Shaw|Scott|Stone|Taylor|Turner|Vance|West|White|Young|York'.split('|');
const nicknames = ['Foundry','Kestrels','Gales','Comets','Timberline','Railhawks','Stonebreakers','Cyclones','Halos','Voyagers','Oaks','Dunes','Anchors','Thunderheads','Meridians','Pioneers'];
const palette = ['#3076BC','#B95072','#CB7036','#723CB3','#247C76','#A66D20','#498C5D','#4C71C4'];
const positions = ['PG','SG','SF','PF','C'] as const;
const archetypes: Player['archetype'][] = ['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector','Sixth Man','Slasher','Lockdown Defender','Glass Cleaner','Playmaking Big'];
export type CollegeClass = 1|2|3|4;
export type CollegePlayer = Player & { classYear: CollegeClass; entrySeason: number };
export type CollegeTeam = Omit<Team,'roster'> & { conference: typeof collegeConferences[number]; roster: CollegePlayer[] };

export type CollegeDeparture = { playerId:string; season:number };
export function collegeTeams(season: number, universeSeed: number, departures: readonly CollegeDeparture[] = [], portraits?: CareerPortraits): CollegeTeam[] {
  const declared = new Map(departures.map(({playerId,season}) => [playerId,season]));
  return collegeConferences.flatMap((conference, group) => campuses[conference].split('|').map((locality, slot) => {
    const i = group * 6 + slot;
    const id = `col-${group+1}-${slot+1}`;
    const shortName = `U${(i+1).toString(36).toUpperCase().padStart(2,'0')}`;
    const nickname = nicknames[(i*7 + group)%nicknames.length];
    const primaryColor = palette[(slot + 3*group) % palette.length];
    const [secondaryColor, tertiaryColor] = collegeSupportingColours(conference, slot);
    const reputation = 57+seededDrawKey(id,'program')%29;
    const name = `${locality} ${nickname} College`;
    // Four staggered recruiting places age together. Graduating players make room for the next intake.
    const roster = Array.from({length:10},(_,j):CollegePlayer=>{
      const base=j%4;
      let entrySeason=1-base;
      const cohortId=(entry:number)=>`${id}-p${j+1}-e${entry}`;
      for(let year=1;year<season;year++) {
        if(year-entrySeason>=3 || (declared.get(cohortId(entrySeason))??Infinity)<=year) entrySeason=year+1;
      }
      const year=(season-entrySeason+1) as CollegeClass;
      const playerId=cohortId(entrySeason);
      const n=(label:string)=>seededDrawKey(`${universeSeed}:${playerId}`,label);
      const overall=62 + (j<5?4:0) + Math.floor((reputation-57)/7) + (year-1)*2 + n('ability')%9;
      const possible=overall+4+n('growth')%12;
      return {...seedShootingRatings({
        id:playerId, ...entrantPortrait(playerId, entrySeason, portraits), name:`${given[n('given')%given.length]} ${families[n('family')%families.length]}`,
        position:positions[j%5],age:17+year+n('birthday')%2,role:j<5?'Starter':'Rotation',archetype:archetypes[j],
        overall,potential:Math.min(96,possible),morale:68+n('morale')%17,form:63+n('form')%16,
      }),classYear:year,entrySeason};
    });
    return {id,name,conference,city:locality,shortName,nation:'United States',primaryColor,secondaryColor,
      tertiaryColor,reputation,roster,logoUrl:clubCrestImage({ id, name, shortName, primaryColor, secondaryColor }),
      identity:conference,playStyle:'Balanced Team Basketball',foundedYear:1901+(i*17)%67,championships:0,
      historicPlayers:[],legacyStory:`${name} competes in the ${conference}.`,record:{wins:0,losses:0}};
  }));
}

type CollegeFixture = Fixture & { stage: 'nonconference' | 'conference'; };
export function collegeRegularSchedule(teams: CollegeTeam[], season: number): CollegeFixture[] {
  const groups=collegeConferences.map(conf=>teams.filter(t=>t.conference===conf));
  const prefix=`college-s${season}`;
  const outside: CollegeFixture[]=[];
  // Three regional opponents home and three away, with no same-conference game here.
  for(let i=0;i<groups.length;i++) for(let d=1;d<=3;d++) for(let j=0;j<6;j++) {
    const home=groups[i][j], away=groups[(i+d)%groups.length][(j+season+d)%6];
    const round=d*2-(Math.floor(i/d)%2===0?1:0);
    outside.push({id:`${prefix}-nc-${i}-${d}-${j}`,round,homeTeamId:home.id,awayTeamId:away.id,stage:'nonconference'});
  }
  // Greedy re-slots the wraparound fixtures instead of allowing two games in one scheduling slot.
  const occupied:Set<string>[]=[];
  for(const game of outside.sort((a,b)=>a.round-b.round)) {
    let i=occupied.findIndex(set=>!set.has(game.homeTeamId)&&!set.has(game.awayTeamId));
    if(i<0){i=occupied.length;occupied.push(new Set());}
    occupied[i].add(game.homeTeamId);occupied[i].add(game.awayTeamId);game.round=i+1;
  }
  return [...outside,...groups.flatMap((group,i)=>createSeasonFixtures(group.map(t=>t.id),`${prefix}-conf-${i}-`).map(g=>({
    ...g,round:g.round+occupied.length,stage:'conference' as const,
  })))].sort((a,b)=>a.round-b.round||a.id.localeCompare(b.id));
}
