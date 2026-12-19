# GM season audit and board employment

## Played through on the public browser build ece5ea5

A fresh Bristol career, no imported result. Changed tactics and set play, applied a September defence training plan and renewed Ruben Scott. Played the opener via half-time and then simulated the full 22-game club season (132 league fixtures). Bristol went 13–9 and qualified fifth. Coached the entire Bristol quarter-final live, including resuming after reload, and lost to Birmingham. Completed the bracket: London Lionsgate champion. Assigned a no-fee club camp, archived the season, started Season 2 and reloaded into Round 1. Contract, camp outcome, season record and champion were retained.

Findings and current changes:
- Opening board objectives were vague and inconsistent with Board & Finance. British careers now share a fixed season brief between the offer, dashboard and board view.
- A started quarter-final stage still said it had not begun. Partial-quarter status now gives the count completed and tells the GM that remaining games settle the next round.
- British offseason forecast mentioned draft picks despite that league using academies and direct recruitment. Draft-specific wording now appears only in NABL.
- Camp results existed but were easy to miss. A new-season dashboard notice points directly to the relevant Development panel while the opening fixture is still unplayed.

## Board lifecycle, playable in every league

The board below started in the British league. It now runs for every club in every league (implemented locally, December 2026; not yet verified in a candidate or live). Its targets come from that club's own number of regular-season games. Outside the BSBL, its wage notices are written in finance units (FU). NABL clubs keep the Governor briefing as their board meeting; the two board directors meet clubs in every other league. A career saved in another league before this change gets a board on its next load. If that season already has results, the board cannot dismiss the GM until it ends.

Objectives are frozen on appointment/season start: target wins, annual player wage ceiling, and where relevant an academy promotion. A warning needs a sustained shortfall plus weak recent form, not one score or an arbitrary opening rank. Academy promotion earns a named board message. At season close the board records the actual outcomes and can end the GM’s contract after a severe full-season shortfall and formal warning. Existing careers imported with matches already played have dismissal protection until next season. New jobs start in the following season to avoid crediting a GM for games before they were hired. After dismissal, a shortlist can decline stretch applications or offer a lower-pressure vacancy; accept explicitly to continue the same career. The outgoing club stays in the league with evolved players and signed deals; caretaker depth fills genuine shortages, not refunded wage or player changes on the incoming team.

No mid-season firing, cross-league job market, or multi-person board politics in this pass. Manager appointments, season history and active applications are retained. Remaining QA: more teams and the physical phone / Windows / controller paths. One full season is not a balance audit.

## British board wage recovery

If the board retains a GM after missing the fixed wins target by at least two, the following season starts with a wage ceiling 6% below inherited annual active player payroll, instead of 6% above. The opening brief spells this out. A material overspend (at least 5% of the ceiling and £10,000) with time left triggers one saved notice: recover to the exact ceiling within three league games. Board & Finance shows required savings, candidates, the combined release maximum at the eight-player roster floor, and the balance still to find. Contracts is linked when there are eligible releases. Trade Centre is linked when the window is usable and release savings fall short; offers must still pass both clubs’ checks. If the trade window was already closed and no paid player could be released under individual contract or key-starter rules even with a replacement when a material breach first triggered a warning, the board defers the wage deadline. The overage still costs confidence and the lower ceiling carries into next season if unresolved. Results-based dismissal still applies. Locking the roster after a warning does not defer it. A first material breach in the final two league games or afterward is recorded and deferred rather than forgotten; an existing notice keeps its original deadline. No automatic release, no changes to signing limits, and no future-only contracts counted as current payroll.

Recovery earns a board message. A missed deadline lowers confidence. An unresolved excess of at least 10% and £20,000 after the formal deadline can trigger dismissal only at season close, even with a strong record; reducing it to the ceiling before that review removes the financial dismissal condition. A new overspend after recovery does not restart the original clock. First-year dismissal protection for ongoing legacy saves still applies. These are fictional board policies, not real league financial rules.

Browser testing caught and fixed a checkpoint loop after a roster release: a repaired rotation now retains its identity until the roster or plan changes.
