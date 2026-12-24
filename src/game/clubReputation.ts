import type { Standing, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

/** How far a club can move from the reputation it started the career with, in either direction. */
export const reputationRoom = 14;
const bounded = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
type Club = Pick<Team, 'id' | 'reputation' | 'openingReputation'>;

/** The reputation a club began the career with. Buildings and wages already agreed follow this, not later results. */
export const openingReputation = (club: Pick<Team, 'reputation' | 'openingReputation'>) => club.openingReputation ?? club.reputation;

/** A rival as it stands today. Safe to apply twice: the opening figure is kept beside the current one. */
export function withReputation<T extends Club>(club: T, history: Pick<CareerHistory, 'clubReputation'>): T {
  const shift = history.clubReputation?.[club.id] ?? 0;
  if (!shift && club.openingReputation === undefined) return club;
  const opening = openingReputation(club);
  return { ...club, openingReputation: opening, reputation: opening + shift };
}

export type SeasonReputation = {
  season: number; clubId: string; before: number; after: number;
  /** Place in the final table, and the place the club's own reputation suggested. */
  place: number; expected: number; clubs: number; title?: true;
};

/** What a finished season does to every club in the table. Finishing above or below the place a club's reputation
 *  suggests moves it, the final counts extra, and a club slowly drifts back towards where it began. */
export function seasonReputations(season: number, clubs: readonly Club[], table: readonly Pick<Standing, 'teamId'>[],
  championId?: string, runnerUpId?: string): SeasonReputation[] {
  const byId = new Map(clubs.map((club) => [club.id, club]));
  const field = table.flatMap(({ teamId }) => byId.get(teamId) ?? []);
  if (field.length < 2) return [];
  return field.map((club, index) => {
    const opening = openingReputation(club);
    // Clubs level on reputation share the middle of the places between them.
    const higher = field.filter((other) => other.reputation > club.reputation).length;
    const level = field.filter((other) => other.reputation === club.reputation).length;
    const expected = higher + (level + 1) / 2;
    const surprise = 6 * (expected - index - 1) / (field.length - 1);
    const honour = club.id === championId ? 3 : club.id === runnerUpId ? 1 : 0;
    const earned = Math.round(surprise + honour - .15 * (club.reputation - opening));
    const change = bounded(earned, club.id === championId ? 1 : -4, 5);
    const after = opening + bounded(club.reputation + change - opening, -reputationRoom, reputationRoom);
    return { season, clubId: club.id, before: club.reputation, after: bounded(after, Math.min(opening, 40), Math.max(opening, 96)),
      place: index + 1, expected: Math.round(expected), clubs: field.length, ...(club.id === championId ? { title: true as const } : {}) };
  });
}

/** Saved as each club's distance from its opening reputation, so a save never holds two versions of the same fact. */
export function storeReputations(history: CareerHistory, clubs: readonly Club[], changes: readonly SeasonReputation[], managedId: string): CareerHistory {
  if (!changes.length) return history;
  const shifts = { ...history.clubReputation };
  const byId = new Map(clubs.map((club) => [club.id, club]));
  for (const { clubId, after } of changes) {
    const shift = after - openingReputation(byId.get(clubId)!);
    if (shift) shifts[clubId] = shift; else delete shifts[clubId];
  }
  return { ...history, clubReputation: shifts, lastReputation: changes.find(({ clubId }) => clubId === managedId) };
}

export function normaliseReputations(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rows = Object.entries(raw).filter(([id, shift]) => id && Number.isInteger(shift) && shift !== 0 && Math.abs(shift as number) <= reputationRoom);
  return rows.length ? Object.fromEntries(rows) as Record<string, number> : undefined;
}

export function normaliseLastReputation(raw: unknown): SeasonReputation | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const row = raw as SeasonReputation;
  const whole = (n: unknown, hi: number) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= hi;
  return typeof row.clubId === 'string' && whole(row.season, 7000) && whole(row.before, 100) && whole(row.after, 100) && whole(row.clubs, 60)
    && whole(row.place, row.clubs) && whole(row.expected, row.clubs) && (row.title === undefined || row.title === true) ? row : undefined;
}

const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
/** One plain sentence for the player about why the figure moved. */
export function reputationReason({ before, after, place, expected, title }: SeasonReputation) {
  const finish = place === expected ? `finishing ${ordinal(place)}, as expected` : `finishing ${ordinal(place)} when ${ordinal(expected)} was expected`;
  const moved = after === before ? `stays at ${after}` : `${after > before ? 'rises' : 'falls'} from ${before} to ${after}`;
  return `Club reputation ${moved} after ${title ? 'winning the title and ' : ''}${finish}.`;
}
