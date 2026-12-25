/** Private simulation prototype; intentionally absent from public league registry. */
import { createSeasonFixtures } from '../data/fixtures';
import { nationalClubLists } from '../data/nationalClubs';
import { argentineSecondTierClubs,argentineSecondTierMembership,type ArgentineConference } from '../data/argentineSecondTier';
import type { Fixture,Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { createSeededRng } from './rng';
import { compactFixtureResult,simulateGame,type SimulatedGameResult } from './simulateGame';

export type ArgentinePyramidMembership={top:string[];North:string[];South:string[]};
export type ArgentinePyramidReceipt={season:number;promoted:string;relegated:string;lowerBoundary:[string,string];next:ArgentinePyramidMembership;thirdTierStatus:'awaiting verified third-tier replacements'};
export type ArgentinePyramid={version:1;season:number;seed:number;clubs:Team[];membership:ArgentinePyramidMembership;results:SimulatedGameResult[];rollover?:ArgentinePyramidReceipt};
type Stage='Top regular'|'Lower regular'|'Survival'|'Reclassification'|'Round of 16'|'Quarterfinal'|'Semifinal'|'Final';
export type ArgentineFixture=Fixture&{stage:Stage;conference?:ArgentineConference;series?:string;game?:number};
type Series={key:string;stage:Stage;home:string;away:string;round:number;conference?:ArgentineConference};
type Rank={id:string;games:number;wins:number;pointsFor:number;pointsAgainst:number};
const sides=['North','South'] as const;
const copy=(team:Team):Team=>({...team,record:{...team.record},roster:team.roster.map(p=>({...p,...(p.contract?{contract:{...p.contract}}:{})}))});
export function createArgentinePyramid(seed:number,season=1):ArgentinePyramid{
 if(!Number.isSafeInteger(seed)||!Number.isSafeInteger(season)||season<1)throw Error('Invalid seed/season');
 const top=nationalClubLists.APL.map(copy),lower=argentineSecondTierClubs.map(copy);
 return {version:1,season,seed,clubs:[...top,...lower],membership:{top:top.map(t=>t.id),North:[...argentineSecondTierMembership.North],South:[...argentineSecondTierMembership.South]},results:[]};
}
const validMembership=(s:ArgentinePyramid)=>{
 const m=s.membership,ids=[...m.top,...m.North,...m.South];
 return s.version===1&&m.top.length===18&&m.North.length===17&&m.South.length===17&&new Set(ids).size===52&&
   ids.every(id=>s.clubs.filter(c=>c.id===id).length===1);
};
export function argentinePyramidSchedule(s:ArgentinePyramid):ArgentineFixture[]{
 if(!validMembership(s))throw Error('Invalid pyramid membership');
 const prefix='argp-'+s.season+'-';
 const top=createSeasonFixtures(s.membership.top,prefix+'top-').map(f=>({...f,stage:'Top regular' as const}));
 const lower=sides.flatMap(conference=>{
  const bye='__argentine_bye__';
  return createSeasonFixtures([...s.membership[conference],bye],prefix+conference.toLowerCase()+'-').filter(f=>f.homeTeamId!==bye&&f.awayTeamId!==bye)
   .map(f=>({...f,stage:'Lower regular' as const,conference}));
 });
 return [...top,...lower].sort((a,b)=>a.round-b.round||a.id.localeCompare(b.id));
}
function validResult(f:Fixture,r:SimulatedGameResult){
 return r.fixtureId===f.id&&r.homeTeamId===f.homeTeamId&&r.awayTeamId===f.awayTeamId&&Number.isSafeInteger(r.homeScore)&&Number.isSafeInteger(r.awayScore)&&
   r.homeScore>=0&&r.awayScore>=0&&r.homeScore!==r.awayScore&&r.winnerTeamId===(r.homeScore>r.awayScore?r.homeTeamId:r.awayTeamId);
}
function resultMap(s:ArgentinePyramid){
 const map=new Map<string,SimulatedGameResult>();
 for(const r of s.results){if(!r.fixtureId||map.has(r.fixtureId))throw Error('Duplicate or missing fixture result');map.set(r.fixtureId,r);}
 return map;
}
function ranking(ids:string[],fixtures:ArgentineFixture[],results:Map<string,SimulatedGameResult>):Rank[]{
 const table=new Map(ids.map(id=>[id,{id,games:0,wins:0,pointsFor:0,pointsAgainst:0}]));
 for(const f of fixtures){
  const r=results.get(f.id);if(!r)continue;
  if(!validResult(f,r))throw Error('Result does not match scheduled fixture');
  const home=table.get(f.homeTeamId)!,away=table.get(f.awayTeamId)!;
  home.games++;away.games++;home.pointsFor+=r.homeScore;away.pointsFor+=r.awayScore;home.pointsAgainst+=r.awayScore;away.pointsAgainst+=r.homeScore;
  (r.winnerTeamId===home.id?home:away).wins++;
 }
 // Provisional prototype only: wins, overall point differential, points scored,
 // stable club ID. Real season tiebreakers must be verified before activation.
 return [...table.values()].sort((a,b)=>b.wins-a.wins||(b.pointsFor-b.pointsAgainst)-(a.pointsFor-a.pointsAgainst)||b.pointsFor-a.pointsFor||a.id.localeCompare(b.id));
}
function seriesPlan(s:ArgentinePyramid,series:Series,results:Map<string,SimulatedGameResult>){
 let homeWins=0,awayWins=0;
 const fixtures:ArgentineFixture[]=[];
 for(let game=1;game<=5;game++){
  const home=game<=2||game===5;const f:ArgentineFixture={id:'argp-'+s.season+'-'+series.key+'-'+game,stage:series.stage,series:series.key,game,
   round:series.round+game-1,homeTeamId:home?series.home:series.away,awayTeamId:home?series.away:series.home,...(series.conference?{conference:series.conference}:{})};
  fixtures.push(f);
  const r=results.get(f.id);
  if(!r)return {fixtures,next:f,winner:undefined,loser:undefined};
  if(!validResult(f,r))throw Error('Series result does not match scheduled fixture');
  if(r.winnerTeamId===series.home)homeWins++;else awayWins++;
  if(homeWins===3)return {fixtures,next:undefined,winner:series.home,loser:series.away};
  if(awayWins===3)return {fixtures,next:undefined,winner:series.away,loser:series.home};
 }
 throw Error('Unresolved best-of-five series');
}
export function argentinePyramidProgress(s:ArgentinePyramid){
 const regular=argentinePyramidSchedule(s),results=resultMap(s);
 const recognized=new Set(regular.map(f=>f.id));
 for(const f of regular){const r=results.get(f.id);if(r&&!validResult(f,r))throw Error('Invalid regular-season result');}
 const top=ranking(s.membership.top,regular.filter(f=>f.stage==='Top regular'),results);
 const lower={North:ranking(s.membership.North,regular.filter(f=>f.conference==='North'),results),
  South:ranking(s.membership.South,regular.filter(f=>f.conference==='South'),results)};
 const complete=regular.every(f=>results.has(f.id));
 const base={top,lower,regularComplete:complete,series:[] as Array<{series:Series;fixtures:ArgentineFixture[];winner?:string;loser?:string}>};
 const incomplete=(next?:ArgentineFixture)=>{if([...results.keys()].some(id=>!recognized.has(id)))throw Error('Unexpected playoff result');return {...base,next,champion:undefined,relegated:undefined,lowerBoundary:undefined};};
 if(!complete)return incomplete(regular.find(f=>!results.has(f.id)));
 const process=(series:Series[])=>series.map(series=>{
  const p=seriesPlan(s,series,results);
  for(const f of p.fixtures)recognized.add(f.id);
  base.series.push({series,fixtures:p.fixtures,winner:p.winner,loser:p.loser});
  return p;
 });
 const survival=process([{key:'survival',stage:'Survival',home:top[16].id,away:top[17].id,round:35}])[0];
 if(survival.next)return incomplete(survival.next);
 // Verified qualification bands. Pairing and home sequence are provisional:
 // higher regular-season seed gets home advantage, qualifiers re-rank within conference.
 const seriesFor=(key:string,stage:Stage,home:string,away:string,round:number,conference?:ArgentineConference):Series=>({key,stage,home,away,round,conference});
 const reclass=process(sides.flatMap(conference=>[4,5,6,7].map(i=>seriesFor('reclass-'+conference+'-'+(i+1),'Reclassification',lower[conference][i].id,lower[conference][15-i].id,40,conference))));
 if(reclass.some(p=>p.next))return incomplete(reclass.find(p=>p.next)?.next);
 const qualifiers=(conference:ArgentineConference)=>reclass.slice(conference==='North'?0:4,conference==='North'?4:8).map(p=>p.winner!);
 const seeds=(conference:ArgentineConference,ids:string[])=>ids.sort((a,b)=>lower[conference].findIndex(r=>r.id===a)-lower[conference].findIndex(r=>r.id===b));
 const roundOf16=process(sides.flatMap(conference=>{
  const winners=seeds(conference,qualifiers(conference)).reverse();
  return [0,1,2,3].map(i=>seriesFor('octavos-'+conference+'-'+(i+1),'Round of 16',lower[conference][i].id,winners[i],45,conference));
 }));
 if(roundOf16.some(p=>p.next))return incomplete(roundOf16.find(p=>p.next)?.next);
 const n=seeds('North',roundOf16.slice(0,4).map(p=>p.winner!)),south=seeds('South',roundOf16.slice(4).map(p=>p.winner!));
 const stronger=(a:string,b:string)=>{
  const x=[...lower.North,...lower.South].find(r=>r.id===a)!,y=[...lower.North,...lower.South].find(r=>r.id===b)!;
  return y.wins>x.wins||y.wins===x.wins&&y.pointsFor-y.pointsAgainst>x.pointsFor-x.pointsAgainst?[b,a]:[a,b];
 };
 const pair=(k:string,stage:Stage,a:string,b:string,round:number)=>{const [home,away]=stronger(a,b);return seriesFor(k,stage,home,away,round);};
 const quarters=process([0,1,2,3].map(i=>pair('quarter-'+(i+1),'Quarterfinal',n[i],south[3-i],50)));
 if(quarters.some(p=>p.next))return incomplete(quarters.find(p=>p.next)?.next);
 const semis=process([pair('semi-1','Semifinal',quarters[0].winner!,quarters[3].winner!,55),pair('semi-2','Semifinal',quarters[1].winner!,quarters[2].winner!,55)]);
 if(semis.some(p=>p.next))return incomplete(semis.find(p=>p.next)?.next);
 const final=process([pair('final','Final',semis[0].winner!,semis[1].winner!,60)])[0];
 if(final.next)return incomplete(final.next);
 if([...results.keys()].some(id=>!recognized.has(id)))throw Error('Unexpected playoff result');
 return {...base,next:undefined,champion:final.winner!,relegated:survival.loser!,lowerBoundary:[lower.North[16].id,lower.South[16].id] as [string,string]};
}
/** Result flow is serial and idempotent; the caller cannot skip fixtures, insert
 * a duplicate, overwrite an existing result, or introduce an unscheduled winner. */
export function acceptArgentinePyramidResult(s:ArgentinePyramid,r:SimulatedGameResult):ArgentinePyramid{
 const old=s.results.find(x=>x.fixtureId===r.fixtureId);
 if(old){
  if(old.homeTeamId===r.homeTeamId&&old.awayTeamId===r.awayTeamId&&old.homeScore===r.homeScore&&old.awayScore===r.awayScore&&old.winnerTeamId===r.winnerTeamId)return s;
  throw Error('Conflicting fixture result');
 }
 if(s.rollover)throw Error('Season already settled');
 const f=argentinePyramidProgress(s).next;
 if(!f||!validResult(f,r))throw Error('Result is not the next scheduled fixture');
 return {...s,results:[...s.results,r]};
}
export function simulateNextArgentinePyramidGame(s:ArgentinePyramid):ArgentinePyramid{
 if(s.rollover)return s;
 const f=argentinePyramidProgress(s).next;if(!f)return s;
 const home=s.clubs.find(c=>c.id===f.homeTeamId)!,away=s.clubs.find(c=>c.id===f.awayTeamId)!;
 const result=compactFixtureResult(simulateGame(home,away,{competitionRulesId:'apl-world-v1',rng:createSeededRng(seededDrawKey(s.seed,f.id))}));
 return acceptArgentinePyramidResult(s,{...result,fixtureId:f.id});
}
/** Explicit private settlement, never a normal career rollover. Retain all 52
 * clubs and their contracts/results; record lower-tier boundary separately
 * without inventing third-tier entrants. */
export function settleArgentinePyramid(s:ArgentinePyramid):ArgentinePyramid{
 if(s.rollover)return s;
 const result=argentinePyramidProgress(s);
 if(!result.champion||!result.relegated||!result.lowerBoundary)throw Error('Regular season and both promotion/survival paths must finish');
 const {champion:promoted,relegated,lowerBoundary}=result,m=s.membership;
 const conference=sides.find(side=>m[side].includes(promoted));
 if(!conference||!m.top.includes(relegated))throw Error('Membership changed before settlement');
 const next={top:m.top.map(id=>id===relegated?promoted:id),North:m.North.map(id=>id===promoted?relegated:id),South:m.South.map(id=>id===promoted?relegated:id)};
 return {...s,rollover:{season:s.season,promoted,relegated,lowerBoundary,next,thirdTierStatus:'awaiting verified third-tier replacements'}};
}
