import { createSeededRng } from './rng';
import { quarterLength, regulationPeriods, seededDrawKey } from './competitionRules';
import { competitions, type LeagueKey } from '../data/competitions';
import type { Fixture, Team } from '../types/basketball';

export function stockStrength(team: Team) {
  const scores = team.roster.map(({ overall }) => overall).filter(Number.isFinite).sort((a, b) => b - a).slice(0, 8);
  return scores.length ? scores.reduce((sum, grade) => sum + grade, 0) / scores.length : 70;
}

/** The existing headline score model, also used for offscreen venue decisions.
 * This is not the full possession engine and never consumes a managed career's RNG. */
export function worldFixtureScore(league: LeagueKey, season: number, seed: number, fixture: Fixture, homeStrength: number, awayStrength: number) {
  const rng = createSeededRng(seededDrawKey(`${seed}:${season}:${league}`, `world-score:${fixture.id}`));
  const competition = competitions[league];
  const time = quarterLength(competition.id) * regulationPeriods(competition.id);
  const tempo = time * 2.06 + (rng() - .5) * 14;
  const edge = Math.max(-18, Math.min(18, (homeStrength - awayStrength) * .9)) + (fixture.neutralVenue ? 0 : 3);
  const points = (advantage: number) => Math.max(48, Math.round(tempo + advantage + (rng() + rng() - 1) * 18));
  let homeScore = points(edge / 2), awayScore = points(-edge / 2);
  if (homeScore === awayScore) {
    const homeWin = rng() < Math.max(.2, Math.min(.8, .5 + edge / 100));
    if (homeWin) homeScore += 2;
    else awayScore += 2;
  }
  return { homeScore, awayScore };
}
