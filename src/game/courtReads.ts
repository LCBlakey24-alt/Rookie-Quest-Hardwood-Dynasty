import type { Position } from '../types/basketball';
import { courtPlan, courtPlanIds, parts, type CourtPlan, type CourtPlanId, type Look, type Opening, type Option, type Part, type RecordedPlay, type Situation } from './courtActions';
import { shotZones, type OffensiveRole, type PlayerSkills, type ShotZone } from './playerSkills';
import { offensiveRotation, validPlayFrequency, type SetPlay, type TacticalSettings } from './tactics';
import { playNotes } from './playbook';
import { tendencyChoiceWeight, type CourtTendencies } from './courtTendencies';

// How a team decides what to run and how five basketball brains carry it out. The match engine calls these once a trip and
// records the answers; the court only ever draws what was recorded. Basketball IQ never makes a shot go in by itself. It
// decides whether a player sees what the defence has given away, whether they can leave the drawn play for something
// better, and whether the players guarding them turn up on time.

type Rng = () => number;
/** What these rules need to know about a player who is on the floor. */
export type Mind = { id: string; position: Position; role: OffensiveRole; iq: number; skills: PlayerSkills; tendencies?: CourtTendencies };
export type Cast<T extends Mind = Mind> = Record<Part, T>;
/** How the ball came to this team. `start` is a new minute, when nobody told the engine what came before. */
export type Origin = 'start' | 'basket' | 'board' | 'steal' | 'loose' | 'whistle' | 'again';

/** The rating at which a player reads the game as well as a normal professional. */
export const plainIq = 78;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / (list.length || 1);
export const teamIq = (players: readonly Mind[]) => mean(players.map(player => player.iq));

function pick<T>(items: readonly T[], weight: (item: T) => number, rng: Rng): T {
  const weights = items.map(item => Math.max(0, weight(item)));
  let left = rng() * weights.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < items.length; i++) { left -= weights[i]; if (left < 0) return items[i]; }
  return items[items.length - 1];
}

const size: Record<Position, number> = { C: 3, PF: 1.9, SF: .45, SG: .12, PG: .08 };
const order: Record<Position, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };

/** Hands out the other four jobs. A screener should be big, a corner should be able to shoot, and the first shooter is whoever the team looks for. */
export function castPlay<T extends Mind>(lead: T, five: readonly T[], usage: (player: T) => number, rng: Rng, rebounder?: T): Cast<T> {
  const left = five.filter(player => player !== lead && player !== rebounder);
  const take = (weight: (player: T) => number) => { const chosen = pick(left, weight, rng); left.splice(left.indexOf(chosen), 1); return chosen; };
  const big = rebounder && rebounder !== lead ? rebounder : take(({ position, role }) => size[position] ** 2 * (role === 'Roll Big' ? 1.8 : role === 'Corner Spacer' ? .7 : 1));
  const corner = take(({ skills, role }) => clamp((skills.corner - 48) / 22, .15, 2) ** 2 * (role === 'Corner Spacer' ? 2.4 : 1));
  const wing = take(player => usage(player) * (player.position === 'C' ? .35 : player.position === 'PF' ? .7 : 1));
  return { lead, big, corner, wing, link: left[0] };
}

/** Who starts on whom: like against like, from the smallest guard to the tallest big. */
export function matchUps<T extends Mind>(cast: Cast<T>, defence: readonly T[]): Cast<T> {
  const attackers = [...parts].sort((a, b) => order[cast[a].position] - order[cast[b].position]);
  const guards = [...defence].sort((a, b) => order[a.position] - order[b.position]);
  return Object.fromEntries(attackers.map((part, i) => [part, guards[i]])) as Cast<T>;
}

/** How a trip up the floor begins, from how the ball was won and how the two teams want to play. */
export function chooseSituation(origin: Origin, attack: TacticalSettings, defence: TacticalSettings, rng: Rng): Situation {
  const roll = rng();
  if (origin === 'again') return 'again';
  const base = { start: .08, basket: .03, board: .13, steal: .46, loose: .18, whistle: 0 }[origin];
  const eager = (attack.offensiveFocus === 'Transition' ? .07 : 0) + (attack.pace === 'Fast' ? .03 : attack.pace === 'Slow' ? -.05 : 0) + (attack.setPlay === 'Early Outlet' ? .16 : 0)
    + (defence.reboundingFocus === 'Get Back' ? -.05 : defence.reboundingFocus === 'Crash Boards' ? .03 : 0);
  const run = base ? clamp(base + eager * (origin === 'basket' ? .4 : 1), 0, .7) : 0;
  return roll < run ? 'break' : roll < run + (attack.pace === 'Fast' ? .3 : attack.pace === 'Slow' ? .08 : .2) ? 'early' : 'set';
}

