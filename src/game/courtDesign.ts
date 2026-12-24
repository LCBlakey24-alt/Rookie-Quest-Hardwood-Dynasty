import { courtMotifs, motifKeys, readMotif, type CourtMotif } from '../data/courtMotifs';
import type { Team } from '../types/basketball';
import { blend, brightness, clubTheme, contrast } from './clubTheme';
import { hash } from './clubVisuals';

// How a club's own floor is painted. A new court is bare boards with the lines on them. Every court level the arena office sells
// unlocks more of the design: paint first, then names, stains, figures and patterned boards. Each club has a design of its own,
// worked out from its identity, nickname and colours, and shows as much of it as its level allows. A GM may choose any part
// again from what is unlocked. The lines are never part of a design. They come from the league's rule book.

type Club = Pick<Team, 'id' | 'name' | 'city' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor' | 'brand'>;

/** What each court level unlocks. */
export const courtSteps = [
  'Bare boards and the lines. No paint', 'Paint for the key and your badge at centre court',
  'Paint for the surround, with the names of the club and its home', 'Four more key styles and a painted centre circle',
  'Wood stains and paint for the three-point area', 'Your club figure and an edge line on the surround',
  'Patterned boards, and figures all the way round', 'Figures in the key and a wreath round the centre circle',
  'Large figures stained into the wood', 'Figures inside the three-point line',
] as const;
export const courtLevels = courtSteps.length;

type Option = readonly [name: string, level: number];
/** Every part of a floor a GM can choose, with the court level that unlocks each option. */
export const courtParts = {
  laying: { name: 'Boards', options: { strip: ['Straight', 1], herringbone: ['Herringbone', 7], squares: ['Squares', 7], chevron: ['Chevron', 7] } },
  stain: { name: 'Wood', options: { maple: ['Natural maple', 1], honey: ['Honey', 5], oak: ['Oak', 5], cherry: ['Cherry', 5], walnut: ['Walnut', 5], ash: ['Ash', 5] } },
  surround: { name: 'Surround', options: { bare: ['Bare boards', 1], night: ['Dark', 3], bold: ['Club colour', 3], deep: ['Deep club colour', 3] } },
  edge: { name: 'Edge line', options: { none: ['None', 1], slash: ['Slanted ends', 6], double: ['Double line', 6], blocks: ['Blocks', 6] } },
  figures: { name: 'Figures on the surround', options: { none: ['None', 1], two: ['Two corners', 6], four: ['Four corners', 6], all: ['All the way round', 7] } },
  key: { name: 'Key', options: { bare: ['Bare boards', 1], full: ['One colour', 2], frame: ['Border', 4], bars: ['Stripes', 4], halves: ['Two halves', 4], fade: ['Fade to wood', 4] } },
  detail: { name: 'Key detail', options: { none: ['None', 1], crown: ['Second colour at the top', 8], figure: ['Club figure', 8], both: ['Both', 8] } },
  arc: { name: 'Three-point area', options: { bare: ['Bare boards', 1], light: ['Light stain', 5], dark: ['Dark stain', 5], club: ['Club colour', 5],
    lightFigures: ['Light stain with figures', 10], darkFigures: ['Dark stain with figures', 10], clubFigures: ['Club colour with figures', 10] } },
  centre: { name: 'Centre circle', options: { bare: ['Lines only', 1], badge: ['Club badge', 2], disc: ['Badge on club colour', 4], ring: ['Badge in a ring', 4], halves: ['Badge on two colours', 4],
    discWreath: ['Club colour and wreath', 8], ringWreath: ['Ring and wreath', 8], halvesWreath: ['Two colours and wreath', 8] } },
  art: { name: 'Large figures', options: { none: ['None', 1], sides: ['Along both sides', 9], sweep: ['Across the court', 9], ring: ['In a ring', 9], giants: ['One at each end', 9] } },
} as const satisfies Record<string, { name: string; options: Record<string, Option> }>;
export type CourtPart = keyof typeof courtParts;
export const courtPartKeys = Object.keys(courtParts) as CourtPart[];
type OptionOf<P extends CourtPart> = keyof typeof courtParts[P]['options'];
type Parts = { [P in CourtPart]: OptionOf<P> };
/** What a GM has chosen. A part left out follows the club's own design, and grows with the court level. */
export type CourtChoice = { [P in CourtPart]?: OptionOf<P> } & { motif?: CourtMotif };
/** The club figure can be changed once there is somewhere to paint it. */
export const figureLevel = 6;

/** The level that unlocks an option. */
export const unlockedAt = (part: CourtPart, option = '') => (courtParts[part].options as Record<string, Option>)[option]?.[1] ?? Infinity;

/** A choice as it may be painted: nothing this version does not know, and nothing the court level has not unlocked. */
export function allowedChoice(value: unknown, level: number): CourtChoice | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const given = value as Record<string, unknown>;
  const kept = courtPartKeys.filter(part => typeof given[part] === 'string' && unlockedAt(part, given[part] as string) <= level).map(part => [part, given[part]]);
  if (level >= figureLevel && typeof given.motif === 'string' && Object.hasOwn(courtMotifs, given.motif)) kept.push(['motif', given.motif]);
  return kept.length ? Object.fromEntries(kept) as CourtChoice : undefined;
}

