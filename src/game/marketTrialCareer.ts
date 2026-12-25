import {competitions,fixturesForLeague,marketTrialOpeningClubs,type LeagueKey} from '../data/competitions';
import type {Player,Team} from '../types/basketball';
import {buildMarketScenario,marketPrototypeBands} from './marketCalibrationPrototype';
import {newScenarioFinancialPolicy,policyDemand,policyOffer,policySign,scenarioPayrollRegister,type ScenarioPolicy} from './marketFinancialPolicy';
import {projectOffseasonRoster} from './contractOffseason';
import {ageCareerPlayer,playerRetiresThisOffseason} from './careerPipeline';
import {getTeamAnnualWages,MIN_ROSTER_SIZE} from './contracts';
import {simulateGame} from './simulateGame';
import {applyPostGameDevelopment} from './playerDevelopment';
import {createDefaultRotation} from './rotation';
import {createSeededRng} from './rng';
import {seededDrawKey,MAX_POSTSEASON_PASSES,ECL_RULES} from './competitionRules';
import {nationalKeyForRules} from '../data/nationalFormats';
import {calculateStandings} from './calculateStandings';
import {nationalPostseason} from './nationalPostseason';
import {europePostseason} from './europePostseason';
import {getChampion} from './playoffs';
import {nextPlayoffStage} from './seasonProgress';
import type {SimulatedGameResult} from './simulateGame';
import type {ContractTerms} from './freeAgents';

/** A controlled, separate engine career. Not accepted by the live save codec,
 * no public caller. NBA/draft, unsupported registrations/loans, playoffs,
 * transfers and live revenue are deliberately not exposed. */
export const MARKET_TRIAL_VERSION=1 as const;
const supportedV1=['BSBL','OPS','LPL'] as const;
export const supportedMarketTrialV2=['BSBL','ECL','FPL','GBL','IPL','TSL','LPL','HBL','BPL','APL','OPS','KPL','CPL','JPL'] as const;
type TrialLeague=typeof supportedMarketTrialV2[number];
type ClubRow={sourceId:string;team:Team;policy:ScenarioPolicy};
type Agent={player:Player;lastWage?:number};
type Game={id:string;homeId:string;awayId:string;homeScore:number;awayScore:number;winnerId:string};
type Change={clubId:string;playerId:string;kind:'signed'|'renewed';annualWage:number;term:number;season:number};
type SeasonRecord={season:number;fixtures:Game[];postseason?:Game[];championId?:string;stockStandings?:string[];cash:{clubId:string;payroll:number;charge:number|null;revenue:number;operations:number;operatingSurplus:number}[]};
type Command={kind:'sign';playerId:string;terms:ContractTerms}|{kind:'renew';playerId:string;terms:ContractTerms}|{kind:'regular-season'}|{kind:'postseason'}|{kind:'settle-season'};
export type MarketTrial={format:'market-trial-v1'|'market-trial-v2';version:1|2;league:TrialLeague;seed:number;managedIndex:number;season:number;phase:'preseason'|'playoffs'|'offseason';
 clubs:ClubRow[];market:Agent[];games:Game[];postseason?:Game[];championId?:string;archive:SeasonRecord[];changes:Change[];journal:Command[]};
const unsigned=(p:Player)=>{const {contract,nextSeasonContract,loan,...rest}=p;return rest;};
function openingScenarios(league:TrialLeague,seed:number){
 const clubs=marketTrialOpeningClubs(league),all=clubs.flatMap(c=>c.roster),mean=all.reduce((s,p)=>s+p.overall,0)/all.length;
 return clubs.map((club,clubIndex)=>({
  sourceId:club.id,
  scenario:buildMarketScenario({version:1,league,seed,clubIndex,openingLeagueMean:mean,
   template:{...club,loanedOut:undefined,roster:club.roster.map(unsigned)}})
 }));
}
const intake=(league:TrialLeague,seed:number,season:number):Agent[]=>openingScenarios(league,seed+1000000*season).flatMap(({scenario})=>
 scenario.club.roster.filter(p=>p.role!=='Starter').slice(0,4).map(p=>({player:unsigned(p)})));
