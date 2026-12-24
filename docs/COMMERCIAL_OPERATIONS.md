# Hardwood Dynasty: commercial operations

## Playable: regular-season matchday finance in every league

Every league uses the same gate rules (implemented locally, December 2026).
Amounts are stored on one scale and shown in the career's display currency,
the league's own by default, as elsewhere on Board & Finance. Seat supply
follows the league's arena scale, the club's venue grade and its seating
level. The panel names the club's arena, or its city where the club has no
named arena.

- Board & Finance prices the next home match at £12, £18 or £26. The
  selection only applies to that fixture; unset games use £18.
  Asking fans about parking, tickets or events does not change a price or book anything.
- Seat supply is a fictional venue baseline, not licensed arena data. Opponent
  draw and the club’s reputation affect attendance; price changes the turnout.
  The simulation does not consume any basketball randomness to price the gate.
- Parking is £6 per paid vehicle. The starting venue agreement says whether
  the club keeps none, half, or all of those sales. Venue and event costs are a
  flat £3,000 plus £1.50 per seat, not a simulation of capital investment.
- The receipt is locked at tip-off and posted at the completed result. Manual
  halftime/live, quick sim and batch paths share settlement. No away, neutral,
  playoff or historical receipts are backfilled. Latest receipts and previous
  season totals are separate from the existing estimated finance panels.
- New-budget careers roll 15% of positive matchday surplus into the following
  year's allowance, up to £35,000. This lasts one season and belongs to the
  club that earned it. It is not cash or a permanent increase to wages.
  Existing board recovery and legacy wage rules continue to apply.

## Playable: sponsor deals

Implemented in the candidate, December 2026. **Board & Finance → Arena
operations → Sponsors.** The rules are in `src/game/sponsorDeals.ts`.

- Up to three fictional companies ask for a place at the start of a season and
  again after every sixth club game. Each names the one place it wants: the
  shirt, the shorts, centre court, two corners, the edge of the floor, the
  courtside boards, the scorer's table, the basket padding, the arena's signs
  or every replay. A picture shows the logo there before anyone signs.
- Only places the competition allows are offered. The North American league
  has the chest badge and the edge of the floor but not the wood or the front
  of the shirt. The same table draws the kits and the floor.
- An offer has a signing fee, a sum for each home game, sometimes a bonus for
  a home win, and lasts one to three seasons. The amounts follow the seats in
  the hall and the club's reputation. A GM can sign, turn it down or ask for
  more once. The company may raise its offer, hold to it or walk away.
- Signing moves the logo there at once, on the 2D court, the 3D court, the
  kit drawings and the instant, match and shot-film replays. A company with the
  replays opens each one with "This replay is brought to you by" for about two
  seconds. Any press skips it. With reduced motion only the line beside the
  title shows.
- Money goes into the arena fund. Each home game settles once with the arena
  night, including quick and batch simulation. Ending a deal early costs
  the signing fee back, or six home games' pay if that is more, and the place
  stays empty until the next companies call.
- Older careers need no change. Unsold places keep their local partners.
- Not done: rival clubs do not sign deals, a company does not judge results or
  crowds, and an arena's name cannot be sold.

## Playable: a floor design for every club

Implemented on the work branch, December 2026. The rule is in
`src/game/courtDesign.ts`, the painted figures in `src/data/courtMotifs.ts`
and the drawing in `src/components/CourtFloor.tsx`. The 2D court, the 3D hall,
the sponsor pictures and the arena office all use that one drawing.

- A new court is bare boards with the lines on them: no paint, badge or names.
  Each of the ten **Court** levels in Arena operations unlocks more:

  | Level | Unlocks |
  | --- | --- |
  | 1 | Bare boards and the lines |
  | 2 | Paint for the key, the badge at centre court |
  | 3 | Paint for the surround, the names of the club and its home, local partners |
  | 4 | Four more key styles, a painted centre circle |
  | 5 | Five wood stains, paint for the three-point area |
  | 6 | The club figure on the surround, an edge line |
  | 7 | Patterned boards, figures all the way round |
  | 8 | Figures in the key, a wreath round the centre circle |
  | 9 | Large figures stained into the wood |
  | 10 | Figures inside the three-point line |

- **Design your court** in Arena operations lists every part of the floor. The
  GM picks from what is unlocked, sees it at once on the real floor and paints it
  for free. Locked options say which level opens them. The choice is kept in the
  career (`floor` on the arena record) and with each match record, so a replay
  shows the floor that was played on. Older careers have no choice saved and
  need no change. A choice made for a level the hall no longer has waits until
  the level is back.
- A part the GM leaves alone follows the club's own design. A club's nickname
  picks one of eighteen figures: waves for Breakers and Dalgaları, towers for
  Knights and Torwächter, gears for Riveters. Its identity picks the rest, so
  every club has a design of its own.
