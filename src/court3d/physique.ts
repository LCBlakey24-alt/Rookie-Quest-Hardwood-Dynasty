import type { Physical } from '../game/physicalProfile';

// Fits the shared two-metre figure to one player's own measurements, so the body on the court is the body on their profile:
// the same height, the same fingertip-to-fingertip span, the same standing reach and the same weight. Lengths here are
// shares of the figure's own. Nothing in this file is read by the match simulation.

export type Shape = 'power' | 'thin' | 'soft' | 'cut' | 'mass' | 'defined';
export type Physique = {
  /** Metres in the hall for each metre of the figure. */
  scale: number;
  shoulder: number; upper: number; fore: number; hand: number; trunk: number; leg: number; head: number;
  /** How far the collarbone tips up, in radians, to put the fingertips of a raised arm at the player's standing reach. */
  raise: number;
  /** Shares of the figure's other bodies, and of the muscles that stand out on it. */
  build: Record<Shape, number>;
};
/** What a tape measure and a scale say about the figure itself, in metres and litres. */
export type Figure = {
  at: (joint: 'thighL' | 'kneeL' | 'ankleL' | 'neck' | 'head' | 'clavicleL' | 'shoulderL' | 'elbowL' | 'wristL') => readonly [number, number, number];
  crown: number; sole: number; hand: number; litres: Record<'base' | Exclude<Shape, 'defined'>, number>;
};
export type Measured = Pick<Physical, 'height' | 'wingspan' | 'reach' | 'weight' | 'handSpan'> & { strength: number };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
/** The chin-to-crown height drawn on the figure. */
const drawnHead = .233;
/** Kilograms a litre for a lean athlete standing with air in the lungs. */
const density = 1.04;

/** A body between average and full muscle (0 to 1) carrying little to plenty of spare weight (0 to 1), as shares of the figure's shapes. */
function mixture(muscle: number, spare: number): Omit<Record<Shape, number>, 'defined'> {
  const far = Math.abs(spare * 2 - 1), middle = 1 - far, plain = (1 - muscle) * middle, low = spare < .5 ? far : 0, high = spare < .5 ? 0 : far;
  // The figure as drawn sits halfway between average and full muscle, so an average body is the figure less the full one.
  return { power: muscle * middle - plain, thin: (1 - muscle) * low, cut: muscle * low, soft: (1 - muscle) * high, mass: muscle * high };
}
/** Beyond its corners the mixture carries on in a straight line, so nobody's weight is out of reach. */
function stretched(muscle: number, spare: number) {
  const edge = clamp(spare, 0, 1), body = mixture(muscle, edge), over = spare - edge;
  if (!over) return body;
  const inner = mixture(muscle, edge ? .75 : .25);
  for (const name of Object.keys(body) as (keyof typeof body)[]) body[name] += (body[name] - inner[name]) * Math.abs(over) * 4;
  return body;
}
const volume = (litres: Figure['litres'], body: ReturnType<typeof mixture>) =>
  Object.entries(body).reduce((sum, [name, share]) => sum + share * (litres[name as keyof typeof body] - litres.base), litres.base);

/** Muscle follows the strength rating. Then spare weight is added until the body weighs what the player does. */
export function buildFor({ height, weight, strength }: Measured, litres: Figure['litres']): Physique['build'] {
  const target = weight / density / (height / 200) ** 3, wanted = clamp((strength - 42) / 46, 0, 1);
  const spareFor = (muscle: number) => {
    let low = -.4, high = 1.2;
    for (let i = 0; i < 24; i++) { const middle = (low + high) / 2; if (volume(litres, stretched(muscle, middle)) < target) low = middle; else high = middle; }
    return (low + high) / 2;
  };
  // Nobody plays at this level with much spare weight, so a heavy player who rates low for strength still carries muscle.
  let muscle = wanted;
  while (muscle < 1 && spareFor(muscle) > .82) muscle = Math.min(1, muscle + .05);
  const spare = spareFor(muscle);
  return { ...stretched(muscle, spare), defined: clamp(.42 + .7 * muscle - .8 * (spare - .5), .2, 1.3) - 1 };
}

export function physiqueOf(measured: Measured, figure: Figure): Physique {
  const { height, wingspan, reach, handSpan } = measured, scale = height / 200, { at } = figure;
  /** Centimetres on the player as metres on the figure. */
  const on = (cm: number) => cm / 100 / scale;
  const gap = (a: Parameters<Figure['at']>[0], b: Parameters<Figure['at']>[0]) => Math.hypot(...[0, 1, 2].map(i => at(a)[i] - at(b)[i]));
  const thigh = gap('thighL', 'kneeL'), shin = gap('kneeL', 'ankleL'), arm = gap('shoulderL', 'elbowL'), forearm = gap('elbowL', 'wristL');

  // Heads hardly grow with height: a tall player's looks small and a short player's large. The rest of the height is shared
  // between legs and trunk, a little more of it to the legs of the tallest.
  const head = on(23.2 + (height - 175.6) * .045) / drawnHead, leggy = 1 + .25 * (height / 198 - 1);
  const ankle = at('ankleL')[1] - figure.sole, top = figure.crown - at('head')[1];
  const trunk = (2 - ankle - top * head) / ((thigh + shin) * leggy + at('head')[1] - at('thighL')[1]), leg = trunk * leggy;

  // Hand length by height and span is a fit to 194 players measured at the 2016 to 2018 NBA combines. A player's own hand
  // span then makes it larger or smaller. What is left of the span is arm, more of it in the forearm, and a little shoulder.
  const palm = on(.0835 * height + .105 * (wingspan - height) + 4.43 + .45 * (handSpan - 21 - (height - 190) * .1));
  const over = on(wingspan / 2) - at('shoulderL')[0] - arm - forearm - palm;
  const wide = at('shoulderL')[0] - at('clavicleL')[0], shoulder = 1 + .12 * over / wide, upper = 1 + .42 * over / arm, fore = 1 + .46 * over / forearm;

  // Standing reach settles how far the shoulder lifts under a raised arm.
  const across = wide * shoulder, rise = (at('shoulderL')[1] - at('clavicleL')[1]) * trunk, collar = (thigh + shin) * leg + ankle + (at('clavicleL')[1] - at('thighL')[1]) * trunk;
  const needed = on(reach) - arm * upper - forearm * fore - palm - collar, bone = Math.hypot(across, rise);
  const raise = clamp(Math.asin(clamp(needed / bone, -.95, .95)) - Math.atan2(rise, across), 0, 1.1);
  return { scale, shoulder, upper, fore, hand: palm / figure.hand, trunk, leg, head, raise, build: buildFor(measured, figure.litres) };
}
