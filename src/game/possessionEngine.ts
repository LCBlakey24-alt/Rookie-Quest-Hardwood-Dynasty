import { newShotLine, playerSkills, recordShotQuality, resolvedRole, shotZones, type PlayerSkills, type ShotLine, type ShotZone } from './playerSkills';
import type { PreparationEdge } from './managerRoutine';
import type { PlayerBoxScore, MatchPeriod } from './simulateGame';
import type { TacticalSettings } from './tactics';
import type { RotationPlan, Team } from '../types/basketball';

type Side = { team: Team; rotation: RotationPlan; tactics: TacticalSettings; preparation?: PreparationEdge };
type Rng = () => number;
type PlayObserver = (text: string, scoring?: { teamId: string; points: number }) => void;
type MatchWindow = { possessionsPerSide: number; observe: PlayObserver };
type Active = ReturnType<typeof buildSide>['players'][number];
type Court = ReturnType<typeof buildSide>;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function buildSide(side: Side) {
  const plans = new Map(side.rotation.map((r) => [r.playerId, r]));
  const players = side.team.roster.flatMap((p) => {
    const plan = plans.get(p.id);
    if (!plan || plan.minutes <= 0) return [];
    const line: PlayerBoxScore & { shooting: ShotLine } = {
      playerId: p.id, playerName: p.name, teamId: side.team.id, teamName: side.team.name,
      minutes: plan.minutes, isStarter: plan.isStarter, points: 0, assists: 0, rebounds: 0, shooting: newShotLine(),
    };
    const injury = p.injury?.severity === 'Major' ? 9 : p.injury ? 4 : 0;
    return [{ line, skills: playerSkills(p), role: resolvedRole(p, side.tactics.playerRoles?.[p.id]),
      sharpness: (p.form - 70) * .001 - (p.fatigue ?? 0) * .0009 - injury * .004, position: p.position }];
  });
  const star = side.tactics.usageFocus === 'Star Player' ? players.reduce((best, p) => {
    const score = (row: typeof p) => Math.max(row.skills.finish, row.skills.corner, row.skills.above, row.skills.handle);
    return !best || score(p) > score(best) ? p : best;
  }, players[0]) : null;
  return { players, tactics: side.tactics, star, prep: side.preparation };
}

function weighted<T>(items: readonly T[], weight: (item: T) => number, rng: Rng): T {
  const weights = items.map(weight);
  let selection = rng() * weights.reduce((sum, v) => sum + v, 0);
  for (let i = 0; i < items.length; i++) {
    selection -= weights[i];
    if (selection < 0) return items[i];
  }
  return items[items.length - 1];
}

function selectZone(shooter: Active, court: Court, rng: Rng): ShotZone {
  const base = { rim: 34, paint: 14, mid: 12, corner: 12, above: 28 };
  if (shooter.role === 'Corner Spacer') { base.corner += 38; base.rim -= 13; }
  if (shooter.role === 'Lead Creator') { base.above += 12; base.corner -= 7; }
  if (shooter.role === 'Roll Big') { base.rim += 32; base.corner -= 8; base.above -= 16; }
  if (court.tactics.offensiveFocus === 'Three-Point Heavy') { base.corner += 8; base.above += 11; }
  if (court.tactics.offensiveFocus === 'Inside' || court.tactics.offensiveFocus === 'Transition') base.rim += 10;
  return weighted(shotZones, (zone) => base[zone], rng);
}

export type PossessionEngineVersion = 3 | 4;
export const LATEST_POSSESSION_ENGINE: PossessionEngineVersion = 4;

export function shotRating(skill: PlayerSkills, zone: ShotZone, version: PossessionEngineVersion) {
  switch (zone) {
    case 'rim': return skill.finish;
    case 'paint': return version === 4 ? skill.paint : 72;
    case 'mid': return version === 4 ? skill.mid : 72;
    case 'corner': return skill.corner;
    case 'above': return skill.above;
  }
}

export function freeThrowChance(skill: PlayerSkills, version: PossessionEngineVersion) {
  return version === 4 ? clamp(.76 + (skill.freeThrow - 76) * .009, .35, .96) : .76;
}

