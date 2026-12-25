import { nationalRulesId } from '../data/nationalFormats';
import { seededDrawKey } from './competitionRules';
import { compactFixtureResult, simulateGame, type SimulatedGameResult } from './simulateGame';
import { createSeededRng } from './rng';
import type { Team } from '../types/basketball';

export const HBL_REGISTRATION_RECIPE='hbl-registration-2026-v1' as const;
const rules=nationalRulesId('HBL');
const zone='Europe/Athens';
const dtf=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function localStamp(ms:number){
 const parts=Object.fromEntries(dtf.formatToParts(ms).map(p=>[p.type,p.value]));
 return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second;
}
const validTime=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=8.64e15;
const validDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
 Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function ageOn(birth:string,day:string){
 return Number(day.slice(0,4))-Number(birth.slice(0,4))-Number(day.slice(5)<birth.slice(5));
}
function previousNoon(kickoff:number){
 const date=localStamp(kickoff).slice(0,10);
 return new Date(Date.parse(date+'T00:00:00Z')-86400000).toISOString().slice(0,10)+'T12:00:00';
}

type Identity={playerId:string; eligibility:'domestic'|'foreign';birthDate:string;cardIssuedOn:string;healthValidThrough:string};
type Professional=Identity&{kind:'professional';contractApprovedAt:number;activeContract:true};
type Youth=Identity&{kind:'youth';affiliated:true;declaredAt:number};
export type GreekRegisteredPlayer=Professional|Youth;
export type GreekRosterRegistration={
 recipe:typeof HBL_REGISTRATION_RECIPE;season:number;clubId:string;revision:number;
 players:readonly GreekRegisteredPlayer[];
};
export type GreekFixtureEligibility={
 season:number;fixtureId:string;kickoffAt:number;seasonStartsAt:number;homeClubId:string;awayClubId:string;
 kind:'league'|'supercup';
 /** Authoritative calendar predecessor, if there is one, not chosen by managers. */
 previousFixtureByClub?:Readonly<Record<string,string>>;
 /** Special Super Cup rules can differ. No implicit permission to use general rules. */
 superCupGeneralRulesVerified?:true;
};
export type GreekForeignDeclaration={season:number;clubId:string;fixtureId:string;registrationRevision:number;submittedAt:number;playerIds:readonly string[]};
export type GreekSelectionReceipt={
 recipe:typeof HBL_REGISTRATION_RECIPE;season:number;clubId:string;fixtureId:string;kickoffAt:number;
 registrationRevision:number;foreignIds:string[];dressedIds:string[];declarationSource:'current'|'previous'|'none';
};
type PriorMatch={fixtureId:string;receipt:GreekSelectionReceipt};
const unique=(ids:readonly string[])=>new Set(ids).size===ids.length;
function assertFixture(f:GreekFixtureEligibility){
 if(!Number.isInteger(f.season)||f.season<1||!validTime(f.kickoffAt)||!validTime(f.seasonStartsAt)||f.kickoffAt<f.seasonStartsAt||
 !f.fixtureId.startsWith('hbl-')||f.homeClubId===f.awayClubId||![f.homeClubId,f.awayClubId].every(id=>id.startsWith('hbl-'))||
 !['league','supercup'].includes(f.kind)||f.kind==='supercup'&&f.superCupGeneralRulesVerified!==true)throw Error('Unsupported Greek fixture rules');
}
/** Authoritative game-created synthetic registration evidence. No name, portrait, ethnicity, country of birth,
 * inferred citizenship or actual youth personal information is used. */
export function validateGreekRoster(team:Team,registration:GreekRosterRegistration,fixture:GreekFixtureEligibility){
 assertFixture(fixture);
 if(registration.recipe!==HBL_REGISTRATION_RECIPE||registration.season!==fixture.season||registration.clubId!==team.id||
 ![fixture.homeClubId,fixture.awayClubId].includes(team.id)||!Number.isInteger(registration.revision)||registration.revision<1)
 throw Error('Wrong or stale Greek roster registration');
 const rosterIds=team.roster.map(p=>p.id), ids=registration.players.map(p=>p.playerId);
 if(!unique(rosterIds)||!unique(ids)||ids.length!==rosterIds.length||ids.some(id=>!rosterIds.includes(id)))throw Error('Incomplete or duplicate roster evidence');
 const day=localStamp(fixture.kickoffAt).slice(0,10), cutoff=previousNoon(fixture.kickoffAt);
 for(const p of registration.players){
  if(!['domestic','foreign'].includes(p.eligibility)||!validDay(p.birthDate)||!validDay(p.cardIssuedOn)||!validDay(p.healthValidThrough)||
   p.birthDate>day||p.cardIssuedOn<p.birthDate||p.cardIssuedOn>day)throw Error('Missing registration/card evidence');
  if(p.kind==='professional'){
   if(p.activeContract!==true||!validTime(p.contractApprovedAt)||p.contractApprovedAt>fixture.kickoffAt||ageOn(p.birthDate,day)<18)
    throw Error('Missing approved professional contract');
  }else if(p.kind==='youth'){
   if(p.affiliated!==true||!validTime(p.declaredAt)||localStamp(p.declaredAt)>cutoff||
    ageOn(p.birthDate,day)>=18||p.eligibility==='foreign'&&ageOn(p.birthDate,p.cardIssuedOn)>=15)
    throw Error('Unsupported or late youth registration');
  }else throw Error('Unsupported registration category');
 }
 const pros=registration.players.filter(p=>p.kind==='professional');
 const youth=registration.players.filter(p=>p.kind==='youth');
 // Exceptional over-25 newly adult affiliated players and federation suspensions require separate authoritative proof;
 // this normal-regulation slice fails closed rather than inventing exception credentials.
 if(pros.length>25||pros.filter(p=>p.eligibility==='foreign').length>8||youth.length>10||youth.filter(p=>p.eligibility==='foreign').length>1)
  throw Error('Greek registered roster exceeds quota');
 return new Map(registration.players.map(p=>[p.playerId,p]));
}

