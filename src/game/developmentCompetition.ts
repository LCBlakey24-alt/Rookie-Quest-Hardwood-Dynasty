import {developmentClubs,DEVELOPMENT_FORMAT_VERSION,type DevelopmentClub} from '../data/developmentLeague';
import {NABL_RULES,seededDrawKey} from './competitionRules';
import {createSeededRng} from './rng';
import {simulateGame,type SimulatedGameResult} from './simulateGame';
import type {Fixture} from '../types/basketball';
type Stage='tipoff'|'showcase-quarter'|'showcase-semi'|'showcase-consolation'|'showcase-other'|'showcase-final'|'regular'|'playoff-first'|'playoff-semi'|'playoff-conference'|'playoff-final';
export type DevelopmentFixture=Fixture&{stage:Stage;countsRegular:boolean};
export type DevelopmentResult={fixture:DevelopmentFixture;homeScore:number;awayScore:number;winnerId:string;homeBox?:SimulatedGameResult['homeBoxScore'];awayBox?:SimulatedGameResult['awayBoxScore'];courtRules?:'developmental-2026-v1'|'nabl-approximation';targetOvertime?:SimulatedGameResult['targetOvertime']};
export type DevelopmentSeason={version:typeof DEVELOPMENT_FORMAT_VERSION;seed:number;season:number;games:DevelopmentResult[];courtRecipe?:'developmental-2026-v1'};
const fixture=(id:string,stage:Stage,round:number,h:string,a:string,countsRegular=false,neutral=false):DevelopmentFixture=>({id,stage,round,homeTeamId:h,awayTeamId:a,countsRegular,...(neutral?{neutralVenue:true}:{})});
export function newDevelopmentSeason(seed:number,season:number):DevelopmentSeason{
 developmentClubs(seed,season);return {version:DEVELOPMENT_FORMAT_VERSION,seed,season,games:[]};
}
/** Separate opt-in recipe; legacy reserve seasons still replay with the NBA approximation. */
export const newDevelopmentRulesSeason=(seed:number,season:number):DevelopmentSeason=>({...newDevelopmentSeason(seed,season),courtRecipe:'developmental-2026-v1'});
const idOrder=(clubs:DevelopmentClub[])=>clubs.map(c=>c.id);
function ring(ids:string[],offset:number){return ids.map((h,i)=>[h,ids[(i+offset)%ids.length]] as const);}
function circle(ids:string[]):Array<Array<readonly [string,string]>>{
 let rotation=ids.length%2?[...ids,'']:[...ids];
 const rounds:Array<Array<readonly [string,string]>>=[];
 for(let i=0;i<rotation.length-1;i++){
  const pairs=Array.from({length:rotation.length/2},(_,j)=>[rotation[j],rotation[rotation.length-1-j]] as const).filter(([h,a])=>h&&a);
  rounds.push(pairs);rotation=[rotation[0],rotation.at(-1)!,...rotation.slice(1,-1)];
 }
 return rounds;
}
function nonconflictRounds(pairs:readonly (readonly [string,string])[]){
 const rounds:Array<Array<readonly [string,string]>>=[];
 for(const pair of pairs){
  let r=rounds.find(x=>x.every(p=>!p.includes(pair[0])&&!p.includes(pair[1])));
  if(!r){r=[];rounds.push(r);}r.push(pair);
 }
 return rounds;
}
export function developmentTipoff(clubs:DevelopmentClub[],season:number){
 const result:DevelopmentFixture[]=[];
 for(const region of ['Central','East','South','West']){
  const ids=idOrder(clubs.filter(c=>c.region===region));
  if(ids.length!==8&&ids.length!==7)throw Error('Invalid regional membership');
  let n=0;
  // Directed double round robin. Seven-club region needs one extra
  // home/away cyclic opponent each to reach fourteen without duplicate slots.
  const rounds=circle(ids);
  const all=[...rounds,...rounds.map(r=>r.map(([h,a])=>[a,h] as const)),...(ids.length===7?nonconflictRounds(ring(ids,1)):[])];
  for(const [i,pairs] of all.entries())for(const [h,a] of pairs)result.push(fixture('dev-'+season+'-tip-'+region+'-'+n++,'tipoff',i+1,h,a));
 }
 return result;
}
export function developmentRegular(clubs:DevelopmentClub[],season:number){
 const ids=idOrder(clubs);if(ids.length!==31)throw Error('Invalid development membership');
 // Every club has two regular-counting showcase fixtures; remaining 34
 // are original generated games, not a copy of any published schedule.
 // Odd ring orientation yields 15 home/away in full round robin, then
 // two additional home/away. Date/rest sequencing is a later layer.
 const index=new Map(ids.map((id,i)=>[id,i]));
 const base=circle(ids).map(r=>r.map(([h,a])=>(index.get(a)!-index.get(h)!+31)%31<=15?[h,a] as const:[a,h] as const));
 const extra=[...nonconflictRounds(ring(ids,1).map(([h,a])=>[a,h] as const)),...nonconflictRounds(ring(ids,2).map(([h,a])=>[a,h] as const))];
 let i=0;return [...base,...extra].flatMap((r,round)=>r.map(([h,a])=>fixture('dev-'+season+'-reg-'+i++,'regular',round+1,h,a,true)));
}
export function developmentTable(clubs:DevelopmentClub[],games:DevelopmentResult[],phase:'tipoff'|'regular'){
 const rows=clubs.map(club=>{
  const own=games.filter(g=>(phase==='tipoff'?g.fixture.stage==='tipoff':g.fixture.countsRegular)&&(g.fixture.homeTeamId===club.id||g.fixture.awayTeamId===club.id));
  const won=own.filter(g=>g.winnerId===club.id).length;
  const difference=own.reduce((n,g)=>n+(g.fixture.homeTeamId===club.id?g.homeScore-g.awayScore:g.awayScore-g.homeScore),0);
  return {club,played:own.length,wins:won,winRate:own.length?won/own.length:0,difference};
 });
 // Tie rules for 2026–27 not fully verified: explicit fictional fallback.
 return rows.sort((a,b)=>b.winRate-a.winRate||b.difference-a.difference||a.club.id.localeCompare(b.club.id));
}
export function developmentShowcaseField(clubs:DevelopmentClub[],results:DevelopmentResult[]){
 const table=developmentTable(clubs,results,'tipoff');
 if(table.some(r=>r.played!==14))return [];
 const leaders=['Central','East','South','West'].map(region=>table.find(r=>r.club.region===region)!);
 const field=[...leaders,...table.filter(r=>!leaders.includes(r)).slice(0,4)];
 return table.filter(r=>field.includes(r)).map(r=>r.club.id);
}
type Overview={next:DevelopmentFixture[];showcaseChampion:string|null;champion:string|null;phase:string;playoffField:string[]};
export function developmentOverview(state:DevelopmentSeason):Overview{
 if(state.version!==DEVELOPMENT_FORMAT_VERSION||state.courtRecipe!==undefined&&state.courtRecipe!=='developmental-2026-v1')throw Error('Unknown development season version');
 if(state.games.some(g=>state.courtRecipe ? g.courtRules!==((g.fixture.stage==='tipoff'||g.fixture.stage==='regular')?'developmental-2026-v1':'nabl-approximation') : g.courtRules!==undefined))throw Error('Cannot change developmental court recipe after results');
 const clubs=developmentClubs(state.seed,state.season),g=new Map(state.games.map(x=>[x.fixture.id,x]));
 const prefix='dev-'+state.season+'-',next:DevelopmentFixture[]=[];let showcaseChampion:string|null=null,champion:string|null=null,playoffField:string[]=[];
 const finish=(phase:string)=>({next,showcaseChampion,champion,phase,playoffField});
 const pending=(list:DevelopmentFixture[])=>{for(const f of list)if(!g.has(f.id))next.push(f);return next.length>0;};
 const winner=(f:DevelopmentFixture)=>g.get(f.id)?.winnerId;
 const losers=(f:DevelopmentFixture)=>winner(f)===f.homeTeamId?f.awayTeamId:f.homeTeamId;
 if(pending(developmentTipoff(clubs,state.season)))return finish('Tip-off regional');
 const eight=developmentShowcaseField(clubs,state.games);if(eight.length!==8)throw Error('Invalid showcase field');
 const quarter=[[0,7],[3,4],[1,6],[2,5]].map(([a,b],i)=>fixture(prefix+'cup-q'+i,'showcase-quarter',1,eight[a],eight[b],true,true));
 const other=idOrder(clubs.filter(c=>!eight.includes(c.id)));
 // 23 nonqualifiers each play twice across a neutral cycle. Odd count has
 // no duplicate player slot per game; event date assignment is not modeled.
 let otherIndex=0;const otherGames=nonconflictRounds(ring(other,1)).flatMap((r,round)=>r.map(([h,a])=>fixture(prefix+'cup-other'+otherIndex++,'showcase-other',round+1,h,a,true,true)));
 if(pending([...quarter,...otherGames]))return finish('Winter showcase');
 const semi=[0,2].map((i,j)=>fixture(prefix+'cup-semi'+j,'showcase-semi',2,winner(quarter[i])!,winner(quarter[i+1])!,true,true));
 const consolation=[0,2].map((i,j)=>fixture(prefix+'cup-consolation'+j,'showcase-consolation',2,losers(quarter[i]),losers(quarter[i+1]),true,true));
 if(pending([...semi,...consolation]))return finish('Winter showcase');
 const final=fixture(prefix+'cup-final','showcase-final',3,winner(semi[0])!,winner(semi[1])!,false,true);
 if(pending([final]))return finish('Showcase championship');
 showcaseChampion=winner(final)!;
 if(pending(developmentRegular(clubs,state.season)))return finish('Regular season');
 const table=developmentTable(clubs,state.games,'regular');
 if(table.some(r=>r.played!==36))throw Error('Regular standings must reset and include exactly 36 games');
 const fields=['East','West'].map(c=>table.filter(r=>r.club.conference===c).slice(0,8).map(r=>r.club.id));
 playoffField=fields.flat();if(playoffField.length!==16)throw Error('Invalid playoff field');
 // 2026 playoff single-elimination conference rounds with 2027 confirmed
 // best-of-three finals; recheck new detailed rules before activation.
 const rank=(id:string)=>table.findIndex(r=>r.club.id===id);
 const seeded=(a:string,b:string)=>rank(a)<rank(b)?[a,b] as const:[b,a] as const;
 const first=fields.flatMap((ids,c)=>[[0,7],[3,4],[1,6],[2,5]].map(([a,b],i)=>fixture(prefix+'post-'+c+'-r1-'+i,'playoff-first',1,ids[a],ids[b])));
 if(pending(first))return finish('Playoffs first round');
 const second=[0,2,4,6].map((i,j)=>fixture(prefix+'post-semi'+j,'playoff-semi',2,...seeded(winner(first[i])!,winner(first[i+1])!)));
 if(pending(second))return finish('Conference semifinals');
 const third=[0,2].map((i,j)=>fixture(prefix+'post-conf'+j,'playoff-conference',3,...seeded(winner(second[i])!,winner(second[i+1])!)));
 if(pending(third))return finish('Conference finals');
 const [high,low]=seeded(winner(third[0])!,winner(third[1])!);
 let winsHigh=0,winsLow=0;
 for(let i=0;i<3;i++){
  const [h,a]=i===1?[low,high]:[high,low];
  const f=fixture(prefix+'post-final'+i,'playoff-final',4+i,h,a);
  if(pending([f]))return finish('Finals');
  if(winner(f)===high)winsHigh++;else winsLow++;
  if(winsHigh===2||winsLow===2){champion=winsHigh===2?high:low;return finish('Complete');}
 }
 throw Error('Finals did not resolve');
}
/** Stage result is actual game simulation, not caller-supplied score.
 * Explicit court recipe uses developmental one-throw and target overtime in verified
 * regional/ordinary regular games. Showcase/playoff special procedures not yet verified. */
