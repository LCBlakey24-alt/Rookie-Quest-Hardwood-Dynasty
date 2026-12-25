# Argentine Premier League — verified format and staged competition engine

## Official evidence

- [Asociación de Clubes format, 2026/27](https://webadc.gesdeportiva.es/laliga/formato): 18-club double round robin (17 fixtures per half, 34 total); early-April cup for the four highest clubs at the end of the first half; previous league champion versus last cup winner in the late-January Super Cup; All-Star date 8 January; postseason top 12, top four byes, best of five except best-of-seven finals; 17th versus 18th best-of-five survival series, losing club descends. The official wording is the basis for eligibility, not official names, graphics, fixtures, rosters or statistics in the fictional game.
- [Official 2026/27 guide](https://webadc.gesdeportiva.es/laliga/noticia/53784/ya-esta-disponible-la-guia-oficial-2026-27).
- [AdC 2024/25 general regulations, art. 62 and 65](https://www.laliganacional.com.ar/uploadsarchivos/rln2425.pdf#page=28): nine senior registrations without foreign-player limit, three U21, unlimited minors, 12 game-day players; specific training-club U23 eligibility. These are historical, not verified 2026/27 registration rules. Do not enforce the quotas until the current regulations are obtained.

## This draft's scope

The version-1 cup module independently freezes qualification from the 153 identified completed first-round fixtures, using the same final-table tie-break method as the game (a simulated classification convention, not a claim of a newly verified AdC tie-break). The qualification field may not be recalculated from the second-half table. Two neutral single-elimination semifinals (simulated 1–4 and 2–3 bracket), then a neutral final. A first-Friday/Saturday April template reserves the date window; it is a game-design convention, not real tournament dates. All outcomes come from the shared match engine or an explicitly settled valid fixture. The CPU helper runs a stable fixture-specific RNG to prevent rerolls; full scores and box scores are returned, with a compact result receipt archived independently.

The optional versioned `CareerHistory.argentineCups` extension retains distinct receipts across seasons, normalises invalid imports on access, and provides a derived champion/runner-up honour only after the final. It uses the existing local-save codec and never changes the 306 regular games, title playoffs, regular table, season league championship count, or any other league. Existing saves are not automatically enabled. The actual UI/calendar is **not yet wired**; no claim that users can play it yet.

## Next integration gate

1. Explicitly enable at a new APL career / season boundary, preserving legacy schedule; change the APL calendar template to finish first-half play by the break and reserve the cup dates before competing fixtures. Separate event IDs and results, never add them to the regular or title result arrays.
2. After the last first-round settlement, freeze the qualification once and save the state. Route the two semifinals and final through the common active-fixture dispatcher, with date/preparation/rest/injury and player workload effects. The current UI assumes only regular and title playoff pools. CPU games may use the same engine path, but a managed game needs normal roster, tactics, live/quick mode and match settlement. Neutral venue must not use a finalist's home-court advantage.
3. Show cup in calendar and competition screen through bounded tabs, plus actual scores and results; retain full managed-game box score/replay in a cup-specific archive. Once final result is settled, append only the legitimate cup trophy notification/cabinet entry using the separate honour key. No duplicate celebrations and no misleading league title.
4. Add native save/reload UI regression for managed semifinal/final and AI-only cup, date collisions, end-season rollover, 720p/1080p and landscape/touch.
5. Build 17/18 survival series and a real second tier with promotion/membership, not an empty relegation label or disappearing team; current fictional city set includes mismatches. Plan new-season fictional replacements for Oliva, Vicente López and third CABA club while preserving existing career club IDs/assets. Add Super Cup from genuine prior-season trophy receipts, handling same-club double winner only after verifying rules. All-Star, international/FIBA windows, current youth registration and current tie-break verification remain separate.

No real club brands, player likenesses or licensed fixture list added.
