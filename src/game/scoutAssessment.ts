import type { Player } from '../types/basketball';
import type { AttributeBand } from './scoutingAttributes';
export type ScoutAssessment={confidence:'Tentative'|'Moderate'|'Strong'; strengths:string[]; concerns:string[]; projection:string; comparison?:string};
type Range={low:number;high:number};
const mid=(b:Range)=>(b.low+b.high)/2;
const phrases:Record<string,[string,string]>={
 corner:['Reliable corner shooting option.','Corner shooting may limit floor spacing.'],
 above:['Threat from above the break.','Perimeter shooting may need development.'],
 mid:['Useful mid-range scoring option.','Mid-range creation appears limited.'],
 finish:['Can finish efficiently around the basket.','May struggle to convert inside.'],
 paint:['Promising scoring touch in the paint.','Interior scoring may be a weakness.'],
 handle:['Ball control looks secure.','Pressure may expose their handle.'],
 pass:['Sees useful passing options.','Passing execution may be unreliable.'],
 perimeter:['Can provide perimeter defensive value.','May struggle to contain quicker perimeter opponents.'],
 protect:['Offers rim-protection upside.','May struggle to contest interior attempts.'],
 offensiveBoard:['Can extend possessions on the glass.','Limited offensive rebounding contribution expected.'],
 defensiveBoard:['Can help finish defensive possessions.','Defensive rebounding may need support.'],
 'tendency:structure':['Usually likely to follow the coached sequence.','May depart from the planned rotation when an opportunity appears.'],
 'tendency:creativity':['Comfortable looking for an alternative read.','May rely on the first option when the defence disrupts the action.'],
 'tendency:teamFirst':['Inclined to move the ball and involve teammates.','May favour creating their own shot over moving the ball.'],
};
export function scoutAssessment(bands:readonly AttributeBand[],quality:number,peak?:Range,roster:readonly Player[]=[],candidate?:Pick<Player,'position'|'id'>,sample?:number):ScoutAssessment{
 const confidence=quality>=83&&(sample===undefined||sample>=5)?'Strong':quality>=65?'Moderate':'Tentative';
 const cap=confidence==='Strong'?4:confidence==='Moderate'?2:1;
 const evidence=new Map(bands.map(b=>[b.key,b]));
 const rank=(b:AttributeBand)=>Math.abs(mid(b)-62)-(b.high-b.low)*.4;
 const sorted=[...evidence.values()].filter(b=>phrases[b.key]&&Number.isFinite(b.low)&&Number.isFinite(b.high)).sort((a,b)=>rank(b)-rank(a));
 const strengths=sorted.filter(b=>b.low>=64).map(b=>phrases[b.key][0]).slice(0,cap);
 const concerns=sorted.filter(b=>b.high<=61).map(b=>phrases[b.key][1]).slice(0,cap);
 const team=evidence.get('tendency:teamFirst'),creative=evidence.get('tendency:creativity'),shoot=evidence.get('above'),pass=evidence.get('pass');
 if(confidence!=='Tentative'&&team&&team.low>=69&&shoot&&shoot.low>=68)concerns.unshift('Could pass up good scoring opportunities; watch for overpassing rather than taking an open shot.');
 if(confidence!=='Tentative'&&team&&team.high<=55&&creative&&creative.low>=65)concerns.unshift('May keep dribbling or force an individual creation when moving the ball early would help.');
 if(confidence!=='Tentative'&&team&&team.low>=69&&pass&&pass.low>=65)strengths.unshift('Team-first creator: combines willingness to share with credible passing ability.');
 const projection=peak ? 'Estimated future peak '+peak.low+'–'+peak.high+'. Development, injuries, playing time and coaching can change this.' : 'Future peak not yet assessed; request longer or more complete scouting.';
 let comparison:string|undefined;
 if(peak&&candidate&&confidence!=='Tentative'){
   const same=roster.filter(p=>p.position===candidate.position&&p.id!==candidate.id).sort((a,b)=>Math.abs(a.overall-mid(peak))-Math.abs(b.overall-mid(peak)));
   const ref=same[0];if(ref) comparison=peak.low>ref.overall?'Could surpass '+ref.name+' (current club rating '+ref.overall+'), if the projection is realised.':peak.high>=ref.overall?'Could develop toward or beyond '+ref.name+' (current club rating '+ref.overall+'); the range overlaps.':'Current projection is below '+ref.name+' (current club rating '+ref.overall+'); development may change that.';
 }
 return {confidence,strengths:[...new Set(strengths)].slice(0,cap),concerns:[...new Set(concerns)].slice(0,cap),projection,...(comparison?{comparison}:{})};
}
