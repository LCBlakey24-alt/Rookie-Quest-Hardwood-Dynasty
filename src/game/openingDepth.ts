import {seededDrawKey} from './competitionRules';
import {seedShootingRatings} from './playerSkills';
import type {Player,Position,Team} from '../types/basketball';

// Reserved opening names never enter the generator's pinned name-part lists.
// The arrays are positional and append-only: do not reorder existing clubs.
const british = [
 'Alfie Ainscough','Ronan Appleton','Sebastian Ashdown','Tomas Bickerton','Dylan Catterall','Ivo Chisnall',
 'Kellan Eddowes','Aled Fairbrother','Jenson Fothergill','Amon Goodram','Huw Hesketh','Murray Isherwood',
 'Alasdair Kirkbride','Eben Leadbetter','Otis Litherland','Fraser Muggleton','Kit Newcombe','Callum Ormrod',
 'Rafe Pickavance','Ned Ramsbottom','Bryn Shakeshaft','Felix Titterington','Ewan Welsby','Iwan Woollacott',
];
const northAmerica = [
 'DeAndre Ahlquist','Dajuan Armitstead','Jaylen Bartholomae','Terrell Beckendorf','Taj Berringer','Devonte Bohlman',
 'Branson Brumbaugh','Tyrese Burkhalter','Khalil Casseday','Denzel Clinkscales','Malachi Dellinger','Keandre Dillashaw',
 'Jalen Dinkelman','Daquan Eltringham','Darnell Flanagin','Kendall Fulkerson','Jabari Gannaway','Dante Geddings',
 'Mikael Groshong','Javon Gummersall','Tyrell Habersham','Camden Hallenbeck','Jamir Harshman','Kameron Haverstick',
 'Kyree Hilderbrandt','Armand Hockenberry','Jayce Hollingshead','Damaris Hunsucker','Deron Jarnagin','Jaylon Ketterling',
 'Kade Knapper','Zaire Krumwiede','Jamari Laudermilk','Jovon Lichtenberg','Amari Louthan','Kayson Manigault',
 'Dre McElhenney','Dorian McElravy','Jovanni Mincey','Isaiah Molyneaux','Trevyn Norred','Brayden Ohlendorf',
 'Kellen Overbaugh','Deon Pafford','Jahan Pendergraft','Tyran Pfefferkorn','Devin Quisenberry','Khalid Reifsnider',
 'Kendrick Renslow','Rylan Schappert','Malik Schwendemann','Ari Shellenbarger','Jalen Sinsel','Makai Staggs',
 'Cayden Sundstrom','Elijah Taliaferro','Trey Umphress','Darius Vandergriff','Kaiden Wamsganz','Dijon Ziegenhagen',
];
const positions:Position[]=['PG','SG','SF','PF','C'];
const archetypes={PG:'Floor General',SG:'Sharpshooter',SF:'Two-Way Wing',PF:'Stretch Big',C:'Rim Protector'} as const;
export const isOpeningDepthId=(id:string)=>id.startsWith('opening-depth-v2:');
/** A new opening recipe only. Keep the balanced-v1 players and contracts unchanged.
 * Add two funded depth contracts, never two equivalent starters. Salaries use
 * fictional game-economy units rather than claim real SLB/NBA salary figures. */
export function expandedOpeningRoster(club:Team,balanced:Player[],league:string,index:number):Player[]{
 const target=league==='BSBL'?12:league==='NABL'?14:balanced.length;
 if(target<=balanced.length||balanced.length!==target-2)return balanced;
 const names=league==='BSBL'?british:northAmerica;
 if(!names[index*2+1])throw new Error('Missing authored depth identity');
 const result=[...balanced];
 for(let slot=0;result.length<target;slot++){
  const id='opening-depth-v2:'+club.id+':'+slot;
  const draw=(key:string)=>seededDrawKey(id,key);
  const occupied=(p:Position)=>result.filter(x=>x.position===p).length;
  const available=positions.filter(p=>!result.some(x=>isOpeningDepthId(x.id)&&x.position===p));
  const position=[...available].sort((a,b)=>occupied(a)-occupied(b)||draw(a)-draw(b))[0];
  const age=slot===0?21+draw('age')%4:27+draw('age')%6;
  const overall=(league==='NABL'?59:55)+draw('overall')%9;
  const potential=Math.min(88,overall+(slot===0?8+draw('development')%12:draw('development')%4));
  const annualWage=(league==='NABL'?62000:42000)+draw('wage')%9*1000;
  const player:Player={id,name:names[index*2+slot],age,position,role:slot===0?'Prospect':'Depth',
   archetype:archetypes[position],overall,potential,form:64+draw('form')%8,morale:68+draw('morale')%8,fatigue:0,
   contract:{annualWage,yearsRemaining:slot===0?2:1,status:slot===0?'Youth Deal':'Expiring'}};
  result.push(seedShootingRatings(player));
 }
 return result;
}