const share = (rating: number, from: number, span: number) => clamp((rating - from) / span, .2, 1.9);
const called: Record<SetPlay, Partial<Record<CourtPlanId, number>>> = {
  'Corner Kickout': { driveAndKick: 4, highPickAndRoll: 1.5, horns: 1.5, zoneOverload: 1.6, zoneFlash: 1.3 },
  'High Pick-and-Roll': { highPickAndRoll: 4.5, sidePickAndRoll: 2, horns: 2 },
  'Early Outlet': { giveAndGo: 1.4, handOff: 1.3, flareScreen: 1.2 },
  'Side Pick-and-Roll': {sidePickAndRoll:5, highPickAndRoll:1.3},
  'Pick-and-Pop': {pickAndPop:6, horns:1.4},
  'Dribble Hand-off': {handOff:5, backdoor:1.3},
  'Give-and-Go': {giveAndGo:5, backdoor:1.3},
  'Pin-down': {pinDown:5, flareScreen:1.3},
  'Flare Screen': {flareScreen:6, pinDown:1.3},
  'Backdoor Cut': {backdoor:6, giveAndGo:1.2},
  'Post Split': {postUp:5, horns:1.3},
  'Isolation': {isolation:5},
  'Horns': {horns:5, highPickAndRoll:1.3},
  'Zone Flash': {zoneFlash:5},
  'Zone Overload': {zoneOverload:5},
  'Press Break': {pressBreak:5},
  'Spain Pick-and-Roll': {spainPickAndRoll:5}, 'Double Drag': {doubleDrag:5}, 'Stagger Screens': {staggerScreen:5}, 'High-Low Post': {highLow:5}, 'Hammer': {hammer:5},
  'Chicago Action':{chicagoAction:5},'Iverson Cut':{iversonCut:5},'Pistol':{pistolAction:5},'Ghost Screen':{ghostScreen:5},'UCLA Cut':{uclaCut:5},'Wedge Screen':{wedgeScreen:5},
};
const focus: Record<TacticalSettings['offensiveFocus'], Partial<Record<CourtPlanId, number>>> = {
  Inside: { postUp: 2.2, giveAndGo: 1.3, backdoor: 1.4, flareScreen: .5, pickAndPop: .6 },
  Balanced: {},
  'Three-Point Heavy': { flareScreen: 1.8, pinDown: 1.5, pickAndPop: 1.5, driveAndKick: 1.5, postUp: .5 },
  Transition: { handOff: 1.2, giveAndGo: 1.2, postUp: .8 },
};
/** Plays built on a screen for the ball or a post give a zone nothing to defend; cutting and driving the gaps still works. */
const zoned: Partial<Record<CourtPlanId, number>> = { highPickAndRoll: .35, sidePickAndRoll: .15, pickAndPop: .3, handOff: .2, giveAndGo: .3, pinDown: .2, flareScreen: .35, backdoor: .3, postUp: .45, isolation: .1, driveAndKick: .8, horns: .3 };

function planWeight(id: CourtPlanId, plan: CourtPlan, cast: Cast, attack: TacticalSettings, defence: TacticalSettings['defensiveStyle'], call?: SetPlay) {
  if (plan.against && !plan.against.includes(defence)) return 0;
  const { lead, big, wing, corner } = cast;
  const fit = id === 'pickAndPop' ? share(big.skills.above, 48, 18) ** 2
    : id === 'postUp' ? share((big.skills.paint + big.skills.finish) / 2, 52, 24)
    : id === 'isolation' ? share((lead.skills.handle + lead.skills.finish) / 2, 54, 22)
    : id === 'backdoor' || id === 'handOff' ? share(big.skills.pass, 40, 26)
    : id === 'pinDown' || id === 'flareScreen' ? share(wing.skills.above, 52, 20)
    : id === 'highPickAndRoll' || id === 'sidePickAndRoll' ? share(lead.skills.handle, 48, 26) * (big.role === 'Roll Big' ? 1.25 : 1)
    : id === 'driveAndKick' ? share(corner.skills.corner, 52, 20) : 1;
  const usage = attack.usageFocus === 'Star Player' && (id === 'isolation' || id === 'pinDown') ? 1.6 : attack.usageFocus === 'Bigs' && (id === 'postUp' || id === 'horns') ? 1.8
    : attack.usageFocus === 'Guards' && (id === 'highPickAndRoll' || id === 'handOff' || id === 'pinDown') ? 1.2 : 1;
  return (plan.weight || (call && playNotes[call].plan===id ? 5 : 0)) * fit * usage * (focus[attack.offensiveFocus][id] ?? 1) * (call ? called[call][id] ?? 1 : 1) * (defence === 'Zone' && !plan.against ? zoned[id] ?? 1 : 1);
}

