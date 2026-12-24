import { appearedInBoxScore } from './boxScoreAppearance';
import type { PlayTrip } from './playbookReport';
import type { SimulatedGameResult } from './simulateGame';

type End = 'home' | 'away';
type LossKind = 'turnover' | 'miss';
export type ImpactLoss = { side: End; playerId: string; kind: LossKind };
// Compact and sparse: only players credited or charged appear. Player points and minutes are in the box score.
type ImpactRow = [playerId: string, pointsFromAssists: number, replyPointsAfterTurnovers: number, replyPointsAfterMisses: number];
export type ImpactLedger = { home: ImpactRow[]; away: ImpactRow[] };
export type TripEvidence = { points: number; play?: PlayTrip; assister?: string;
  /** What the assisted basket was worth, when the trip scored more than that. */
  assisted?: number; loss?: Omit<ImpactLoss, 'side'> };

const emptyLedger = (): ImpactLedger => ({ home: [], away: [] });

function accumulate(ledger: ImpactLedger, side: End, id: string, field: 1 | 2 | 3, points: number) {
  if (!points) return;
  let row = ledger[side].find(([playerId]) => playerId === id);
  if (!row) {
    row = [id, 0, 0, 0];
    ledger[side].push(row);
  }
  row[field] += points;
}

export function impactCollector(previous?: ImpactLoss) {
  const ledger = emptyLedger();
  let pending = previous;
  return {
    ledger,
    get pending() { return pending; },
    record(side: End, trip: TripEvidence) {
      if (trip.assister) accumulate(ledger, side, trip.assister, 1, trip.assisted ?? trip.points);
      if (pending && pending.side !== side) {
        accumulate(ledger, pending.side, pending.playerId, pending.kind === 'turnover' ? 2 : 3, trip.points);
      }
      // The very next opposing trip resolves the loss, even if that trip produces no points.
      pending = trip.loss ? { side, ...trip.loss } : undefined;
    },
  };
}

export function mergeImpact(...parts: (ImpactLedger | undefined)[]) {
  if (parts.every((part) => !part)) return undefined;
  const ledger = emptyLedger();
  for (const part of parts) if (part) for (const side of ['home', 'away'] as const) {
    for (const [id, assists, turnovers, misses] of part[side]) {
      accumulate(ledger, side, id, 1, assists);
      accumulate(ledger, side, id, 2, turnovers);
      accumulate(ledger, side, id, 3, misses);
    }
  }
  return ledger;
}

export function playerImpact(results: SimulatedGameResult[], teamId: string, playerId: string) {
  const played = results.flatMap((result) => {
    const side = result.homeTeamId === teamId ? 'home' : result.awayTeamId === teamId ? 'away' : null;
    if (!side) return [];
    const box = side === 'home' ? result.homeBoxScore : result.awayBoxScore;
    const player = box?.find((row) => row.playerId === playerId && row.teamId === teamId && appearedInBoxScore(row));
    return player ? [{ player, data: result.playerImpact?.[side] }] : [];
  });
  const summary = { appearances: played.length, tracked: 0, positive: 0, minutes: 0, points: 0, assisted: 0, turnovers: 0, misses: 0, net: 0 };
  for (const { player, data } of played) {
    if (!Array.isArray(data)) continue;
    const stats = data.find((row) => Array.isArray(row) && row[0] === playerId);
    if (stats && (stats.length !== 4 || !stats.slice(1).every((n) => Number.isInteger(n) && Number(n) >= 0))) continue;
    const [, assisted, turnovers, misses] = stats ?? ['', 0, 0, 0];
    summary.tracked++;
    if (player.points + assisted - turnovers - misses > 0) summary.positive++;
    summary.minutes += player.minutes;
    summary.points += player.points;
    summary.assisted += assisted;
    summary.turnovers += turnovers;
    summary.misses += misses;
  }
  summary.net = summary.points + summary.assisted - summary.turnovers - summary.misses;
  return summary;
}
