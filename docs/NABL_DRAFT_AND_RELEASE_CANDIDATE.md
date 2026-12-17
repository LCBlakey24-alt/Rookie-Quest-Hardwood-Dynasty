# GM release candidate: preserved college saves and a playable NABL draft

## Play the workflow

1. In a NABL career, finish the pro Finals and the U.S. college national championship in the same season.
2. Open **Draft Room → Run lottery and open draft**. The draft starts with 60 picks (two per club). The CPU selects based on team needs and prospect performance up to your first selection. It stops again for your second unless you explicitly choose auto-pick.
3. Use the college watchlist and named scouting reports, then pick an available college player. Exit and Continue to resume the same order and selections. The order is deterministic, not a way to reroll the lottery.
4. Finish the draft and use **Summary → Start Season 2**. The players picked by your club join with a fictional rookie contract where there are roster spots. If the roster is full, the Draft Room retains unsigned rights rather than swapping or deleting an existing player. Other clubs sign rookie picks where they have room. Eligible undrafted seniors enter ordinary free agency.
5. A GM can defer an unfinished college year across a pro rollover. That year's games, active watchlist and scout reports remain editable in **College Basketball**. Completing it unlocks a manual choice to archive reports and open the current college year. An older completed college year cannot be inserted retroactively into a pro draft already skipped.

## Rules and limitations

The NABL uses an [NBA 2027-inspired 3-2-1 lottery](https://www.nba.com/news/nba-draft-lottery-explainer), including a 16-club pool, top-pick limits, the worse-record placement floor and reversed lottery positions at the beginning of round two. This is a fictional seeded approximation, not the full audited NBA randomization procedure, player eligibility or collective agreement.

College prospects need the age and played-game thresholds. Eligible seniors join the class; some qualifying underclassmen are modelled early entrants. Undrafted underclassmen can return. Drafted underclassmen keep the same player ID on the pro side and their college slot gets a new student when that college season turns over. First- and second-round rookie wages are prototype values, not real USD cap amounts. Picks, protections, draft rights transfers, overseas entry, withdrawals and real cap exceptions are not implemented.

## Release gates, not a production deployment

- The candidate consolidates the audited stacked changes against main without replacing the live game. Compare the hosted preview's commit to the candidate branch before relying on it.
- Board & Finance shows modelled facts, not unsigned recruitment recommendations. The [currency preference](CLUB_BUDGETS.md#choose-a-currency) applies fixed offline rates to fictional budgets and wages. National salary caps and a cash ledger remain outside this model.
- Condensed schedules show fixture rounds and preparation slots instead of impossible week numbers. Real dates, back-to-backs, travel and rest still need a calendar model.
- The remaining [GM backlog](GM_RELEASE_AUDIT.md) is still open: protective save slots/checkpoints, connected competition world, actual finances, trade rules, deeper match rules, youth and medical systems, broader device and multi-season testing, and later player career and 3D.
