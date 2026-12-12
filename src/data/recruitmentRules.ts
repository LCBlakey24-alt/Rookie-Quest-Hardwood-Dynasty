import type { LeagueKey } from './competitions';

type Entry = {
  pathway: string; inGame: string; status: 'Partial' | 'Reference checked' | 'Needs verification';
};
const pending: Entry = { pathway:'Local recruitment and registration rules need a source check.',
  inGame:'Generic contract market only. No claim of real recruitment-rule parity.', status:'Needs verification' };

export const recruitmentRules: Record<LeagueKey, Entry> = {
  NABL: { status:'Partial', pathway:'College and international entry, then draft or draft-cleared free agency.',
    inGame:'Age, entry route and final declaration filter the new class. The current lottery and rookie contracts are still simplified.' },
  BSBL: { status:'Reference checked', pathway:'Direct contracts, academy graduates and incoming loans.',
    inGame:'Direct signings, a fictional club academy and domestic swaps are playable. Real registration and loans are not yet implemented.' },
  IBL: { status:'Reference checked', pathway:'Club youth, under-22 competition and linked teams.',
    inGame:'Direct market only. Youth/affiliate registration and senior promotion are pending.' },
  IB2: { status:'Partial', pathway:'Primera FEB-inspired senior division with up to 15 registered players and 12 on game day in the published 2026/27 rules.',
    inGame:'Direct market only. Separate game-day registration, linked players and federation eligibility restrictions are not enforced.' },
  ECL: { status:'Needs verification', pathway:'Continental roster registration is separate from domestic youth recruitment.',
    inGame:'Single-league prototype market. Domestic and continental registers are not yet shared.' },
  JPL: { status:'Reference checked', pathway:'Top-tier draft, academy priority and limited special designation.',
    inGame:'Direct market only here today. The Japanese draft is not the NABL draft and is not yet playable.' },
  OPS: { status:'Reference checked', pathway:'Direct recruitment and development placements for selected young prospects.',
    inGame:'Direct market only. No placement process or separate programme contract/cap treatment yet.' },
  FPL:pending, GBL:pending, IPL:pending, TSL:pending, LPL:pending, HBL:pending,
  KPL: { status:'Reference checked', pathway:'Domestic rookie selection with a local draft.',
    inGame:'Direct market only. The local draft, eligibility and separate player categories are not implemented.' },
  CPL: { status:'Reference checked', pathway:'A domestic draft and separate club youth development routes.',
    inGame:'Direct market only. The local draft, registration and academy progression are not implemented.' },
  BPL:pending, APL:pending,
};
