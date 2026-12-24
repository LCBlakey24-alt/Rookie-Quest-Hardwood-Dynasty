import type { Player, Team } from '../types/basketball';
import type { PlayerBoxScore } from './simulateGame';
import type { ShotZone } from './playerSkills';
import type { RimFinish } from './rimFinishing';
import { teamTrainingBonus, type TeamTrainingSkill } from './teamTrainingProgress';

type Skill = TeamTrainingSkill;
export const abilityBadges = {
  spotUp: { name:'Spot-up Shooter', evidence:'Assisted three-pointers made', target: 12, training:['corner','above'], effect:'Up to +1.5 percentage points on a three after receiving a pass.' },
  shotCreator: { name:'Shot Creator', evidence:'Self-created jump shots made', target: 15, training:['handle','mid','above'], effect:'Up to +1.5 percentage points on a self-created mid-range or three-point shot.' },
  posterizer: { name:'Posterizer', evidence:'Contact dunks made', target: 5, training:['contactDunk','vertical','strength'], effect:'Up to +1.5 percentage points on an attempted contact dunk; does not bypass dunk reach.' },
  rimProtector: { name:'Rim Protector', evidence:'Shots blocked', target: 10, training:['protect','vertical'], effect:'Reduces an opponent’s close-range shot chance by up to 1.5 percentage points when contesting.' },
} as const satisfies Record<string,{name:string;evidence:string;target:number;training:readonly Skill[];effect:string}>;
export type AbilityBadge = keyof typeof abilityBadges;
export type AbilityCounts = Partial<Record<AbilityBadge, number>>;
export type BadgeProgress = { version:1; evidence: AbilityCounts; season:number; settled:string[] };
const keys = Object.keys(abilityBadges) as AbilityBadge[];
const count = (value: unknown) => typeof value==='number' && Number.isSafeInteger(value) && value>=0 ? value : 0;
const recorded = (player: Player) => player.badgeProgress?.version===1 ? player.badgeProgress : undefined;
export function badgeStatus(player: Player, key: AbilityBadge) {
  const def=abilityBadges[key];
  const evidence=Math.min(def.target,count(recorded(player)?.evidence?.[key]));
  // Only completed, existing individual/group/camp skill gains count; an assignment is not a gain.
  const trained=def.training.some(skill=>teamTrainingBonus(player,skill)>=1 || count((player.campSkillGains as Record<string,number>|undefined)?.[skill])>=1);
  return { evidence, trained, earned: trained && evidence>=def.target };
}
export function earnedBadges(player: Player): ReadonlySet<AbilityBadge> {
  return new Set(keys.filter(key=>badgeStatus(player,key).earned));
}
export function mergeAbilityCounts(a?:AbilityCounts,b?:AbilityCounts): AbilityCounts|undefined {
  if(!a&&!b)return undefined;
  return Object.fromEntries(keys.flatMap(key=>{
    const n=count(a?.[key])+count(b?.[key]);
    return n ? [[key,n]] : [];
  }));
}
export function countAbility(line: PlayerBoxScore,key: AbilityBadge) {
  (line.abilityEvidence??={})[key]=count(line.abilityEvidence?.[key])+1;
}
export function settleAbilityEvidence(team:Team, lines:readonly PlayerBoxScore[]|undefined, season:number, fixture:string): Team {
  if (!lines?.length || !Number.isSafeInteger(season) || season<1 || !fixture) return team;
  const byId=new Map(lines.filter(r=>r.teamId===team.id).map(r=>[r.playerId,r]));
  let changed=false;
  const roster=team.roster.map(player=>{
    const line=byId.get(player.id), prior=recorded(player);
    if (!line?.abilityEvidence || (prior?.season===season && prior.settled?.includes(fixture)) || (prior && prior.season>season)) return player;
    const evidence = Object.fromEntries(keys.flatMap(key=>{
      const n=Math.min(abilityBadges[key].target,count(prior?.evidence?.[key])+count(line.abilityEvidence?.[key]));
      return n ? [[key,n]] : [];
    }));
    if(!Object.values(line.abilityEvidence).some(n=>count(n)>0))return player;
    changed=true;
    const badgeProgress:BadgeProgress={version:1,evidence,season,settled:[...(prior?.season===season&&Array.isArray(prior.settled)?prior.settled:[]),fixture]};
    return {...player,badgeProgress};
  });
  return changed?{...team,roster}:team;
}
export type ShotBadgeContext = { zone: ShotZone; receivedPass:boolean; finish?:RimFinish };
export function badgeShotEdge(attacker:ReadonlySet<AbilityBadge>,defender:ReadonlySet<AbilityBadge>,context:ShotBadgeContext) {
  const three=context.zone==='above'||context.zone==='corner';
  const shooting = attacker.has('spotUp')&&three&&context.receivedPass
    || attacker.has('shotCreator')&&!context.receivedPass&&(three||context.zone==='mid')
    || attacker.has('posterizer')&&context.zone==='rim'&&context.finish==='contactDunk';
  const protecting=defender.has('rimProtector')&&(context.zone==='rim'||context.zone==='paint');
  return (Number(shooting)-Number(protecting))*.015;
}
