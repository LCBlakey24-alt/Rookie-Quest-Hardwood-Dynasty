import type { Competition } from '../data/competitions';

// What is painted on the floor, from each rule book: FIBA's for most of the world, the American professional book for the NABL
// and the college book for the college game. Sizes are in metres. Everything at one end is measured from the endline, the ring
// or the sideline, so it is the size the book says. Every league shares one 28 by 15 metre floor, so on the two American
// courts, which are really 65 cm longer, only the bare middle is shorter than it should be.

const foot = .3048, inch = foot / 12;
/** A mark on the outside of the lane: how far from the endline it starts, how wide it is and how far it sticks out. */
type Mark = readonly [from: number, wide: number, deep: number];
export type Lines = {
  /** Centre of the ring to the outside of the arc. */
  arc: number;
  /** Inside of the sideline to the outside of the straight part. */
  corner: number;
  lane: { wide: number; long: number; marks: readonly Mark[] };
  /** The three places beside the lane at a free throw, nearest the ring first, and how many players may stand in them. */
  places: readonly [number, number, number]; crowd: 5 | 6;
  /** The half circle round the free-throw line, to its outside. `dashed` is the half inside the lane. */
  halo: number; dashed?: true;
  /** The arc under the ring where a defender cannot draw a charge: its size, and where its straight ends stop. */
  charge: number; board: number;
  /** One circle or two, to their outsides. */
  circles: readonly number[];
  /** Short lines across a sideline: how far from the endline, how far they reach in and out, and on which side. */
  ticks: readonly { at: number; inside: number; outside: number; side?: 'table' | 'far' }[];
  /** Short lines on the endline, this far either side of the lane and this long. */
  posts?: { from: number; long: number };
  /** Short lines inside the free-throw half circle: how far from the endline, how far in from the lane, how long. */
  elbows?: { at: number; from: number; long: number };
  /** How far the halfway line runs past the sidelines. */
  halfway: number;
};

const edge = .78;
const world: Lines = {
  arc: 6.75, corner: .9, halo: 1.8, charge: 1.3, board: 1.2, circles: [1.8], halfway: .15,
  lane: { wide: 4.9, long: 5.8, marks: [[1.75, .05, .1], [2.65, .4, .1], [3.9, .05, .1], [4.8, .05, .1]] },
  places: [2.09, 3.42, 4.74], crowd: 5,
  // The throw-in lines, and the end of each bench area five metres from halfway.
  ticks: [{ at: 8.325, inside: 0, outside: .15 }, { at: 9, inside: 0, outside: edge, side: 'table' }],
};
const pro: Lines = {
  arc: 23.75 * foot, corner: 3 * foot, halo: 6 * foot, dashed: true, charge: 4 * foot + 2 * inch, board: 4 * foot, circles: [6 * foot, 2 * foot + 2 * inch], halfway: 0,
  lane: { wide: 16 * foot, long: 19 * foot, marks: [7, 8, 11, 14].map(at => [at * foot, 2 * inch, 6 * inch] as const) },
  places: [5.1 * foot, 9.5 * foot, 13.85 * foot], crowd: 5,
  // Twenty-eight feet from the endline, then the box where a substitute waits.
  ticks: [{ at: 28 * foot, inside: 3 * foot, outside: 0 }, { at: 14 - 4 * foot, inside: 0, outside: edge, side: 'table' }],
  posts: { from: 3 * foot, long: 6 * inch }, elbows: { at: 13 * foot, from: 3 * foot, long: 6 * inch },
};
const college: Lines = {
  arc: 22 * foot + 1.75 * inch, corner: 40.125 * inch, halo: 6 * foot, charge: 4 * foot + 2 * inch, board: 4 * foot, circles: [6 * foot], halfway: 0,
  lane: { wide: 12 * foot, long: 19 * foot, marks: [[7 * foot, foot, 8 * inch], ...[11, 14, 17].map(at => [at * foot, 2 * inch, 8 * inch] as const)] },
  // The places below the block stay empty.
  places: [8.15 * foot, 12.5 * foot, 16.85 * foot], crowd: 6,
  // The end of the bench, the end of the coach's box, and the small mark opposite.
  ticks: [{ at: 28 * foot, inside: 3 * foot, outside: edge, side: 'table' }, { at: 38 * foot, inside: 0, outside: 2 * foot, side: 'table' }, { at: 28 * foot, inside: 0, outside: 2 * inch, side: 'far' }],
  posts: { from: 3 * foot, long: foot },
};
export const linesFor = (competition: Competition): Lines => competition === 'NABL' ? pro : competition === 'college' ? college : world;