export function enrollMarketTrial(input:{optIn:'private-engine-trial-v1'|'private-engine-trial-v2';league:LeagueKey;seed:number;managedIndex:number}):MarketTrial{
 const v2=input.optIn==='private-engine-trial-v2';
 const supported:readonly string[]=v2?supportedMarketTrialV2:supportedV1;
 if(!v2&&input.optIn!=='private-engine-trial-v1'||!supported.includes(input.league)||!Number.isSafeInteger(input.seed)||
 input.seed<0||input.seed>999999||!Number.isInteger(input.managedIndex))throw Error('Explicit supported new trial enrollment required');
 const league=input.league as TrialLeague;
 const clubs=openingScenarios(league,input.seed).map(({sourceId,scenario})=>({sourceId,team:scenario.club,policy:newScenarioFinancialPolicy(scenario)}));
 if(input.managedIndex<0||input.managedIndex>=clubs.length)throw Error('Unknown trial club');
 return {format:v2?'market-trial-v2':'market-trial-v1',version:v2?2:1,league,seed:input.seed,managedIndex:input.managedIndex,season:1,phase:'preseason',clubs,
 market:intake(league,input.seed,1),games:[],...(v2?{postseason:[]}:{}),archive:[],changes:[],journal:[]};
}
const validateTrial=(s:MarketTrial)=>{if(!(s.format==='market-trial-v1'&&s.version===1&&(supportedV1 as readonly string[]).includes(s.league)||s.format==='market-trial-v2'&&s.version===2&&supportedMarketTrialV2.includes(s.league)))throw Error('Not a market trial');};
function withChange(s:MarketTrial,c:Change){return [...s.changes,c];}
function replace(s:MarketTrial,index:number,team:Team){return s.clubs.map((row,i)=>i===index?{...row,team}:row);}
function sign(s:MarketTrial,index:number,agent:Agent,terms:ContractTerms):MarketTrial{
 const row=s.clubs[index],opts={policy:row.policy,lastWage:agent.lastWage};
 const decision=policyOffer(agent.player,row.team,terms,opts);
 if(!decision.approved)throw Error(decision.reason);
 const team=policySign(agent.player,row.team,terms,opts);
 if(team===row.team)throw Error('Signing did not settle');
 return {...s,clubs:replace(s,index,team),market:s.market.filter(p=>p.player.id!==agent.player.id),
 changes:withChange(s,{clubId:team.id,playerId:agent.player.id,kind:'signed',annualWage:terms.annualWage,term:terms.yearsRemaining,season:s.season})};
}
/** The projected next roster can omit a deterministic retirement, while
 * the conservative register retains already signed commitments. Validate
 * both views before accepting or changing a next-season deal. */
