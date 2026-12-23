import { leagueForClub, type Competition } from '../data/competitions';
import { sponsorFor } from '../data/sponsors';
import type { KitTeam } from './clubVisuals';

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
} as const satisfies Record<Competition, 'front' | 'badge' | 'leg' | 'none'>;

/** The partner a club wears in a competition, and where. Nothing when the rules or the club say no. */
export function kitPartner(team: Pick<KitTeam, 'id' | 'kit'>, competition: Competition = leagueForClub(team.id)) {
  const placement = sponsorPlacement[competition], chosen = team.kit?.sponsor;
  return placement === 'none' || chosen === 'none' ? undefined : { placement, ...sponsorFor(team.id, chosen) };
}

/** Partners may be stuck to the playing floor itself, or only to the apron around it. */
export const partnersOnWood = (competition: Competition) => competition !== 'NABL' && competition !== 'college';
