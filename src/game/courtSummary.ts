import { foulOn, throwsMade, type CourtFrame } from './courtTape';

// The match so far, counted from the plays a court has already shown. Nothing here looks at a play that is still to be
// revealed, so it can sit beside a live court without giving anything away.
type Side = 'home' | 'away';
export type Made = [made: number, taken: number];
export type SideSoFar = {
  goals: Made; threes: Made; throws: Made; rebounds: number; turnovers: number;
  /** Fouls the recording gives this side in the period being played. */
  fouls: number;
  /** Who has scored most for this side, and how many. The first to get there keeps it on a tie. */
  top?: { id: string; points: number };
};
export type SoFar = {
  home: SideSoFar; away: SideSoFar; period: number;
  /** One side has scored this many in a row since the other last scored. Only said from six. */
  run?: { side: Side; points: number };
};

const other = (side: Side): Side => side === 'home' ? 'away' : 'home';
const long = (zone?: string) => zone === 'corner' || zone === 'above';
const blank = (): SideSoFar => ({ goals: [0, 0], threes: [0, 0], throws: [0, 0], rebounds: 0, turnovers: 0, fouls: 0 });

export function gameSoFar(frames: readonly CourtFrame[]): SoFar {
  const game = { home: blank(), away: blank() }, scored = { home: new Map<string, number>(), away: new Map<string, number>() };
  const period = frames.at(-1)?.period ?? 0;
  let streak: SoFar['run'];
  const score = (side: Side, id: string, points: number) => {
    if (!points) return;
    const total = (scored[side].get(id) ?? 0) + points, team = game[side];
    scored[side].set(id, total);
    if (!team.top || total > team.top.points) team.top = { id, points: total };
    streak = streak?.side === side ? { side, points: streak.points + points } : { side, points };
  };
  for (const { action: a, period: when } of frames) {
    const team = game[a.side];
    if (a.kind === 'make' || a.kind === 'miss') {
      const three = a.kind === 'make' ? a.points === 3 : long(a.zone);
      team.goals[1]++;
      if (three) team.threes[1]++;
      if (a.kind === 'make') {
        team.goals[0]++;
        if (three) team.threes[0]++;
        score(a.side, a.playerId, a.points ?? 2);
      }
    } else if (a.kind === 'block') {
      // A blocked shot is still a shot, by the side that did not block it.
      const shooting = game[other(a.side)];
      shooting.goals[1]++;
      if (long(a.zone)) shooting.threes[1]++;
    } else if (a.kind === 'freeThrows') {
      const made = throwsMade(a);
      team.throws[0] += made.filter(Boolean).length;
      team.throws[1] += made.length;
      score(a.side, a.playerId, a.points ?? 0);
    } else if (a.kind === 'rebound') team.rebounds++;
    else if (a.kind === 'turnover') team.turnovers++;
    else if (a.kind === 'steal') game[other(a.side)].turnovers++;
    const called = foulOn(a);
    if (called?.team && when === period) game[called.side].fouls++;
  }
  return { ...game, period, ...(streak && streak.points >= 6 && { run: streak }) };
}
