import { nationalRulesId } from '../data/nationalFormats';
import { seededDrawKey } from './competitionRules';
import { createSeededRng } from './rng';
import { compactFixtureResult, simulateGame, type SimulatedGameResult } from './simulateGame';
import type { Fixture, Team } from '../types/basketball';

export const HBL_SUPER_CUP_RECIPE='hbl-super-cup-2026-v1' as const;
const rules=nationalRulesId('HBL');
export type PriorGreekFinalOrder={season:number;finalised:true;competitionRulesId:typeof rules;clubIds:readonly string[]};
export type GreekSuperCup={
 recipe:typeof HBL_SUPER_CUP_RECIPE; season:number; seed:number;
 qualifiers:[string,string,string,string]; results:SimulatedGameResult[];
};
export type GreekCupFixture=Fixture&{stage:'semifinal'|'final';dayBeforeLeagueOpening:7|6};

/** Caller provides actual final classification, not regular standings or inferred reputation.
 * No historical data included, and no guessed invite for a missing prior season. */
export function createGreekSuperCup(season:number,seed:number,teams:readonly Team[],licensedClubIds:readonly string[],prior:PriorGreekFinalOrder):GreekSuperCup {
 if(!Number.isSafeInteger(seed)||!Number.isInteger(season)||season<2||season>40||
  !prior||prior.finalised!==true||prior.season!==season-1||prior.competitionRulesId!==rules)
  throw Error('Completed previous HBL classification required');
 const ids=teams.map(t=>t.id),current=new Set(ids),licensed=new Set(licensedClubIds);
 if(teams.length!==14||current.size!==14||ids.some(id=>!id.startsWith('hbl-'))||
  licensed.size!==licensedClubIds.length||licensedClubIds.some(id=>!current.has(id)))throw Error('Invalid HBL clubs or licences');
 if(prior.clubIds.length<4||prior.clubIds.length>14||new Set(prior.clubIds).size!==prior.clubIds.length||
  prior.clubIds.some(id=>typeof id!=='string'||!id.startsWith('hbl-')))throw Error('Invalid final classification');
 const eligible=prior.clubIds.filter(id=>current.has(id)&&licensed.has(id)).slice(0,4);
 if(eligible.length!==4)throw Error('Four qualified licensed clubs required');
 return {recipe:HBL_SUPER_CUP_RECIPE, season,seed,qualifiers:[eligible[0],eligible[1],eligible[2],eligible[3]],results:[]};
}
function fixture(state:GreekSuperCup,index:number,homeTeamId:string,awayTeamId:string):GreekCupFixture{
 return {id:'hbl-supercup-s'+state.season+'-'+index,round:index===3?2:1,
  homeTeamId,awayTeamId,neutralVenue:true,stage:index===3?'final':'semifinal',
  dayBeforeLeagueOpening:index===3?6:7};
}
export function greekCupOverview(state:GreekSuperCup):{next:GreekCupFixture[];championId:string|null}{
 if(state.recipe!==HBL_SUPER_CUP_RECIPE||!Number.isInteger(state.season)||state.season<2||state.season>40||
 !Number.isSafeInteger(state.seed)||state.qualifiers.length!==4||new Set(state.qualifiers).size!==4||
 state.qualifiers.some(id=>typeof id!=='string'||!id.startsWith('hbl-'))||state.results.length>3)
 throw Error('Invalid Super Cup state');
 const [a,b,c,d]=state.qualifiers;
 const semis=[fixture(state,1,a,d),fixture(state,2,b,c)];
 const winners:string[]=[];
 for(let i=0;i<Math.min(state.results.length,2);i++)winners.push(assertResult(state.results[i],semis[i]));
 if(state.results.length<2)return {next:semis.slice(state.results.length),championId:null};
 const final=fixture(state,3,winners[0],winners[1]);
 if(state.results.length===2)return {next:[final],championId:null};
 return {next:[],championId:assertResult(state.results[2],final)};
}
function assertResult(result:SimulatedGameResult,expected:GreekCupFixture){
 if(result.fixtureId!==expected.id||result.homeTeamId!==expected.homeTeamId||result.awayTeamId!==expected.awayTeamId||
 result.competitionRulesId!==rules||result.neutralVenue!==true||!Number.isInteger(result.homeScore)||
 !Number.isInteger(result.awayScore)||result.homeScore<0||result.awayScore<0||result.homeScore===result.awayScore||
 result.winnerTeamId!==(result.homeScore>result.awayScore?result.homeTeamId:result.awayTeamId))throw Error('Invalid settled cup fixture');
 return result.winnerTeamId;
}
/** Separate trophy receipts: no regular league standings, wages or roster results are silently rewritten. */
export function settleGreekCupFixture(state:GreekSuperCup,teams:readonly Team[],fixtureId:string):GreekSuperCup{
 const overview=greekCupOverview(state);
 if(state.results.some(g=>g.fixtureId===fixtureId))return state;
 const f=overview.next[0];
 if(!f||f.id!==fixtureId)throw Error('Cup fixture not available');
 const byId=new Map(teams.map(t=>[t.id,t]));
 const a=byId.get(f.homeTeamId),b=byId.get(f.awayTeamId);
 if(byId.size!==teams.length||!a||!b)throw Error('Cup club missing');
 const g=compactFixtureResult({...simulateGame(a,b,{competitionRulesId:rules,neutralVenue:true,
 rng:createSeededRng(seededDrawKey(state.seed,f.id)),collectShotQuality:false}),fixtureId:f.id});
 assertResult(g,f);
 return {...state,results:[...state.results,g]};
}