/** The play a team runs with these five, against this defence, at this moment. */
export function choosePlan(cast: Cast, when: Situation, attack: TacticalSettings, defence: TacticalSettings['defensiveStyle'], call: SetPlay | undefined, rng: Rng): CourtPlanId {
  const roll = rng();
  if (call && validPlayFrequency(attack.setPlayFrequency)!==undefined && (when==='set'||when==='early')) {
    const id=playNotes[call].plan, plan=courtPlan(id);
    if (id!=='fastBreak' && (!plan.against || plan.against.includes(defence))) return id;
  }
  if (when === 'break') return defence === 'Press' && roll < (call === 'Press Break' ? .85 : .5) ? 'pressBreak' : 'fastBreak';
  if (defence==='Man-to-Man' && (when==='set'||when==='early') && (!call || validPlayFrequency(attack.setPlayFrequency)===undefined)) {
    const system=offensiveRotation(attack.offensiveRotation);
    const motion:Partial<Record<ReturnType<typeof offensiveRotation>,CourtPlanId>>={'5-Out Pass, Cut & Replace':'fiveOutCutFill','5-Out Screen Away':'fiveOutScreenAway','4-Out 1-In Motion':'fourOutMotion','Continuity Ball Screen':'continuityScreen'};
    if(motion[system] && roll < (call ? .5 : .76)) return motion[system]!;
  }
  const usable = courtPlanIds.filter(id => id !== 'fastBreak' && id !== 'putback' && !(when === 'again' && id === 'pressBreak'));
  return pick(usable, id => planWeight(id, courtPlan(id), cast, attack, defence, call), rng);
}

/** A play that was smothered leaves little clock: most teams give the ball to one player, the rest find a quick screen or a gap. */
export const chooseRestart = (rng: Rng): CourtPlanId => pick<CourtPlanId>(['isolation', 'highPickAndRoll', 'driveAndKick'], id => ({ isolation: 6, highPickAndRoll: 3 } as Partial<Record<CourtPlanId, number>>)[id] ?? 2, rng);

export function chooseOpening(plan: CourtPlan, when: Situation, rng: Rng): Opening | undefined {
  const roll = rng();
  if (when !== 'set' || plan.against) return;
  return roll < .3 ? plan.partner ? 'swing' : 'probe' : roll < .55 ? 'through' : roll < .78 ? 'probe' : undefined;
}

/** The chance that a drawn play is smothered and has to be started again. Better brains keep one alive for longer. */
export const stallChance = (attack: number, defence: number) => clamp(.07 + (defence - attack) * .004 + (plainIq - attack) * .0025, .015, .2);
/** The chance that a player sees what the defence has just given away. */
export const readChance = (iq: number, defence: number) => clamp(.6 + (iq - defence) * .011 + (iq - plainIq) * .003, .2, .94);
/** The chance that a team misses an assignment instead of covering the play the way it meant to. */
export const lapse = (defence: number) => clamp(1 + (plainIq - defence) * .065, .25, 2.6);
/** The chance that the last defender gets there too late. A good read moves them; a quick mind makes up the ground. */
export const lateChance = (defender: number, good: boolean) => clamp((good ? .4 : .17) + (plainIq - defender) * .011, .04, .7);

export function chooseLook(plan: CourtPlan, defence: number, rng: Rng): Look {
  const entries = Object.entries(plan.looks) as [Look, number][];
  return pick(entries, ([look, weight]) => weight * (look === 'late' ? lapse(defence) : 1), rng)[0];
}

/** Keeps the league's mix of shots where it was before plays were drawn, when a corner player was only ever one of five. */
const mix: Record<ShotZone, number> = { rim: 1.13, paint: 1.32, mid: 1.42, corner: .56, above: 1.18 };

export type Choice = { option: number; zone: ShotZone; seen: boolean; good: boolean };

/** Reads the defence and picks the shot. `appetite` is how much a player and their tactics want a shot from there. */
export function chooseOption<T extends Mind>(plan: CourtPlan, cast: Cast<T>, look: Look, defence: number, appetite: (player: T, zone: ShotZone, option: Option) => number, rng: Rng): Choice {
  const reader=cast[plan.reader];
  const iq = reader.iq, seen = rng() < readChance(iq, defence);
  // Leaving the script needs somebody who has seen it before.
  const invention = seen ? clamp((iq - 62) / 14, .1, 2) : .1;
  const all = plan.options.flatMap((option, index) => {
    const whole = Object.values(option.zones).reduce((sum, n) => sum + n, 0), good = option.beats.includes(look);
    const sense = seen ? good ? 1 : .16 : good ? .55 : index === 0 ? 1.5 : 1;
    return shotZones.flatMap(zone => option.zones[zone] ? [{ option: index, zone, good, weight: option.weight * option.zones[zone] / whole * sense * (option.improvised ? invention : 1) * mix[zone] * tendencyChoiceWeight(reader.tendencies,index===0,!!option.improvised,option.by===plan.reader) * appetite(cast[option.by], zone, option) }] : []);
  });
  const { option, zone, good } = pick(all, item => item.weight, rng);
  return { option, zone, good, seen };
}

/** What the quality of a decision is worth on the shot that follows, as a share of the makes. Set so an ordinary team against an ordinary team comes out even. */
export const decisionValue = ({ good, look, cover, first }: Pick<RecordedPlay, 'good' | 'look' | 'cover' | 'first'>) =>
  (good ? look === 'late' ? .034 : .021 : -.03) + (cover === 'late' ? .024 : -.013) + (first ? -.02 : 0);
