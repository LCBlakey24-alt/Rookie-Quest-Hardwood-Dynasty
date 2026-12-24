import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import {seedForecastEvidence} from './peakForecast';
import { careerRng } from './careerPipeline';
import { projectOffseasonRoster } from './contractOffseason';
import {handSkills} from './courtSkills';
import { weakHandCampCandidate } from './individualDevelopment';
import { playerSkills, skillLabels, type Skill } from './playerSkills';
import { dutyLead, type StaffDepartment } from './staffDepartment';

export type CampSkill = 'weakHand' | Skill;
export const campSkills = { weakHand: 'Weak-hand dribbling', ...skillLabels } as const;
type Provider = { label: string; baseline: number; fee: number; fatigue: number; focus?: readonly CampSkill[] };
export const campProviders = {
  club: { label: 'Club staff · custom plan', baseline: 62, fee: 0, fatigue: 12 },
  handle: { label: 'Handle Lab · dribbling specialist', baseline: 82, fee: 16000, fatigue: 18, focus: ['weakHand'] },
  offense: { label: 'Offence camp · shooting and passing', baseline: 76, fee: 22000, fatigue: 22, focus: ['corner','freeThrow','pass'] },
  defense: { label: 'Defence camp · stops and boards', baseline: 76, fee: 22000, fatigue: 22, focus: ['perimeter','protect','defensiveBoard'] },
  finishing: { label: 'Elite finishing camp · rim and paint specialist', baseline: 84, fee: 28000, fatigue: 28, focus: ['finish','paint','mid'] },
} satisfies Record<string, Provider>;
export type CampProviderId = keyof typeof campProviders;
export type CampPlan = { season: number; playerId: string; provider?: CampProviderId; focus?: CampSkill[] };
export type CampResult = {
  season: number; playerId: string; playerName: string; provider: string; fee: number;
  status: 'attended' | 'no-show'; fatigue: number; moraleChange: number;
  changes: { skill: CampSkill; label: string; before: number; after: number }[];
  assessment?: { before:{overall:number;expectedPeak:number;fatigue:number;morale:number}; after:{overall:number;expectedPeak:number;fatigue:number;morale:number}; outcome:'Exceptional camp'|'Setback'|'Improved'|'No measurable gain'|'Did not attend' };
};
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export function campPersonality(player: Pick<Player, 'id'>) {
  const draw = careerRng(`camp-personality:${player.id}`)();
  return draw < .20 ? 'Protects their time off' : draw < .47 ? 'Eager to train' : 'Open to training';
}

export function clubCampCoach(department?: StaffDepartment) { return dutyLead(department, 'training').member; }

export function campBaseline(id: CampProviderId, department?: StaffDepartment) {
  return id === 'club' ? Math.round(38 + clubCampCoach(department).development * .38) : campProviders[id].baseline;
}

export function budgetForCamp(history: CareerHistory, season: number) {
  const record = history.developmentFund;
  return record && Number.isFinite(record.balance) && record.season <= season
    ? clamp(record.balance + 10000 * (season - record.season), 0, 60000) : 30000;
}

export function providerFocus(id: CampProviderId, supplied?: CampSkill[]) {
  const provider: Provider = campProviders[id];
  if (provider.focus) return [...provider.focus];
  const choices = Array.isArray(supplied) ? [...new Set(supplied.filter((key) => Object.hasOwn(campSkills, key)))] : [];
  const deduped = choices.includes('weakHand') ? choices.filter((choice) => choice !== 'handle') : choices;
  return deduped.slice(0, 3);
}

export function campCandidates(team: Team) {
  const active = new Set(team.roster.filter((p) => p.contract?.annualWage !== 0).map(({ id }) => id));
  return projectOffseasonRoster(team).team.roster.filter((p) => active.has(p.id) && !p.injury);
}

function aptitude(player: Player, key: CampSkill) {
  // Stable behind the scenes; no aptitude or individual probability shown to the GM.
  return .18 + careerRng(`skill-growth:${player.id}:${key}`)() * .82;
}

export function campSkillCap(player: Player, key: CampSkill) {
  if (key === 'weakHand') return weakHandCampCandidate(player).gain;
  const current = playerSkills(player)[key];
  const bonus = player.campSkillGains?.[key];
  const earned = typeof bonus === 'number' && Number.isFinite(bonus) ? clamp(Math.floor(bonus), 0, 8) : 0;
  return Math.max(0, Math.min(player.age <= 24 ? 3 : player.age <= 31 ? 2 : 1, 8 - earned, 99 - current));
}

