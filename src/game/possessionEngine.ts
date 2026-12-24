import type { CourtAction } from './courtTape';
import { callDefensiveFoul, collegeBonus, personalFoulLimit, playerFoulCount, type PersonalFoulWindow } from './liveTeamFouls';
import { chooseRimFinish, rimFinishingInput, rimFinishingRatings, rimFinishLabels } from './rimFinishing';
import { physicalCourtEffects, physicalProfile } from './physicalProfile';
import { recordPlayTrip, type PlaybookReport } from './playbookReport';
import { findResolvedPlayPair, playbookCall, playExecutionEdge, playHandlerWeight, playShooterWeight, playZoneWeight } from './playbook';
import type { SetPlay } from './tactics';
import { impactCollector, type ImpactLoss, type TripEvidence } from './playerImpact';
import { chooseCourtSpot, detailedShotContest, detailedSkills, dribbleDecision, handSkills, passType, spotRatings } from './courtSkills';
import { newShotLine, playerSkills, recordShotQuality, recordShotSpot, resolvedRole, shotZones, type PlayerSkills, type ShotLine, type ShotZone } from './playerSkills';
import { castPlay, chooseLook, chooseOpening, chooseOption, choosePlan, chooseRestart, chooseSituation, decisionValue, lateChance, matchUps, plainIq, stallChance, teamIq, type Origin } from './courtReads';
import { courtPlan, parts, type RecordedPlay } from './courtActions';
import { derivePlayerAttributes } from './playerAttributes';
import type { PreparationEdge } from './managerRoutine';
import type { PlayerBoxScore, MatchPeriod } from './simulateGame';
import type { TacticalSettings } from './tactics';
import type { RotationPlan, Team } from '../types/basketball';

import { courtRatingLoss, type CourtStrain } from './matchWorkload';

type Side = { strain?: CourtStrain; team: Team; rotation: RotationPlan; tactics: TacticalSettings; preparation?: PreparationEdge; form?: number };
type Rng = () => number;
type PlayObserver = (text: string, scoring: { teamId: string; points: number } | undefined, action?: CourtAction) => void;
type FoulWindow = { home: number; away: number };
type DefensiveFoulCounter = { counts: FoulWindow; end: keyof FoulWindow; personal?: PersonalFoulWindow; collegeFouls?: boolean; attackersCount?: boolean; penalty?: (side: keyof FoulWindow) => boolean };
type MatchWindow = { possessionsPerSide?: number;
  /** From engine 9: how many trips up the floor this minute holds, both sides together, and who has the ball first. */
  trips?: number; first?: 'home' | 'away';
  /** Whether an attacker's own foul counts towards the team's fouls. */
  attackersCount?: boolean; neutralVenue?: true; observe?: PlayObserver; trackOnCourtPair?: boolean; fouls?: FoulWindow; personal?: PersonalFoulWindow; collegeFouls?: boolean; penalty?: (side: keyof FoulWindow) => boolean; gameScore?: { home: number; away: number } };
type ImpactOptions = { previous?: ImpactLoss };
type Active = ReturnType<typeof buildSide>['players'][number];
type Court = ReturnType<typeof buildSide>;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function buildSide(end: 'home' | 'away', side: Side, version: PossessionEngineVersion, trackSpots: boolean, rareHands: boolean, physicalMatchups: boolean, rimFinishes: boolean, benchOrder?: string[], reserveOrder?: string[]) {
  const plans = new Map(side.rotation.map((r) => [r.playerId, r]));
  const pool = side.team.roster.flatMap((p) => {
    const plan = plans.get(p.id);
    if (!plan || (plan.minutes <= 0 && !benchOrder?.includes(p.id) && !reserveOrder?.includes(p.id))) return [];
    const line: PlayerBoxScore & { shooting: ShotLine } = {
      playerId: p.id, playerName: p.name, teamId: side.team.id, teamName: side.team.name,
      minutes: plan.minutes, isStarter: plan.isStarter, points: 0, assists: 0, rebounds: 0, shooting: newShotLine(version >= 5 && trackSpots),
      ...(benchOrder ? { personalFouls: 0 } : {}),
    };
    const injury = p.injury?.severity === 'Major' ? 9 : p.injury ? 4 : 0;
    const skills = playerSkills(p);
    const detailed = version >= 5 ? { spots: spotRatings(p, skills), hands: handSkills(p, skills.handle, rareHands), traits: detailedSkills(p, skills) } : undefined;
    const body = physicalMatchups && detailed ? physicalProfile(p, detailed.traits) : undefined;
    const physical = body ? physicalCourtEffects(body) : undefined;
    const rim = rimFinishes && body && detailed ? { body, ratings: rimFinishingRatings(p, skills.finish, detailed.traits, body) } : undefined;
    return [{ id: p.id, iq: version >= 7 ? derivePlayerAttributes(p).basketballIq : plainIq, line, weight: benchOrder ? 1 : plan.minutes, skills, detailed, physical, rim, role: resolvedRole(p, side.tactics.playerRoles?.[p.id]),
      wear: side.strain ? courtRatingLoss(p, side.strain[p.id] ?? 0) : 0,
      sharpness: (p.form - 70) * .001 - (p.fatigue ?? 0) * .0009 - injury * .004, position: p.position }];
  });
  const players = pool.filter((p) => p.line.minutes > 0);
  const byId = new Map(pool.map((p) => [p.line.playerId, p]));
  const seated = (order: string[] | undefined) => (order ?? []).flatMap((id) => {
    const player = byId.get(id);
    return player && player.line.minutes === 0 ? [player] : [];
  });
  return { end, players, rows: [...players], bench: seated(benchOrder), reserve: seated(reserveOrder), tactics: side.tactics, prep: side.preparation, form: side.form ?? 0 };
}

