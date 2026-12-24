import { competitions, fixturesForLeague, leagueKeys, openingWorldClubSnapshot, type LeagueKey, type OpeningWorldRecipe } from '../data/competitions';
import type { Fixture, Team } from '../types/basketball';
import { applySharedLobbyCommand, newSharedLeagueLobby, type SharedLeagueLobby } from './sharedLeagueLobby';
import { LATEST_POSSESSION_ENGINE, type PossessionEngineVersion } from './possessionEngine';
import { seededDrawKey, type CompetitionRulesId } from './competitionRules';
import { createSeededRng } from './rng';
import { simulateGame, type SimulatedGameResult } from './simulateGame';
import { calculateWinProbability } from './winProbability';
import { defaultTactics, tacticOptions, type TacticalSettings } from './tactics';

export type SharedDifficulty = 'rookie' | 'standard' | 'veteran';
export type WorldClub = {league:LeagueKey;club:Team};
export type WorldFixture = {league:LeagueKey;rulesId:CompetitionRulesId;game:Fixture};
export type WorldOpening = {
  recipe:OpeningWorldRecipe;season:1;engineVersion:PossessionEngineVersion;
  clubs:WorldClub[];fixtures:WorldFixture[];
};
export type SharedMatchPlan = {accountId:string;tactics:TacticalSettings;ready:boolean};
type WorldCommand =
  | {kind:'claim';clubId:string}
  | {kind:'release'}
  | {kind:'ready';ready:boolean}
  | {kind:'difficulty';difficulty:SharedDifficulty}
  | {kind:'start'}
  | {kind:'tactics';tactics:TacticalSettings}
  | {kind:'match-ready';ready:boolean};
