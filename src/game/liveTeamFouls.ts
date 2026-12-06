import { BSBL_RULES } from './competitionRules';

type End = 'home' | 'away';
export type LiveTeamFouls = Record<End, [number, number, number, number]>;
export const teamFoulLimit = 4;

export function newTeamFouls(): LiveTeamFouls {
  return { home: [0, 0, 0, 0], away: [0, 0, 0, 0] };
}

export const teamFoulBucket = (period: number) => Math.min(period, BSBL_RULES.regulationQuarters - 1);

export function callDefensiveFoul(teamFoulsBefore: number, shot: 2 | 3 | null) {
  return {
    teamFouls: teamFoulsBefore + 1,
    penalty: shot !== null ? 'shooting' : teamFoulsBefore >= teamFoulLimit ? 'bonus' : 'throw-in',
    attempts: shot ?? (teamFoulsBefore >= teamFoulLimit ? 2 : 0),
  } as const;
}

export function validTeamFouls(value: LiveTeamFouls, latestPeriod: number) {
  return !!value && ([value.home, value.away] as const).every((counts) => Array.isArray(counts)
    && counts.length === BSBL_RULES.regulationQuarters
    && [...counts].every((count, i) => Number.isSafeInteger(count) && count >= 0 && (i <= teamFoulBucket(latestPeriod) || count === 0)));
}