function starPlayer(court: Court) {
  if (court.tactics.usageFocus !== 'Star Player') return null;
  const score = (p: Active) => Math.max(p.skills.finish, p.skills.corner, p.skills.above, p.skills.handle);
  return court.players.reduce((best, p) => score(p) > score(best) ? p : best, court.players[0]);
}

function excludePlayer(court: Court, player: Active, observe?: PlayObserver) {
  const slot = court.players.indexOf(player);
  const positionalBench = court.bench.findIndex((p) => p.position === player.position);
  const [replacement] = court.bench.length ? court.bench.splice(Math.max(0, positionalBench), 1) : court.reserve.splice(0, 1);
  if (replacement) {
    court.players.splice(slot, 1, replacement);
    replacement.line.appeared = true;
    court.rows.push(replacement);
  } else {
    court.players.splice(slot, 1);
  }
  observe?.(`${player.line.playerName} fouls out. ${replacement ? `${replacement.line.playerName} replaces them.` : 'No eligible substitute.'}`, undefined,
    { kind: 'substitution', side: court.end, playerId: player.line.playerId, ...(replacement && { secondaryId: replacement.line.playerId }) });
  return replacement;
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

const plainZones: Readonly<Record<ShotZone, number>> = { rim: 34, paint: 14, mid: 12, corner: 12, above: 28 };
/** How much a player in this offence wants each kind of shot. */
function zoneAppetite(shooter: Active, court: Court) {
  const base = { ...plainZones };
  if (shooter.role === 'Corner Spacer') { base.corner += 38; base.rim -= 13; }
  if (shooter.role === 'Lead Creator') { base.above += 12; base.corner -= 7; }
  if (shooter.role === 'Roll Big') { base.rim += 32; base.corner -= 8; base.above -= 16; }
  if (court.tactics.offensiveFocus === 'Three-Point Heavy') { base.corner += 8; base.above += 11; }
  if (court.tactics.offensiveFocus === 'Inside' || court.tactics.offensiveFocus === 'Transition') base.rim += 10;
  return base;
}

function selectZone(shooter: Active, court: Court, rng: Rng, play?: SetPlay): ShotZone {
  const base = zoneAppetite(shooter, court);
  return weighted(shotZones, (zone) => base[zone] * playZoneWeight(play, zone), rng);
}

export type PossessionEngineVersion = 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const LATEST_POSSESSION_ENGINE: PossessionEngineVersion = 9;
/** The versions a saved match may name. Anything else is an older fixture that finishes by its own rules. */
export const isPossessionEngine = (version: unknown): version is PossessionEngineVersion => [3, 4, 5, 6, 7, 8, 9].includes(version as number);

// Version 6 reads the scoreboard. A side protecting a big lead manages the
// game: it takes fewer risks, rests its intensity and gives a little back,
// while the side chasing empties the tank. Modelled as small efficiency
// swings that grow with the margin and cap well short of deciding a game, so
// a dominant night still wins, but 30-point processions become rare and a
// comeback is always alive. Applied with GAME_FLOW_SETTLE, a flat trim that
// brings scoring totals toward believable 40-minute basketball. Earlier
// engine versions ignore the margin entirely, exactly as they always did.
const GAME_FLOW_LEAD = 8;
const GAME_FLOW_SETTLE = .042;
// Version 6 also softens how far raw rating gaps swing each roll. Player
// identity stays (a 90 shooter still clearly beats a 70), but five skill gaps
// no longer stack into near-certain seasons: the design rule is that no team
// is ever a 0% or 100% chance.
// Shooting skill keeps most of its bite (development and stars must be felt);
// the grind terms (turnovers, contests, rebounds), which stack across every
// possession, are damped harder.
// Version 7 runs real plays. A trip up the floor is a drawn action with five
// jobs, the defence covers it one way or another, and basketball IQ decides who
// sees the opening and who turns up on time (courtReads.ts). The ratings behind
// a shot, a turnover or a rebound are weighed exactly as version 6 weighs them;
// PLAY_SETTLE only cancels what the new mix of shots would add to the average.
const PLAY_SETTLE = .004;
// Version 9 plays by more of the book. The tip and then the league's own rule
// decide who starts each period, and possession alternates from there. A missed
// last free throw is a live ball. A shot can go in through contact, and a
// player in control of the ball can foul. A throw-in starts a new play.
// CONTACT_SETTLE cancels what that would add to the average score.
const CONTACT_SETTLE = .011;
// The home side used to have the ball first in every period as well. Without
// that, the crowd is worth a little more to keep home wins where they were.
const HOME_EDGE = .022;
/** How often a shot goes in when the shooter is fouled on it, for an average finisher. */
const throughContact: Readonly<Record<ShotZone, number>> = { rim: .3, paint: .22, mid: .12, corner: .05, above: .05 };
/** The share of dead-ball turnovers that are the attacker's own foul, and of missed last free throws the shooters get back. */
const attackerFouls = .24, lineBoards = .13;
const shotSense = (version: PossessionEngineVersion) => version >= 6 ? .8 : 1;
const gritSense = (version: PossessionEngineVersion) => version >= 6 ? .5 : 1;
const coastEase = (lead: number) => lead > GAME_FLOW_LEAD ? Math.min(.075, (lead - GAME_FLOW_LEAD) * .006) : 0;
const chaseLift = (lead: number) => lead < -GAME_FLOW_LEAD ? Math.min(.05, (-lead - GAME_FLOW_LEAD) * .0045) : 0;

export function shotRating(skill: PlayerSkills, zone: ShotZone, version: PossessionEngineVersion) {
  switch (zone) {
    case 'rim': return skill.finish;
    case 'paint': return version !== 3 ? skill.paint : 72;
    case 'mid': return version !== 3 ? skill.mid : 72;
    case 'corner': return skill.corner;
    case 'above': return skill.above;
  }
}

export function freeThrowChance(skill: PlayerSkills, version: PossessionEngineVersion) {
  return version !== 3 ? clamp(.76 + (skill.freeThrow - 76) * .009, .35, .96) : .76;
}

/** How this trip began and, once it is over, how the other team gets the ball. */
type Trip = { origin: Origin; next: Origin; rebounder?: Active; line?: boolean };

/** Version 7: the five on the floor agree on a play, and the five guarding them match up. */
function callPlay(off: Court, def: Court, trip: Trip, usage: (player: Active) => number, handlerWeight: (player: Active) => number, call: SetPlay | undefined, rng: Rng) {
  const lead = weighted(off.players, handlerWeight, rng);
  const attack = teamIq(off.players), defence = teamIq(def.players);
  const second = trip.origin === 'again' && trip.rebounder && trip.rebounder !== lead && rng() < .52 ? trip.rebounder : undefined;
  const cast = castPlay(lead, off.players, usage, rng, second), guards = matchUps(cast, def.players);
  let when = chooseSituation(trip.origin, off.tactics, def.tactics, rng);
  let id = second ? 'putback' as const : choosePlan(cast, when, off.tactics, def.tactics.defensiveStyle, call, rng);
  const opening = chooseOpening(courtPlan(id), when, rng);
  let first: RecordedPlay['first'];
  if ((when === 'set' || when === 'early') && rng() < stallChance(attack, defence)) { first = id; when = 'late'; id = chooseRestart(rng); }
  const plan = courtPlan(id), look = chooseLook(plan, defence, rng);
  const drawn = (): RecordedPlay => ({ id, five: parts.map(part => cast[part].id), guards: parts.map(part => guards[part].id), when, ...(opening && { opening }), ...(first && { first }) });
  return { plan, cast, guards, when, first, look, defence, drawn };
}

/** One go at the basket. True means the ball came off the ring and is there to be rebounded. */
function attempt(off: Court, def: Court, homeEdge: number, rng: Rng, version: PossessionEngineVersion, collectShotQuality: boolean, trip: Trip, observe?: PlayObserver, evidence?: TripEvidence, foul?: DefensiveFoulCounter, lead = 0): boolean {
  const play = version >= 5 ? playbookCall(off.tactics.setPlay) : undefined;
  const star = starPlayer(off);
  const usage = (p: Active) => p.weight * playShooterWeight(play, p.role, p.position) *
    (off.tactics.offensiveFocus === 'Transition' && p.detailed ? clamp(1 + (p.detailed.traits.speedOffBall + p.detailed.traits.acceleration - 144 - 2 * p.wear) * .006, .55, 1.45) : 1) *
    (p === star ? 1.36 : 1) *
    (off.tactics.usageFocus === 'Guards' && ['PG','SG'].includes(p.position) ? 1.25 : 1) *
    (off.tactics.usageFocus === 'Bigs' && ['PF','C'].includes(p.position) ? 1.25 : 1);
  // Plays need five against five. A period simulated from a whole rotation at once keeps version 6's selection.
  const fiveASide = version >= 7 && off.players.length === 5 && def.players.length === 5;
  const handlerWeight = (p: Active) => p.weight * playHandlerWeight(play, p.role) * (p.role === 'Lead Creator' ? fiveASide ? 6.5 : 3.6 : p.role === 'Roll Big' ? 0.55 : 1);
  const onBall = (p: Active) => p.weight * (['PG','SG','SF'].includes(p.position) ? 1.6 : .6);
  const run = fiveASide ? callPlay(off, def, trip, usage, handlerWeight, play, rng) : undefined;
  const handler = run?.cast.lead ?? weighted(off.players, handlerWeight, rng);
  const perimeter = run && rng() < .6 ? run.guards.lead : weighted(def.players, onBall, rng);
  const pressure = def.tactics.defensiveStyle === 'Press' ? .050 : def.tactics.defensiveStyle === 'Zone' ? -.015 : 0;
  const dribble = handler.detailed
    ? dribbleDecision(handler.detailed.hands, perimeter.skills.perimeter, def.tactics.defensiveStyle, rng())
    : undefined;
  const handle = dribble?.rating ?? handler.skills.handle;
  const transition = off.tactics.offensiveFocus === 'Transition';
  const defenderTraits = perimeter.detailed?.traits;
  const handlerTraits = handler.detailed?.traits;
  const pressureFootwork = defenderTraits && handlerTraits
    ? (defenderTraits.lateral - handlerTraits.speedWithBall) * (def.tactics.defensiveStyle === 'Press' ? .00065 : .00035)
      + (defenderTraits.stealing - 72) * .00065 : 0;
  const flow = version >= 6 ? off.form + chaseLift(lead) - coastEase(lead) - GAME_FLOW_SETTLE - (version >= 9 ? CONTACT_SETTLE : 0) : 0;
  const lossRate = clamp(.125 + (perimeter.skills.perimeter - handle + handler.wear - perimeter.wear) * .0029 * gritSense(version) + pressure - handler.sharpness
    + (run ? (plainIq - handler.iq) * .0006 : 0)
    + (dribble?.predictabilityCost ?? 0) + pressureFootwork - (handler.physical?.ballControl ?? 0)
    + (version >= 6 && lead > GAME_FLOW_LEAD ? Math.min(.015, (lead - GAME_FLOW_LEAD) * .0012) : 0), .04, .34);
  handler.line.shooting.used++;
  const lossRoll = rng();
  if (lossRoll < lossRate) {
    handler.line.shooting.turnovers++;
    if (evidence) evidence.loss = { playerId: handler.line.playerId, kind: 'turnover' };
    const drawn = run && { play: run.drawn() };
    const stolen = !dribble?.forcedWeak && defenderTraits && lossRoll < lossRate * clamp(.28 + (defenderTraits.stealing - 65) * .005, .12, .5);
    if (version >= 9 && foul && !stolen && !dribble?.forcedWeak && rng() < attackerFouls) {
      const id = handler.line.playerId, team = foul.attackersCount !== false;
      if (team) foul.counts[off.end]++;
      const count = foul.personal ? playerFoulCount(foul.personal.counts, off.end, id) + 1 : undefined;
      if (foul.personal && count !== undefined) {
        foul.personal.counts[off.end][id] = count;
        handler.line.personalFouls = (handler.line.personalFouls ?? 0) + 1;
      }
      observe?.(`${handler.line.playerName} (${handler.line.teamName}) is called for an offensive foul.${team ? ` Team foul ${foul.counts[off.end]}.` : ''}${count === undefined ? '' : ` Personal foul ${count}.`}`, undefined,
        { kind: 'turnover', side: off.end, playerId: id, defenderId: perimeter.line.playerId, whistle: { by: id, team }, ...drawn });
      if (count !== undefined && count >= (foul.personal?.limit ?? personalFoulLimit)) excludePlayer(off, handler, observe);
      trip.next = 'whistle';
      return false;
    }
    observe?.(dribble?.forcedWeak
      ? `${handler.line.playerName} turns it over after the press sends them ${dribble.hand}.`
      : stolen
        ? `${perimeter.line.playerName} steals it from ${handler.line.playerName}.`
        : `${handler.line.playerName} (${handler.line.teamName}) turns it over.`, undefined,
    stolen ? { kind: 'steal', side: def.end, playerId: perimeter.line.playerId, secondaryId: handler.line.playerId, ...drawn }
      : { kind: 'turnover', side: off.end, playerId: handler.line.playerId, ...drawn });
    trip.next = stolen ? 'steal' : dribble?.forcedWeak ? 'loose' : 'whistle';
    return false;
  }

  const choice = run && chooseOption(run.plan, run.cast, run.look, run.defence,
    (p, zone) => usage(p) * zoneAppetite(p, off)[zone] / plainZones[zone] * playZoneWeight(play, zone) ** .5, rng);
  const option = run && choice && run.plan.options[choice.option];
  const shooter = run && option ? run.cast[option.by] : weighted(off.players, (p) => usage(p) * (p === handler ? 1.25 : 1), rng);
  const zone = choice ? choice.zone : selectZone(shooter, off, rng, play);
  // Whoever gave up the ball last. A player who made their own shot has nobody to thank for it.
  const passer = run && option ? option.from ? run.cast[option.from] : shooter : handler;
  const close = zone === 'rim' || zone === 'paint';
  const marker = run && option && run.guards[option.by];
  let defender = close ? weighted(def.players, (p) => p.weight * (['PF','C'].includes(p.position) ? 3 : 1) * (p === marker ? 1.8 : 1), rng)
    : marker ? rng() < .7 ? marker : weighted(def.players, onBall, rng) : perimeter;
  const cover = choice && (rng() < lateChance(defender.iq, choice.good) ? 'late' as const : 'in time' as const);
  const baseFoulRate = close ? .10 : .036;
  const whistled = rng() < (foul ? baseFoulRate * 1.6 + (def.tactics.defensiveStyle === 'Press' ? .022 : 0) : baseFoulRate);
  /** The defender's foul goes in the book. `shot` is how many throws a foul on a shot is worth. */
  const book = (counter: DefensiveFoulCounter, shot: 1 | 2 | 3 | null, taker: Active, record: (id: string) => CourtAction | undefined) => {
    const before = counter.counts[counter.end], college = counter.collegeFouls ? collegeBonus(before, shot) : undefined;
    const call = callDefensiveFoul(before, shot, college ? college.attempts > 0 : counter.penalty?.(counter.end));
    counter.counts[counter.end] = call.teamFouls;
    const attempts = college?.attempts ?? call.attempts, oneAndOne = college?.oneAndOne ?? false;
    const label = oneAndOne ? 'Bonus: one-and-one free throws.' : call.penalty === 'bonus' ? 'Bonus: two free throws.'
      : shot === 1 ? 'The basket counts: one free throw.'
      : call.penalty === 'shooting' ? `Shooting foul: ${attempts} free throws.` : 'Throw-in; the offence keeps the ball.';
    const { personal } = counter, id = defender.line.playerId, count = personal ? playerFoulCount(personal.counts, counter.end, id) + 1 : undefined;
    if (personal && count !== undefined) {
      personal.counts[counter.end][id] = count;
      defender.line.personalFouls = (defender.line.personalFouls ?? 0) + 1;
    }
    observe?.(`${defender.line.teamName} defensive foul · team foul ${call.teamFouls}. ${label}${count === undefined ? '' : ` ${defender.line.playerName}: personal foul ${count}.`}`, undefined, record(id));
    // Somebody still has to stand in for a defender who has fouled out, or there is nobody to play against.
    let guarded = true;
    if (count === (personal?.limit ?? personalFoulLimit)) {
      const out = defender, replacement = excludePlayer(def, defender, observe);
      if (run) for (const part of parts) if (run.guards[part] === out && replacement) run.guards[part] = replacement;
      if (replacement) defender = replacement;
      else if (def.players.length) defender = def.players[0];
      else guarded = false;
    }
    return { attempts, oneAndOne, taker, guarded };
  };
  /** A trip to the line. True means the last throw missed and is there to be rebounded, which it never was before version 9. */
  const shootFreeThrows = (taker: Active, attempts: number, oneAndOne: boolean) => {
    const chance = freeThrowChance(taker.skills, version) - taker.wear * .0018, made: boolean[] = [];
    for (let i = 0; i < attempts; i++) {
      taker.line.shooting.ft[1]++;
      const good = rng() < chance;
      made.push(good);
      if (good) { taker.line.shooting.ft[0]++; taker.line.points++; }
      else if (oneAndOne && i === 0) break;
    }
    const points = made.filter(Boolean).length, live = version >= 9 && !made.at(-1);
    if (evidence) {
      evidence.points += points;
      if (live) evidence.loss = { playerId: taker.line.playerId, kind: 'miss' };
    }
    observe?.(`${taker.line.playerName} (${taker.line.teamName}) makes ${points}/${made.length} free throws.`, { teamId: taker.line.teamId, points },
      { kind: 'freeThrows', side: off.end, playerId: taker.line.playerId, attempts: made.length, points, made });
    trip.line = live;
    trip.next = 'basket';
    return live;
  };
  let andOne = false;
  if (whistled) {
    // Legacy matches retain their original two-shot abstraction. Live BSBL distinguishes
    // off-ball/drive contact from contact on a missed shot; the throw-in keeps possession.
    const inAct = !!foul && rng() < .55;
    andOne = inAct && version >= 9 && rng() < clamp(throughContact[zone] + (shotRating(shooter.skills, zone, version) - 72) * .004, .02, .5);
    if (!foul) return shootFreeThrows(shooter, 2, false);
    if (!andOne) {
      const taker = inAct ? shooter : handler;
      const call = book(foul, inAct ? (zone === 'corner' || zone === 'above' ? 3 : 2) : null, taker, (id) => ({ kind: 'foul', side: def.end, playerId: id, secondaryId: taker.line.playerId, ...(inAct && { zone }),
        ...(run && { play: { ...run.drawn(), ...(inAct && choice && { option: choice.option, look: run.look, seen: choice.seen, good: choice.good }) } }) }));
      if (call.attempts) return shootFreeThrows(taker, call.attempts, call.oneAndOne);
      if (!call.guarded) { trip.next = 'whistle'; return false; }
      if (version >= 9) {
        // The ball comes in from the side and they set something up again.
        trip.origin = 'whistle';
        handler.line.shooting.used--;
        return attempt(off, def, homeEdge, rng, version, collectShotQuality, trip, observe, evidence, foul, lead);
      }
    }
  }

  const spot = shooter.detailed ? chooseCourtSpot(zone, shooter.detailed.spots, rng()) : undefined;
  const zoneRating = spot && shooter.detailed ? shooter.detailed.spots[spot.id] : shotRating(shooter.skills, zone, version);
  const shotDefence = defender.detailed?.traits;
  const physicalContest = !defender.physical ? 0 : zone === 'rim' ? defender.physical.rimContest
    : zone === 'paint' ? defender.physical.contactContest : defender.physical.perimeterContest;
  const contest = (spot && shotDefence ? detailedShotContest(spot, shotDefence, defender.skills)
    : close ? defender.skills.protect : defender.skills.perimeter) + physicalContest - defender.wear;
  const running = transition || play === 'Early Outlet' || run?.when === 'break';
  const finish = zone === 'rim' && shooter.rim
    ? chooseRimFinish(shooter.rim.ratings, shooter.rim.body, running, contest, rng(), rng())
    : undefined;
  const taken = finish && { finish: finish.style };
  const finishName = finish ? rimFinishLabels[finish.style].toLowerCase() : undefined;
  const rating = finish ? rimFinishingInput(zoneRating, finish.rating) : zoneRating;
  const passerTraits = passer.detailed?.traits;
  const pass = passerTraits ? .45 * passer.skills.pass + .55 * passerTraits[passType(zone, running)]
    : passer.skills.pass;
  const effectivePass = pass - passer.wear;
  const verticalEdge = finish && shooter.rim && finish.context === 'standing'
    ? physicalCourtEffects({ ...shooter.rim.body, approachJump: shooter.rim.body.standingJump }).rimFinish
    : zone === 'rim' && shooter.detailed ? (shooter.physical?.rimFinish ?? (shooter.detailed.traits.vertical - 72) * .00065) : 0;
  const expected = { rim: .61, paint: .45, mid: .43, corner: .40, above: .364 };
  const assistedQuality = shooter !== passer ? (effectivePass - 72) * .0018 : 0;
  const prep = ((off.prep?.attack ?? 0) - (def.prep?.defence ?? 0)) * .008;
  const playEdge = playExecutionEdge(play, off.prep?.playCoach, passer.role, shooter.role, shooter.position, zone, shooter !== passer);
  const decision = run && choice ? decisionValue({ good: choice.good, look: run.look, cover, first: run.first }) + PLAY_SETTLE : 0;
  const chance = clamp(expected[zone] + flow + (rating - shooter.wear - 72) * .0044 * shotSense(version) - (contest - 72) * .0025 * gritSense(version)
    + shooter.sharpness + verticalEdge + assistedQuality + prep + homeEdge + playEdge + decision + (def.tactics.defensiveStyle === 'Zone' ? (close ? -.018 : .012) : 0), .14, .84);
  if (evidence?.play) {
    evidence.play.fieldGoals++;
    if (playZoneWeight(play, zone) > 1) evidence.play.targetShots++;
    if (playEdge > 0) evidence.play.coachFitShots++;
  }
  const shots = shooter.line.shooting.zones[zone];
  shots[1]++;
  // Observe the same probability used by the roll; don't add or move any RNG calls.
  if (collectShotQuality && version !== 3) recordShotQuality(shooter.line.shooting, zone, chance);
  const shotRoll = rng(), missed = !andOne && shotRoll >= chance;
  if (spot) recordShotSpot(shooter.line.shooting, spot.id, !missed);
  // The defence may have been taken apart and still got a hand to it, so a block says nothing about who was late.
  const drawn = (blocked: boolean) => run && choice && { play: { ...run.drawn(), option: choice.option, look: run.look, seen: choice.seen, good: choice.good, ...(!blocked && { cover }) } };
  if (missed) {
    if (evidence) evidence.loss = { playerId: shooter.line.playerId, kind: 'miss' };
    const blocked = spot && close && shotDefence
      && shotRoll > 1 - clamp(.06 + (shotDefence.blocking - 60) * .0014 + (defender.physical?.rimContest ?? 0) * .001, .025, .14);
    observe?.(blocked ? `${defender.line.playerName} blocks ${shooter.line.playerName}${finishName ? "’s " + finishName : " near the basket"}.`
      : finishName ? `${shooter.line.playerName} misses a ${finishName}.` : spot ? `${shooter.line.playerName} misses from ${spot.label.toLowerCase()}.`
      : `${shooter.line.playerName} misses a ${zone === 'corner' || zone === 'above' ? 'three' : 'two'}.`, undefined,
      blocked ? { kind: 'block', side: def.end, playerId: defender.line.playerId, secondaryId: shooter.line.playerId,
        zone, spot: spot.id, ...taken, handlerId: passer.line.playerId, ...drawn(true) }
        : { kind: 'miss', side: off.end, playerId: shooter.line.playerId, zone, ...(spot && { spot: spot.id }), ...taken,
          defenderId: defender.line.playerId, handlerId: passer.line.playerId, ...drawn(false) });
    return true;
  }
  shots[0]++;
  const points = zone === 'corner' || zone === 'above' ? 3 : 2;
  shooter.line.points += points;
  if (evidence) evidence.points += points;
  const assisted = shooter !== passer && rng() < (run ? clamp(.86 + (effectivePass - 72) * .006, .5, .97) : clamp(.67 + (effectivePass - 72) * .008, .3, .9));
  if (assisted) {
    passer.line.assists++;
    if (evidence) Object.assign(evidence, { assister: passer.line.playerId, ...(version >= 9 && { assisted: points }) });
  }
  observe?.(`${shooter.line.playerName} (${shooter.line.teamName}) scores ${points}${finishName ? ` with a ${finishName}` : ""}${spot ? ` from ${spot.label.toLowerCase()}` : ''}${andOne ? ' and is fouled' : ''}.`, { teamId: shooter.line.teamId, points },
    { kind: 'make', side: off.end, playerId: shooter.line.playerId, points, zone, ...(spot && { spot: spot.id }), ...taken,
      defenderId: defender.line.playerId, handlerId: passer.line.playerId, ...(assisted && { assistId: passer.line.playerId }), ...(andOne && { whistle: { by: defender.line.playerId, team: true } }), ...drawn(false) });
  if (andOne && foul) return shootFreeThrows(shooter, book(foul, 1, shooter, () => undefined).attempts, false);
  trip.next = 'basket';
  return false;
}

function possession(off: Court, def: Court, advantage: number, rng: Rng, version: PossessionEngineVersion, collectShotQuality: boolean, origin: Origin, observe?: PlayObserver, evidence?: TripEvidence, foul?: DefensiveFoulCounter, lead = 0): Origin {
  const trip: Trip = { origin, next: 'whistle' };
  for (let i = 0; i < 3; i++) {
    if (!attempt(off, def, advantage, rng, version, collectShotQuality, trip, observe, evidence, foul, lead)) return trip.next;
    const offensive = weighted(off.players, (p) => p.weight * (Math.max(10, p.skills.offensiveBoard - p.wear + (p.physical?.boxOut ?? 0))) ** 2, rng);
    const defensive = weighted(def.players, (p) => p.weight * (Math.max(10, p.skills.defensiveBoard - p.wear + (p.physical?.boxOut ?? 0))) ** 2, rng);
    const crash = off.tactics.reboundingFocus === 'Crash Boards' ? .055 : off.tactics.reboundingFocus === 'Get Back' ? -.045 : 0;
    const chance = clamp((trip.line ? lineBoards : .235) + (offensive.skills.offensiveBoard - defensive.skills.defensiveBoard - offensive.wear + defensive.wear
      + (offensive.physical?.boxOut ?? 0) - (defensive.physical?.boxOut ?? 0)) * .004 * gritSense(version) + (trip.line ? crash / 2 : crash), trip.line ? .04 : .07, .45);
    if (i < 2 && rng() < chance) {
      if (evidence) delete evidence.loss;
      trip.origin = 'again'; trip.rebounder = offensive;
      offensive.line.shooting.oreb++; offensive.line.rebounds++;
      observe?.(`${offensive.line.playerName} grabs the offensive rebound.`, undefined,
        { kind: 'rebound', side: off.end, playerId: offensive.line.playerId, offensive: true });
    } else {
      defensive.line.rebounds++;
      observe?.(`${defensive.line.playerName} takes the defensive rebound.`, undefined,
        { kind: 'rebound', side: def.end, playerId: defensive.line.playerId, offensive: false });
      return 'board';
    }
  }
  return 'board';
}

export function playPossessionPeriod(home: Side, away: Side, rng: Rng, overtime = false, version: PossessionEngineVersion = LATEST_POSSESSION_ENGINE, collectShotQuality = true, window?: MatchWindow, impact?: ImpactOptions, trackSpots = false, trackPlaybook = false, rareHands = true, physicalMatchups = false, rimFinishes = false, resolveOvertimeTie = true): MatchPeriod {
  const h = buildSide('home', home, version, trackSpots, rareHands, physicalMatchups, rimFinishes, window?.personal?.benchOrder.home, window?.personal?.reserve?.home);
  const a = buildSide('away', away, version, trackSpots, rareHands, physicalMatchups, rimFinishes, window?.personal?.benchOrder.away, window?.personal?.reserve?.away);
  const collector = impact ? impactCollector(impact.previous) : undefined;
  const tempo = (pace: TacticalSettings['pace']) => pace === 'Fast' ? 5 : pace === 'Slow' ? -5 : 0;
  const n = window?.possessionsPerSide ?? Math.round((38 + (tempo(h.tactics.pace) + tempo(a.tactics.pace)) / 2) * (overtime ? .25 : 1));
  const playbook: PlaybookReport | undefined = trackPlaybook && version >= 5 ? { home: {}, away: {} } : undefined;
  const configured = (court: Court) => {
    const play = playbookCall(court.tactics.setPlay);
    const pairAvailable = play && playbook && window?.trackOnCourtPair
      ? Boolean(findResolvedPlayPair(play, court.players, ({ line, role, position }) => ({ id: line.playerId, role, position })))
      : undefined;
    return { call: play ?? 'No set play' as const, pairAvailable };
  };
  const hPlan = configured(h), aPlan = configured(a);
  const carried = window?.gameScore ? window.gameScore.home - window.gameScore.away : 0;
  const totals = (court: Court) => court.rows.reduce((sum, p) => sum + p.line.points, 0);
  let origin: Origin = 'start';
  const runTrip = (side: 'home' | 'away', offence: Court, defence: Court, advantage: number, plan: typeof hPlan) => {
    const trip: TripEvidence | undefined = collector || playbook ? {
      points: 0,
      ...(playbook ? { play: { fieldGoals: 0, targetShots: 0, coachFitShots: 0 } } : {}),
    } : undefined;
    const margin = version >= 6 ? carried + totals(h) - totals(a) : 0;
    const sink = window?.observe;
    const observe: PlayObserver | undefined = sink && ((text, score, action) =>
      sink(text, score, action && { ...action, defence: defence.tactics.defensiveStyle }));
    origin = possession(offence, defence, advantage, rng, version, collectShotQuality, origin, observe, trip, window?.fouls ? { counts: window.fouls, end: side === 'home' ? 'away' : 'home', personal: window.personal, collegeFouls: window.collegeFouls, attackersCount: window.attackersCount, penalty: window.penalty } : undefined, side === 'home' ? margin : -margin);
    if (trip) collector?.record(side, trip);
    if (playbook && trip?.play) recordPlayTrip(playbook[side], plan.call,
      trip.points, trip.loss?.kind === 'turnover', trip.play, plan.pairAvailable);
  };
  let turn: 'home' | 'away' = 'home';
  if (version >= 9) {
    turn = window?.first ?? (rng() < .5 ? 'home' : 'away');
    for (let i = window?.trips ?? n * 2; i > 0 && h.players.length && a.players.length; i--) {
      if (turn === 'home') runTrip('home', h, a, window?.neutralVenue ? 0 : HOME_EDGE, window?.personal ? configured(h) : hPlan);
      else runTrip('away', a, h, 0, window?.personal ? configured(a) : aPlan);
      turn = turn === 'home' ? 'away' : 'home';
    }
  } else for (let i = 0; i < n; i++) {
    if (h.players.length && a.players.length) {
      runTrip('home', h, a, window?.neutralVenue ? 0 : .016, window?.personal ? configured(h) : hPlan);
      if (a.players.length && h.players.length) runTrip('away', a, h, 0, window?.personal ? configured(a) : aPlan);
    }
  }

  if (window?.personal) window.personal.finalFive = { home: h.players.map((p) => p.line.playerId), away: a.players.map((p) => p.line.playerId) };
  const score = (court: Court) => court.rows.reduce((sum, p) => sum + p.line.points, 0);
  if (overtime && resolveOvertimeTie && score(h) === score(a)) {
    // Prototype deciding shot, deliberately logged as a made two to reconcile the scoreboard.
    const winner = rng() < .51 ? h : a;
    const finisher = weighted(winner.players, (p) => p.weight * p.skills.finish, rng);
    if (finisher) {
      finisher.line.shooting.zones.rim[0]++;
      finisher.line.shooting.zones.rim[1]++;
      finisher.line.shooting.used++;
      finisher.line.points += 2;
    }
  }
  return { homeScore: score(h), awayScore: score(a), homeBoxScore: h.rows.map(p => p.line), awayBoxScore: a.rows.map(p => p.line), ...(version >= 9 && window?.first ? { nextBall: turn } : {}),
    ...(playbook ? { playbook } : {}),
    ...(collector ? { impact: collector.ledger, ...(window && collector.pending ? { nextImpactLoss: collector.pending } : {}) } : {}) };
}
