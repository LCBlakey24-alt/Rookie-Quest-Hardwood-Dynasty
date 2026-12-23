import type { LeagueKey } from './competitions';

/** Background for the player on how each fictional competition is organised. Research and sources: docs/LEAGUE_GOVERNANCE.md. */
export const leagueGovernance: Record<LeagueKey, { authority: string; route: string }> = {
  BSBL: {
    authority: 'The clubs hold franchises from the league. National federations run the levels below.',
    route: 'A new club needs a franchise. Winning a lower league does not earn a place.',
  },
  NABL: {
    authority: 'Each club has a governor. The competition committee proposes rule changes and the governors vote on them.',
    route: 'A new city applies to the league. At least three-quarters of all governors must approve each new owner.',
  },
  IBL: {
    authority: 'The clubs’ general assembly approves the competition rules.',
    route: 'Clubs come up from the Iberian Second Division, and the lowest finishers go down.',
  },
  IB2: {
    authority: 'The federation runs this division. The top division sets its own entry conditions.',
    route: 'The best finishers go up to the Iberian Basketball League.',
  },
  ECL: {
    authority: 'A shareholders’ board makes proposals. The general assembly approves the clubs, format and calendar.',
    route: 'Clubs enter with a licence or a wildcard, not through a domestic league.',
  },
  FPL: {
    authority: 'The assembly’s votes are weighted: two for each top-division club and one for each second-division club.',
    route: 'Joining clubs must pass financial and administrative checks.',
  },
  GBL: {
    authority: 'The league company issues licences to the clubs.',
    route: 'A club needs a sporting place and a licence. If a place is empty, the shareholders decide whether to offer it.',
  },
  IPL: {
    authority: 'The clubs’ league runs the competition. The federation licenses the clubs.',
    route: 'Earning a place, gaining a licence and moving city are separate decisions.',
  },
  TSL: {
    authority: 'A council of club executives makes recommendations. The federation’s board decides.',
    route: 'A club with a sporting place must still apply and register.',
  },
  LPL: {
    authority: 'The league board decides which clubs are licensed.',
    route: 'An invitation to apply is not a licence for the next season.',
  },
  HBL: {
    authority: 'The clubs’ assembly approves the licensing rules and proposes competition rules to the federation.',
    route: 'Every club is checked against the licensing rules, whatever its table position.',
  },
  BPL: {
    authority: 'The clubs’ association runs the league under its own statute.',
    route: 'Clubs come through an access division, and each season’s entrants are checked.',
  },
  APL: {
    authority: 'The clubs’ association sets the competition conditions each year.',
    route: 'Earning a place and buying a franchise are separate routes.',
  },
  OPS: {
    authority: 'The league grants franchise licences to clubs in Australia and New Zealand.',
    route: 'A bid needs a sustainable business and an arena that meets league standards.',
  },
  KPL: {
    authority: 'The league board handles the salary cap and the schedule.',
    route: 'New members are admitted by a formal vote.',
  },
  CPL: {
    authority: 'The league and the national federation agree the competition rules.',
    route: 'Entry is agreed between the league and the federation.',
  },
  JPL: {
    authority: 'The league board reviews every club’s licence.',
    route: 'Clubs are admitted on attendance, turnover and venue standards.',
  },
};