function renewalRegisterFits(row:ClubRow,p:Player,terms:ContractTerms){
 const team:Team={...row.team,roster:row.team.roster.map(x=>x.id===p.id?{...x,nextSeasonContract:{...terms,status:x.role==='Prospect'?'Youth Deal':'Secure'}}:x)};
 return scenarioPayrollRegister(team,row.policy).years.every(y=>y.room>=0&&y.players<=row.policy.rosterLimit);
}
function renew(s:MarketTrial,index:number,playerId:string,terms:ContractTerms):MarketTrial{
 const row=s.clubs[index],p=row.team.roster.find(p=>p.id===playerId);
 if(!p?.contract||p.contract.yearsRemaining!==1||p.nextSeasonContract||playerRetiresThisOffseason(p))throw Error('Not an eligible expiring contract');
 const projected=projectOffseasonRoster(row.team).team,agent=unsigned(ageCareerPlayer(p));
 if(agent.overall<50)throw Error('Outside current trial professional range');
 const approval=policyOffer(agent,projected,terms,{policy:row.policy,lastWage:p.contract.annualWage});
 if(!approval.approved)throw Error(approval.reason);
 if(!renewalRegisterFits(row,p,terms))throw Error('Renewal exceeds commitments');
 const signed=policySign(agent,projected,terms,{policy:row.policy,lastWage:p.contract.annualWage}).roster.find(x=>x.id===p.id);
 if(!signed?.contract)throw Error('Renewal did not settle');
 const team={...row.team,roster:row.team.roster.map(x=>x.id===p.id?{...x,nextSeasonContract:signed.contract}:x)};
 const ledger=scenarioPayrollRegister(team,row.policy);
 if(ledger.years.some(y=>y.room<0))throw Error('Renewal exceeds commitments');
 return {...s,clubs:replace(s,index,team),changes:withChange(s,{clubId:team.id,playerId:p.id,kind:'renewed',annualWage:terms.annualWage,term:terms.yearsRemaining,season:s.season+1})};
}
export function trialDemand(s:MarketTrial,playerId:string,renewal=false){
 validateTrial(s);
 const row=s.clubs[s.managedIndex];
 if(renewal){
  const p=row.team.roster.find(p=>p.id===playerId);if(!p?.contract||p.contract.yearsRemaining!==1||p.nextSeasonContract||playerRetiresThisOffseason(p))return null;
  const agent=unsigned(ageCareerPlayer(p));if(agent.overall<50)return null;
  return policyDemand(agent,projectOffseasonRoster(row.team).team,row.policy,p.contract.annualWage);
 }
 const agent=s.market.find(x=>x.player.id===playerId);return agent?policyDemand(agent.player,row.team,row.policy,agent.lastWage):null;
}
function regularSeason(s:MarketTrial):MarketTrial{
 if(s.phase!=='preseason'||s.season>3)throw Error('Trial regular-season limit or wrong phase');
 if(marketTrialReadiness(s).some(r=>r.referenceShortfall>0))throw Error('Ordinary-reference preseason payroll floor not met');
 let clubs=s.clubs;const games:Game[]=[];
 const byId=new Map(clubs.map((row,i)=>[row.sourceId,i]));
 const fixtures=fixturesForLeague(s.league,s.season,s.version===2?s.archive.at(-1)?.stockStandings:undefined);
 if(!fixtures.length)throw Error('No actual league schedule');
 for(const fixture of fixtures){
  const h=byId.get(fixture.homeTeamId),a=byId.get(fixture.awayTeamId);
  if(h===undefined||a===undefined||h===a)throw Error('Schedule mismatch');
  const home=clubs[h].team,away=clubs[a].team;
  const game=simulateGame(home,away,{competitionRulesId:competitions[s.league].id,rng:createSeededRng(seededDrawKey(s.seed+':'+s.season,fixture.id))});
  const develop=(team:Team)=>applyPostGameDevelopment(team,createDefaultRotation(team),{season:s.season,fixtureId:fixture.id,box:team.id===home.id?game.homeBoxScore:game.awayBoxScore}).team;
  clubs=clubs.map((row,i)=>({...row,team:i===h?develop(home):i===a?develop(away):row.team}));
  games.push({id:fixture.id,homeId:home.id,awayId:away.id,homeScore:game.homeScore,awayScore:game.awayScore,winnerId:game.winnerTeamId});
 }
 return {...s,clubs,games,phase:s.version===2?'playoffs':'offseason'};
}

/** Real native bracket lookup needs stock IDs for Japanese division seeds
 * and any league-specific identity ties. Scores are actual synthetic-roster
 * engine outcomes, remapped to stock club identity for bracket logic only. */
