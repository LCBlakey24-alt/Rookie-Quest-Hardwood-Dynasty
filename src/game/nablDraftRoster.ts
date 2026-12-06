import { draftComplete, draftRookie, type NABLDraftSelection, type NABLDraftState } from './nablDraft';
import { getPlayerContract } from './contracts';
import { applyRivalRosters } from './rivalMarket';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry, RivalSigning } from '../types/careerSave';

export type RookieRights = { teamId:string; player:Player; number:number; season:number };
export type DraftArchive = { season:number; selections:(NABLDraftSelection & { name:string; school:string })[] };
export const NABL_ROSTER_LIMIT = 14;

const validDraft = (draft:NABLDraftState|undefined,season:number) => draft?.season===season&&draftComplete(draft)?draft:undefined;

export function availableRookieRights(history:CareerHistory, season:number):RookieRights[] {
  const existing = history.nablRookieRights ?? [];
  const draft = validDraft(history.nablDraft,season);
  return draft ? [...existing, ...draft.selections.flatMap(selection=>{
    const player = draftRookie(draft,selection);
    return player?[{season,teamId:selection.teamId,number:selection.number,player}]:[];
  })] : existing;
}

export function rosterWithRookies(team:Team, rights:RookieRights[]) {
  const assigned = rights.filter(row=>row.teamId===team.id);
  const seen = new Set(team.roster.map(player=>player.id));
  const recruits:Player[]=[];
  for(const row of assigned) {
    if (team.roster.length+recruits.length>=NABL_ROSTER_LIMIT) break;
    if(seen.has(row.player.id)) continue;
    recruits.push(row.player); seen.add(row.player.id);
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
  // Undrafted seniors enter the usual pool rather than disappearing. Underclassmen retain eligibility and stay at school.
  const pool=new Map((history.freeAgentMarket??[]).map(entry=>[entry.player.id,entry]));
  registered.forEach(id=>pool.delete(id));
  for(const prospect of draft.prospects.filter(p=>p.classYear===4&&!registered.has(p.player.id))) {
    if(pool.has(prospect.player.id))continue;
    pool.set(prospect.player.id, { player: { ...prospect.player, age:prospect.player.age+1, role:'Prospect', contract:undefined },
      intakeSeason:season+1 } satisfies FreeAgentEntry);
  }
  return {...history,nablDraft:undefined,nablDraftArchive:[...(history.nablDraftArchive??[]),{season,selections}],
    nablRookieRights:availableRookieRights(history,season),freeAgentMarket:[...pool.values()]};
}

export function placeRivalRookies(history:CareerHistory, clubs:Team[], managed:Team, season:number) {
  const rights=history.nablRookieRights ?? [];
  const active=applyRivalRosters(clubs.map(club=>club.id===managed.id?managed:club),history,season,managed.id);
  const rosters=new Map(active.map(club=>[club.id,new Set(club.roster.map(p=>p.id))]));
  const signings: RivalSigning[]=[];
  const left:RookieRights[]=[];
  const proIds=new Set([...rosters.values()].flatMap(ids=>[...ids]));
  for(const row of rights){
    if(proIds.has(row.player.id))continue;
    const roster=rosters.get(row.teamId);
    const club=clubs.find(c=>c.id===row.teamId);
    if(row.teamId===managed.id || !roster || !club || roster.size>=NABL_ROSTER_LIMIT){left.push(row);continue;}
    const years=getPlayerContract(row.player,club).yearsRemaining;
    roster.add(row.player.id);proIds.add(row.player.id);
    signings.push({teamId:row.teamId,player:row.player,startsIn:season,endsAfter:season+years-1});
  }
  return {...history,nablRookieRights:left,rivalSignings:[...(history.rivalSignings??[]),...signings]};
}

export function claimRookie(history:CareerHistory, team:Team, playerId:string, currentSeason:number) {
  if(team.roster.length>=NABL_ROSTER_LIMIT||team.roster.some(p=>p.id===playerId))return null;
  const right = history.nablRookieRights?.find(r=>r.player.id===playerId&&r.teamId===team.id&&r.season<currentSeason);
  if(!right)return null;
  const elapsed=Math.max(0,currentSeason-right.season-1);
  const player={...right.player,age:right.player.age+elapsed};
  return {team:{...team,roster:[...team.roster,player]},history:{...history,
    nablRookieRights:history.nablRookieRights?.filter(r=>r!==right),
    freeAgentMarket:history.freeAgentMarket?.filter(p=>p.player.id!==playerId)}};
}
