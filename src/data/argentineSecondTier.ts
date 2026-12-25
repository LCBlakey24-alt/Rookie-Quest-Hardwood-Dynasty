import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type { Player,Team } from '../types/basketball';
export type ArgentineConference='North'|'South';
// Original fictional identities, geographic slots based on the 2026/27 regions.
// Not official teams, logos, player names, honours or contracts.
const north=[
 ['La Rioja','Condors'],['San Miguel de Tucumán','Moonhawks'],['Córdoba','Crimson Peaks'],['Colonia Caroya','Iron Vines'],
 ['Mercedes','Marsh Foxes'],['San Francisco','Silver Comets'],['Córdoba','Quarry Kings'],['Santiago del Estero','Sun Jackals'],
 ['San Salvador de Jujuy','Sky Riders'],['Posadas','Jungle Lanterns'],['La Rioja','Copper Canyons'],['Salta','Andean Echoes'],
 ['San Francisco','Forge Birds'],['Gálvez','Amber Wheels'],['Suardi','Prairie Talons'],['Santa Fe','River Kites'],['Resistencia','Wind Wolves'],
] as const;
const south=[
 ['Venado Tuerto','Horizon Stags'],['Gualeguaychú','Harbour Flames'],['Junín','Lake Runners'],['Armstrong','Trail Hammers'],
 ['Viedma','Tide Sharks'],['La Plata','Stone Swifts'],['Colón','Reed Breakers'],['Pergamino','Golden Meteors'],
 ['General Pico','Field Hawks'],['Rosario','Dock Spirits'],['Mar del Plata','Sea Ravens'],['Avellaneda','Copper Arrows'],
 ['San Nicolás','Cliff Titans'],['Buenos Aires','Metro Sparks'],['Concepción del Uruguay','Blue Rapids'],['Mar del Plata','Salt Falcons'],['Bahía Blanca','Bay Storms'],
] as const;
const first=['Agustín','Bruno','Cristian','Diego','Emiliano','Facundo','Gonzalo','Ignacio','Joaquín','Lucas','Marcos','Nicolás','Pablo','Ramiro','Adrián','Matías','Iván','Leandro','Tomás','Santiago','Benjamín','Damián','Martín','Felipe'];
const last=['Acosta','Aguirre','Alonso','Benítez','Cáceres','Domínguez','Escobar','Ferreyra','Gómez','Herrera','Ibarra','López','Martínez','Navarro','Ortega','Peralta','Rivero','Suárez','Vega','Sosa','Molina'];
const pos=['PG','SG','SF','PF','C'] as const;
const archetypes:Player['archetype'][]=['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector','Sixth Man','Slasher','Lockdown Defender','Glass Cleaner','Playmaking Big','Veteran Leader','Raw Prospect'];
const colours=['#397D9D','#B15568','#D18C48','#7063B5','#339775','#A38A43','#4C9894','#9555A6','#C65B4D','#556F9E','#AD6480','#647B4B'];
function club(city:string,mascot:string,side:ArgentineConference,index:number):Team{
 const id='arg2-'+side[0].toLowerCase()+'-'+String(index+1).padStart(2,'0'),draw=(label:string)=>seededDrawKey(id,label);
 const ordinal=index+(side==='North'?0:17),name=city+' '+mascot,rep=48+draw('reputation')%18;
 return {id,city,name,shortName:'A'+side[0]+String(index+1).padStart(2,'0'),nation:'Argentina',primaryColor:colours[ordinal%colours.length],
 secondaryColor:'#17253C',tertiaryColor:'#E6E1D2',identity:side+' Conference',playStyle:'Balanced Team Basketball',reputation:rep,
 foundedYear:1960+draw('founded')%55,championships:0,historicPlayers:[],legacyStory:'Fictional regional club competing in Argentina’s second tier.',
 record:{wins:0,losses:0},roster:Array.from({length:12},(_,j)=>{
  const slot=ordinal*12+j,pid=id+'-p'+(j+1),n=(field:string)=>seededDrawKey(pid,field);
  const age=j===11?18+n('age')%4:j===10?30+n('age')%7:20+n('age')%12;
  const overall=(j<5?62:j<10?57:51)+Math.floor((rep-48)/4)+n('rating')%8;
  return seedShootingRatings({id:pid,name:first[slot%first.length]+' '+last[Math.floor(slot/first.length)],position:pos[j%5],
   role:j<5?'Starter':j<10?'Rotation':j===10?'Depth':'Prospect',archetype:archetypes[j],age,overall,
   potential:overall+(age<24?6+n('potential')%11:age<31?n('potential')%5:0),form:64+n('form')%17,morale:66+n('morale')%19,
   contract:{annualWage:Math.round((22000+overall*900+n('wage')%12000)/1000)*1000,yearsRemaining:1+n('term')%3,status:'Secure'}});
 })};
}
export const argentineSecondTierClubs:Team[]=[...north.map(([city,mascot],i)=>club(city,mascot,'North',i)),...south.map(([city,mascot],i)=>club(city,mascot,'South',i))];
export const argentineSecondTierMembership={North:argentineSecondTierClubs.slice(0,17).map(c=>c.id),South:argentineSecondTierClubs.slice(17).map(c=>c.id)};