function stockResults(s:MarketTrial,rows:Game[]):SimulatedGameResult[]{
 const ids=new Map(s.clubs.map(c=>[c.team.id,c.sourceId]));
 return rows.map(g=>{
  const homeTeamId=ids.get(g.homeId),awayTeamId=ids.get(g.awayId),winnerTeamId=ids.get(g.winnerId);
  if(!homeTeamId||!awayTeamId||!winnerTeamId||![homeTeamId,awayTeamId].includes(winnerTeamId))throw Error('Trial result identity mismatch');
  return {fixtureId:g.id,homeTeamId,awayTeamId,winnerTeamId,homeScore:g.homeScore,awayScore:g.awayScore,matchupLabel:'Trial',topPerformers:[],summary:'Actual trial score'};
 });
}
function stockTable(s:MarketTrial){
 return calculateStandings(s.clubs.map(c=>({...c.team,id:c.sourceId})),stockResults(s,s.games),{drawSeed:s.seed+':'+s.season});
}
function postseason(s:MarketTrial):MarketTrial{
 if(s.version!==2||s.phase!=='playoffs'||s.championId)throw Error('Trial postseason not available');
 let clubs=s.clubs,post:Game[]=[];
 const byId=new Map(clubs.map((row,i)=>[row.sourceId,i]));
 const table=stockTable(s);
 const rules=competitions[s.league].id,key=nationalKeyForRules(rules);
 for(let pass=0;pass<MAX_POSTSEASON_PASSES;pass++){
  const prior=stockResults(s,post);
  const bracket=key?nationalPostseason(key,table,prior):s.league==='ECL'?europePostseason(ECL_RULES.id,table,prior):null;
  const champion=bracket?bracket.champion:getChampion(table,prior);
  if(champion){
   const i=byId.get(champion.standing.teamId);if(i===undefined)throw Error('Champion identity missing');
   return {...s,clubs,postseason:post,championId:clubs[i].team.id,phase:'offseason'};
  }
  const next=bracket?bracket.next:nextPlayoffStage(table,prior);
  if(!next.length)throw Error('Native bracket incomplete');
  for(const fixture of next){
   const h=byId.get(fixture.homeTeamId),a=byId.get(fixture.awayTeamId);
   if(h===undefined||a===undefined||h===a||post.some(g=>g.id===fixture.id))throw Error('Native postseason fixture mismatch');
   const home=clubs[h].team,away=clubs[a].team;
   const game=simulateGame(home,away,{competitionRulesId:rules,neutralVenue:fixture.neutralVenue,rng:createSeededRng(seededDrawKey(s.seed+':'+s.season,fixture.id))});
   const develop=(team:Team)=>applyPostGameDevelopment(team,createDefaultRotation(team),{season:s.season,fixtureId:fixture.id,box:team.id===home.id?game.homeBoxScore:game.awayBoxScore}).team;
   clubs=clubs.map((row,i)=>({...row,team:i===h?develop(home):i===a?develop(away):row.team}));
   post.push({id:fixture.id,homeId:home.id,awayId:away.id,homeScore:game.homeScore,awayScore:game.awayScore,winnerId:game.winnerTeamId});
  }
 }
 throw Error('Native postseason exceeded bounded stage limit');
}

