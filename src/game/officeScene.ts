import type { Team } from '../types/basketball';
import type { VenueSite } from './arenaDevelopment';

/** Presentation recipe only: no career migrations, randomness or address data. */
export type OfficeRoom = 'home'|'club'|'regional'|'executive';
export type WindowView = 'waterfront'|'river'|'hills'|'urban'|'lowrise'|'neutral';
export type OfficeScene = { version:1; room:OfficeRoom; facilityLabel:string; locationLabel:string; view:WindowView; seed:number; installedOffice:boolean };
type Location = Pick<Team,'city'|'nation'>;
const curated: Record<string,WindowView> = {
  'england:bristol':'waterfront','england:london':'river','england:manchester':'urban','england:birmingham':'urban',
  'england:sheffield':'hills','england:newcastle':'river','england:leeds':'urban','england:leicester':'lowrise',
  'scotland:glasgow':'river','scotland:edinburgh':'hills','wales:cardiff':'waterfront',
  'united states:new york':'urban','united states:los angeles':'urban','united states:chicago':'waterfront','united states:miami':'waterfront',
  'united states:orlando':'lowrise','united states:boston':'waterfront','united states:san francisco':'hills',
  'canada:toronto':'waterfront','united states:denver':'hills','united states:philadelphia':'urban',
  'spain:madrid':'urban','spain:barcelona':'waterfront','spain:valencia':'waterfront','spain:bilbao':'hills',
  'france:paris':'river','germany:berlin':'urban','italy:rome':'lowrise','greece:athens':'hills',
  'türkiye:istanbul':'waterfront','argentina:buenos aires':'waterfront','argentina:córdoba':'lowrise',
  'brazil:rio de janeiro':'hills','brazil:são paulo':'urban','australia:sydney':'waterfront',
  'australia:melbourne':'river','new zealand:auckland':'waterfront','south korea:seoul':'river',
  'china:shanghai':'river','china:beijing':'urban','japan:tokyo':'urban','japan:osaka':'river',
  'portugal:lisbon':'hills','portugal:porto':'river','lithuania:vilnius':'lowrise',
  'serbia:belgrade':'river','croatia:zagreb':'lowrise','slovenia:ljubljana':'river',
  'latvia:riga':'river','czechia:prague':'river','romania:bucharest':'urban','belgium:brussels':'urban',
  'monaco:monaco':'waterfront','andorra:andorra la vella':'hills',
};
function hash(s:string) { let h=2166136261; for(const c of s) h=Math.imul(h^c.charCodeAt(0),16777619); return h>>>0; }
export function officeScene(team:Location,site:Pick<VenueSite,'grade'|'support'>|undefined,today:number,context:'senior'|'youth'='senior'):OfficeScene {
  const city=typeof team.city==='string'?team.city.trim():'';
  const country=typeof team.nation==='string'?team.nation.trim():'';
  const key=(country+':'+city).toLowerCase();
  const grade=site?.grade;
  const validGrade=Number.isInteger(grade)&&grade!>=0&&grade!<=4?grade!:0;
  const completed=site?.support?.office;
  // project.target/quote is never an installed office. Migration-free for old saves.
  const installedOffice=validGrade>=2&&Number.isSafeInteger(completed)&&completed!>=0&&completed!<=today;
  const room:OfficeRoom=context==='youth'&&!installedOffice?'home':validGrade===0?'home':
    validGrade===1||validGrade===2&&!installedOffice?'club':
    validGrade>=3&&installedOffice?'executive':'regional';
  return {version:1,room,installedOffice,
    facilityLabel:room==='home'?'Home desk':room==='club'?'Shared club office':room==='regional'?(installedOffice?'Dedicated front office':'Regional club office'):'Executive front office',
    locationLabel:city&&country?city+', '+country:city||country||'Unspecified location',
    // Unmapped cities deliberately get an illustrative neutral townscape, not assumed landmarks.
    view:curated[key]??'neutral',seed:hash(key)};
}