/** The seven board tones of plain maple. */
const maple = ['#c99257', '#d29a5d', '#d7a46a', '#dca971', '#e3b27a', '#e9ba85', '#edbf8a'];
const stains = {
  maple: ['#dca971', 0], honey: ['#c2762a', .34], oak: ['#a98a5e', .5], cherry: ['#a8502f', .34], walnut: ['#6e4526', .5], ash: ['#b3a794', .6],
} as const satisfies Record<OptionOf<'stain'>, readonly [string, number]>;

/** How a club's own design climbs: the best of these its level allows, with its own pick wherever there are several. */
function ownParts(id: string, level: number): Parts {
  const pick = <T,>(part: string, from: readonly T[]) => from[hash(`court-v2:${part}:${id}`) % from.length], has = (from: number) => level >= from;
  const arc = pick('arc', ['light', 'dark', 'club'] as const), centre = pick('centre', ['disc', 'ring', 'halves'] as const);
  return {
    laying: has(7) ? pick('laying', ['herringbone', 'squares', 'chevron'] as const) : 'strip',
    stain: has(5) ? pick('stain', Object.keys(stains) as OptionOf<'stain'>[]) : 'maple',
    surround: has(3) ? pick('scheme', ['night', 'bold', 'deep'] as const) : 'bare',
    edge: has(6) ? pick('edge', ['slash', 'double', 'blocks'] as const) : 'none',
    figures: has(7) ? 'all' : has(6) ? 'four' : 'none',
    key: has(4) ? pick('key', ['full', 'frame', 'bars', 'halves', 'fade'] as const) : has(2) ? 'full' : 'bare',
    detail: has(8) ? 'both' : 'none',
    arc: has(10) ? `${arc}Figures` : has(5) ? arc : 'bare',
    centre: has(8) ? `${centre}Wreath` : has(4) ? centre : has(2) ? 'badge' : 'bare',
    art: has(9) ? pick('art', ['sides', 'sweep', 'ring', 'giants'] as const) : 'none',
  };
}

export type CourtDesign = Parts & {
  motif: CourtMotif;
  /** The names of the club and its home, and partners nobody has a contract with, come with the first painted surround. */
  names: boolean;
  colours: {
    boards: readonly string[]; surround: string; key: string; second: string; lettering: string;
    /** The edge line on the surround, and the club's trim on its darkest paint. */
    trim: string; rim: string;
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

export function courtDesign(club: Club, level = 1, choice?: CourtChoice): CourtDesign {
  const theme = clubTheme(club), nickname = club.city && club.name.startsWith(club.city) ? club.name.slice(club.city.length).trim() : club.name;
  const own = ownParts(club.id, level);
  // A choice counts only while its level is there. A club that moves to a smaller hall falls back to what that hall allows.
  const parts = Object.fromEntries(courtPartKeys.map(part => [part, unlockedAt(part, choice?.[part]) <= level ? choice![part] : own[part]])) as Parts;
  const boards = maple.map(tone => blend(tone, stains[parts.stain][0], stains[parts.stain][1])), wood = boards[3];
  const ink = blend(theme.secondary, '#081424', .76), strong = deep(blend(theme.primary, ink, .22), 3.6);
  const bare = parts.surround === 'bare', surround = deep(bare || parts.surround === 'night' ? ink : parts.surround === 'bold' ? strong : blend(theme.primary, ink, .62), 5.2);
  const key = parts.surround === 'bold' ? ink : strong, second = key === ink ? strong : ink;
  // Figures on bare boards are stained in. On paint they take the club's trim, or the supporting colour where that would sink into it.
  const panel = parts.edge === 'blocks' ? parts.surround === 'night' ? strong : ink : bare ? wood : surround;
  const readable = (against: string, from: string[]) => from.find(colour => contrast(colour, against) >= 2.6) ?? deep(ink, 4.6, against);
  const rim = readable(surround, [theme.accent, theme.trim, '#fff8e5']), trim = bare ? readable(wood, []) : rim, figure = readable(panel, panel === wood ? [] : [theme.accent, theme.trim, '#fff8e5']);
  return {
    ...parts, motif: (level >= figureLevel && choice?.motif && Object.hasOwn(courtMotifs, choice.motif) ? choice.motif : undefined) ?? readMotif(nickname) ?? motifKeys[hash(`court-v2:motif:${club.id}`) % motifKeys.length], names: level >= 3,
    colours: {
      boards, surround, key, second, trim, rim, lettering: bare ? deep(ink, 4.6, wood) : '#fff8e5', panel, figure, plate: ink,
      ground: deep(ink, 4.6, wood),
      stain: brightness(wood) > .3 ? '#5a3012' : '#2c1608',
    },
  };
}

/** The floor for a neutral final belongs to nobody, so it is always the same. */
export const neutralCourt: CourtDesign = {
  motif: 'stars', stain: 'maple', surround: 'night', key: 'full', arc: 'light', centre: 'discWreath', figures: 'four', edge: 'slash', detail: 'crown', laying: 'strip', art: 'none', names: true,
  colours: { boards: maple, surround: '#0a1730', key: '#304766', second: '#0a1730', trim: '#fdb802', rim: '#fdb802', lettering: '#fff8e5', panel: '#0a1730', figure: '#fdb802', plate: '#0a1730', ground: '#0a1730', stain: '#5a3012' },
};
export const motifName = (motif: CourtMotif) => courtMotifs[motif].name;
