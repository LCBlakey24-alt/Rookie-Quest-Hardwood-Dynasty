import { regulationPeriods, type CompetitionRulesId } from './competitionRules';
import type { CourtFrame } from './courtTape';
import type { CourtCamera } from './courtBroadcast';

export const broadcastReplayPreference = 'hardwood-broadcast-replays';
export const replayMinuteGap = 4;
export type BroadcastMoment = { index: number; label: string; camera: CourtCamera; priority: number };

/** A narrow automatic selection. Routine threes, substitutions, free throws,
 * misses and regular baskets are still available through manual replay. */
export function broadcastMoment(frames: readonly CourtFrame[], from: number, visible: number,
  minute: number, lastReplay: number | null, rules?: CompetitionRulesId): BroadcastMoment | null {
  if (lastReplay !== null && minute - lastReplay < replayMinuteGap) return null;
  let best: BroadcastMoment | null = null;
  for (const frame of frames) {
    if (frame.index < from || frame.index >= visible) continue;
    const { action, period, homeScore, awayScore } = frame;
    let moment: BroadcastMoment | null = null;
    if (action.kind === 'make' && action.points) {
      const margin = action.side === 'home' ? homeScore - awayScore : awayScore - homeScore;
      const before = margin - action.points;
      if (period >= regulationPeriods(rules) - 1 && before <= 0 && margin >= 0)
        moment = { index: frame.index, label: margin === 0 ? 'Late equaliser' : 'Late go-ahead basket', camera: 'courtside', priority: 5 };
      else if (action.finish?.endsWith('Dunk'))
        moment = { index: frame.index, label: 'Dunk', camera: 'basket', priority: 3 };
    } else if (action.kind === 'block')
      moment = { index: frame.index, label: 'Block', camera: 'basket', priority: 4 };
    else if (action.kind === 'steal')
      moment = { index: frame.index, label: 'Steal', camera: 'courtside', priority: 2 };
    if (moment && (!best || moment.priority >= best.priority)) best = moment;
  }
  return best;
}
