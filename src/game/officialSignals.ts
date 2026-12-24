// What a referee's arms and hands do for each call. The shapes follow the published signals of the three rule books the game's
// leagues play by: the FIBA Official Basketball Rules 2026 (appendix A), the NCAA men's rules (appendix VIII) and the NBA's
// playing rules. They only show what the match recorded.

/** Whose rule book a crew works from. */
export type Code = 'world' | 'college' | 'pro';
export type Contact = 'hands' | 'blocking' | 'pushing' | 'holding' | 'checking' | /** An attacker with the ball running into a defender. */ 'charging';
export type Call = { name: 'ball' | 'chop' | 'stop' | 'foul' | 'attempt' | 'three' | 'two' | 'spot' | 'substitution' | 'beckon' | 'timeout' | 'bonus' | /** College only: the basket stands although a foul was called. */ 'counts' }
  /** The number of free throws: shown at once, to the table, by the Lead to the players and by the Centre. */
  | { name: 'award' | 'throws' | 'passive'; count: number }
  /** One step of a player's number. A hand turned round shows tens. */
  | { name: 'number'; right: number | 'fist'; left?: number; turned?: boolean; value: string }
  | { name: 'contact'; kind: Contact }
  /** Which way play goes next, +1 or -1 along the court. */
  | { name: 'direction'; toward: 1 | -1; /** The side that had the ball keeps it. */ kept?: boolean; /** The attackers' own foul: a closed fist, under the world's rules. */ fist?: boolean };

type Vec = [number, number, number];
/** How far each finger is folded, thumb first, 0 straight to 1 closed, and how far they are spread. */
export type Hand = { fold: [number, number, number, number, number]; spread: number };
/** The ways an upper arm, a forearm and a palm face, on a body whose left is +x, up +y and front +z. `wrist` bends the hand towards its palm. */
export type Arm = { upper: Vec; lower: Vec; palm: Vec; hand: Hand; wrist: number };
export type Arms = { left?: Arm; right?: Arm };

const show = (thumb: number, index: number, middle: number, ring: number, little: number, spread = .5): Hand => ({ fold: [1 - thumb, 1 - index, 1 - middle, 1 - ring, 1 - little], spread });
const together = show(1, 1, 1, 1, 1, 0), fist = show(0, 0, 0, 0, 0, 0), pointing = show(0, 1, 0, 0, 0, 0);
/** A number on one hand. The world's three is thumb, index and middle finger. In America it is the three middle ones. */
export const fingers = (count: number, code: Code): Hand => [show(0, .35, .35, .35, .35, 0), show(0, 1, 0, 0, 0), show(0, 1, 1, 0, 0), code === 'world' ? show(1, 1, 1, 0, 0) : show(0, 1, 1, 1, 0),
  show(0, 1, 1, 1, 1), show(1, 1, 1, 1, 1, 1)][count];

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (t: number, from: number, to: number) => { const p = clamp((t - from) / (to - from)); return p * p * (3 - 2 * p); };
const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** There and back, once every `every` seconds. */
const beat = (gone: number, every: number) => .5 - .5 * Math.cos(gone / every * Math.PI * 2);

const front: Vec = [0, 0, 1], back: Vec = [0, 0, -1], floor: Vec = [0, -1, 0], inward: Vec = [-1, 0, 0];
/** Arms are written for either side: x points away from the body. */
const arm = (upper: Vec, lower: Vec, palm: Vec, hand: Hand, wrist = 0): Arm => ({ upper, lower, palm, hand, wrist });
const raised = (hand: Hand, palm = front) => arm([.2, 1, .08], [-.04, 1, .1], palm, hand);
const shoulder = (hand: Hand, palm = front) => arm([.52, -.72, .4], [.1, 1, .22], palm, hand);
const aside = (hand: Hand) => arm([1, .02, .12], [1, .06, .12], floor, hand);

