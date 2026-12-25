import { careerRng } from './careerPipeline';
import { offensiveRoles, playerSkills, preferredOffensiveRole, resolvedRole, skillLabels, type OffensiveRole, type Skill } from './playerSkills';
import type { Player, Team } from '../types/basketball';

// All twelve core attributes contribute; each style has a different emphasis.
// These are coaching estimates, not exact match or shooting probabilities.
const weights: Record<OffensiveRole,Record<Skill,number>> = {
  Automatic:{finish:9,paint:8,mid:8,corner:8,above:8,freeThrow:7,handle:9,pass:9,perimeter:9,protect:8,offensiveBoard:8,defensiveBoard:9},
  'Corner Spacer':{finish:2,paint:2,mid:10,corner:30,above:22,freeThrow:6,handle:4,pass:8,perimeter:8,protect:1,offensiveBoard:2,defensiveBoard:5},
  'Lead Creator':{finish:6,paint:5,mid:10,corner:4,above:9,freeThrow:4,handle:28,pass:24,perimeter:4,protect:2,offensiveBoard:2,defensiveBoard:2},
  'Roll Big':{finish:30,paint:17,mid:2,corner:2,above:1,freeThrow:4,handle:2,pass:8,perimeter:2,protect:10,offensiveBoard:14,defensiveBoard:8},
};
export const preferenceLabel=(role:OffensiveRole)=>role==='Automatic'?'Balanced':role;
export const persuasionApproaches = {
  film:{label:'Review film', description:'Explain the evidence calmly. Preserves trust more often, but established creators may still resist.'},
  challenge:{label:'Challenge style', description:'Ask for a more immediate change. Competitive players may respond; a forceful approach can damage trust.'},
} as const;
export type StyleApproach=keyof typeof persuasionApproaches;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));

export function offensiveFit(player:Player,role:OffensiveRole) {
  const skills=playerSkills(player), entries=Object.entries(weights[role]) as [Skill,number][];
  return entries.reduce((n,[skill,weight])=>n+skills[skill]*weight,0)/entries.reduce((n,[,weight])=>n+weight,0);
}
export function roleFitEvidence(player: Player,role:OffensiveRole) {
  const skills=playerSkills(player);
  return (Object.entries(weights[role]) as [Skill,number][]).sort((a,b)=>b[1]-a[1]).slice(0,3)
    .map(([skill])=>({label:skillLabels[skill],rating:skills[skill]}));
}
export function offensiveFitReport(player:Player) {
  const preferred=preferredOffensiveRole(player);
  const ratings=offensiveRoles.map(role=>({role,fit:offensiveFit(player,role)})).sort((a,b)=>b.fit-a.fit);
  const own=ratings.find(row=>row.role===preferred)!;
  const best=ratings[0];
  return {preferred,ratings,best,gap:best.fit-own.fit,mismatch:best.role!==preferred&&best.fit-own.fit>=5};
}

/** Opening managed careers only: some players have a genuine personal
 * preference unrelated to their best skills. Existing careers and AI teams
 * are never silently regenerated. */
export function openingManagedPreferences(team:Team):Team {
  return {...team,roster:team.roster.map(player=>{
    if(player.offensivePreference?.version===1&&offensiveRoles.includes(player.offensivePreference.role))return player;
    const base=resolvedRole(player),rng=careerRng('offensive-preference-v1:'+player.id);
    const alternatives=offensiveRoles.filter(role=>role!==base);
    const role=rng()<.66?base:alternatives[Math.floor(rng()*alternatives.length)];
    return {...player,offensivePreference:{version:1,role}};
  })};
}

export type StyleResponse={accepted:boolean;morale:number;trust:number; fitDifference:number};
export function coachStyleResponse(player:Player,target:OffensiveRole,approach:StyleApproach,
  personality:'minutes'|'security'|'winning'|'loyalty',trust:number,season:number,game:number,serial:number):StyleResponse {
  const from=preferredOffensiveRole(player);
  const fitDifference=offensiveFit(player,target)-offensiveFit(player,from);
  const competitive=personality==='winning'||personality==='minutes';
  const losesTouches=personality==='minutes'&&from==='Lead Creator'&&target!=='Lead Creator';
  const personal=approach==='film'?(competitive ? .025 : .16):(competitive ? .19 : -.17);
  const chance=clamp(.43+fitDifference*.012+clamp(trust,-30,30)*.009+personal-(losesTouches ? .17 : 0),.10,.90);
  const accepted=careerRng(`style-talk-v1:${player.id}:${season}:${game}:${serial}:${target}:${approach}`)()<chance;
  if(approach==='film'){
    // Evidence can build trust even on refusal, but trying to sell a clearly
    // worse fit undermines credibility and may upset the player.
    return {accepted,fitDifference,morale:fitDifference < -5 ? -2 : accepted ? 1 : 0,trust:fitDifference < -5 ? -2 : accepted ? 2 : 1};
  }
  return {accepted,fitDifference,morale:accepted&&competitive?2:accepted?-1:-3,trust:accepted?-1:-3};
}
