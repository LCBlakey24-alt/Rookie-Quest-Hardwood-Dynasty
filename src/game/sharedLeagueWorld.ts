import {changeHeadsUp,newHeadsUp,headsUpView,type HeadsUp,type FixtureCommand} from './sharedHeadToHead';
import { competitions, fixturesForLeague, leagueKeys, openingWorldClubSnapshot, type LeagueKey, type OpeningWorldRecipe } from '../data/competitions';
import type { Fixture, Team, RotationPlan } from '../types/basketball';
import { applySharedLobbyCommand, newSharedLeagueLobby, type SharedLeagueLobby } from './sharedLeagueLobby';
import { LATEST_POSSESSION_ENGINE, type PossessionEngineVersion } from './possessionEngine';
import { seededDrawKey, type CompetitionRulesId } from './competitionRules';
import { createSeededRng } from './rng';
import { simulateGame, type SimulatedGameResult } from './simulateGame';
import { calculateWinProbability } from './winProbability';
import { fixtureIsoDate, scheduledRoundDay } from './fixtureCalendar';
import { defaultTactics, tacticOptions, type TacticalSettings } from './tactics';
import { createDefaultRotation, regulationRotationMinutes } from './rotation';
import { matchdayListLimit } from './matchdayList';

export type SharedDifficulty = 'rookie' | 'standard' | 'veteran';
export type WorldClub = {league:LeagueKey;club:Team};
export type WorldFixture = {league:LeagueKey;rulesId:CompetitionRulesId;game:Fixture};
export type WorldOpening = {
  recipe:OpeningWorldRecipe;season:1;engineVersion:PossessionEngineVersion;
  clubs:WorldClub[];fixtures:WorldFixture[];
};
export type SharedMatchPlan = {accountId:string;tactics:TacticalSettings;rotation?:RotationPlan;ready:boolean};
type MessageChannel = 'phone' | 'email';
type ManagerMessage = {id:string;fromClubId:string;toClubId:string;channel:MessageChannel;text:string;day:number|null};
type ManagerBlock = {byClubId:string;blockedClubId:string};
// Prototype limits bound storage and abuse pending a production messaging service.
const MESSAGE_LIMIT = 256;
const DAILY_MESSAGE_LIMIT = 8;
export const DEFAULT_TIMED_DAY_MINUTES=10;
const validTimedMinutes=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=5&&v<=60;
const validClock=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER-60*60_000;
type TimedDays = {minutes:number;deadlineAt:number|null;lastAdvance?:{day:number;deadlineAt:number;advancedAt:number;reason:'all-ready'|'deadline'}};
type WorldCommand =
  | {kind:'fixture-live';enabled:boolean}
  | FixtureCommand
  | {kind:'claim';clubId:string}
  | {kind:'release'}
  | {kind:'ready';ready:boolean}
  | {kind:'difficulty';difficulty:SharedDifficulty}
  | {kind:'timed-days';minutes:number|null}
  | {kind:'start'}
  | {kind:'tactics';tactics:TacticalSettings}
  | {kind:'rotation';rotation:RotationPlan}
  | {kind:'match-ready';ready:boolean}
  | {kind:'day-ready';day:number;ready:boolean}
  | {kind:'send-message';toClubId:string;channel:MessageChannel;text:string}
  | {kind:'block-manager';clubId:string;blocked:boolean};
