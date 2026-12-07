import type { Player, Team } from '../types/basketball';
import { careerRng } from './careerPipeline';
import { detailedSkills, type DetailedSkills } from './courtSkills';
import { playerSkills, skillLabels } from './playerSkills';
import { departmentMembers, dutyLead, type StaffDepartment } from './staffDepartment';
import type { StaffMember } from './staffManagement';
import { physicalProfile } from './physicalProfile';
import { rimFinishLabels, rimFinishingRatings } from './rimFinishing';
import { staffRatings, type StaffSkill } from './staffRatings';
import { MAX_TRAINING_GAIN, teamTrainingBonus, teamTrainingRemainder, type TeamTrainingSkill } from './teamTrainingProgress';

type Focus = 'Offence' | 'Defence' | 'Physical' | 'Recovery' | 'Rest';
type CoachFocus = 'shooting' | 'offence' | 'defence' | 'workload' | 'medical';
type Session = { label: string; group: Focus; skills: readonly TeamTrainingSkill[]; coachSkill: CoachFocus; fatigue: number };

export const teamTrainingSessions = {
  spotShooting: { label: 'Spot shooting', group: 'Offence', skills: ['corner', 'above', 'mid', 'freeThrow'], coachSkill: 'shooting', fatigue: 5 },
  finishing: { label: 'Finishing', group: 'Offence', skills: ['finish', 'paint'], coachSkill: 'offence', fatigue: 6 },
  playmaking: { label: 'Playmaking', group: 'Offence', skills: ['handle', 'pass'], coachSkill: 'offence', fatigue: 6 },
  perimeterDefence: { label: 'Perimeter defence', group: 'Defence', skills: ['perimeter', 'lateral'], coachSkill: 'defence', fatigue: 7 },
  interiorDefence: { label: 'Interior defence', group: 'Defence', skills: ['protect', 'defensiveBoard', 'offensiveBoard'], coachSkill: 'defence', fatigue: 7 },
  strength: { label: 'Strength and contact', group: 'Physical', skills: ['strength'], coachSkill: 'workload', fatigue: 8 },
  explosiveness: { label: 'Speed and leaping', group: 'Physical', skills: ['acceleration', 'vertical', 'speedOffBall'], coachSkill: 'workload', fatigue: 9 },
  recovery: { label: 'Guided recovery', group: 'Recovery', skills: [], coachSkill: 'medical', fatigue: 0 },
  rest: { label: 'Full rest', group: 'Rest', skills: [], coachSkill: 'workload', fatigue: 0 },
} as const satisfies Record<string, Session>;

export type TeamTrainingSessionId = keyof typeof teamTrainingSessions;
export const teamTrainingIntensities = ['Light', 'Normal', 'Hard'] as const;
export type TeamTrainingIntensity = typeof teamTrainingIntensities[number];
type Skip = 'Injury' | 'Fatigue';
type TrainingChange = { skill: TeamTrainingSkill; before: number; after: number; progress: number };
export type TeamTrainingReport = {
  session: TeamTrainingSessionId; intensity: TeamTrainingIntensity;
  coachId: string | null; coachName: string | null; coachFit: number | null;
  averageFatigue: number; averageFatigueChange: number; gains: number; improvedPlayers: number; skipped: number;
  players: Array<{ playerId: string; playerName: string; fatigueChange: number; skipped?: Skip; changes: TrainingChange[] }>;
};

export const teamTrainingSkillLabels = {
  ...skillLabels, ...rimFinishLabels, strength: 'Strength', vertical: 'Vertical leap', acceleration: 'Acceleration',
  speedOffBall: 'Speed without the ball', lateral: 'Lateral quickness',
} satisfies Record<TeamTrainingSkill, string>;

const limit = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const intensityFactors = {
  Light: { workload: .6, fatigue: .59, growth: .73 },
  Normal: { workload: 1, fatigue: 1, growth: 1 },
  Hard: { workload: 1.65, fatigue: 1.53, growth: 1.21 },
} as const;