type WorldReceipt = {actorId:string;actionId:string;signature:string};
type SettledFixture = {fixture:WorldFixture;result:SimulatedGameResult;homeTactics:TacticalSettings;awayTactics:TacticalSettings};
export type SharedWorld = {
  version:1; seed:number; opening:WorldOpening; lobby:SharedLeagueLobby;
  difficulty:SharedDifficulty; phase:'lobby'|'match'|'complete'; plans:SharedMatchPlan[];
  managedFixtures:WorldFixture[]; settled:SettledFixture[]; receipts:WorldReceipt[];
};
type Result = {ok:true;state:SharedWorld;duplicate?:true}|{ok:false;reason:string;state:SharedWorld};
const difficulties:readonly SharedDifficulty[] = ['rookie','standard','veteran'];
const plainObject = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const exactKeys = (v:Record<string,unknown>,...keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseWorldCommand(input:unknown):WorldCommand|undefined {
  if(!plainObject(input))return;
  switch(input.kind){
    case 'claim': return exactKeys(input,'kind','clubId')&&typeof input.clubId==='string'&&input.clubId.length<=128?{kind:'claim',clubId:input.clubId}:undefined;
    case 'release': return exactKeys(input,'kind')?{kind:'release'}:undefined;
    case 'start': return exactKeys(input,'kind')?{kind:'start'}:undefined;
    case 'ready': return exactKeys(input,'kind','ready')&&typeof input.ready==='boolean'?{kind:'ready',ready:input.ready}:undefined;
    case 'match-ready': return exactKeys(input,'kind','ready')&&typeof input.ready==='boolean'?{kind:'match-ready',ready:input.ready}:undefined;
    case 'difficulty': return exactKeys(input,'kind','difficulty')&&difficulties.includes(input.difficulty as SharedDifficulty)?{kind:'difficulty',difficulty:input.difficulty as SharedDifficulty}:undefined;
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

export function newSharedWorld(worldId:string,hostId:string,memberIds:readonly string[],seed:number,recipe:OpeningWorldRecipe,leagues:readonly LeagueKey[]):SharedWorld {
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw new Error('Invalid world seed');
  const opening=captureWorldOpening(recipe,leagues);
  const lobby=newSharedLeagueLobby(worldId,hostId,memberIds,opening.clubs.map(({league,club})=>({league,id:club.id})));
  return {version:1,seed,opening,lobby,difficulty:'standard',phase:'lobby',plans:[],managedFixtures:[],settled:[],receipts:[]};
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
function resolveOpeners(world:SharedWorld):SettledFixture[] {
  if(world.settled.length)throw new Error('Opening round already settled');
  if(world.opening.engineVersion!==LATEST_POSSESSION_ENGINE)throw new Error('Opening engine no longer available');
  return world.managedFixtures.map(fixture=>{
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
    const result=simulateGame(home,away,{competitionRulesId:rulesId,engineVersion:world.opening.engineVersion,homeTactics,awayTactics,rng,...(game.neutralVenue?{neutralVenue:true as const}:{})});
    result.fixtureId=game.id;
    return {fixture,result,homeTactics,awayTactics};
  });
}

export function applySharedWorldCommand(state:SharedWorld,actorId:string,actionId:string,expectedRevision:number,input:unknown):Result {
  const reject=(reason:string):Result=>({ok:false,reason,state});
  if(!state.lobby.managers.some(m=>m.accountId===actorId))return reject('Not a member');
  if(typeof actionId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(actionId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return reject('Invalid action');
  const command=parseWorldCommand(input);
  if(!command)return reject('Invalid command');
  const signature=JSON.stringify(command),receipt=state.receipts.find(r=>r.actorId===actorId&&r.actionId===actionId);
  if(receipt)return receipt.signature===signature?{ok:true,state,duplicate:true}:reject('Action ID already used');
  if(state.receipts.length>=1024)return reject('Prototype action limit reached');
  if(expectedRevision!==state.lobby.revision)return reject('Refresh the league before continuing');
  let next:SharedWorld={...state,lobby:{...state.lobby,revision:state.lobby.revision+1}};
  if(command.kind==='difficulty'){
    if(state.phase!=='lobby'||actorId!==state.lobby.hostId)return reject('Only the host may change lobby difficulty');
    next={...next,difficulty:command.difficulty,lobby:{...next.lobby,managers:state.lobby.managers.map(m=>({...m,ready:false}))}};
  }else if(command.kind==='claim'||command.kind==='release'||command.kind==='ready'||command.kind==='start'){
    if(state.phase!=='lobby')return reject('Lobby closed');
    const result=applySharedLobbyCommand(state.lobby,actorId,actionId,expectedRevision,command);
    if(!result.ok)return reject(result.reason);
    next={...next,lobby:result.state};
    if(command.kind==='start'){
      const managed=new Set(result.state.managers.map(m=>m.clubId!));
      // Prototype advances only the earliest scheduled fixture for each managed club.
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
    next={...next,plans:state.plans.map(p=>p.accountId!==actorId?p:command.kind==='tactics'?{...p,tactics:command.tactics,ready:false}:{...p,ready:command.ready})};
    if(next.plans.every(p=>p.ready)){
      next={...next,settled:resolveOpeners(next),phase:'complete'};
    }
  }
  return {ok:true,state:{...next,receipts:[...state.receipts,{actorId,actionId,signature}]}};
}

/** The API never returns the world file, auth IDs, seed or rival tactical plans.
 * A manager sees club identity, public standings-ready data and their own plan only. */
export function projectSharedWorld(state:SharedWorld,actorId:string){
  const manager=state.lobby.managers.find(m=>m.accountId===actorId);
  if(!manager)return;
  const own=manager.clubId?state.opening.clubs.find(x=>x.club.id===manager.clubId):undefined;
  const plan=state.plans.find(p=>p.accountId===actorId);
  return {
    worldId:state.lobby.worldId,phase:state.phase,revision:state.lobby.revision,difficulty:state.difficulty,
    recipe:state.opening.recipe,season:state.opening.season,engineVersion:state.opening.engineVersion,
    isHost:actorId===state.lobby.hostId,
    clubs:state.opening.clubs.map(({league,club})=>({id:club.id,league,name:club.name,nation:club.nation,claimed:state.lobby.managers.some(m=>m.clubId===club.id)})),
    managers:state.lobby.managers.map(m=>({clubId:m.clubId,lobbyReady:m.ready,matchReady:state.plans.find(p=>p.accountId===m.accountId)?.ready??false,isSelf:m.accountId===actorId})),
    own:own?{clubId:own.club.id,roster:own.club.roster.map(p=>({id:p.id,name:p.name,position:p.position,overall:p.overall,potential:p.potential})),tactics:plan?.tactics,ready:plan?.ready??false}:null,
    fixtures:state.managedFixtures.map(f=>({league:f.league,rulesId:f.rulesId,...f.game})),
    results:state.settled.map(({fixture,result})=>({fixtureId:fixture.game.id,league:fixture.league,rulesId:fixture.rulesId,homeTeamId:result.homeTeamId,awayTeamId:result.awayTeamId,homeScore:result.homeScore,awayScore:result.awayScore,winnerTeamId:result.winnerTeamId,summary:result.summary})),
  };
}