type WorldReceipt = {actorId:string;actionId:string;signature:string};
// Trusted transaction-only lookup. Never serialized in a client request.
export type WorldReceiptAuthority={actorId:string;actionId:string;receipt:WorldReceipt|null};
export const WORLD_RECEIPT_CACHE_SIZE=128;
const committedReceipt=(state:SharedWorld,receipt:WorldReceipt,authority?:WorldReceiptAuthority):SharedWorld=>{
  const receipts=[...state.receipts,receipt];
  return authority?{...state,receiptPolicy:'ledger-v1',receipts:receipts.slice(-WORLD_RECEIPT_CACHE_SIZE)}:{...state,receipts};
};
type SettledFixture = {fixture:WorldFixture;result:SimulatedGameResult;homeTactics:TacticalSettings;awayTactics:TacticalSettings};
export type SharedWorld = {
  version:1; seed:number; opening:WorldOpening; lobby:SharedLeagueLobby;
  difficulty:SharedDifficulty; phase:'lobby'|'match'|'complete'; plans:SharedMatchPlan[];
  managedFixtures:WorldFixture[]; settled:SettledFixture[]; receipts:WorldReceipt[];
  // Only new self-hosted worlds carry this immutable, server-authored visibility and scope.
  hostedLeague?: {systemId:string;visibility:'private'|'public';maxManagers:number};
  // Missing means the legacy self-contained full-history prototype.
  // ledger-v1 is exclusively for a locked, immutable durable receipt store.
  receiptPolicy?:'ledger-v1';
  // Missing on older opener-only snapshots. A calendar world starts on the first
  // scheduled date and uses one barrier per UTC day, including idle days.
  calendar?: {day:number;lastDay:number};
  // No clock on legacy/untimed worlds. Deadlines are server UTC milliseconds,
  // not dates submitted by managers or their device's elapsed timers.
  timedDays?: TimedDays;
  /** Opt-in isolated, untimed heads-up fixture control prototype. */
  fixtureLive?:true;
  headsUp?:HeadsUp[];
  // Optional for old snapshots. Only fixed, claimed clubs may contact one another.
  managerMessages?: ManagerMessage[];
  managerBlocks?: ManagerBlock[];
};
type Result = {ok:true;state:SharedWorld;duplicate?:true}|{ok:false;reason:string;state:SharedWorld};
const difficulties:readonly SharedDifficulty[] = ['rookie','standard','veteran'];
const plainObject = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const exactKeys = (v:Record<string,unknown>,...keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseWorldCommand(input:unknown):WorldCommand|undefined {
  if(!plainObject(input))return;
  switch(input.kind){
    case 'fixture-live':return exactKeys(input,'kind','enabled')&&typeof input.enabled==='boolean'?{kind:'fixture-live',enabled:input.enabled}:undefined;
    case 'fixture-clock':
      return exactKeys(input,'kind','fixture','due')&&typeof input.fixture==='string'&&input.fixture.length<=180&&typeof input.due==='number'&&Number.isSafeInteger(input.due)&&input.due>=0?{kind:'fixture-clock',fixture:input.fixture,due:input.due}:undefined;
    case 'fixture-ready':case 'fixture-resume':case 'fixture-pause':case 'fixture-step':
      return exactKeys(input,'kind','fixture')&&typeof input.fixture==='string'&&input.fixture.length<=180?{kind:input.kind,fixture:input.fixture}:undefined;
    case 'fixture-five':return exactKeys(input,'kind','fixture','five')&&typeof input.fixture==='string'&&input.fixture.length<=180&&Array.isArray(input.five)&&input.five.length===5&&input.five.every(id=>typeof id==='string'&&id.length<=128)?{kind:'fixture-five',fixture:input.fixture,five:input.five}:undefined;
    case 'fixture-tactics':{
      if(!exactKeys(input,'kind','fixture','tactics')||typeof input.fixture!=='string'||input.fixture.length>180)return;
      const parsed=parseWorldCommand({kind:'tactics',tactics:input.tactics});
      return parsed?.kind==='tactics'?{kind:'fixture-tactics',fixture:input.fixture,tactics:parsed.tactics}:undefined;
    }
    case 'claim': return exactKeys(input,'kind','clubId')&&typeof input.clubId==='string'&&input.clubId.length<=128?{kind:'claim',clubId:input.clubId}:undefined;
    case 'release': return exactKeys(input,'kind')?{kind:'release'}:undefined;
    case 'start': return exactKeys(input,'kind')?{kind:'start'}:undefined;
    case 'ready': return exactKeys(input,'kind','ready')&&typeof input.ready==='boolean'?{kind:'ready',ready:input.ready}:undefined;
    case 'day-ready': return exactKeys(input,'kind','day','ready')&&typeof input.day==='number'&&Number.isSafeInteger(input.day)&&typeof input.ready==='boolean'?{kind:'day-ready',day:input.day,ready:input.ready}:undefined;
    case 'match-ready': return exactKeys(input,'kind','ready')&&typeof input.ready==='boolean'?{kind:'match-ready',ready:input.ready}:undefined;
    case 'difficulty': return exactKeys(input,'kind','difficulty')&&difficulties.includes(input.difficulty as SharedDifficulty)?{kind:'difficulty',difficulty:input.difficulty as SharedDifficulty}:undefined;
    case 'timed-days': {
      if(exactKeys(input,'kind','enabled')&&typeof input.enabled==='boolean')return {kind:'timed-days',minutes:input.enabled?DEFAULT_TIMED_DAY_MINUTES:null};
      if(exactKeys(input,'kind','enabled','minutes')&&input.enabled===true&&validTimedMinutes(input.minutes))return {kind:'timed-days',minutes:input.minutes};
      return;
    }
    case 'send-message': {
      if(!exactKeys(input,'kind','toClubId','channel','text')||typeof input.toClubId!=='string'||!input.toClubId||input.toClubId.length>128||
        (input.channel!=='phone'&&input.channel!=='email')||typeof input.text!=='string')return;
      const text=input.text.trim();
      // Plain text only in future UI; no hidden control characters or multiline headers.
      if(!text||text.length>500||[...text].some(c=>{const code=c.codePointAt(0)!;return code<=31||code>=127&&code<=159||code>=0x202a&&code<=0x202e||code>=0x2066&&code<=0x2069;}))return;
      return {kind:'send-message',toClubId:input.toClubId,channel:input.channel,text};
    }
    case 'block-manager': return exactKeys(input,'kind','clubId','blocked')&&typeof input.clubId==='string'&&!!input.clubId&&input.clubId.length<=128&&typeof input.blocked==='boolean'?{kind:'block-manager',clubId:input.clubId,blocked:input.blocked}:undefined;
    case 'rotation': {
      const rows=input.rotation;
      if(!exactKeys(input,'kind','rotation')||!Array.isArray(rows)||rows.length<5||rows.length>32)return;
      const rotation:RotationPlan=[];
      for(const row of rows){
        if(!plainObject(row)||!exactKeys(row,'playerId','minutes','isStarter','benchOrder')||typeof row.playerId!=='string'||!row.playerId||row.playerId.length>128||typeof row.minutes!=='number'||!Number.isSafeInteger(row.minutes)||row.minutes<0||row.minutes>48||typeof row.isStarter!=='boolean'||typeof row.benchOrder!=='number'||!Number.isSafeInteger(row.benchOrder)||row.benchOrder<0||row.benchOrder>32)return;
        rotation.push({playerId:row.playerId,minutes:row.minutes,isStarter:row.isStarter,benchOrder:row.benchOrder});
      }
      return {kind:'rotation',rotation};
    }
    case 'tactics': {
      const t=input.tactics;
      if(!exactKeys(input,'kind','tactics')||!plainObject(t)||!exactKeys(t,'pace','offensiveFocus','defensiveStyle','reboundingFocus','usageFocus'))return;
      if(!tacticOptions.pace.includes(t.pace as TacticalSettings['pace'])||!tacticOptions.offensiveFocus.includes(t.offensiveFocus as TacticalSettings['offensiveFocus'])||
        !tacticOptions.defensiveStyle.includes(t.defensiveStyle as TacticalSettings['defensiveStyle'])||!tacticOptions.reboundingFocus.includes(t.reboundingFocus as TacticalSettings['reboundingFocus'])||
        !tacticOptions.usageFocus.includes(t.usageFocus as TacticalSettings['usageFocus']))return;
      return {kind:'tactics',tactics:{pace:t.pace as TacticalSettings['pace'],offensiveFocus:t.offensiveFocus as TacticalSettings['offensiveFocus'],defensiveStyle:t.defensiveStyle as TacticalSettings['defensiveStyle'],reboundingFocus:t.reboundingFocus as TacticalSettings['reboundingFocus'],usageFocus:t.usageFocus as TacticalSettings['usageFocus']}};
    }
  }
}

export function captureWorldOpening(recipe:OpeningWorldRecipe, leagues:readonly LeagueKey[]):WorldOpening {
  if(!leagues.length||new Set(leagues).size!==leagues.length||leagues.some(k=>!leagueKeys.includes(k)))throw new Error('Invalid world leagues');
  const clubs=openingWorldClubSnapshot(recipe,leagues);
  const clubIds=new Set(clubs.map(x=>x.club.id));
  const playerIds=clubs.flatMap(x=>x.club.roster.map(p=>p.id));
  if(clubIds.size!==clubs.length||new Set(playerIds).size!==playerIds.length)throw new Error('Duplicate opening registration');
  // Each world retains its own rules, complete schedule and roster recipe.
  const fixtures=leagues.flatMap(league=>fixturesForLeague(league,1).map(game=>({league,rulesId:competitions[league].id,game:structuredClone(game)})));
  if(fixtures.some(f=>!clubIds.has(f.game.homeTeamId)||!clubIds.has(f.game.awayTeamId)))throw new Error('Invalid opening fixtures');
  return {recipe,season:1,engineVersion:LATEST_POSSESSION_ENGINE,clubs,fixtures};
}

export function newSharedWorld(worldId:string,hostId:string,memberIds:readonly string[],seed:number,recipe:OpeningWorldRecipe,leagues:readonly LeagueKey[],mode:'calendar'|'legacy-opener'='calendar'):SharedWorld {
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw new Error('Invalid world seed');
  const opening=captureWorldOpening(recipe,leagues);
  const lobby=newSharedLeagueLobby(worldId,hostId,memberIds,opening.clubs.map(({league,club})=>({league,id:club.id})));
  const dates=opening.fixtures.map(f=>worldFixtureDay(opening,f));
  if(!dates.length)throw new Error('Opening schedule is empty');
  return {version:1,seed,opening,lobby,difficulty:'standard',phase:'lobby',plans:[],managedFixtures:[],settled:[],receipts:[],...(mode==='calendar'?{calendar:{day:Math.min(...dates),lastDay:Math.max(...dates)}}:{})};
}

const cpuPresets:TacticalSettings[]=[
  {pace:'Balanced',offensiveFocus:'Balanced',defensiveStyle:'Man-to-Man',reboundingFocus:'Balanced',usageFocus:'Balanced'},
  {pace:'Slow',offensiveFocus:'Inside',defensiveStyle:'Zone',reboundingFocus:'Crash Boards',usageFocus:'Bigs'},
  {pace:'Fast',offensiveFocus:'Transition',defensiveStyle:'Press',reboundingFocus:'Get Back',usageFocus:'Guards'},
  {pace:'Balanced',offensiveFocus:'Three-Point Heavy',defensiveStyle:'Man-to-Man',reboundingFocus:'Get Back',usageFocus:'Guards'},
];
/** Difficulty affects CPU coaching only. Veteran compares legal, ordinary tactical
 * options against a fixed public baseline, never a human's hidden submitted plan.
 * No stat, luck, salary or score bonuses are granted to either human player. */
export function sharedCpuTactics(difficulty:SharedDifficulty,team:Team,opponent:Team,home:boolean):TacticalSettings {
  if(difficulty==='rookie')return {...cpuPresets[0]};
  const stock=team.roster.reduce((sum,p)=>sum+(['Sharpshooter','Stretch Big'].includes(p.archetype)?2:['Glass Cleaner','Rim Protector','Playmaking Big'].includes(p.archetype)?-2:0),0);
  const standard=stock>=2?cpuPresets[3]:stock<=-2?cpuPresets[1]:cpuPresets[0];
  if(difficulty==='standard')return {...standard};
  // Search the same engine's tactical matchup model. The human plan remains private.
  const ranked=cpuPresets.map(tactics=>{
    const odds=calculateWinProbability(home?team:opponent,home?opponent:team,{
      homeTactics:home?tactics:defaultTactics,awayTactics:home?defaultTactics:tactics,
    });
    return {tactics,probability:home?odds.homeWinProbability:1-odds.homeWinProbability};
  }).sort((a,b)=>b.probability-a.probability);
  return {...ranked[0].tactics};
}

function clubById(world:SharedWorld,id:string):Team {
  const found=world.opening.clubs.find(x=>x.club.id===id);
  if(!found)throw new Error('Missing opening club');
  return found.club;
}
/** Authoritative club-only edit: complete roster, exactly five starters, bench ranks
 * unique, regulation total, and positive-minute players within the matchday cap.
 * Existing plans absent on old snapshots continue to use the old default engine. */
function validSharedRotation(team:Team,rulesId:CompetitionRulesId,rows:RotationPlan):boolean{
  const roster=new Set(team.roster.map(p=>p.id)), ids=new Set(rows.map(r=>r.playerId));
  const limit=regulationRotationMinutes(team),cap=matchdayListLimit(rulesId)??roster.size;
  const starters=rows.filter(r=>r.isStarter),bench=rows.filter(r=>!r.isStarter);
  return rows.length===roster.size&&ids.size===rows.length&&rows.every(r=>roster.has(r.playerId)&&r.minutes<=limit)&&
   starters.length===5&&starters.every(r=>r.minutes>0&&r.benchOrder===0)&&
   bench.every(r=>r.benchOrder>=1&&r.benchOrder<=bench.length)&&new Set(bench.map(r=>r.benchOrder)).size===bench.length&&
   rows.filter(r=>r.minutes>0).length<=cap&&rows.reduce((s,r)=>s+r.minutes,0)===5*limit;
}
function worldFixtureDay(opening:WorldOpening,fixture:WorldFixture):number {
  const day=scheduledRoundDay(fixture.league,opening.season,fixture.game.round);
  if(day===undefined)throw new Error('Undated regular season fixture');
  return day;
}
function dayFixtures(world:SharedWorld,day:number):WorldFixture[] {
  return world.opening.fixtures.filter(f=>worldFixtureDay(world.opening,f)===day);
}
function fixtureKey(f:WorldFixture){return f.league+':'+f.game.id;}
function resolveFixtures(world:SharedWorld):SettledFixture[] {
  const settled=new Set(world.settled.map(f=>fixtureKey(f.fixture)));
  if(!world.fixtureLive&&world.managedFixtures.some(f=>settled.has(fixtureKey(f))))throw new Error('Fixture already settled');
  if(world.opening.engineVersion!==LATEST_POSSESSION_ENGINE)throw new Error('Opening engine no longer available');
  return world.managedFixtures.filter(f=>!settled.has(fixtureKey(f))).map(fixture=>{
    const {game,league,rulesId}=fixture;
    // Match engines receive copies. A world roster never drifts from its frozen opening.
    const home=structuredClone(clubById(world,game.homeTeamId)),away=structuredClone(clubById(world,game.awayTeamId));
    const profile=(club:Team,opponent:Team,isHome:boolean)=>{
      const manager=world.lobby.managers.find(m=>m.clubId===club.id);
      const submitted=manager&&world.plans.find(p=>p.accountId===manager.accountId);
      return submitted?structuredClone(submitted.tactics):sharedCpuTactics(world.difficulty,club,opponent,isHome);
    };
    const homeTactics=profile(home,away,true),awayTactics=profile(away,home,false);
    const rng=createSeededRng(seededDrawKey(world.seed,league+':'+game.id));
    const rotation=(club:Team)=>{const manager=world.lobby.managers.find(m=>m.clubId===club.id);const submitted=manager&&world.plans.find(p=>p.accountId===manager.accountId)?.rotation;return submitted?structuredClone(submitted):undefined;};
    const result=simulateGame(home,away,{competitionRulesId:rulesId,engineVersion:world.opening.engineVersion,homeTactics,awayTactics,homeRotation:rotation(home),awayRotation:rotation(away),rng,...(game.neutralVenue?{neutralVenue:true as const}:{})});
    result.fixtureId=game.id;
    return {fixture,result,homeTactics,awayTactics};
  });
}

const owner=(state:SharedWorld,clubId:string)=>state.lobby.managers.find(m=>m.clubId===clubId);
const headsUpFixtures=(state:SharedWorld)=>state.managedFixtures.filter(f=>owner(state,f.game.homeTeamId)&&owner(state,f.game.awayTeamId));
function openHeadsUp(state:SharedWorld):SharedWorld{
  if(!state.fixtureLive)return state;
  if(state.phase==='complete')return {...state,headsUp:[]};
  return settleIndependent({...state,headsUp:headsUpFixtures(state).map(f=>newHeadsUp(fixtureKey(f)))});
}
/** CPU-only games and human-v-CPU fixtures whose own manager is ready are independent.
 * A heads-up fixture is handled only by its own session, never Quick Simmed. */
function settleIndependent(state:SharedWorld):SharedWorld{
  if(!state.fixtureLive)return state;
  const heads=new Set((state.headsUp??[]).map(s=>s.key));
  const ready=(clubId:string)=>{const m=owner(state,clubId);return !m||state.plans.some(p=>p.accountId===m.accountId&&p.ready)};
  const own=state.managedFixtures.filter(f=>!heads.has(fixtureKey(f))&&ready(f.game.homeTeamId)&&ready(f.game.awayTeamId));
  const results=resolveFixtures({...state,managedFixtures:own});
  return {...state,settled:[...state.settled,...results]};
}
function pendingHeadsUp(state:SharedWorld){return state.headsUp?.some(s=>s.phase!=='complete')??false;}
/** Both the final Ready and the trusted deadline worker settle through the same
 * engine and world revision. Missing submissions keep the existing manager plan.
 * Restart/late polling gives the next day its own full decision window. */
function settleStage(state:SharedWorld,next:SharedWorld,serverNow:unknown,reason:'all-ready'|'deadline'):SharedWorld {
  if(pendingHeadsUp(next))throw new Error('Head-to-head game not complete');
  const settled=[...next.settled,...resolveFixtures(next)];
  let advancing:SharedWorld;
  if(state.calendar&&state.calendar.day<state.calendar.lastDay){
    const day=state.calendar.day+1;
    advancing={...next,settled,calendar:{...state.calendar,day},managedFixtures:dayFixtures(state,day),plans:next.plans.map(p=>({...p,ready:false}))};
  }else advancing={...next,settled,phase:'complete'};
  if(state.timedDays){
    if(!state.calendar||state.timedDays.deadlineAt===null||!validClock(serverNow))throw new Error('Invalid server deadline');
    advancing={...advancing,timedDays:{...state.timedDays,deadlineAt:advancing.phase==='complete'?null:serverNow+state.timedDays.minutes*60_000,
      lastAdvance:{day:state.calendar.day,deadlineAt:state.timedDays.deadlineAt,advancedAt:serverNow,reason}}};
  }
  return openHeadsUp(advancing);
}

/** Trusted scheduler operation only: no client command or host override. Recheck
 * the locked world's exact day/revision/deadline on every attempt. Repeated timer
 * ticks cannot settle the same day twice even on dates without fixtures. */
export function advanceExpiredSharedWorld(state:SharedWorld,expectedRevision:number,expectedDay:number,expectedDeadline:number,serverNow:unknown):Result{
  const reject=(reason:string):Result=>({ok:false,reason,state});
  if(state.fixtureLive||state.phase!=='match'||!state.calendar||!state.timedDays||state.timedDays.deadlineAt===null)return reject('No timed day open');
  if(expectedRevision!==state.lobby.revision||expectedDay!==state.calendar.day||expectedDeadline!==state.timedDays.deadlineAt)return reject('Timed day changed');
  if(!validClock(serverNow)||serverNow<expectedDeadline)return reject('Deadline not reached');
  const next={...state,lobby:{...state.lobby,revision:state.lobby.revision+1}};
  return {ok:true,state:settleStage(state,next,serverNow,'deadline')};
}

export function applySharedWorldCommand(state:SharedWorld,actorId:string,actionId:string,expectedRevision:number,input:unknown,serverNow?:number,authority?:WorldReceiptAuthority):Result {
  const reject=(reason:string):Result=>({ok:false,reason,state});
  if(!state.lobby.managers.some(m=>m.accountId===actorId))return reject('Not a member');
  if(typeof actionId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(actionId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return reject('Invalid action');
  const command=parseWorldCommand(input);
  if(!command)return reject('Invalid command');
  const signature=JSON.stringify(command),cached=state.receipts.find(r=>r.actorId===actorId&&r.actionId===actionId);
  if(state.receiptPolicy==='ledger-v1'&&!authority)return reject('Durable action ledger unavailable');
  if(authority&&(authority.actorId!==actorId||authority.actionId!==actionId||
    (authority.receipt&&(authority.receipt.actorId!==actorId||authority.receipt.actionId!==actionId))||
    (cached&&cached.signature!==authority.receipt?.signature)))return reject('Durable action ledger mismatch');
  const receipt=authority?authority.receipt:cached;
  if(receipt)return receipt.signature===signature?{ok:true,state,duplicate:true}:reject('Action ID already used');
  if(!authority&&command.kind!=='fixture-clock'&&state.receipts.length>=1024)return reject('Prototype action limit reached');
  if(expectedRevision!==state.lobby.revision)return reject('Refresh the league before continuing');
  // A late submission must never accidentally become the next day's decision.
  // Duplicate committed actions are handled above; only new actions are denied.
  if(state.phase==='match'&&state.timedDays&&(!validClock(serverNow)||state.timedDays.deadlineAt===null||serverNow>=state.timedDays.deadlineAt))return reject('Timed day expired; reconnect after the server advances');
  let next:SharedWorld={...state,lobby:{...state.lobby,revision:state.lobby.revision+1}};
  if(command.kind==='send-message'||command.kind==='block-manager'){
    // Club ownership is immutable after start. Before start, club IDs could be
    // reclaimed by another account, so messaging must remain unavailable.
    if(state.phase==='lobby')return reject('Start the shared league before contacting managers');
    const ownClub=state.lobby.managers.find(m=>m.accountId===actorId)?.clubId;
    const target=command.kind==='send-message'?command.toClubId:command.clubId;
    if(!ownClub||ownClub===target||!state.lobby.managers.some(m=>m.clubId===target))return reject('Manager unavailable');
    const blocks=state.managerBlocks??[];
    if(command.kind==='block-manager'){
      const exists=blocks.some(b=>b.byClubId===ownClub&&b.blockedClubId===target);
      if(exists===command.blocked)return reject('Contact preference already set');
      next={...next,managerBlocks:command.blocked?[...blocks,{byClubId:ownClub,blockedClubId:target}]:blocks.filter(b=>b.byClubId!==ownClub||b.blockedClubId!==target)};
    }else{
      // Use the same unavailable response for either direction of a block.
      if(blocks.some(b=>b.byClubId===ownClub&&b.blockedClubId===target||b.byClubId===target&&b.blockedClubId===ownClub))return reject('Manager unavailable');
      const day=state.calendar?.day??null,messages=state.managerMessages??[];
      if(messages.length>=MESSAGE_LIMIT||messages.filter(m=>m.fromClubId===ownClub&&m.day===day).length>=DAILY_MESSAGE_LIMIT)return reject('Prototype message limit reached');
      const message:ManagerMessage={id:'message-'+next.lobby.revision,fromClubId:ownClub,toClubId:target,channel:command.channel,text:command.text,day};
      next={...next,managerMessages:[...messages,message]};
    }
    // Messages are social only, not a transfer, tactic or ready action. Preserve
    // current day readiness and fixture results; they can never advance time.
  }else if(command.kind==='fixture-live'){
    if(state.phase!=='lobby'||actorId!==state.lobby.hostId||!state.calendar||state.timedDays||state.opening.engineVersion!==LATEST_POSSESSION_ENGINE||state.opening.fixtures.some(f=>f.league!=='BSBL'&&f.league!=='NABL'))return reject('Live fixtures require an untimed BSBL/NABL calendar lobby');
    next={...next,fixtureLive:command.enabled?true:undefined,lobby:{...next.lobby,managers:state.lobby.managers.map(m=>({...m,ready:false}))}};
  }else if('fixture' in command){
    if(!state.fixtureLive||state.phase!=='match'||!validClock(serverNow))return reject('Live fixture unavailable');
    const fixture=state.managedFixtures.find(f=>fixtureKey(f)===command.fixture);
    const session=state.headsUp?.find(s=>s.key===command.fixture);
    if(!fixture||!session)return reject('Live fixture unavailable');
    const home=owner(state,fixture.game.homeTeamId),away=owner(state,fixture.game.awayTeamId);
    const side=home?.accountId===actorId?'home':away?.accountId===actorId?'away':undefined;
    if(!side||!home||!away)return reject('Live fixture unavailable');
    const homePlan=state.plans.find(p=>p.accountId===home.accountId),awayPlan=state.plans.find(p=>p.accountId===away.accountId);
    if(!homePlan||!awayPlan)return reject('Plan unavailable');
    const changed=changeHeadsUp(session,side,command,serverNow,state.seed,fixture,clubById(state,fixture.game.homeTeamId),clubById(state,fixture.game.awayTeamId),homePlan.tactics,awayPlan.tactics,homePlan.rotation,awayPlan.rotation);
    if(!changed)return reject('Fixture command unavailable');
    next={...next,headsUp:state.headsUp!.map(s=>s.key===changed.key?changed:s)};
    if(changed.result){
      if(state.settled.some(s=>fixtureKey(s.fixture)===changed.key))return reject('Fixture already settled');
      next={...next,settled:[...state.settled,{fixture,result:changed.result,homeTactics:changed.match!.home.tactics,awayTactics:changed.match!.away.tactics}]};
    }
    if(command.kind==='fixture-clock')return {ok:true,state:next};
  }else if(command.kind==='timed-days'){
    if(state.phase!=='lobby'||actorId!==state.lobby.hostId||!state.calendar||state.fixtureLive)return reject('Only the host may choose timing for a calendar lobby');
    const timedDays=command.minutes===null?undefined:{minutes:command.minutes,deadlineAt:null};
    next={...next,timedDays,lobby:{...next.lobby,managers:state.lobby.managers.map(m=>({...m,ready:false}))}};
  }else if(command.kind==='difficulty'){
    if(state.phase!=='lobby'||actorId!==state.lobby.hostId)return reject('Only the host may change lobby difficulty');
    next={...next,difficulty:command.difficulty,lobby:{...next.lobby,managers:state.lobby.managers.map(m=>({...m,ready:false}))}};
  }else if(command.kind==='claim'||command.kind==='release'||command.kind==='ready'||command.kind==='start'){
    if(state.phase!=='lobby')return reject('Lobby closed');
    const result=applySharedLobbyCommand(state.lobby,actorId,actionId,expectedRevision,command);
    if(!result.ok)return reject(result.reason);
    next={...next,lobby:result.state};
    if(command.kind==='start'){
      const managed=new Set(result.state.managers.map(m=>m.clubId!));
      if(state.calendar){
        if(state.timedDays&&!validClock(serverNow))return reject('Server clock unavailable');
        next={...next,phase:'match',managedFixtures:dayFixtures(state,state.calendar.day),plans:result.state.managers.map(m=>({accountId:m.accountId,tactics:{...defaultTactics},ready:false})),
          ...(state.timedDays?{timedDays:{minutes:state.timedDays.minutes,deadlineAt:serverNow!+state.timedDays.minutes*60_000}}:{})};
        return {ok:true,state:committedReceipt(openHeadsUp(next),{actorId,actionId,signature},authority)};
      }
      // Legacy opener-only prototype advances only the earliest scheduled fixture for each managed club.
      // A two-human matchup is included once. Full league tables/calendar remain future work.
      const selected=new Map<string,WorldFixture>();
      for(const clubId of managed){
        const fixture=state.opening.fixtures.find(f=>f.game.homeTeamId===clubId||f.game.awayTeamId===clubId);
        if(!fixture)return reject('Managed club has no next fixture');
        selected.set(fixture.league+':'+fixture.game.id,fixture);
      }
      next={...next,phase:'match',managedFixtures:[...selected.values()],plans:result.state.managers.map(m=>({accountId:m.accountId,tactics:{...defaultTactics},ready:false}))};
    }
  }else {
    if(state.phase!=='match')return reject('No open fixture stage');
    const plan=state.plans.find(p=>p.accountId===actorId);
    if(!plan)return reject('No manager plan');
    if(state.calendar){
      if(command.kind==='match-ready')return reject('Mark ready for the shared date');
      if(command.kind==='day-ready'){
        if(command.day!==state.calendar.day)return reject('Refresh the shared date before continuing');
        if(command.ready===plan.ready)return reject(command.ready?'Already ready for this day':'Not ready for this day');
      }

    }else if(command.kind==='day-ready')return reject('Legacy opener world has no shared calendar');
    if(state.fixtureLive){
      const own=state.lobby.managers.find(m=>m.accountId===actorId)?.clubId;
      const fixture=state.managedFixtures.find(f=>f.game.homeTeamId===own||f.game.awayTeamId===own);
      const session=fixture&&state.headsUp?.find(s=>s.key===fixtureKey(fixture));
      const ownSide=fixture?.game.homeTeamId===own?'home':'away';
      if(command.kind==='day-ready'&&command.ready&&session&&session.phase!=='complete')return reject('Finish your live fixture before marking the day ready');
      if((command.kind==='rotation'||command.kind==='tactics')&&session&&(session.phase!=='waiting'||session.ready[ownSide]))return reject('Fixture plan locked; use paused fixture controls');
    }
    if((command.kind==='rotation'||command.kind==='tactics')&&plan.ready)return reject('Cancel readiness before editing the match plan');
    if(command.kind==='rotation'){
      const own=state.opening.clubs.find(c=>c.club.id===state.lobby.managers.find(m=>m.accountId===actorId)?.clubId);
      if(!own||!validSharedRotation(own.club,competitions[own.league].id,command.rotation))return reject('Invalid club rotation');
    }
    next={...next,plans:state.plans.map(p=>p.accountId!==actorId?p:command.kind==='tactics'?{...p,tactics:command.tactics,ready:false}:command.kind==='rotation'?{...p,rotation:structuredClone(command.rotation),ready:false}:{...p,ready:command.ready})};
    if(next.fixtureLive&&command.kind==='day-ready'&&command.ready)next=settleIndependent(next);
    if(next.plans.every(p=>p.ready)&&!pendingHeadsUp(next))next=settleStage(state,next,serverNow,'all-ready');
  }
  return {ok:true,state:committedReceipt(next,{actorId,actionId,signature},authority)};
}

/** The API never returns the world file, auth IDs, seed or rival tactical plans.
 * A manager sees club identity, public standings-ready data and their own plan only. */
export function projectSharedWorld(state:SharedWorld,actorId:string){
  const manager=state.lobby.managers.find(m=>m.accountId===actorId);
  if(!manager)return;
  const own=manager.clubId?state.opening.clubs.find(x=>x.club.id===manager.clubId):undefined;
  const plan=state.plans.find(p=>p.accountId===actorId);
  return {
    ...(state.fixtureLive?{fixtureLive:true,
    liveFixtures:(state.headsUp??[]).flatMap(session=>{
      const f=state.managedFixtures.find(f=>fixtureKey(f)===session.key);
      const side=f?.game.homeTeamId===manager.clubId?'home':f?.game.awayTeamId===manager.clubId?'away':undefined;
      return side?[headsUpView(session,side)]:[];
    })}:{}),
    worldId:state.lobby.worldId,phase:state.phase,revision:state.lobby.revision,difficulty:state.difficulty,
    ...(state.hostedLeague?{hostedLeague:structuredClone(state.hostedLeague)}:{}),
    recipe:state.opening.recipe,season:state.opening.season,engineVersion:state.opening.engineVersion,
    isHost:actorId===state.lobby.hostId,
    timedDays:state.timedDays?structuredClone(state.timedDays):null,
    calendar:state.calendar?{...state.calendar,date:fixtureIsoDate(state.calendar.day),lastDate:fixtureIsoDate(state.calendar.lastDay)}:null,
    schedule:state.calendar?state.opening.fixtures.map(f=>({league:f.league,...f.game,day:worldFixtureDay(state.opening,f),date:fixtureIsoDate(worldFixtureDay(state.opening,f))})):undefined,
    clubs:state.opening.clubs.map(({league,club})=>({id:club.id,league,name:club.name,nation:club.nation,claimed:state.lobby.managers.some(m=>m.clubId===club.id)})),
    managers:state.lobby.managers.map(m=>({clubId:m.clubId,lobbyReady:m.ready,matchReady:state.plans.find(p=>p.accountId===m.accountId)?.ready??false,isSelf:m.accountId===actorId})),
    own:own?{clubId:own.club.id,roster:own.club.roster.map(p=>({id:p.id,name:p.name,position:p.position,overall:p.overall,potential:p.potential})),tactics:plan?.tactics,rotation:structuredClone(plan?.rotation??createDefaultRotation(own.club)),rotationMinutes:regulationRotationMinutes(own.club),matchdayCap:matchdayListLimit(competitions[own.league].id)??own.club.roster.length,ready:plan?.ready??false}:null,
    // Do not reveal third-party messages, account IDs, other managers' blocks
    // outside the two participants (the shared revision remains common).
    managerContact:manager.clubId&&state.phase!=='lobby'?{
      messages:(state.managerMessages??[]).filter(m=>m.fromClubId===manager.clubId||m.toClubId===manager.clubId).map(({id,fromClubId,toClubId,channel,text,day})=>({id,fromClubId,toClubId,channel,text,day})),
      blockedClubIds:(state.managerBlocks??[]).filter(b=>b.byClubId===manager.clubId).map(b=>b.blockedClubId),
    }:null,
    fixtures:state.managedFixtures.map(f=>({league:f.league,rulesId:f.rulesId,...f.game,day:worldFixtureDay(state.opening,f)})),
    results:state.settled.map(({fixture,result})=>({fixtureId:fixture.game.id,day:worldFixtureDay(state.opening,fixture),league:fixture.league,rulesId:fixture.rulesId,homeTeamId:result.homeTeamId,awayTeamId:result.awayTeamId,homeScore:result.homeScore,awayScore:result.awayScore,winnerTeamId:result.winnerTeamId,summary:result.summary})),
  };
}