function settle(s:MarketTrial):MarketTrial{
 if(s.phase!=='offseason'||s.season>3||s.version===2&&!s.championId)throw Error('Regular season and required postseason must be completed');
 let work=s;
 // Controlled trial: delegate AI renewal of remaining eligible expiring
 // players for all clubs, including managed, through the identical policy.
 for(let i=0;i<work.clubs.length;i++){
  const row=work.clubs[i];
  for(const p of [...row.team.roster].sort((a,b)=>b.overall-a.overall||a.id.localeCompare(b.id))){
   if(p.contract?.yearsRemaining!==1||p.nextSeasonContract||playerRetiresThisOffseason(p)||ageCareerPlayer(p).overall<50)continue;
   const current=work.clubs[i];
   const terms=policyDemand(unsigned(ageCareerPlayer(p)),projectOffseasonRoster(current.team).team,current.policy,p.contract.annualWage);
   // Rejected bids are a normal outcome; don't truncate wage or override.
   const decision=policyOffer(unsigned(ageCareerPlayer(p)),projectOffseasonRoster(current.team).team,terms,{policy:current.policy,lastWage:p.contract.annualWage});
   if(decision.approved&&renewalRegisterFits(current,p,terms))work=renew(work,i,p.id,terms);
  }
 }
 const cash=work.clubs.map(row=>{
  const y=scenarioPayrollRegister(row.team,row.policy).years[0];
  return {clubId:row.team.id,payroll:y.cash,charge:y.charge,revenue:row.policy.annualRevenue,operations:row.policy.nonPlayerOperations,
   operatingSurplus:row.policy.annualRevenue-row.policy.nonPlayerOperations-y.cash};
 });
 const departures:Agent[]=[];
 const clubs=work.clubs.map(row=>{
  const projected=projectOffseasonRoster(row.team);
  for(const p of projected.departing) if(!playerRetiresThisOffseason(p))departures.push({player:unsigned(ageCareerPlayer(p)),lastWage:p.contract?.annualWage});
  return {...row,team:projected.team};
 });
 // Free agents age as well; retiring players leave entirely. Each player
 // appears in one place only, former wages persist as same-market evidence.
 const market=[...work.market.filter(x=>!playerRetiresThisOffseason(x.player)).map(x=>({...x,player:unsigned(ageCareerPlayer(x.player))})),...departures,...intake(s.league,s.seed,s.season+1)].filter(x=>x.player.overall>=50);
 work={...work,season:s.season+1,phase:'preseason',clubs,market,games:[],
 archive:[...s.archive,{season:s.season,fixtures:s.games,cash,...(s.version===2?{postseason:s.postseason,championId:s.championId,stockStandings:stockTable(s).map(x=>x.teamId)}:{})}],...(s.version===2?{postseason:[],championId:undefined}:{})};
 // Every club recruits via the actual same policy. A failed minimum is
 // transactional: caller retains prior state, never emergency over-budget.
 for(let i=0;i<work.clubs.length;i++){
  const target=work.clubs[i].policy.openingRosterSize;
  for(const agent of [...work.market].sort((a,b)=>b.player.overall-a.player.overall||a.player.id.localeCompare(b.player.id))){
   const row=work.clubs[i];const floor=row.policy.capScope==='ordinary-reference'?marketPrototypeBands[s.league].min:0;
   if(row.team.roster.length>=row.policy.rosterLimit||row.team.roster.length>=target&&getTeamAnnualWages(row.team)>=floor)break;
   const terms=policyDemand(agent.player,row.team,row.policy,agent.lastWage);
   if(policyOffer(agent.player,row.team,terms,{policy:row.policy,lastWage:agent.lastWage}).approved)work=sign(work,i,agent,terms);
  }
  const row=work.clubs[i];if(row.team.roster.length<MIN_ROSTER_SIZE)throw Error('Insufficient funded roster: trial settlement blocked');
  if(scenarioPayrollRegister(row.team,row.policy).years.some(y=>y.room<0))throw Error('Trial payroll exceeds ceiling');
 }
 return work;
}
export function applyMarketTrial(s:MarketTrial,cmd:Command):MarketTrial{
 validateTrial(s);if(s.journal.length>=100)throw Error('Trial command limit');
 let next:MarketTrial;
 if(cmd.kind==='sign'){
  if(s.phase!=='preseason')throw Error('Sign only in trial preseason');
  const agent=s.market.find(x=>x.player.id===cmd.playerId);if(!agent)throw Error('Agent unavailable');
  next=sign(s,s.managedIndex,agent,cmd.terms);
 }else if(cmd.kind==='renew'){
  if(s.phase!=='offseason')throw Error('Renew only in trial offseason');
  next=renew(s,s.managedIndex,cmd.playerId,cmd.terms);
 }else if(cmd.kind==='regular-season')next=regularSeason(s);
 else if(cmd.kind==='postseason')next=postseason(s);
 else if(cmd.kind==='settle-season')next=settle(s);
 else throw Error('Unknown trial command');
 return {...next,journal:[...s.journal,structuredClone(cmd)]};
}
/** Reconstructable isolated save: exact opening policy manifest and validated
 * command journal, not an arbitrary imported roster or a real career save.
 * Reject unknown/mismatched recipes. Replay is limited to three seasons. */