export function selectGreekMatchday(team:Team,registration:GreekRosterRegistration,fixture:GreekFixtureEligibility,dressedIds:readonly string[],
 declaration?:GreekForeignDeclaration,previous?:PriorMatch):{team:Team;receipt:GreekSelectionReceipt}{
 const byId=validateGreekRoster(team,registration,fixture);
 const validForeign=(ids:readonly string[])=>unique(ids)&&ids.length<=6;
 let foreignIds:string[]=[],declarationSource:GreekSelectionReceipt['declarationSource']='none';
 if(declaration){
  if(declaration.season!==fixture.season||declaration.clubId!==team.id||declaration.fixtureId!==fixture.fixtureId||
   declaration.registrationRevision!==registration.revision||!validTime(declaration.submittedAt)||
   declaration.submittedAt<fixture.seasonStartsAt||!validForeign(declaration.playerIds)||
   declaration.playerIds.some(id=>byId.get(id)?.kind!=='professional'||byId.get(id)?.eligibility!=='foreign'))
   throw Error('Invalid foreign-player declaration');
  if(declaration.submittedAt<=fixture.kickoffAt-3*3600000){
   foreignIds=[...declaration.playerIds];declarationSource='current';
  }
 }
 if(declarationSource==='none'&&previous){
  const p=previous.receipt;
  // The caller must supply the immediately previous fixture and its accepted receipt from the same club/season,
  // not a player-chosen old list. Registration revision may change; eligibility revalidated below.
  if(p.recipe!==HBL_REGISTRATION_RECIPE||p.fixtureId!==previous.fixtureId||p.fixtureId!==fixture.previousFixtureByClub?.[team.id]||p.fixtureId===fixture.fixtureId||
   p.clubId!==team.id||p.season!==fixture.season||!validTime(p.kickoffAt)||p.kickoffAt>=fixture.kickoffAt||
   !validForeign(p.foreignIds)||!['current','previous','none'].includes(p.declarationSource))throw Error('Invalid preceding fixture proof');
  foreignIds=p.foreignIds.filter(id=>byId.get(id)?.kind==='professional'&&byId.get(id)?.eligibility==='foreign');
  declarationSource='previous';
 }
 if(dressedIds.length<5||dressedIds.length>12||!unique(dressedIds)||dressedIds.some(id=>!byId.has(id)))throw Error('Invalid matchday list');
 const day=localStamp(fixture.kickoffAt).slice(0,10), players=dressedIds.map(id=>byId.get(id)!);
 if(players.some(p=>p.healthValidThrough<day))throw Error('Expired health clearance');
 if(players.filter(p=>p.kind==='youth').length>4)throw Error('Too many youth matchday players');
 if(players.some(p=>p.kind==='professional'&&p.eligibility==='foreign'&&!foreignIds.includes(p.playerId)))throw Error('Undeclared foreign professional');
 const playerMap=new Map(team.roster.map(p=>[p.id,p]));
 const chosen={...team,roster:dressedIds.map(id=>playerMap.get(id)!)};
 return {team:chosen,receipt:{recipe:HBL_REGISTRATION_RECIPE,season:fixture.season,clubId:team.id,fixtureId:fixture.fixtureId,
  kickoffAt:fixture.kickoffAt,registrationRevision:registration.revision,foreignIds,dressedIds:[...dressedIds],declarationSource}};
}
export type GreekSelectionInput={team:Team;registration:GreekRosterRegistration;dressedIds:readonly string[];declaration?:GreekForeignDeclaration;previous?:PriorMatch};
export function simulateGreekRegisteredMatch(seed:number,fixture:GreekFixtureEligibility,home:GreekSelectionInput,away:GreekSelectionInput){
 assertFixture(fixture);
 if(!Number.isSafeInteger(seed)||home.team.id!==fixture.homeClubId||away.team.id!==fixture.awayClubId)throw Error('Invalid fixture seed or club');
 const h=selectGreekMatchday(home.team,home.registration,fixture,home.dressedIds,home.declaration,home.previous);
 const a=selectGreekMatchday(away.team,away.registration,fixture,away.dressedIds,away.declaration,away.previous);
 const game:SimulatedGameResult=compactFixtureResult({...simulateGame(h.team,a.team,{competitionRulesId:rules,
  ...(fixture.kind==='supercup'?{neutralVenue:true as const}:{}),rng:createSeededRng(seededDrawKey(seed,fixture.fixtureId)),
  collectShotQuality:false}),fixtureId:fixture.fixtureId});
 return {game,receipts:[h.receipt,a.receipt]};
}
