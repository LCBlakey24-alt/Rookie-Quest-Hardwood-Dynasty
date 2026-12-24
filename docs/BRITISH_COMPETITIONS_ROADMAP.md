# British men's basketball competitions — season audit and implementation contract

Research snapshot: 24 December 2026 (real 2026/27 season). Game source baseline: f5247586a0aaccdec1dca848a49ec0223aaff151. This is a design and source audit, not shipped gameplay or a licence to use real identities.

## Current men's top flight (SLB)

**Three**, not four, domestic competitions are operating this season:

- Championship: ten clubs, 36 fixtures per club (two home and two away meetings with each opponent; 180 matches overall), spanning 27 weeks. Season begins 18 September 2026 and ends on 25 April 2027 (individual clubs' last match can be earlier). First place earns a championship independently of the play-offs.
- Cup: all ten clubs. Previous Championship top six enter at the quarterfinals. Remaining four, including the expansion entrant, play two single-game qualifiers on 8 January 2027. Four one-game quarterfinals on 10 January. The four winners enter an open semifinal draw, played over two legs on 15 and 17 January. One final at a neutral Manchester venue on 21 March. For a 10-club competition this is 11 fixtures (2 + 4 + 4 + 1). First-season previous standings must be an explicitly authored fictional seeding snapshot, not real table data or hidden randomness masquerading as results; expansion entrants are seeded under an expressly documented recipe.
- Play-offs: qualify as one of six highest Championship finishers. 1–2 skip the quarterfinals; 3 v 6 and 4 v 5 play two matches each. Reseed after quarterfinals: 1 faces lowest remaining seed; 2 faces the other. Semifinal ties also involve two matches. Single neutral final in London on 16 May. Nine total fixtures (4 + 4 + 1).
- Trophy: not held this season. The London club's official schedule says it won all four domestic events in 2025/26 and the Trophy was then removed. A historical/fantasy Trophy mode can be a separate rule recipe, never advertised as a current SLB competition.
- The historic British Basketball League (BBL) name refers to the predecessor of SLB, which took over in 2024; do not conflate BCB with BBL.

Primary club announcements:
- https://www.thelondonlions.com/news/london-lions-men-announce-2026-27-super-league-basketball-fixtures (21 August, current competitions and absence of Trophy)
- https://newcastle-eagles.com/news/2026-27-mens-super-league-basketball-fixtures/ (14 August, 10 clubs, qualifiers, semifinal open draw)
- https://sheffieldsharks.co.uk/2026-27-fixtures (regular season end date, seeded and reseeded playoff ties)
- https://www.thelondonlions.com/articles/super-league-basketball-explained (9 December, league succession and aggregate format)
- FIBA https://about.fiba.basketball/en/our-sport/official-basketball-rules and https://assets.fiba.basketball/image/upload/documents-corporate-fiba-official-rules-2024-v10a.pdf (Appendix D.6, confirm current 2026 edition and SLB-specific competition rules before implementing). In ordinary aggregate formats avoid first-leg overtime on a drawn score; in the second leg resolve an overall aggregate tie via further periods even if the individual score differs. Do not equate the two-legged format to best-of-two game wins. Verify exact current SLB home ordering, aggregate tie and qualification seeding rules before finalising mechanics.

## Lower levels are separate

- British Championship Basketball (tier 2), second season: 14 members, 26 league games per club (home/away); regular season October–April, top club wins league, eight leading clubs enter single-game quarterfinal, semifinal and final. A distinct BCB Trophy actually exists: 20 entrants (14 regular members + six guests, including Scottish entrant); four pools of five, two advancing per pool, then knockout. September groups; initial October/November knockout announcements were superseded by fixtures: current quarterfinals played in November and semis took place 20 December 2026; January final, venue not yet confirmed in the 21 December league recap. Dates in the simulation are fictional template windows; do not copy event brackets, fixtures or teams. 
  - https://britishchampionship.basketball/blogs/news/bcb-fixtures-2026-27-announced-and-dates-to-mark
  - https://britishchampionship.basketball/blogs/news/bumper-bcb-trophy-format-with-20-teams-taking-part
  - https://britishchampionship.basketball/blogs/news/bcb-trophy-fixtures-released
  - https://britishchampionship.basketball/blogs/news/bcb-recap-trophy-final-set-birmingham-go-top
- Basketball England's Men's NBL is below BCB. Division One uses two pools of 12 in 2026/27. Top four in each pool qualify, and the senior National Cup begins in September and has a January final. The national playoff finals event is 24/25 April 2027. The National Cup is NOT the SLB Cup and NOT the BCB Trophy.
  - https://basketballengland.co.uk/news/nbl-fixtures-structures-and-key-dates-for-2026-27-season
  - https://basketballengland.co.uk/news/nbl-d1-and-national-cup-recap-19-20-dec-2026---live-stats-streaming-quotes-and-more
  - https://basketballengland.co.uk/events/nbl-wnbl-and-sure-shot-jnr-nbl-national-cup-finals
  - https://basketballengland.co.uk/events/nbl-senior-playoff-finals
- Scottish domestic competition, junior and women's calendars and European club events are separate. Not claimed fully modelled. Do not make promotion/relegation across SLB/BCB automatic without verifying admission rules. European continental qualification, finances and additional entry calendars need their own source audit and persisted qualification.

## Existing Hardwood evidence

- Fictional BSBL has **12** stock clubs in src/data/teams.ts, distinct from real SLB's 10. No BCB/NBL playable pyramid in current league descriptor. Preserve fictional clubs; don't erase them to match a real count. For a future 12-team BSBL, four meetings = 44 league games; if adopting a 10-member recipe, two clubs need deliberately designed membership/transition, not data deletion. Recommended first release: choose and label a fictional 12-club adaptation with a validated feasible calendar; optionally allow new 10-team formats only after membership, identity and save tests.
- src/data/fixtures.ts builds 22 league rounds, one home and one away per opponent, 132 games. src/data/competitions.ts fixturesForLeague returns that fixed array for BSBL across seasons.
- src/game/competitionRules.ts sets bsbl-fiba-2026-v1 with eight playoff qualifiers and weekly calendar. src/game/playoffs.ts and seasonProgress.ts build single-game quarterfinals/semis/final, relying partly on team pair identity. Not aggregate play.
- src/game/fixtureCalendar.ts uses weekly September cadence for BSBL. Dates derive from league round number rather than per-event slot. Existing weekly training and transfer deadline round 16 are tied to that calendar.
- src/types/basketball.ts Fixture currently has id, round, teams and optional neutralVenue. No competition/event/leg/date descriptor.
- src/App.tsx has separate regular results and playoffs; no cup set. Next fixture and season completion derive from outstanding league fixtures, then playoff state. Simulate next, live coaching, batch and fast season paths must agree. src/game/seasonTransition.ts archives those two classes, and conditionally advances only after the playoff title; league financial settlement consumes regular results. World news, public player stats, loan minutes, board goals, match replay and matchday finances all require an explicit decision on cup inclusion. Existing trophy celebration and league views are not evidence of a real cup.
- src/game/simulateGame.ts and live settlement produce ordinary winners, overtime and aggregate of player box scores. Series winner logic currently requires a separate aggregate-aware match-ending rule. Don't post-process/alter scores to force a winner or fabricate a basket; settle the actual play.

## Implementation, staged

1. Add persisted calendar recipe marker on new careers; missing marker means all existing 22-round schedules and top-eight legacy finals remain unchanged for entire ongoing year. Explicitly opt into any later migration only after archived season or start new career. Maintain historical fixtures and old replay/winner data. Keep rules identity/version distinct from tournament metadata.
2. Implement a pure scheduler for regular competition and named event slots: season-qualified IDs, event id, stage, tie id/leg, date, home/away, optional neutral venue. Use double or quadruple round robin as configured and partition open dates with no club playing twice on one day. Preserve international break windows and feasible travel/rest; recalculate deadline using actual dates. Separate league-round counter from calendar day. Provide an event-specific bracket seed record and deterministic draw recorded once. First-season seed policy explicit. If 12-club adaptation, retain six byes only if feasibility and 12-to-eight qualifiers work; otherwise choose and visibly describe an adaptation, not the literal 10-club rule.
3. Separate saved cup results from league and postseason arrays or use one canonical event-ledger with filtered compatibility exports. League standings and regular-season board objectives consume only league results; cup prize/gate, injury/fatigue and total-play workload process every actually settled fixture exactly once. Define league-only statistics and all-competitions statistics separately. Store distinct trophy records, historical rankings and neutral venue costs. Cup completion must not end league play; league title cannot be overwritten by playoff champion.
4. Implement aggregate ties safely in both live and batch engines. The second-leg match engine receives frozen aggregate differential, handles permitted drawn individual fixtures, and continues only if the aggregate remains level. Track individual game and series winners separately. Use one canonical match settlement, replay/fatigue/finance idempotency and correct recovery dates. Explicitly test both cases: loss of second leg but aggregate win, and drawn first game.
5. Add competition tabs and season calendar to indicate Championship, Cup, Play-offs, draw dates and bracket totals; label separate trophy honours. Show AI games on their proper dates, cup fixtures via same match centre/controller navigation, real competition-specific board targets, and reserve dates for clubs with no cup game. Reconcile ticket and sponsor payout rules. User should not be able to replay a settled leg for a second prize.
6. Later implement an independently fictional BCB-like tier with league and Trophy, followed by NBL pools and cross-tier National Cup pathways. Do not add the same top-flight Trophy currently discontinued under a misleading official label. Document all authored deviations from reference league.

## Release gates

- Legacy saves: no marker -> identical legacy stored results, next fixture IDs, standings, route to champion, archived stats, transfer deadline; import/export/reopen in midseason and playoffs must work. Existing save never gets retroactive cup fixtures.
- New recipe: count per club and opponent/home-away, one unique competition/season/tie/leg ID; zero conflicts, no fixtures in break windows; every club playable; verify 10-club reference arithmetic separately from fictional adaptation. Every bracket participant exists; 3v6 and 4v5, bye, seeded semifinal upset, deterministic open draw and neutral final.
- Cup fixtures must interleave with regular season and be playable or simulated with no result double count, league record change, duplicate gate or advancement. A cup-eliminated club continues regular schedule; final winner can differ from league leader and playoff winner. Test independent AI games and same-day multiple games.
- Aggregate: first-leg draw, second-leg win/loss independent of aggregate, tied aggregate at regulation triggers overtime, eventual tie break using actual play, pause/reload between legs and during extra periods, duplicate/reordered results rejected; UI displays score and aggregate consistently.
- Full end-to-end fresh careers for all BSBL clubs, league/cup/playoffs and subsequent rollover; several seasons with historical separate honours, staff/health/cash and board reviews, matching live/quick sim invariants. Portable-save roundtrip and private multiplayer recipe isolation.
- Until these pass, do not advertise Cup or current SLB season parity. Football-style interconnected leagues, licensed badges/teams, real calendars, and authentic competitions require separately cleared rights and future evidence.

No runtime changes proposed in this audit. The current calendar and settlement architecture needs the staged implementation rather than a cosmetic new competition button.