export function teamTrainingLoad(session: TeamTrainingSessionId, intensity: TeamTrainingIntensity = 'Normal') {
  if (session === 'rest') return 0;
  if (session === 'recovery') return .25;
  return intensityFactors[intensity].workload * (teamTrainingSessions[session].group === 'Physical' ? 1.15 : 1);
}

const coachRoles = new Set<StaffMember['role']>([
  'Assistant Coach', 'Offensive Coordinator', 'Defensive Coordinator', 'Development Coach', 'Shooting Coach', 'Strength & Conditioning Coach',
]);

function sessionFit(member: StaffMember, session: TeamTrainingSessionId) {
  const ratings = staffRatings(member);
  const roleSkill: StaffSkill = teamTrainingSessions[session].coachSkill;
  if (session === 'recovery') return Math.round(.55 * ratings.medical + .35 * ratings.workload + .10 * ratings.communication);
  const support = roleSkill === 'workload' ? ratings.medical : ratings.development;
  return Math.round(.55 * ratings[roleSkill] + .32 * support + .13 * ratings.communication);
}

export function teamTrainingCoachChoices(department: StaffDepartment | undefined, session: TeamTrainingSessionId) {
  return departmentMembers(department)
    .filter((m) => session === 'recovery' ? m.role === 'Physio' || coachRoles.has(m.role) : coachRoles.has(m.role))
    .map((member) => ({ id: member.id, name: member.name, role: member.role, fit: sessionFit(member, session) }))
    .sort((a,b) => b.fit - a.fit || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function teamTrainingCoach(department: StaffDepartment | undefined, session: TeamTrainingSessionId, coachId?: string) {
  if (session === 'rest') return null;
  const choices = teamTrainingCoachChoices(department, session);
  const assigned = department?.training ? dutyLead(department, 'training').member.id : undefined;
  return choices.find(({id}) => id === coachId)
    ?? (session === 'recovery' ? undefined : choices.find(({id}) => id === assigned))
    ?? choices[0]
    ?? null;
}

function rawSkills(player: Player, techniques: boolean) {
  const base = playerSkills(player);
  const detail: DetailedSkills = detailedSkills(player, base);
  const finish = techniques ? rimFinishingRatings(player, base.finish, detail, physicalProfile(player, detail)) : undefined;
  return { ...base, ...detail, ...finish } as Record<TeamTrainingSkill, number>;
}

export function runTeamTraining({ team, session, intensity = 'Normal', department, coachId, recentLoad = 0, phase = 'season', skillTargets, individual = false }: {
  team: Team; session: TeamTrainingSessionId; intensity?: TeamTrainingIntensity; department?: StaffDepartment; coachId?: string;
  /** Sum of actual recent session loads (including earlier sessions on this date). */
  recentLoad?: number | ((playerId: string) => number); phase?: 'season' | 'offseason';
  skillTargets?: readonly TeamTrainingSkill[]; individual?: boolean;
}): { team: Team; report: TeamTrainingReport } {
  const definition: Session = teamTrainingSessions[session];
  const coach = teamTrainingCoach(department, session, coachId);
  const skills = skillTargets ?? definition.skills;
  const techniques = skills.some(skill => Object.hasOwn(rimFinishLabels, skill));
  const recovery = session === 'recovery', rest = session === 'rest';
  const group = definition.group;
  const rows: TeamTrainingReport['players'] = [];
  let resultingFatigue = 0, totalFatigue = 0, totalGains = 0, improvedPlayers = 0, totalSkipped = 0;
  const roster = team.roster.map((p) => {
    const load = typeof recentLoad === 'function' ? recentLoad(p.id) : recentLoad;
    const stress = limit((Number.isFinite(load) ? Math.max(0, load) : 0) + teamTrainingLoad(session, intensity) - 1.65, 0, 8);
    const fatigue = limit(p.fatigue ?? 0, 0, 99);
    const changes: TrainingChange[] = [];
    const skip: Skip | undefined = rest || recovery ? undefined
      : p.injury && (individual || p.injury.severity === 'Major' || group === 'Physical' || intensity !== 'Light') ? 'Injury'
      : fatigue >= (intensity === 'Hard' ? 78 : intensity === 'Normal' ? 89 : 96) ? 'Fatigue' : undefined;

    // Guided recovery uses a staff session and light workload, while true rest
    // costs no workload. Neither changes injury duration; medical progression
    // remains tied to the calendar and Medical Room.
    const exertion = rest ? -6 : recovery ? -(7 + Math.floor((coach?.fit ?? 55) / 40))
      : skip ? -2 : Math.round(definition.fatigue * intensityFactors[intensity].fatigue
        + stress * 1.6 + (fatigue >= 60 ? 2 : 0) - (phase === 'offseason' ? 1 : 0));
    const newFatigue = limit(fatigue + exertion, 0, 99);
    const updated: Player = { ...p, fatigue: newFatigue };
    if (!skip && skills.length) {
      const prior = rawSkills(p, techniques);
      const gap = limit(p.potential - p.overall, 0, 30);
      const upside = limit(.55 + gap * .032, .55, 1.45);
      const ageFactor = p.age <= 22 ? 1.22 : p.age <= 28 ? 1 : p.age <= 33 ? .82 : .60;
      const fitness = limit(1 - (fatigue / 145), .26, 1);
      const loadPenalty = Math.max(.20, 1 - stress * .095);
      const teaching = .54 + (coach?.fit ?? 50) / 170;
      const maxEarned = Math.min(MAX_TRAINING_GAIN, 3 + Math.floor(gap / 5) + Number(p.age <= 22 && gap >= 8));
      const progress = {...p.teamTraining?.progress};
      const gains = {...p.teamTraining?.gains};
      for (const [index, key] of skills.entries()) {
        const earned = teamTrainingBonus(p, key);
        if (earned >= maxEarned || prior[key] >= 99) continue;
        const aptitude = .78 + careerRng(`training-aptitude:${p.id}:${key}`)() * .44;
        const rate = .31 * (index ? (skills.length >= 4 ? .70 : .79) : 1)
          * ageFactor * teaching * fitness * loadPenalty * upside * aptitude * intensityFactors[intensity].growth
          * (phase === 'offseason' ? 1.20 : 1) * (p.injury ? .50 : 1) * (individual && skills.length === 1 ? 1.17 : 1);
        const previous = teamTrainingRemainder(p, key);
        const value = Math.round((previous + rate) * 10000) / 10000;
        const gain = Math.min(1, Math.floor(value));
        const fractional = gain && (earned + gain >= maxEarned || prior[key] + gain >= 99) ? 0 : value - gain;
        progress[key] = Math.round(fractional * 10000) / 10000;
        if (gain) gains[key] = earned + gain;
        changes.push({ skill: key, before: prior[key], after: prior[key], progress: progress[key] });
      }
      if (changes.length) {
        updated.teamTraining = { progress, gains };
        const current = rawSkills(updated, techniques);
        for (const change of changes) change.after = current[change.skill];
      }
    }
    const earned = changes.reduce((sum, { before, after }) => sum + Math.max(0, after - before), 0);
    const fatigueChange = newFatigue - fatigue;
    totalFatigue += fatigueChange;
    resultingFatigue += newFatigue;
    totalGains += earned;
    improvedPlayers += Number(earned > 0);
    totalSkipped += Number(Boolean(skip));
    rows.push({ playerId: p.id, playerName: p.name, fatigueChange, ...(skip ? { skipped: skip } : {}), changes });
    return updated;
  });
  return { team: { ...team, roster }, report: {
    session, intensity, coachId: coach?.id ?? null, coachName: coach?.name ?? null, coachFit: coach?.fit ?? null,
    averageFatigue: roster.length ? Math.round(resultingFatigue * 10 / roster.length) / 10 : 0,
    averageFatigueChange: roster.length ? Math.round(totalFatigue * 10 / roster.length) / 10 : 0,
    gains: totalGains, improvedPlayers, skipped: totalSkipped, players: rows,
  } };
}
