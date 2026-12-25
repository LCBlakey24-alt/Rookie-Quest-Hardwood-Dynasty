import type { NablLotteryWeights } from './nablCouncil';
import { draftComplete, draftRookie, type NABLDraftSelection, type NABLDraftState } from './nablDraft';
import { returningTeam } from './loanReturns';
import { getPlayerContract, getTeamAnnualWages } from './contracts';
import { rivalWageBudget } from './rivalRollover';
import { agingEnabledAt } from './careerAging';
import { ageCareerPlayer, playerRetiresThisOffseason } from './careerPipeline';
import { applyRivalRosters } from './rivalMarket';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry, RivalSigning } from '../types/careerSave';

export type RookieRights = { teamId:string; player:Player; number:number; season:number; agingCurveStartSeason?:number };
export type DraftArchive = { season:number; lotteryWeights?:NablLotteryWeights; entryDepartures?:string[]; selections:(NABLDraftSelection & { name:string; school:string })[] };
export const NABL_ROSTER_LIMIT = 14;

const validDraft = (draft:NABLDraftState|undefined,season:number) => draft?.season===season&&draftComplete(draft)?draft:undefined;

// Rights keep the original draft-day snapshot. Age it when resolving a later season,
// rather than freezing the player or mutating that snapshot on every reload.
export function unsignedPlayerForSeason(right: RookieRights, season: number): Player | undefined {
  let player = right.player;
  for (let elapsed = 0; elapsed < season - right.season - 1; elapsed++) {
    if (playerRetiresThisOffseason(player)) return undefined;
    player = ageCareerPlayer(player,agingEnabledAt(right.agingCurveStartSeason,right.season+elapsed+2));
  }
  return player;
}

const orderRights = (rows: RookieRights[]) => [...rows].sort((a,b) => b.season-a.season || a.number-b.number);

export function availableRookieRights(history:CareerHistory, season:number):RookieRights[] {
  const withCurve=(row:RookieRights)=>history.agingCurveStartSeason?{...row,agingCurveStartSeason:history.agingCurveStartSeason}:row;
  const existing = (history.nablRookieRights ?? []).map(withCurve).filter(row => unsignedPlayerForSeason(row, season + 1));
  const draft = validDraft(history.nablDraft,season);
  return draft ? [...existing, ...draft.selections.flatMap(selection=>{
    const player = draftRookie(draft,selection);
    return player?[withCurve({season,teamId:selection.teamId,number:selection.number,player})]:[];
  })] : existing;
}

export function rosterWithRookies(team:Team, rights:RookieRights[], season:number) {
  const assigned = orderRights(rights.filter(row=>row.teamId===team.id));
  const seen = new Set(team.roster.map(player=>player.id));
  const recruits:Player[]=[];
  for(const row of assigned) {
    if (team.roster.length+recruits.length>=NABL_ROSTER_LIMIT) break;
    if(seen.has(row.player.id)) continue;
    const player = unsignedPlayerForSeason(row, season);
    if (!player) continue;
    recruits.push(player); seen.add(player.id);
  }
  return recruits.length ? { ...team, roster:[...team.roster, ...recruits] } : team;
}

export function finishDraftYear(history:CareerHistory,season:number) {
  const draft=validDraft(history.nablDraft,season);
  if(!draft)return history;
  const selections=draft.selections.map(selection=>{
    const prospect=draft.prospects.find(entry=>entry.player.id===selection.playerId);
    return {...selection,name:prospect?.player.name??selection.playerId,school:prospect?.school??'College'};
  });
  const registered=new Set(selections.map(row=>row.playerId));
  // New classes publish final entrants only. Undrafted final entrants can sign;
  // simulated withdrawals never enter this list. Legacy draft snapshots keep their old handoff.
  const pool=new Map((history.freeAgentMarket??[]).map(entry=>[entry.player.id,entry]));
  registered.forEach(id=>pool.delete(id));
  for(const prospect of draft.prospects.filter(p=>(draft.entryRules==='source-v1'||p.classYear===4)&&!registered.has(p.player.id))) {
    if(pool.has(prospect.player.id))continue;
    pool.set(prospect.player.id, { player: { ...prospect.player, age:prospect.player.age+(draft.entryRules?0:1), role:'Prospect', contract:undefined },
      intakeSeason:season+1, draftClearanceSeason:season } satisfies FreeAgentEntry);
  }
  return {...history,nablDraft:undefined,nablDraftArchive:[...(history.nablDraftArchive??[]),{season,selections,
    ...(draft.entryRules==='source-v1'?{entryDepartures:draft.prospects.map(p=>p.player.id)}:{}),
    ...(draft.lotteryWeights==='equal-weight-trial'?{lotteryWeights:draft.lotteryWeights}:{})}],
    nablRookieRights:availableRookieRights(history,season),freeAgentMarket:[...pool.values()]};
}

export function placeRivalRookies(history:CareerHistory, clubs:Team[], managed:Team, season:number) {
  const rights=history.nablRookieRights ?? [];
  const active=applyRivalRosters(clubs.map(club=>club.id===managed.id?managed:club),history,season,managed.id);
  const rosters=new Map(active.map(club=>[club.id,new Set(club.roster.map(p=>p.id))]));
  const payroll = new Map(active.map(club => [club.id, getTeamAnnualWages(club)]));
  const signings: RivalSigning[]=[];
  const left:RookieRights[]=[];
  const proIds=new Set([...rosters.values()].flatMap(ids=>[...ids]));
  for(const row of orderRights(rights)){
    const player = unsignedPlayerForSeason(row, season);
    if(!player || proIds.has(player.id))continue;
    const roster=rosters.get(row.teamId);
    const club=clubs.find(c=>c.id===row.teamId);
    if(row.teamId===managed.id || !roster || !club || roster.size>=NABL_ROSTER_LIMIT){left.push(row);continue;}
    const { yearsRemaining: years, annualWage } = getPlayerContract(player,club);
    const committed = (payroll.get(row.teamId) ?? 0) + annualWage;
    // A completed rival plan reserves wages before the market. Unaffordable picks remain unsigned.
    if(history.rivalRollover?.season === season && committed > rivalWageBudget(club, history)){left.push(row);continue;}
    payroll.set(row.teamId, committed);
    roster.add(row.player.id);proIds.add(row.player.id);
    signings.push({teamId:row.teamId,source:'draft',player,startsIn:season,endsAfter:season+years-1});
  }
  return {...history,nablRookieRights:left,rivalSignings:[...(history.rivalSignings??[]),...signings]};
}

export function claimRookie(history:CareerHistory, team:Team, playerId:string, currentSeason:number) {
  if(team.roster.length>=NABL_ROSTER_LIMIT||team.roster.some(p=>p.id===playerId))return null;
  const returning = returningTeam(team);
  if (returning.roster.length >= NABL_ROSTER_LIMIT || returning.roster.some(p => p.id === playerId)) return null;
  const right = history.nablRookieRights?.find(r=>r.player.id===playerId&&r.teamId===team.id&&r.season<currentSeason);
  if(!right)return null;
  const player = unsignedPlayerForSeason({...right,agingCurveStartSeason:history.agingCurveStartSeason??right.agingCurveStartSeason},currentSeason);
  if (!player) return null;
  return {team:{...team,roster:[...team.roster,player]},history:{...history,
    nablRookieRights:history.nablRookieRights?.filter(r=>r!==right),
    freeAgentMarket:history.freeAgentMarket?.filter(p=>p.player.id!==playerId)}};
}