export function encodeMarketTrial(s:MarketTrial){
 validateTrial(s);
 return JSON.stringify({format:s.format,version:s.version,league:s.league,seed:s.seed,managedIndex:s.managedIndex,
 policyManifest:s.clubs.map(r=>r.policy),journal:s.journal});
}
export function decodeMarketTrial(raw:string):MarketTrial{
 if(raw.length>1000000)throw Error('Trial save too large');
 const data=JSON.parse(raw);
 if(!(data?.format==='market-trial-v1'&&data.version===1||data?.format==='market-trial-v2'&&data.version===2)||!Array.isArray(data.journal)||data.journal.length>100)throw Error('Unsupported trial save');
 let s=enrollMarketTrial({optIn:data.version===2?'private-engine-trial-v2':'private-engine-trial-v1',league:data.league,seed:data.seed,managedIndex:data.managedIndex});
 if(JSON.stringify(s.clubs.map(x=>x.policy))!==JSON.stringify(data.policyManifest))throw Error('Trial policy manifest mismatch');
 for(const cmd of data.journal)s=applyMarketTrial(s,cmd);
 return s;
}
export function marketTrialPayroll(s:MarketTrial){validateTrial(s);return s.clubs.map(row=>({clubId:row.team.id,payroll:getTeamAnnualWages(row.team),register:scenarioPayrollRegister(row.team,row.policy)}));}

/** Explicit distinction: an incomplete ordinary-reference registration
 * cannot start the next schedule until funded floor is met. No claim of
 * real legal eligibility beyond this controlled scenario. */
export function marketTrialReadiness(s:MarketTrial){
 validateTrial(s);
 return s.clubs.map(row=>({clubId:row.team.id,referenceShortfall:row.policy.capScope==='ordinary-reference'?
 Math.max(0,marketPrototypeBands[s.league].min-getTeamAnnualWages(row.team)):0}));
}

/** Read-only authoritative schedule metadata for the separately enrolled revenue trial.
 * Older stored Game rows do not encode neutralVenue. Reconstruct actual bracket fixture
 * metadata from native results; don't assume the listed home club receives a neutral-site gate. */
export function marketTrialFixtureMetadata(s:MarketTrial){
 validateTrial(s);
 if(s.version!==2||s.phase!=='offseason'||!s.championId)throw Error('Completed trial required for venue evidence');
 const result=new Map<string,{neutralVenue:boolean}>();
 const ids=new Map(s.clubs.map(c=>[c.team.id,c.sourceId]));
 const register=(g:Game,f:{id:string;homeTeamId:string;awayTeamId:string;neutralVenue?:true})=>{
  if(result.has(g.id)||g.id!==f.id||ids.get(g.homeId)!==f.homeTeamId||ids.get(g.awayId)!==f.awayTeamId)throw Error('Mismatch in authoritative venue evidence');
  result.set(g.id,{neutralVenue:f.neutralVenue===true});
 };
 const regular=fixturesForLeague(s.league,s.season,s.archive.at(-1)?.stockStandings);
 if(regular.length!==s.games.length)throw Error('Incomplete venue evidence');
 for(let i=0;i<regular.length;i++)register(s.games[i],regular[i]);
 const table=stockTable(s),rules=competitions[s.league].id,key=nationalKeyForRules(rules),stored=s.postseason??[];
 let settled:Game[]=[];
 for(let pass=0;pass<MAX_POSTSEASON_PASSES;pass++){
  const prior=stockResults(s,settled);
  const bracket=key?nationalPostseason(key,table,prior):s.league==='ECL'?europePostseason(ECL_RULES.id,table,prior):null;
  const champion=bracket?bracket.champion:getChampion(table,prior);
  if(champion){
   if(settled.length!==stored.length||ids.get(s.championId)!==champion.standing.teamId)throw Error('Incomplete championship venue evidence');
   return result;
  }
  const next=bracket?bracket.next:nextPlayoffStage(table,prior);
  if(!next.length)throw Error('Venue bracket unavailable');
  for(const f of next){
   const g=stored[settled.length];if(!g)throw Error('Missing postseason result');
   register(g,f);settled.push(g);
  }
 }
 throw Error('Venue reconstruction exceeds bound');
}