function attempt(off: Court, def: Court, homeEdge: number, rng: Rng, version: PossessionEngineVersion, collectShotQuality: boolean, observe?: PlayObserver) {
  const handler = weighted(off.players, (p) => p.line.minutes * (p.role === 'Lead Creator' ? 3.6 : p.role === 'Roll Big' ? 0.55 : 1), rng);
  const perimeter = weighted(def.players, (p) => p.line.minutes * (['PG','SG','SF'].includes(p.position) ? 1.6 : .6), rng);
  const pressure = def.tactics.defensiveStyle === 'Press' ? .050 : def.tactics.defensiveStyle === 'Zone' ? -.015 : 0;
  const lossRate = clamp(.125 + (perimeter.skills.perimeter - handler.skills.handle) * .0029 + pressure - handler.sharpness, .04, .34);
  handler.line.shooting.used++;
  if (rng() < lossRate) {
    handler.line.shooting.turnovers++;
    observe?.(`${handler.line.playerName} (${handler.line.teamName}) turns it over.`);
    return false;
  }

  const shooter = weighted(off.players, (p) => p.line.minutes *
    (p === off.star ? 1.36 : 1) * (p === handler ? 1.25 : 1) *
    (off.tactics.usageFocus === 'Guards' && ['PG','SG'].includes(p.position) ? 1.25 : 1) *
    (off.tactics.usageFocus === 'Bigs' && ['PF','C'].includes(p.position) ? 1.25 : 1), rng);
  const zone = selectZone(shooter, off, rng);
  const close = zone === 'rim' || zone === 'paint';
  const defender = close ? weighted(def.players, (p) => p.line.minutes * (['PF','C'].includes(p.position) ? 3 : 1), rng) : perimeter;
  if (rng() < (close ? .10 : .036)) {
    // Two-shot bonus/foul abstraction. There are no live rebound chances on these trips yet.
    const chance = freeThrowChance(shooter.skills, version);
    const before = shooter.line.points;
    for (let i = 0; i < 2; i++) {
      shooter.line.shooting.ft[1]++;
      if (rng() < chance) { shooter.line.shooting.ft[0]++; shooter.line.points++; }
    }
    observe?.(`${shooter.line.playerName} (${shooter.line.teamName}) makes ${shooter.line.points - before}/2 free throws.`, { teamId: shooter.line.teamId, points: shooter.line.points - before });
    return false;
  }

  const rating = shotRating(shooter.skills, zone, version);
  const contest = close ? defender.skills.protect : defender.skills.perimeter;
  const expected = { rim: .61, paint: .45, mid: .43, corner: .40, above: .364 };
  const assistedQuality = shooter !== handler ? (handler.skills.pass - 72) * .0018 : 0;
  const prep = ((off.prep?.attack ?? 0) - (def.prep?.defence ?? 0)) * .008;
  const chance = clamp(expected[zone] + (rating - 72) * .0044 - (contest - 72) * .0025
    + shooter.sharpness + assistedQuality + prep + homeEdge + (def.tactics.defensiveStyle === 'Zone' ? (close ? -.018 : .012) : 0), .14, .84);
  const shots = shooter.line.shooting.zones[zone];
  shots[1]++;
  // Observe the same probability used by the roll; don't add or move any RNG calls.
  if (collectShotQuality && version === 4) recordShotQuality(shooter.line.shooting, zone, chance);
  if (rng() >= chance) {
    observe?.(`${shooter.line.playerName} misses a ${zone === 'corner' || zone === 'above' ? 'three' : 'two'}.`);
    return true;
  }
  shots[0]++;
  const points = zone === 'corner' || zone === 'above' ? 3 : 2;
  shooter.line.points += points;
  observe?.(`${shooter.line.playerName} (${shooter.line.teamName}) scores ${points}.`, { teamId: shooter.line.teamId, points });
  if (shooter !== handler && rng() < clamp(.67 + (handler.skills.pass - 72) * .008, .3, .9)) handler.line.assists++;
  return false;
}

function possession(off: Court, def: Court, advantage: number, rng: Rng, version: PossessionEngineVersion, collectShotQuality: boolean, observe?: PlayObserver) {
  for (let i = 0; i < 3; i++) {
    if (!attempt(off, def, advantage, rng, version, collectShotQuality, observe)) return;
    const offensive = weighted(off.players, (p) => p.line.minutes * p.skills.offensiveBoard ** 2, rng);
    const defensive = weighted(def.players, (p) => p.line.minutes * p.skills.defensiveBoard ** 2, rng);
    const crash = off.tactics.reboundingFocus === 'Crash Boards' ? .055 : off.tactics.reboundingFocus === 'Get Back' ? -.045 : 0;
    const chance = clamp(.235 + (offensive.skills.offensiveBoard - defensive.skills.defensiveBoard) * .004 + crash, .07, .45);
    if (i < 2 && rng() < chance) {
      offensive.line.shooting.oreb++; offensive.line.rebounds++;
      observe?.(`${offensive.line.playerName} grabs the offensive rebound.`);
    } else {
      defensive.line.rebounds++;
      observe?.(`${defensive.line.playerName} takes the defensive rebound.`);
      return;
    }
  }
}

export function playPossessionPeriod(home: Side, away: Side, rng: Rng, overtime = false, version: PossessionEngineVersion = LATEST_POSSESSION_ENGINE, collectShotQuality = true, window?: MatchWindow): MatchPeriod {
  const h = buildSide(home);
  const a = buildSide(away);
  const tempo = (pace: TacticalSettings['pace']) => pace === 'Fast' ? 5 : pace === 'Slow' ? -5 : 0;
  const n = window?.possessionsPerSide ?? Math.round((38 + (tempo(h.tactics.pace) + tempo(a.tactics.pace)) / 2) * (overtime ? .25 : 1));
  for (let i = 0; i < n; i++) {
    if (h.players.length && a.players.length) {
      possession(h, a, .016, rng, version, collectShotQuality, window?.observe);
      possession(a, h, 0, rng, version, collectShotQuality, window?.observe);
    }
  }

  const score = (court: Court) => court.players.reduce((sum, p) => sum + p.line.points, 0);
  if (overtime && score(h) === score(a)) {
    // Prototype deciding shot, deliberately logged as a made two to reconcile the scoreboard.
    const winner = rng() < .51 ? h : a;
    const finisher = weighted(winner.players, (p) => p.line.minutes * p.skills.finish, rng);
    if (finisher) {
      finisher.line.shooting.zones.rim[0]++;
      finisher.line.shooting.zones.rim[1]++;
      finisher.line.shooting.used++;
      finisher.line.points += 2;
    }
  }
  return { homeScore: score(h), awayScore: score(a), homeBoxScore: h.players.map(p => p.line), awayBoxScore: a.players.map(p => p.line) };
}
