import type { LeagueKey } from '../data/competitions';

// Uniform regulations for the game's fictional competitions. The NABL permits a
// compact partner badge. Other competitions sell a front or leg panel.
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
} as const satisfies Record<LeagueKey, 'front' | 'badge' | 'leg'>;