/** The arms for a call, `gone` seconds after it began. `ahead` is the way along the court towards +x, seen from the referee's own body. */
export function armsFor(call: Call, code: Code, gone: number, ahead: Vec): Arms {
  const mirror = (one: Arm): Arm => ({ ...one, upper: [-one.upper[0], one.upper[1], one.upper[2]], lower: [-one.lower[0], one.lower[1], one.lower[2]], palm: [-one.palm[0], one.palm[1], one.palm[2]] });
  const right = (one: Arm): Arms => ({ right: mirror(one) }), both = (one: Arm): Arms => ({ left: one, right: mirror(one) }), pair = (left: Arm, one: Arm): Arms => ({ left, right: mirror(one) });
  switch (call.name) {
    case 'stop': return right(raised(together));
    case 'foul': return right(raised(fist));
    case 'chop': {
      const down = ease(gone, .3, .55);
      return right(arm(mix([.2, 1, .1], [.12, -.35, 1], down), mix([0, 1, .1], [0, -.25, 1], down), mix(front, inward, down), together));
    }
    case 'attempt': return right(code === 'world' ? arm([.6, .75, .1], [.02, 1, .1], front, fingers(3, code))
      : arm([.62, .8, .1], [.2, 1, .1], front, code === 'pro' ? show(1, 1, 1, 1, 1, .6) : fingers(3, code)));
    case 'three': return both(arm([.52, .85, .08], [.02, 1, .08], code === 'world' ? front : inward, code === 'world' ? fingers(3, code) : together));
    // Two fingers dropped from the wrist, like a flag.
    case 'two': return right(arm([.88, -.3, .25], [.05, 1, .16], front, fingers(2, code), 1.25 * beat(gone, .5)));
    case 'direction': {
      const way = ahead.map(n => n * call.toward) as Vec, point: Arm = { upper: [way[0], way[1] + .02, way[2]], lower: [way[0], way[1] + .05, way[2]], palm: floor, hand: call.fist ? fist : pointing, wrist: 0 };
      return way[0] > 0 ? { left: point } : { right: point };
    }
    case 'spot': return right(arm([.6, -.8, .2], [.5, -.85, .25], back, pointing));
    case 'award': return right(code === 'college' ? aside(fingers(call.count, code)) : arm([.62, .5, .25], [.45, .9, .15], front, fingers(call.count, code)));
    case 'bonus': return both(aside(pointing));
    // The fist comes down from above the head and the hand hangs from the wrist.
    case 'counts': {
      const down = ease(gone, .25, .5);
      return right(arm(mix([.2, 1, .1], [.5, .1, .85], down), mix([-.04, 1, .1], [-.05, -.3, 1], down), mix(front, floor, down), down < .5 ? fist : together, 1.1 * down));
    }
    case 'number': {
      const palm = call.turned ? back : front, one = shoulder(call.right === 'fist' ? fist : fingers(call.right, code), palm);
      return call.left === undefined ? right(one) : pair(shoulder(fingers(call.left, code), palm), one);
    }
    case 'contact': return contact(call.kind, gone);
    case 'substitution': return pair(arm([.12, -.7, .62], [-.82, .72, .34], back, together), arm([.12, -.62, .72], [-.82, .72, .3], back, together));
    // A flat hand on top of one finger, in front of the chest. In America both hands stay open.
    case 'timeout': return pair(arm([.3, -.72, .56], [-.7, .42, .5], floor, together), arm([.16, -.8, .5], [-.36, .5, .8], inward, code === 'world' ? pointing : together));
    case 'beckon': {
      const pull = beat(gone, .7);
      return right(arm([.5, -.5, .62], mix([.1, .3, 1], [-.08, 1, .12], pull), mix([0, .6, -.6], back, pull), together, .35 * pull));
    }
    case 'throws': return right(arm([.12, -.06, 1], [.02, .03, 1], floor, fingers(call.count, code)));
    case 'passive': return call.count === 1 ? right(shoulderHigh(pointing)) : both(shoulderHigh(call.count === 2 ? together : fingers(3, code)));
    case 'ball': return {};
  }
  function contact(kind: Contact, time: number): Arms {
    switch (kind) {
      case 'charging': {
        // A hand behind the head in college, a punch in the professional game, a fist into the palm everywhere else.
        if (code === 'college') return right(arm([.86, .4, -.16], [-.84, .28, -.5], front, together));
        const punch = beat(time, .62);
        if (code === 'pro') return right(arm(mix([.3, -.8, .2], [.06, .02, 1], punch), mix([-.05, .3, 1], [0, .02, 1], punch), floor, fist));
        return pair(arm([.2, -.72, .58], [-.66, .26, .74], inward, together), arm(mix([.62, -.7, .1], [.26, -.72, .56], punch), mix([-.1, .32, .94], [-.8, .24, .62], punch), inward, fist));
      }
      // Hands on hips.
      case 'blocking': return both(arm([.86, -.62, -.2], [-.72, -.62, .3], inward, show(.7, .7, .7, .7, .7, 0), -.5));
      case 'pushing': {
        const push = beat(time, .62);
        return both(arm(mix([.35, -.85, .1], [.12, -.18, 1], push), mix([-.05, .45, 1], [0, .12, 1], push), front, together, -1.15));
      }
      // One hand closes round the other wrist.
      case 'holding': return pair(arm([.1, -.72, .62], [-.42, .1, .9], floor, fist), arm([.3, -.66, .62], [-.78, .02, .66], floor, show(.4, .3, .3, .3, .3, 0)));
      case 'checking': {
        const push = beat(time, .62);
        return pair(arm(mix([.22, -.8, .4], [.12, -.3, .95], push), mix([-.2, .35, 1], [-.12, .15, 1], push), front, together, -1.15), arm(mix([.3, -.85, .3], [.3, -.42, .85], push), mix([-.75, .2, .75], [-.62, .05, .85], push), floor, show(.4, .3, .3, .3, .3, 0)));
      }
      // One hand strikes the other wrist.
      case 'hands': {
        const strike = beat(time, .5);
        return pair(arm([.16, -.92, .3], [-.42, -.5, .72], floor, fist), arm([.3, -.72, .55], mix([-.5, .25, .8], [-.62, -.34, .72], strike), inward, together));
      }
    }
  }
}
const shoulderHigh = (hand: Hand) => arm([.92, -.15, .15], [.04, 1, .08], front, hand);