/** The court drawing's own units. */
export const perMetre = 928 / 28;
const left = 36, top = 26, bottom = 520, middle = 273, ring = 88, half = 500, line = 2;
const n = (value: number) => String(Math.round(value * 100) / 100);
/** Everything painted at the left-hand end, and across the middle, as paths. The other end is the same thing turned round.
 * `strokes` and `dashes` are lines five centimetres wide or so, whose outsides are where the book puts them. */
export function paintedLines(lines: Lines) {
  const u = perMetre, inset = line / 2, across = lines.lane.wide / 2 * u, deep = left + lines.lane.long * u;
  const reach = lines.arc * u - inset, corner = top + lines.corner * u + inset, rise = middle - corner, bend = ring + Math.sqrt(reach * reach - rise * rise);
  const arc = `M${left} ${n(corner)}H${n(bend)}A${n(reach)} ${n(reach)} 0 0 1 ${n(bend)} ${n(2 * middle - corner)}H${left}`;
  const lane = `M${left} ${n(middle - across + inset)}H${n(deep - inset)}V${n(middle + across - inset)}H${left}`;
  const halo = lines.halo * u - inset, rim = lines.charge * u - inset, stop = left + lines.board * u, spot = deep - inset;
  const twice = (draw: (y: number, out: number) => string) => draw(middle - across, -1) + draw(middle + across, 1);
  const small = [
    `M${n(spot)} ${n(middle - halo)}a${n(halo)} ${n(halo)} 0 0 1 0 ${n(2 * halo)}`,
    `M${n(stop)} ${n(middle - rim)}H${ring}a${n(rim)} ${n(rim)} 0 1 1 0 ${n(2 * rim)}H${n(stop)}`,
    lines.posts ? twice((y, out) => `M${left} ${n(y + out * lines.posts!.from * u)}h${n(lines.posts!.long * u)}`) : '',
    lines.elbows ? twice((y, out) => `M${n(left + lines.elbows!.at * u)} ${n(y - out * lines.elbows!.from * u)}v${n(-out * lines.elbows!.long * u)}`) : '',
  ].join('');
  const marks = lines.lane.marks.map(([from, wide, out]) => twice((y, way) => `M${n(left + from * u)} ${n(y)}h${n(Math.max(line, wide * u))}v${n(way * out * u)}h${n(-Math.max(line, wide * u))}Z`)).join('');
  // The scorer's table is on the far side, at the top of the drawing. The bench and table marks belong there.
  const ticks = lines.ticks.map(({ at, inside, outside, side }) => {
    const x = n(left + at * u - inset), run = (y: number, out: number) => `M${x} ${n(y - out * inside * u)}V${n(y + out * outside * u)}`;
    return (side === 'far' ? '' : run(top, -1)) + (side === 'table' ? '' : run(bottom, 1));
  }).join('');
  return {
    arc, lane, small, marks, ticks, inside: arc + 'Z', paint: lane + 'Z',
    /** The half circle outside the lane, and the lane itself as a box, for a club's own paint. */
    crown: `M${n(spot)} ${n(middle - halo)}a${n(halo)} ${n(halo)} 0 0 1 0 ${n(2 * halo)}Z`,
    box: { x: left, y: middle - across, width: deep - left, height: 2 * across },
    dashes: lines.dashed ? `M${n(spot)} ${n(middle - halo)}a${n(halo)} ${n(halo)} 0 0 0 0 ${n(2 * halo)}` : '',
    // Fifteen and a half inches of paint and the same of wood.
    dash: n(15.5 * inch * u),
    halfway: `M${half} ${n(top - lines.halfway * u)}V${n(bottom + lines.halfway * u)}`,
    circles: lines.circles.map(size => size * u - inset),
  };
}
/** Whether a place, in the drawing's units and attacking the right-hand ring, is worth three on this floor. */
export function beyondArc(lines: Lines, x: number, y: number) {
  return Math.abs(y - middle) > middle - top - lines.corner * perMetre || Math.hypot(1000 - x - ring, y - middle) > lines.arc * perMetre;
}
