import { regulationPeriods, type CompetitionRulesId } from './competitionRules';
import type { CourtFrame } from './courtTape';

/** Decide from this event alone so live coverage and saved replays agree. */
export function isCourtHighlight(frame: CourtFrame, rules?: CompetitionRulesId): boolean {
  const { action, homeScore, awayScore, period } = frame;
  if (action.kind === 'timeout' || action.kind === 'block' || action.kind === 'steal' || (action.kind === 'substitution' && !action.routine)) return true;
  if (!action.points) return false;
  if (action.kind === 'make' && (action.points === 3 || action.whistle || (action.zone === 'rim' && action.assistId))) return true;

  // The recording stores the score after the event. Use the scoring side's
  // margin to catch equalisers and go-ahead baskets, including free throws.
  const after = action.side === 'home' ? homeScore - awayScore : awayScore - homeScore;
  const before = after - action.points;
  if (before <= 0 && after >= 0) return true;

  // Periods start at zero. College uses halves, the pro leagues use quarters.
  return period >= regulationPeriods(rules) - 1 && Math.min(Math.abs(before), Math.abs(after)) <= 5;
}
