import { setPlays, type SetPlay } from './tactics';

export type PlayCall = SetPlay | 'No set play';
export type PlayTrip = { fieldGoals: number; targetShots: number; coachFitShots: number };
export type LivePairEvidence = { tracked: number; available: number; fieldGoals: number; targetShots: number };
export type PlayReportRow = PlayTrip & { possessions: number; points: number; turnovers: number; livePair?: LivePairEvidence };
type PlayRows = Partial<Record<PlayCall, PlayReportRow>>;
export type PlaybookReport = { home: PlayRows; away: PlayRows };
export const playOrder: readonly PlayCall[] = ['No set play', ...setPlays];

export function recordPlayTrip(rows: PlayRows, call: PlayCall, points: number, turnover: boolean, attempt: PlayTrip, pairAvailable?: boolean) {
  const row = rows[call] ??= { possessions: 0, points: 0, turnovers: 0, fieldGoals: 0, targetShots: 0, coachFitShots: 0 };
  row.possessions++;
  row.points += points;
  row.turnovers += Number(turnover);
  row.fieldGoals += attempt.fieldGoals;
  row.targetShots += attempt.targetShots;
  row.coachFitShots += attempt.coachFitShots;
  if (pairAvailable !== undefined && call !== 'No set play') {
    const pair = row.livePair ??= { tracked: 0, available: 0, fieldGoals: 0, targetShots: 0 };
    pair.tracked++;
    if (pairAvailable) {
      pair.available++;
      pair.fieldGoals += attempt.fieldGoals;
      pair.targetShots += attempt.targetShots;
    }
  }
}

export function mergePlaybookReports(...reports: (PlaybookReport | undefined)[]) {
  if (reports.every((report) => !report)) return undefined;
  const merged: PlaybookReport = { home: {}, away: {} };
  for (const report of reports) {
    if (!report) continue;
    for (const side of ['home', 'away'] as const) {
      for (const call of playOrder) {
        const row = report[side]?.[call];
        if (!row) continue;
        const previous = merged[side][call];
        const pair = mergePair(previous?.livePair, row.livePair);
        merged[side][call] = previous ? {
          ...(pair ? { livePair: pair } : {}),
          possessions: previous.possessions + row.possessions,
          points: previous.points + row.points,
          turnovers: previous.turnovers + row.turnovers,
          fieldGoals: previous.fieldGoals + row.fieldGoals,
          targetShots: previous.targetShots + row.targetShots,
          coachFitShots: previous.coachFitShots + row.coachFitShots,
        } : { ...row, ...(pair ? { livePair: pair } : {}) };
      }
    }
  }
  return merged;
}

function mergePair(a?: LivePairEvidence, b?: LivePairEvidence) {
  if (!a || !b) return a ? { ...a } : b ? { ...b } : undefined;
  return { tracked: a.tracked + b.tracked, available: a.available + b.available,
    fieldGoals: a.fieldGoals + b.fieldGoals, targetShots: a.targetShots + b.targetShots };
}

export function livePairRead(pair: LivePairEvidence) {
  if (pair.tracked < 12) return 'Small sample. Give this set more possessions before changing the rotation.';
  if (pair.available * 2 < pair.tracked) return 'Try overlapping the handler and receiver in your rotation before judging the set.';
  if (pair.available >= 10 && pair.fieldGoals >= 8 && pair.targetShots / pair.fieldGoals < .35) {
    return 'The pair shared the floor but rarely reached the target area. Compare another receiver or try a different set.';
  }
  return 'Compare the looks and turnovers again next game; having the pair on court does not mean they connected on every possession.';
}

export function playbookRead(rows: PlayRows) {
  const named = playOrder.filter((play) => play !== 'No set play')
    .flatMap((call) => rows[call] ? [{ call, ...rows[call] }] : []);
  if (!named.length) return 'Try a named set with a suitable handler and receiver, then compare what it produces over several games.';
  const stable = named.filter((row) => row.possessions >= 12);
  if (!stable.length) return 'Small sample. Give the set more possessions before deciding whether to keep it.';
  const ballSecurity = stable.find((row) => row.turnovers >= 4 && row.turnovers / row.possessions >= .22);
  if (ballSecurity) return `${ballSecurity.call}: review the handler. ${ballSecurity.turnovers} of ${ballSecurity.possessions} possessions ended in turnovers.`;
  const shotLocation = stable.find((row) => row.fieldGoals >= 10 && row.targetShots / row.fieldGoals < .35);
  if (shotLocation) return `${shotLocation.call}: only ${shotLocation.targetShots} of ${shotLocation.fieldGoals} attempts came from its target areas. Check the planned receiver and who shared the floor.`;
  return 'Compare target looks and turnovers again next game. A strong points-per-possession line in one game is not proof that the set is better.';
}
