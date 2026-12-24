import { courtMotifs, motifKeys, readMotif, type CourtMotif } from '../data/courtMotifs';
import type { Team } from '../types/basketball';
import { blend, brightness, clubTheme, contrast } from './clubTheme';
import { hash } from './clubVisuals';

// How a club's own floor is painted. The design belongs to the club: it is worked out from its identity, its nickname and its
// colours, so it is the same every season and needs no place in the save. How much of it a club can afford depends on the court
// level the arena office sells, from bare colours on a community floor to figures stained into patterned boards. The lines are
// never part of it. They come from the league's rule book.

type Club = Pick<Team, 'id' | 'name' | 'city' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor' | 'brand'>;

/** What each court level adds to the one before it. */
export const courtSteps = [
  'The club’s colours, wood stain and figure in two corners', 'A trim line round the surround', 'The figure in all four corners',
  'A two-colour key', 'The figure along the whole surround', 'The figure inlaid in the key', 'Patterned boards',
  'A wreath round the centre circle', 'Large figures stained into the wood', 'Figures inside the three-point line',
] as const;
export const courtLevels = courtSteps.length;

/** The seven board tones of plain maple. */
const maple = ['#c99257', '#d29a5d', '#d7a46a', '#dca971', '#e3b27a', '#e9ba85', '#edbf8a'];
const stains = {
  maple: ['#dca971', 0], honey: ['#c2762a', .34], oak: ['#a98a5e', .5], cherry: ['#a8502f', .34], walnut: ['#6e4526', .5], ash: ['#b3a794', .6],
} as const;
const schemes = ['night', 'bold', 'deep'] as const;
const keys = ['full', 'frame', 'bars', 'halves', 'fade'] as const;
const arcs = ['light', 'dark', 'club'] as const;
const centres = ['disc', 'ring', 'halves'] as const;
const edges = ['slash', 'double', 'blocks'] as const;
const layings = ['herringbone', 'squares', 'chevron'] as const;
const arts = ['sides', 'sweep', 'ring', 'giants'] as const;

export type CourtDesign = {
  motif: CourtMotif; stain: keyof typeof stains; scheme: typeof schemes[number]; key: typeof keys[number]; arc: typeof arcs[number];
  centre: typeof centres[number];
  /** How far the club figure runs along the surround: two corners, four, or all the way. */
  corners: 2 | 4 | 'all';
  /** Each of these is bought with a higher court level. */
  edge?: typeof edges[number]; crown: boolean; inlay: boolean; laying: 'strip' | typeof layings[number]; wreath: boolean;
  art?: typeof arts[number]; arches: boolean;
  colours: {
    boards: readonly string[]; surround: string; key: string; second: string; trim: string; lettering: string;
    /** What the club figure stands on in the surround, and its own colour there. */
    panel: string; figure: string;
    /** What partners' logos stand on. They are drawn for a dark ground. */
    plate: string;
    /** The ground's name on the wood, and the stain the large figures are drawn in. */
    ground: string; stain: string;
  };
};

/** A colour made dark enough to be read against another: white lines on paint, or a name on the boards. */
function deep(colour: string, enough: number, against = '#fff8e5') {
  let shade = colour;
  for (let step = 1; step <= 20 && contrast(against, shade) < enough; step++) shade = blend(colour, '#040a14', step / 20);
  return shade;
}

export function courtDesign(club: Club, level = 1): CourtDesign {
  const has = (from: number) => level >= from;
  const pick = <T,>(part: string, from: readonly T[]) => from[hash(`court-v2:${part}:${club.id}`) % from.length];
  const theme = clubTheme(club), nickname = club.city && club.name.startsWith(club.city) ? club.name.slice(club.city.length).trim() : club.name;
  const stain = pick('stain', Object.keys(stains) as (keyof typeof stains)[]), scheme = pick('scheme', schemes);
  const boards = maple.map(tone => blend(tone, stains[stain][0], stains[stain][1])), wood = boards[3];
  const ink = blend(theme.secondary, '#081424', .76), strong = deep(blend(theme.primary, ink, .22), 3.6);
  const surround = deep(scheme === 'night' ? ink : scheme === 'bold' ? strong : blend(theme.primary, ink, .62), 5.2);
  const key = scheme === 'bold' ? ink : strong;
  // The accent is the club colour made light enough to read. Where it would sink into the surround, the supporting colour is used.
  const edge = has(2) ? pick('edge', edges) : undefined, second = key === ink ? strong : ink, panel = edge !== 'blocks' ? surround : scheme === 'night' ? strong : ink;
  const trim = [theme.accent, theme.trim, '#fff8e5'].find(colour => contrast(colour, surround) >= 2.6)!;
  const figure = [trim, theme.trim, '#fff8e5'].find(colour => contrast(colour, panel) >= 2.6)!;
  return {
    motif: readMotif(nickname) ?? pick('motif', motifKeys), stain, scheme, key: pick('key', keys), arc: pick('arc', arcs), centre: pick('centre', centres),
    corners: has(5) ? 'all' : has(3) ? 4 : 2, edge, crown: has(4), inlay: has(6),
    laying: has(7) ? pick('laying', layings) : 'strip', wreath: has(8), art: has(9) ? pick('art', arts) : undefined, arches: has(10),
    colours: {
      boards, surround, key, second, trim, lettering: '#fff8e5', panel, figure, plate: ink,
      ground: deep(ink, 4.6, wood),
      stain: brightness(wood) > .3 ? '#5a3012' : '#2c1608',
    },
  };
}

/** The floor for a neutral final belongs to nobody, so it is always the same. */
export const neutralCourt: CourtDesign = {
  motif: 'stars', stain: 'maple', scheme: 'night', key: 'full', arc: 'light', centre: 'disc', corners: 4, edge: 'slash', crown: true, inlay: false, laying: 'strip', wreath: true, arches: false,
  colours: { boards: maple, surround: '#0a1730', key: '#304766', second: '#0a1730', trim: '#fdb802', lettering: '#fff8e5', panel: '#0a1730', figure: '#fdb802', plate: '#0a1730', ground: '#0a1730', stain: '#5a3012' },
};
export const motifName = (design: CourtDesign) => courtMotifs[design.motif].name.toLowerCase();
