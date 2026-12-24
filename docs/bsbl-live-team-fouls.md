# BSBL team fouls in Coach Live

New Coach Live fixtures in a BSBL rules season count defensive team fouls. A fourth foul enables the opponent's bonus; the next non-shooting defensive personal foul awards the fouled ball handler two free throws. The first four non-shooting defensive fouls keep the offence in possession. Missed two- and three-point attempts on which the shooter is fouled award two or three shots respectively.

The team foul display appears beside quarter scoring after the current batch of live events has played. Counts are saved with the live fixture, reset for each regulation quarter, and carry from Q4 into all overtimes. Pressing makes contact whistles more likely.

Based on [FIBA's July 2026 Official Basketball Rules, Article 42](https://www.nz.basketball/wp-content/uploads/2026/07/documents-corporate-fiba-official-rules-2026-v1-1.pdf#page=50). New BSBL fixtures share this ruleset in Coach Live, Quick Sim, and when resuming a new Quick Sim fixture from half-time. Previously started games and legacy careers keep their existing behaviour. New fixtures also store individual defensive personal fouls; see the [player foul rules](bsbl-live-player-fouls.md). Offensive fouls, baskets that count with a foul and rebounds from missed free throws came with [engine 9](MATCH_ENGINE.md#possession-engine-9-more-of-the-rule-book). Technical, disruptive and flagrant fouls remain out of scope.

## League-wide checks

`test/bsbl-all-clubs.test.mjs` runs both match modes for each ordered pairing in the stock BSBL league and checks every club's fifth-foul replacement at home and away. It verifies that foul totals match player box scores, free-throw and field-goal points match the score, and that the correct club supplies the substitute.
