import type { PlayerInjury, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { departmentMembers, type StaffDepartment } from './staffDepartment';

export const MEDICAL_ALLOWANCE = 6000;
export const REHAB_FEE = 2000;
export const RECOVERY_MINUTES = 8;
export type MedicalCase = {
  unmodifiedDuration: 3 | 4;
  assessment?: { author: string; low: number; high: number; season: number; gameNumber: number; programme: 'Rest' | 'Supervised rehab' };
  rehab?: { author: string; pace: 'standard' | 'specialist'; sessions: number };
};

export function newKneeCase(roll: number): PlayerInjury {
  const unmodifiedDuration = roll < .045 ? 4 : 3;
  return { type: 'Sore knee', severity: 'Minor', gamesRemaining: unmodifiedDuration, medical: { unmodifiedDuration } };
}

export function advanceKneeCase(injury: PlayerInjury, minutes: number, recoveryBonus = 0): PlayerInjury | null {
  const item = injury.medical;
  if (!item || minutes > RECOVERY_MINUTES) return injury;
  const rehab = item.rehab ? { ...item.rehab, sessions: item.rehab.sessions + 1 } : undefined;
  const step = (rehab && (rehab.pace === 'specialist' || rehab.sessions % 2 === 0) ? 2 : 1) + recoveryBonus;
  if (injury.gamesRemaining <= step) return null;
  return { ...injury, gamesRemaining: injury.gamesRemaining - step, medical: { ...item, ...(rehab ? { rehab } : {}) } };
}

export function medicalProviders(department?: StaffDepartment) {
  return departmentMembers(department).filter((member) => member.medical >= 65
    && (member.role === 'Physio' || member.role === 'Strength & Conditioning Coach'))
    .sort((a, b) => b.medical - a.medical || a.name.localeCompare(b.name));
}

export function medicalBalance(history: CareerHistory, season: number) {
  const fund = history.medicalFund;
  return fund?.season === season && Number.isInteger(fund.balance) ? Math.max(0, Math.min(MEDICAL_ALLOWANCE, fund.balance)) : MEDICAL_ALLOWANCE;
}

export function medicalAction(history: CareerHistory, team: Team, args: {
  playerId: string; staffId: string; department?: StaffDepartment; season: number; gamesPlayed: number; action: 'assess' | 'rehab';
}) {
  const staff = medicalProviders(args.department).find(({ id }) => id === args.staffId);
  const injury = team.roster.find(({ id }) => id === args.playerId)?.injury;
  if (!staff || !injury?.medical || !Number.isInteger(injury.gamesRemaining) || injury.gamesRemaining < 1 || injury.gamesRemaining > 4
    || !['assess', 'rehab'].includes(args.action)) return null;
  const item = injury.medical;
  let medical = item, nextHistory = history;
  if (args.action === 'assess') {
    const remaining = injury.gamesRemaining;
    const nextStep = item.rehab?.sessions ?? 0;
    let midpoint = 0;
    for (let left = remaining; left > 0; midpoint++) {
      const step = item.rehab && (item.rehab.pace === 'specialist' || (nextStep + midpoint + 1) % 2 === 0) ? 2 : 1;
      left -= step;
    }
    const precision = staff.medical >= 85 ? 0 : 1;
    medical = { ...medical, assessment: { author: staff.name, low: Math.max(1, midpoint - precision),
      high: midpoint + 1 + precision, season: args.season, gameNumber: args.gamesPlayed, programme: item.rehab ? 'Supervised rehab' : 'Rest' } };
  } else {
    const balance = medicalBalance(history, args.season);
    if (item.rehab || balance < REHAB_FEE) return null;
    medical = { ...medical, rehab: { author: staff.name, pace: staff.medical >= 85 ? 'specialist' : 'standard', sessions: 0 } };
    nextHistory = { ...history, medicalFund: { season: args.season, balance: balance - REHAB_FEE } };
  }
  const roster = team.roster.map((player) => player.id === args.playerId ? { ...player, injury: { ...injury, medical } } : player);
  return { team: { ...team, roster }, history: nextHistory };
}
