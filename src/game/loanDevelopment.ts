import type { Player } from '../types/basketball';
import { developmentAfterLoanTraining } from './playerDevelopment';
import type { TransferMove } from './transferBook';

const SESSIONS = 20;

export function earnedDevelopment(before: Player, after: Player) {
  const room = (before.potential - before.overall) * 100 - (before.developmentProgress ?? 0);
  const earned = (after.overall - before.overall) * 100
    + (after.developmentProgress ?? 0) - (before.developmentProgress ?? 0);
  return Math.max(0, Math.min(room, earned));
}

/** Rebuild the host club's coaching report from the original contract and the
 * elapsed regular season. Reading or reloading never grants extra progress.
 * Only the return transaction writes these gains onto a player. */
export function loanTraining(original: Player, move: TransferMove, games: number) {
  const length = move.trainingCalendar;
  if (!length || !Number.isSafeInteger(length) || length < 1 || move.kind !== 'loan'
    || original.id !== move.playerId || move.game >= length) return;
  const count = (game: number) => Math.floor(SESSIONS * Math.max(0, Math.min(length, game) - move.game) / length);
  const sessions = count(games);
  let player = original;
  for (let index = 0; index < sessions; index++) {
    if (player.overall >= player.potential) break;
    const { overallAfter, nextProgress } = developmentAfterLoanTraining(player, move.minutes);
    player = { ...player, overall: overallAfter, developmentProgress: nextProgress };
  }
  return { player, sessions, total: count(length), development: earnedDevelopment(original, player) };
}
