import { allowedChoice, type CourtChoice } from './courtDesign';
import { openingReputation } from './clubReputation';
import { validSite, venueClasses, type VenueSite } from './arenaDevelopment';
import type { Fixture, Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import type { LeagueKey } from '../data/competitions';
import { partnerIncome, type PartnerBook } from './sponsorDeals';

export const facilities = {
  concessions: { name: 'Concessions', price: 4200, tiers: ['Snack cart','Popcorn counter','Hot food kiosk','Grill counter','Coffee bar','Courtside kitchen','Market hall','Chef stations','Club dining hall','Signature food concourse'] },
  seating: { name: 'Seating', price: 9000, tiers: ['Baseline bleachers','Reserved benches','Contour seats','Padded rows','Retractable stands','Lower bowl','Mezzanine seats','Club boxes','Upper deck','Full arena bowl'] },
  cameras: { name: 'Broadcast cameras', price: 5400, tiers: ['Fixed sideline camera','Tripod camera','Courtside camera','Baseline station','Replay camera','Broadcast pedestal','Robotic camera','Tracking rail','Cable camera','Championship broadcast rig'] },
  court: { name: 'Court', price: 6500, tiers: ['Community floor','Resurfaced floor','Sealed hardwood','Strip maple','Sprung floor','Inlaid hardwood','Custom parquet','Tournament maple','Signature parquet','Championship floor'] },
  baskets: { name: 'Baskets', price: 3600, tiers: ['Practice hoop','Reinforced rim','Padded backboard','Breakaway rim','Glass backboard','Competition hoop','Mobile stanchion','Hydraulic basket','Integrated shot clock','Championship basket system'] },
  lighting: { name: 'Lighting', price: 4800, tiers: ['Gym lights','Baseline floods','Corner floods','Overhead banks','LED arrays','Zoned lighting','Broadcast lighting','Programmable rig','Centre-court halo','Full arena light grid'] },
} as const;
export type Facility = keyof typeof facilities;
export const facilityKeys = Object.keys(facilities) as Facility[];
export const events = {
  family: { name: 'Family night', minGrade: 0, cost: 3500, description: 'Host junior skills stations and a family concourse. Earn a share of activity and souvenir sales.' },
  throwback: { name: 'Throwback night', minGrade: 0, cost: 7500, description: 'Celebrate club history with vintage warmups and a limited merchandise stand.' },
  concert: { name: 'Halftime concert', minGrade: 2, cost: 16000, description: 'Bring a live act to centre court and share in concert merchandise sales.' },
} as const;
export type ArenaEvent = keyof typeof events;
type HomeFixture = Pick<Fixture, 'id' | 'homeTeamId' | 'neutralVenue'>;
type Booking = { season: number; fixtureId: string; event: ArenaEvent };
export type ArenaReceipt = { season: number; fixtureId: string; attendance: number; seats: number; operations: number; levels?: Record<Facility,number>; event?: ArenaEvent; returns: number; partners?: number };
export type Arena = { site?: VenueSite; balance: number; levels: Record<Facility, number>; booking?: Booking; last?: ArenaReceipt; eventHistory?: ArenaReceipt[]; settled: string[]; partners?: PartnerBook; /** How the GM wants the court painted. Without it the club’s own design is used. */ floor?: CourtChoice };
export const openingArena = (): Arena => ({ balance: 85000, levels: { concessions: 1, seating: 1, cameras: 1, court: 1, baskets: 1, lighting: 1 }, settled: [] });

export function arenaCapacity(club: Team, league: LeagueKey, tier: number, extraSeats = 0) {
  const local = Math.max(1200, Math.min(4000, Math.round((2000 + (openingReputation(club) - 68) * 60) / 100) * 100));
  const scale = league === 'BSBL' || league === 'IB2' ? 1 : league === 'NABL' ? 6 : league === 'ECL' ? 4 : 2;
  return local * scale + (tier - 1) * 350 * scale + extraSeats;
}

export function facilityPrice(key: Facility, from: number, to: number) {
  return facilities[key].price * (to * (to - 1) - from * (from - 1)) / 2;
}
export function installFacility(arena: Arena, key: Facility, tier: number) {
  if (!Number.isInteger(tier) || tier <= arena.levels[key] || tier > venueClasses[arena.site?.grade ?? 0].cap) return arena;
  const cost = facilityPrice(key, arena.levels[key], tier);
  return cost > arena.balance ? arena : { ...arena, balance: arena.balance - cost, levels: { ...arena.levels, [key]: tier } };
}
const eligible = (fixture: HomeFixture | undefined, club: Team) => fixture && !fixture.neutralVenue && fixture.homeTeamId === club.id;
/** Paints the court. Repainting is free: what costs money is the level that unlocks a design. */
export function paintCourt(arena: Arena, choice: CourtChoice, level: number): Arena {
  const floor = allowedChoice(choice, level), next = { ...arena };
  if (floor) next.floor = floor; else delete next.floor;
  return next;
}

export function bookArenaNight(arena: Arena, fixture: Fixture | undefined, season: number, club: Team, event: ArenaEvent): Arena {
  if (!fixture || !eligible(fixture, club) || (arena.site?.grade ?? 0) < events[event].minGrade || arena.balance < events[event].cost || arena.booking?.season === season ||
      (arena.last?.season === season && arena.settled.includes(fixture.id))) return arena;
  return { ...arena, balance: arena.balance - events[event].cost, booking: { fixtureId: fixture.id, season, event } };
}
export const concessionRate = (tier: number) => 1 + .35 * (tier - 1);
export const nightlyValue = (key: 'cameras' | 'court' | 'baskets' | 'lighting', tier: number) =>
  (tier - 1) * ({ cameras: 420, court: 350, baskets: 190, lighting: 240 }[key]);

export function closeArenaNight(arena: Arena, fixture: HomeFixture, season: number, club: Team, league: LeagueKey, seed: number, gateAttendance?: number, won = false): Arena {
  if (!eligible(fixture, club) || (arena.last && season < arena.last.season)) return arena;
  const settled = arena.last?.season === season ? arena.settled : [];
  if (settled.includes(fixture.id)) return arena;
  const key = [seed, season, fixture.id, club.id].join('/');
  const roll = (stream: string) => seededDrawKey(key, stream) / 0xffffffff;
  const levels = arena.levels;
  const seats = arenaCapacity(club, league, levels.seating, arena.site?.extraSeats);
  const attendance = gateAttendance ?? Math.round(seats * (.57 + .4 * roll('crowd')));
  const operations = Math.round(attendance * concessionRate(levels.concessions)) + nightlyValue('cameras', levels.cameras)
    + nightlyValue('court', levels.court) + nightlyValue('baskets', levels.baskets) + nightlyValue('lighting', levels.lighting);
  const event = arena.booking?.season === season && arena.booking.fixtureId === fixture.id ? arena.booking.event : undefined;
  const returns = event ? Math.round(events[event].cost * (.24 + 1.85 * roll('event/' + event))) : 0;
  const partners = partnerIncome(arena.partners, season, won);
  const last = { season, fixtureId: fixture.id, attendance, seats, operations, returns, event, levels: { ...levels }, ...(partners ? { partners } : {}) };
  return { ...arena, balance: arena.balance + operations + returns + partners, settled: [...settled, fixture.id],
    booking: event || arena.booking?.season !== season ? undefined : arena.booking,
    last, eventHistory: event ? [...(arena.eventHistory ?? []), last].slice(-30) : arena.eventHistory };
}

/** Read an arena from a save. If one part of the record is damaged, only that part goes back to its opening state. */
export function readArena(saved: Arena): Arena {
  if (validArena(saved)) return saved;
  const fresh = openingArena();
  if (!saved || typeof saved !== 'object') return fresh;
  let arena = fresh;
  const keep = (part: Partial<Arena>) => { const next = { ...arena, ...part }; if (validArena(next)) arena = next; };
  for (const key of facilityKeys) keep({ levels: { ...arena.levels, [key]: saved.levels?.[key] } });
  for (const key of Object.keys(saved) as (keyof Arena)[]) if (key !== 'levels') keep({ [key]: saved[key] });
  return arena;
}

export function validArena(arena: Arena) {
  const amount = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const validFixture = (r: {season: number; fixtureId: string}) => r && amount(r.season) && r.season > 0 && typeof r.fixtureId === 'string';
  const validReceipt = (r: ArenaReceipt) => validFixture(r) && [r.attendance,r.seats,r.operations,r.returns,r.partners ?? 0].every(amount)
    && r.attendance <= r.seats && (!r.event || Object.hasOwn(events,r.event));
  return arena && (!arena.site || validSite(arena.site)) && amount(arena.balance) && arena.levels && facilityKeys.every(k =>
    Number.isInteger(arena.levels[k]) && arena.levels[k] >= 1 && arena.levels[k] <= 10) &&
    Array.isArray(arena.settled) && arena.settled.every(id => typeof id === 'string')
    && (!arena.booking || (validFixture(arena.booking) && Object.hasOwn(events,arena.booking.event)))
    && (!arena.last || validReceipt(arena.last))
    && (!arena.eventHistory || (Array.isArray(arena.eventHistory) && arena.eventHistory.every(r => validReceipt(r) && r.event)));
}