/** A player's number as the hands show it, one step after another. */
export function numberSteps(number: string, code: Code): Extract<Call, { name: 'number' }>[] {
  const value = Number(number), step = (right: number | 'fist', left?: number, turned?: boolean) => ({ name: 'number' as const, right, left, turned, value: number });
  const digit = (n: number, turned?: boolean) => n > 5 ? step(5, n - 5, turned) : step(n, undefined, turned);
  if (number === '00') return [step(0, 0)];
  if (!Number.isInteger(value) || value < 0 || value > 99) return [];
  const tens = Math.floor(value / 10), units = value % 10;
  if (code === 'world') return value <= 5 ? [step(value)] : value <= 10 ? [step(5, value - 5)] : value <= 15 ? [step('fist', value - 10)] : [digit(tens, true), digit(units)];
  // In America the right hand gives the tens and the left the units, together where five fingers are enough.
  return value < 10 ? [digit(value)] : tens <= 5 && units <= 5 ? [step(tens, units)] : [digit(tens), digit(units)];
}

const throws = ['', 'One free throw', 'Two free throws', 'Three free throws'];
/** The call in words, for the flat court and for anyone who does not know the signals. The kind of contact is not in the recording, so it is never put into words, unless it was the attacker's own foul. */
export function callText(call: Call): string | undefined {
  switch (call.name) {
    case 'attempt': return 'Three-point attempt';
    case 'three': return 'Three points';
    case 'two': return 'Two points';
    case 'stop': return 'Whistle';
    case 'foul': return 'Foul';
    case 'number': return `Foul: number ${call.value}`;
    case 'award': case 'throws': case 'passive': return throws[call.count];
    case 'bonus': return 'Bonus free throw';
    case 'counts': return 'The basket counts';
    case 'spot': return 'Throw-in';
    case 'direction': return call.kept ? 'Throw-in' : 'Other way';
    case 'substitution': case 'beckon': return 'Substitution';
    case 'contact': return call.kind === 'charging' ? 'Offensive foul' : undefined;
    case 'timeout': return 'Timeout';
    case 'chop': return 'Clock on';
  }
}
