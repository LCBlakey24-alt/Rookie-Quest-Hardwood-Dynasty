import { BSBL_RULES } from './competitionRules';

type End = 'home' | 'away';
export type LiveTeamFouls = Record<End, [number, number, number, number]>;
export const teamFoulLimit = 4;

export function newTeamFouls(): LiveTeamFouls {
  return { home: [0, 0, 0, 0], away: [0, 0, 0, 0] };
}

export const teamFoulBucket = (period: number) => Math.min(period, BSBL_RULES.regulationQuarters - 1);

export function callDefensiveFoul(teamFoulsBefore: number, shot: 1 | 2 | 3 | null, inPenalty = teamFoulsBefore >= teamFoulLimit) {
  return {
    teamFouls: teamFoulsBefore + 1,
    penalty: shot !== null ? 'shooting' : inPenalty ? 'bonus' : 'throw-in',
    attempts: shot ?? (inPenalty ? 2 : 0),
  } as const;
}

export function validTeamFouls(value: LiveTeamFouls, latestPeriod: number) {
  return !!value && ([value.home, value.away] as const).every((counts) => Array.isArray(counts)
    && counts.length === BSBL_RULES.regulationQuarters
    && [...counts].every((count, i) => Number.isSafeInteger(count) && count >= 0 && (i <= teamFoulBucket(latestPeriod) || count === 0)));
}

export const personalFoulLimit = 5;
export type LivePersonalFouls = Record<End, Record<string, number>>;
export type PersonalFoulWindow = {
  counts: LivePersonalFouls;
  limit?: number;
  benchOrder: Record<End, string[]>;
  /** Who may still come on when the bench is used up: players over their minutes cap or being rested. */
  reserve?: Record<End, string[]>;
  finalFive: Record<End, string[]>;
};

export const newPersonalFouls = (): LivePersonalFouls => ({ home: {}, away: {} });

export function playerFoulCount(fouls: LivePersonalFouls | undefined, side: End, id: string) {
  const counts = fouls?.[side];
  return counts && Object.hasOwn(counts, id) ? counts[id] : 0;
}

export function validPersonalFouls(fouls: LivePersonalFouls, players: Record<End, Set<string>>, limit = personalFoulLimit) {
  return !!fouls && (['home', 'away'] as const).every((end) => {
    const side = fouls[end];
    return !!side && typeof side === 'object' && !Array.isArray(side) && Object.entries(side)
      .every(([id, count]) => players[end].has(id) && Number.isInteger(count) && count > 0 && count <= limit);
  });
}


export function collegeBonus(teamFoulsBefore:number, shot:1|2|3|null) {
  if(shot!==null)return { attempts:shot, oneAndOne:false };
  return { attempts: teamFoulsBefore>=6?2:0, oneAndOne:teamFoulsBefore>=6&&teamFoulsBefore<9 };
}
