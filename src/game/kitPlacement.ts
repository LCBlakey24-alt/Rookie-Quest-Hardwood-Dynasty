import { leagueForClub, type Competition } from '../data/competitions';
import { partnersAt, sponsorFor, type SponsorId } from '../data/sponsors';
import type { KitTeam } from './clubVisuals';

export type KitSpot = 'front' | 'badge' | 'leg';
/** Everywhere a company can buy a place of its own at a club. */
export type SponsorSpot = KitSpot | 'centre' | 'corners' | 'apron' | 'boards' | 'table' | 'baskets' | 'banners' | 'replays';
/** The places a club has sold, and to whom. */
export type Held = Partial<Record<SponsorSpot, SponsorId>>;

// Uniform regulations for the game's fictional competitions. The NABL permits a
// compact partner badge. Other competitions sell a front or leg panel. College
// programmes keep their shirts clean.
export const sponsorPlacement = {
  BSBL: 'front',
  NABL: 'badge',
  IBL: 'front',
  IB2: 'front',
  ECL: 'front',
  FPL: 'front',
  GBL: 'front',
  IPL: 'front',
  TSL: 'front',
  LPL: 'front',
  HBL: 'front',
  BPL: 'leg',
  APL: 'leg',
  OPS: 'badge',
  KPL: 'leg',
  CPL: 'front',
  JPL: 'leg',
  college: 'none',
} as const satisfies Record<Competition, KitSpot | 'none'>;

// Where a front or a leg panel is allowed, a second and smaller place on the kit may be sold too.
const secondPlace = { front: 'leg', leg: 'badge', badge: undefined, none: undefined } as const;

/** The places on a kit that a competition lets a club sell, the main one first. */
export function kitSpots(competition: Competition): KitSpot[] {
  const main = sponsorPlacement[competition], second = secondPlace[main];
  return main === 'none' ? [] : second ? [main, second] : [main];
}

/** The partners a club wears in a competition, and where. Nothing when the rules or the club say no. The main place is never
 *  empty unless the club wants it so. A second place is worn only once it has been sold. */
export function kitPartners(team: Pick<KitTeam, 'id' | 'kit'>, competition: Competition = leagueForClub(team.id), held: Held = {}) {
  const chosen = team.kit?.sponsor;
  return kitSpots(competition).flatMap((placement, i) => {
    const signed = held[placement];
    return signed || (!i && chosen !== 'none') ? [{ placement, ...sponsorFor(team.id, signed ?? (chosen === 'none' ? undefined : chosen)) }] : [];
  });
}

/** Partners may be stuck to the playing floor itself, or only to the apron around it. */
export const partnersOnWood = (competition: Competition) => competition !== 'NABL' && competition !== 'college';

/** Every place a club may sell under the rules of its competition. */
export function spotsFor(competition: Competition): SponsorSpot[] {
  return [...kitSpots(competition), ...(partnersOnWood(competition) ? ['centre', 'corners'] as const : ['apron'] as const),
    'boards', 'table', 'baskets', 'banners', 'replays'];
}

type CourtSpot = Exclude<SponsorSpot, KitSpot | 'replays'>;
type Shown = ReturnType<typeof sponsorFor>;

/** Who is seen where around a court. A sold place belongs to its buyer alone. The rest is shared by the club's local partners,
 *  or by the competition's on a neutral court. */
export function courtPartners(home: Pick<KitTeam, 'id' | 'kit'>, competition: Competition, neutral = false, held: Held = {}): Record<CourtSpot, Shown[]> {
  const sold = neutral ? {} : held, owner = neutral ? competition : home.id;
  const [first, second, third, fourth] = partnersAt(owner, competition, neutral ? undefined : home.kit?.sponsor, Object.values(sold));
  const at = (spot: CourtSpot, shared: Shown[]) => sold[spot] ? shared.map(() => sponsorFor(owner, sold[spot])) : shared;
  const all = [first, second, third, fourth];
  return { centre: at('centre', [first, first]), corners: at('corners', [second, third]), apron: at('apron', all),
    boards: at('boards', all), table: at('table', [first, second]), baskets: at('baskets', all), banners: at('banners', all) };
}