export function completeDevelopmentCamp(input: {
  team: Team; returning: Team; plan: CampPlan; history: CareerHistory; season: number; seed: number; department?: StaffDepartment;
}) {
  const { team, returning, plan, history, season, seed, department } = input;
  const unchanged = { team: returning, history };
  const id = plan.provider;
  if (!id || !Object.hasOwn(campProviders, id) || plan.season !== season ||
    (Array.isArray(history.campResults) && history.campResults.some((row) => row?.season === season))) return unchanged;
  const player = returning.roster.find((p) => p.id === plan.playerId && !p.injury &&
    team.roster.some((original) => original.id === p.id && original.contract?.annualWage !== 0));
  const provider: Provider = campProviders[id];
  const budget = budgetForCamp(history, season);
  const focus = providerFocus(id, plan.focus);
  if (!player || provider.fee > budget || !focus.some((key) => campSkillCap(player, key) > 0)) return unchanged;

  const coach = id === 'club' ? clubCampCoach(department).name : provider.label;
  const nature = campPersonality(player);
  const home = id === 'club';
  const acceptance = nature === 'Eager to train' ? .99 : nature === 'Open to training' ? (home ? .97 : .92) : (home ? .86 : .66);
  const context = `development:${seed}:${season}:${player.id}`;
  const attended = careerRng(`${context}:attendance`)() < acceptance;
  const moraleHit = nature === 'Protects their time off' ? (home ? 2 : 5) : 0;
  const recordedMorale = Math.max(1, player.morale - moraleHit);
  const observed=history.peakForecastVersion===1?seedForecastEvidence(player,season+1):player;
  const updated: Player = { ...observed, fatigue: attended ? provider.fatigue : 0, morale: recordedMorale };
  const changes: CampResult['changes'] = [];
  if (attended) for (const key of focus) {
    const [roll, gainRoll] = (() => {
      const rng = careerRng(`${context}:${key}`);
      return [rng(), rng()];
    })();
    const ability = aptitude(player, key);
    const cap = campSkillCap(player, key);
    const fit = campBaseline(id, department) / 100 + (ability - .60) * .44
      + (player.age <= 24 ? .06 : player.age >= 32 ? -.10 : 0) - (.058 * (focus.length - 1))
      + clamp((player.potential - player.overall - 7) * .005, -.04, .07);
    const gain = roll < clamp(fit, .13, .95)
      ? Math.min(cap, 1 + Math.floor(clamp((ability + gainRoll) * 1.35 - .35, 0, 2))) : 0;
    if (key === 'weakHand') {
      const { hand, before, current } = weakHandCampCandidate(player);
      if (gain) updated.weakHandTraining = current + gain;
      changes.push({ skill: key, label: `${hand === 'left' ? 'Left' : 'Right'}-hand dribbling`, before, after: before + gain });
    } else {
      const before = playerSkills(player)[key];
      if (gain) updated.campSkillGains = { ...updated.campSkillGains, [key]: (Number.isFinite(updated.campSkillGains?.[key]) ? clamp(Math.floor(updated.campSkillGains?.[key] ?? 0), 0, 8) : 0) + gain };
      changes.push({ skill: key, label: campSkills[key], before, after: before + gain });
    }
  }
  // Opt-in version only. Paying does not purchase OVR. A rare exceptional
  // result requires actual skill progress; a poor, strenuous camp may set
  // the player back by a rating point. Never rewrite a prior season's results.
  let overallOutcome: 'Exceptional camp'|'Setback'|undefined;
  if(history.peakForecastVersion===1&&attended&&!home){
    const gains=changes.reduce((total,change)=>total+Math.max(0,change.after-change.before),0);
    const roll=careerRng(context+':overall-outcome-v1')();
    const fit=campBaseline(id,department);
    if(gains>=4&&fit>=76&&player.age<=27&&player.overall<player.potential&&roll<.25){
      updated.overall=Math.min(99,player.overall+1);overallOutcome='Exceptional camp';
    }else if(gains<=1&&provider.fatigue>=22&&player.overall>45&&roll<((nature==='Protects their time off'||player.age>=30) ? .30 : .15)){
      updated.overall=player.overall-1;overallOutcome='Setback';
    }
    // OVR feeds some technical ratings. Show the final actual selected skill
    // values, not a pre-adjustment promise or falsely unchanged attributes.
    if(overallOutcome){
      const ratings=playerSkills(updated);
      const hands=handSkills(updated,ratings.handle);
      for(const change of changes)change.after=change.skill==='weakHand'
        ?(weakHandCampCandidate(player).hand==='left'?hands.left:hands.right):ratings[change.skill];
    }
  }
  const snapshot=(p:Player)=>({overall:p.overall,expectedPeak:p.potential,fatigue:p.fatigue??0,morale:p.morale});
  const assessment:NonNullable<CampResult['assessment']>={before:snapshot(player),after:snapshot(updated),
    outcome:overallOutcome??(!attended?'Did not attend':changes.some(change=>change.after>change.before)?'Improved':'No measurable gain')};
  const result: CampResult = { season, playerId: player.id, playerName: player.name, provider: coach, fee: provider.fee,
    status: attended ? 'attended' : 'no-show', fatigue: updated.fatigue ?? 0, moraleChange: recordedMorale - player.morale, changes,assessment };
  updated.lastDevelopmentCamp = { season, provider: coach, status: result.status, changes };
  return { team: { ...returning, roster: returning.roster.map((p) => p.id === player.id ? updated : p) },
    history: { ...history, developmentFund: { season, balance: budget - provider.fee },
      campResults: [...(Array.isArray(history.campResults) ? history.campResults : []), result].slice(-24) } };
}
