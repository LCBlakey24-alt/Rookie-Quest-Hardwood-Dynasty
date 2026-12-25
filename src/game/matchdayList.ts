import { isCollegeRules, isNABLRules, quarterLength, regulationPeriods, usesCompetitionClock } from './competitionRules';
import { workloadLimit, type FixtureWorkload } from './fixtureWorkload';
import { resolveGameRotation } from './rotation';
import type { RotationPlan, Team } from '../types/basketball';

/** A fixture list, not a limit on the club's contractual or registered roster.
 * FIBA-based fictional competitions use the 12-player scoresheet baseline.
 * NABL uses a 15-player active-list ceiling, inspired by NBA By-Laws 6.02.
 * Don't guess a college or legacy rule or nationality eligibility. */
export function matchdayListLimit(rules: unknown): 12 | 15 | undefined {
  if (isNABLRules(rules)) return 15;
  if (usesCompetitionClock(rules) && !isCollegeRules(rules)) return 12;
  return undefined;
}

export function matchdayTeam(team: Team, rotation: RotationPlan): Team {
  const ids = new Set(rotation.map(row => row.playerId));
  return ids.size === team.roster.length ? team : { ...team, roster: team.roster.filter(p => ids.has(p.id)) };
}

/** Select once before tip-off; preserve the original roster and saved rotation.
 * Keep usable players ahead of injured/rest-capped players, then starters,
 * positive planned minutes and ranked bench order. The zero-minute last slots
 * are emergency bench cover, not promised appearances. No RNG or nationality. */
export function selectFixtureRotation(team: Team, rotation: RotationPlan, rules: unknown, workload?: FixtureWorkload, featuredPlayerId?: string): RotationPlan {
  const limit = matchdayListLimit(rules);
  if (!limit || rotation.length <= limit) return rotation;
  const players = new Map(team.roster.map(player => [player.id, player]));
  const capacity = (id: string) => {
    const p = players.get(id);
    if (!p) return 0;
    return Math.min(regulationPeriods(rules) * quarterLength(rules), workloadLimit(p, workload ?? {}));
  };
  const selected = [...rotation].sort((a, b) =>
    Number(capacity(b.playerId) > 0) - Number(capacity(a.playerId) > 0)
    // Player-career mode promises the user an eligible matchday place; the
    // normal GM/CPU ranking stays unchanged when no featured player is supplied.
    || Number(b.playerId === featuredPlayerId && capacity(b.playerId) > 0) - Number(a.playerId === featuredPlayerId && capacity(a.playerId) > 0)
    || Number(Boolean(players.get(a.playerId)?.injury)) - Number(Boolean(players.get(b.playerId)?.injury))
    || Number(b.isStarter) - Number(a.isStarter)
    || Number(b.minutes > 0) - Number(a.minutes > 0)
    || a.benchOrder - b.benchOrder
    || b.minutes - a.minutes
    || a.playerId.localeCompare(b.playerId)
  ).slice(0, limit);
  const ids = new Set(selected.map(row => row.playerId));
  // Keep the original stable order of selected rows. Normalise starter count
  // and rebalance regulation minutes only inside the matchday list.
  const filtered = rotation.filter(row => ids.has(row.playerId));
  return resolveGameRotation(matchdayTeam(team, filtered), filtered);
}

/** Postgame condition and development use the full contract roster. Add formal
 * zero-minute rows for omitted players to avoid legacy normalisation inferring
 * that a non-dressed reserve played. This must not change the frozen fixture. */
export function completeMatchdayRotation(team: Team, rotation: RotationPlan): RotationPlan {
  const selected = new Set(rotation.map(row => row.playerId));
  let order = Math.max(0, ...rotation.map(row => row.benchOrder));
  return [...rotation, ...team.roster.filter(p => !selected.has(p.id))
    .map(p => ({ playerId: p.id, isStarter: false, minutes: 0, benchOrder: ++order }))];
}

/** Validate only new versioned fixtures; old pending fixtures are not repaired
 * or reselected. Roster registration and match list are distinct. */
export function validMatchdayRotation(team: Team, rotation: RotationPlan, rules: unknown) {
  const limit = matchdayListLimit(rules);
  const roster = new Set(team.roster.map(p => p.id));
  return limit !== undefined && rotation.length <= limit &&
    new Set(rotation.map(row => row?.playerId)).size === rotation.length &&
    rotation.every(row => row && roster.has(row.playerId) && Number.isSafeInteger(row.minutes) && row.minutes >= 0 &&
      row.minutes <= regulationPeriods(rules) * quarterLength(rules));
}