export function simulateDevelopmentStage(state:DevelopmentSeason):DevelopmentSeason{
 const overview=developmentOverview(state);
 if(!overview.next.length)return state;
 const clubs=new Map(developmentClubs(state.seed,state.season).map(c=>[c.id,c]));
 const results=overview.next.map(f=>{
  const home=clubs.get(f.homeTeamId),away=clubs.get(f.awayTeamId);
  if(!home||!away||home.id===away.id)throw Error('Invalid fixture');
  const developmental=state.courtRecipe==='developmental-2026-v1'&&(f.stage==='tipoff'||f.stage==='regular');
  const g=simulateGame(home,away,{competitionRulesId:NABL_RULES.id,neutralVenue:f.neutralVenue,
    ...(developmental?{developmentalRules:1 as const}:{}),rng:createSeededRng(seededDrawKey(state.seed+':'+state.season,f.id))});
  return {fixture:f,homeScore:g.homeScore,awayScore:g.awayScore,winnerId:g.winnerTeamId,homeBox:g.homeBoxScore,awayBox:g.awayBoxScore,
    ...(state.courtRecipe?{courtRules:developmental?'developmental-2026-v1' as const:'nabl-approximation' as const,...(g.targetOvertime?{targetOvertime:g.targetOvertime}:{})}:{})};
 });
 return {...state,games:[...state.games,...results]};
}
