import { validMatchdayRotation } from './matchdayList';
import { validPostseasonCondition } from './postseasonCondition';
import { normaliseGateReceipt, type GateReceipt } from './matchdayFinance';
import { isVersionedFixture, quarterLength, regulationPeriods } from './competitionRules';
import { liveTime, validLiveCoaching, type LiveCoaching } from './liveCoaching';
import { isFocus, type ManagerRoutine } from './managerRoutine';
import type { MatchAtBreak, SimulatedGameResult } from './simulateGame';

export type PendingMatch = {
  fixtureId: string;
  playoff: boolean;
  match: MatchAtBreak;
  preparedRoutine: ManagerRoutine;
  live?: LiveCoaching;
  gate?: GateReceipt;
};

export function restorePendingMatch(value: PendingMatch | null | undefined, selectedTeamId: string, completed: SimulatedGameResult[]) {
  if (!value || typeof value.fixtureId !== 'string' || typeof value.playoff !== 'boolean') return null;
  const { home, away, firstHalf } = value.match ?? {};
  if (!home || !away || !firstHalf || home.team?.id === away.team?.id) return null;
  if (![home, away].every((side) => typeof side.team?.id === 'string' && Array.isArray(side.team?.roster)
    && Array.isArray(side.rotation) && ['Slow', 'Balanced', 'Fast'].includes(side.tactics?.pace))) return null;
  if (![home.team.id, away.team.id].includes(selectedTeamId)) return null;
  if (completed.some((game) => game.fixtureId ? game.fixtureId === value.fixtureId : !isVersionedFixture(value.fixtureId) && game.homeTeamId === home.team.id && game.awayTeamId === away.team.id)) return null;
  const validBox = (score: number, rows: MatchAtBreak['firstHalf']['homeBoxScore']) =>
    Number.isInteger(score) && score >= 0 && Array.isArray(rows) && rows.every((row) => row && Number.isInteger(row.points))
    && rows.reduce((sum, row) => sum + row.points, 0) === score;
  if (!validBox(firstHalf.homeScore, firstHalf.homeBoxScore) || !validBox(firstHalf.awayScore, firstHalf.awayBoxScore)) return null;
  if (!Array.isArray(value.preparedRoutine?.completed) || !value.preparedRoutine.completed.every((item) => isFocus(item?.focus))) return null;
  if (value.match.postseasonCondition !== undefined && (!value.playoff || !validPostseasonCondition(value.match.postseasonCondition))) return null;
  if (value.match.matchdayListVersion !== undefined) {
    if (value.match.matchdayListVersion !== 1 || ![home, away].every(side =>
      validMatchdayRotation(side.team, side.rotation, value.match.competitionRulesId))) return null;
    const homeIds = new Set(home.rotation.map(row => row.playerId)), awayIds = new Set(away.rotation.map(row => row.playerId));
    const validDressedBox = (period: Pick<MatchAtBreak['firstHalf'], 'homeBoxScore' | 'awayBoxScore'>) =>
      Array.isArray(period.homeBoxScore) && Array.isArray(period.awayBoxScore)
      && period.homeBoxScore.every(row => row && homeIds.has(row.playerId))
      && period.awayBoxScore.every(row => row && awayIds.has(row.playerId));
    if (!validDressedBox(firstHalf)) return null;
    for (const live of [value.live, value.match.quickClock]) {
      if (live && (!Array.isArray(live.periods) || !live.periods.every(period => period && validDressedBox(period)))) return null;
    }
  }
  const clock = value.match.quickClock;
  if (clock !== undefined) {
    if (value.live || clock?.intervalTalks?.length || clock?.timeouts || !clock?.teamFouls || !clock.personalFouls || clock.sides !== 'home' ||
      clock.manualFive !== null || !validLiveCoaching(clock, value.match, home.team.id)) return null;
    const time = liveTime(clock);
    const halfway = regulationPeriods(value.match.competitionRulesId) / 2;
    if (time.index !== halfway - 1 || time.total !== quarterLength(value.match.competitionRulesId) * halfway ||
      time.home !== firstHalf.homeScore || time.away !== firstHalf.awayScore) return null;
  }
  if (value.live && !validLiveCoaching(value.live, value.match, selectedTeamId)) return null;
  const gate = normaliseGateReceipt(value.gate);
  if (value.gate !== undefined && (!gate || value.playoff || gate.fixtureId !== value.fixtureId || gate.clubId !== selectedTeamId ||
      home.team.id !== selectedTeamId || gate.opponent !== away.team.name)) {
    return { ...value, gate: undefined };
  }
  return value;
}