- A rival's floor follows its class of venue, so the richest clubs have the
  most detailed ones and a sports hall is plain. A neutral final has one floor
  for everybody. A sponsor with a signed contract gets its place on any floor.
- Lines come only from the league's rule book. Tests check that no two clubs in
  a league share a full design, that level 1 has no paint, that every level adds
  something, and that lines, names and logos stay readable.
- Browser check: `test/browser/court_design.py`.
- Not done: your own colours, ground name and lettering
  ([planned](YOUTH_AND_CAREER_PATHS.md#7-your-own-court)).

## Next: media rights, by competition

### Verified references (7 December 2026)

- [NBA By-Laws §8.03 and §9.01](https://cms.nba.com/wp-content/uploads/sites/4/2024/06/NBA-Consitution-By-Laws-June-2024.pdf#page=86):
  network, national and international television contract revenues are shared
  equally between members under §8.03(a). A club telecast agreement is subject
  to league rules, league deals, and commissioner approval under §9.01. This
  is distinct from private team-level fees, commercial expenses and overall
  revenue redistribution.
- [NBA league media announcement](https://pr.nba.com/nba-walt-disney-company-nbcuniversal-amazon-prime-video-media-agreements):
  Disney, NBCUniversal and Amazon packages run from 2025–26 through 2035–36.
  Out-of-market League Pass distribution is a separate rights question from
  a local club package.
- [Magic's DAZN announcement](https://www.nba.com/magic/news/orlando-magic-names-dazn-as-exclusive-direct-to-consumer-streaming-partner-for-2026-27)
  and [Magic season announcement](https://www.nba.com/magic/news/orlando-magic-2026-27-regular-season-schedule-released-20260813):
  Orlando has DAZN as its exclusive direct-to-consumer streaming partner and
  Cox Media Group for local free-to-air games. Its [broadcast guide](https://www.nba.com/magic/broadcast)
  distinguishes the territory and local schedule. These announcements do
  not disclose the team's fees or subscriber split.
- [Spain's ACB coverage](https://www.dazn.com/en-ES/help/articles/30194060137373-acb-basketball-on-dazn):
  DAZN lists league-wide packages spanning multiple ACB competitions, including
  selected free coverage. This is evidence for central packaging, not for a
  particular split between Spanish clubs.

### Proposed first playable version

- Each competition controls eligible rights, its distribution formula, territory
  and calendar. Use equal distribution of shared league rights in the fictional
  NABL, not a guessed percentage of real NBA receipts. League-controlled
  exclusive matches cannot be resold locally.
- A club commercial director (or the GM if retained) can negotiate a local
  package only where league rules allow it. Offer cards compare a minimum
  guarantee, expected variable receipts, production costs, territory, exclusivity,
  term, covered games and projected audience reach. Free-to-air can pay less up
  front but grow reach; pay streaming can favour revenue with lower reach.
- Use named counterparties, expiring offers, and a saved counter/accept/reject/
  withdrawal state. Outcomes depend on rights clearance, audience reach, market
  and the commercial staff member’s negotiating record. No deal earns nothing;
  club and league may still get their independently contracted distributions.
  Pay each instalment once and report which games cannot be sold. Avoid
  treating commercial income as a direct loophole around salary-cap rules.

## Next: arena decisions

- A venue is a named contract: dates, seating, accessibility, parking capacity
  and split, rent, staffing responsibilities, repair clauses and termination terms.
  Compare baseline annual rent and dated upgrades against realistic expected
  attendance, net parking and operating costs. Bigger need not be better.
- Build notice, negotiation and cure periods into eviction or non-renewal. If a
  venue fails approval or terminates the deal, offer a documented ground share
  or temporary lower-capacity venue; preserve the team and career. Save the
  fixture's prior venue terms when computing each receipt.
- A real-world illustration that operating income and responsibility depend on
  the contract: [City of Charlotte financial report, Spectrum Center lease](https://www.charlottenc.gov/files/sharedassets/city/v/3/city-government/departments/documents/finance/publications/2025/fiscal-year-2025-annual-comprehensive-financial-report.pdf#page=144).

## Next: merch team and players' popularity

- Start with jerseys tied to the existing home/away kit design. Marketing staff
  get commercial negotiation, campaign planning, merch design and inventory
  strengths; the GM can delegate design and stock decisions separately.
- Track units sold by player and kit, gross sales, manufacturing, royalties,
  unsold inventory and net margin. A limited run can sell out quickly but leave
  demand unmet; a large run can turn a popular item into a loss if overstocked.
- Model popularity separately from on-court ability. Tenure, local connection,
  fan sentiment and media reach can make a reserve outsell a top scorer. Show
  units, current stock and period in player comparisons so a sold-out jersey
  does not deceptively look unpopular. Do not carry one club's licensed stock
  or club-specific popularity to a player's new club.
