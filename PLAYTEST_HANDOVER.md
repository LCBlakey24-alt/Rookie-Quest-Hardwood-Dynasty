# Playtest and improvement handover — branch `ccr-b6847c8c-5exchj`

## Revision situation (please read first)

- The revision you quoted, `c78b66b09bddfdf81a7c7118bb3557b515316759`, is **not on GitHub** and no "source-update pack" was found in this environment. If that build exists on a local machine, please push it; nothing from it was lost by this work, which is additive.
- All work here is based on the real tip of `gm-release-candidate`, `d7b0c96` ("Render and persist photographic player identities throughout GM careers", 368 tests), and is pushed as three commits on `ccr-b6847c8c-5exchj`. Nothing is merged or published.

## What was tested, and where

- **Environment**: Linux cloud container, Chromium via Playwright, 1440×900 and 1280×720, CPU throttled 1× and 4×, reduced-motion both ways, network blocked to the game origin (confirming portrait generation makes **zero external requests**). The supplied Nottingham Season 42 save could not be found, so an equivalent importable Season-42 Nottingham Outlaws save with 14 studio faces was generated and used through the real Load Game → Import flow.
- **No Windows machine was available.** The packaged Windows app — first launch, save, full close and reopen, and importing a real long-career save — still needs a human playtest. Full close/reopen *was* verified here with a persistent Chromium profile: career record and all 14 faces identical after relaunch.

## Reproducible problems found, fixed, and verified (commit `a464fdf`)

| Problem | Before | After |
|---|---|---|
| Double / mistinted eyebrows on every donor-eye face | donor brow blended over base brow | donor eyes fade in below the base brows; brow band pixel-identical to base (0.00/255), donor eyes present (23.89/255). Before/after grid: `docs/art/portrait-brow-fix.webp` |
| Stray donor hair lock over the left eye (plates 01, 12 variant-1 eyes) | visible curl at dossier size | retouched out, reproducibly, by `scripts/portrait_eye_retouch.py` |
| Blank-face frames returning to roster / revisiting dossiers | 37–55 blank roster frames per run at 4× CPU; repeat dossier up to 504 ms | **0** blank frames at 4×; repeat dossiers avg ~115 ms, max 147 ms (shared decoded head cache: squad + 32 dossiers stay warm) |
| Slow first dossier open | avg 421 ms at 4× | hover/focus pre-render: avg 174 ms with a 300 ms dwell |
| Staff offer close dropped keyboard focus to `<body>` | focus lost, scroll jumped | focus returns to the candidate's button, scrolled into view (fixed in `efa55c8`) |
| First dossier visit still rendered on demand | avg 421 ms at 4×, 12 blank frames | the roster quietly pre-renders the whole squad's dossier faces during browser idle time: after a few seconds on the roster, first visits avg 116 ms with **0** blank frames; even browsing immediately improves to avg 181 ms, 1 blank frame |

Focus and scroll in the roster were already solid (10/10 before and after). No stale previous-person faces were ever observed (and the playtest now watches every frame for them).

## Quality improvements

- **Wider face bank** (`a464fdf`): every plate gained a third donor variant per feature (`NN-features2.webp`, ~700 KB total, generated offline by `scripts/portrait_studio_extra.py`). Only careers started from now on use it (`portraitCohort.faces = 3`); saved appearances keep their exact recipe maths and never even fetch the new atlases, so **existing identities are preserved to the pixel** — this is regression-tested with frozen recipe draws. All 24 new eye patches were inspected with the brow fade applied; two inherited the same stray lock and were retouched by the same script.
- **Staff faces** (`efa55c8`): retired players on staff keep the real face they played under; named staff with no playing identity get a club monogram card (the plate bank is all young male athletes — inventing older faces from it would look wrong). Adding a dedicated staff/older plate set later is the honest path, via the documented scripts pipeline.
- **Logo installed** (`404d0e8`): title menu, dashboard signature, favicon crest, README. Capped at 28% viewport height so the 720p TV layout never overflows (caught by `title_sequence.py`).
- Docs updated: `docs/PLAYER_PORTRAITS_AND_KITS.md` now documents the studio engine, the brow rule, the third-donor gating and how to add plates.
- Note: your 2D-overlay idea (base heads + feature overlays) already exists in-game as the version-1 SVG portrait layer, which remains the fallback for legacy appearances.

## Gameplay: possession engine version 6 (competitive balance)

Measured through the real BSBL quick-clock path (workloads + competition rules), engine 5 produced implausible basketball: equal teams averaged 119 points each with a mean margin of 16.4, 37% of equal games were 20+ blowouts, and the league's best team beat its worst ~99% of the time with a +29 mean margin — violating the design doc's "no team is ever a 0% or 100% chance" rule. Engine 6 adds three things, all gated so versions 3/4/5 finish paused fixtures byte-identically:

- **Game flow**: the engine reads the scoreboard. A side protecting a lead past 8 points coasts slightly; the side chasing lifts; a flat settle term brings totals to believable 40-minute scores. Live coaching passes the cumulative score into each minute; the halves path carries the first-half score into the second.
- **Per-game team form**: each side draws a small bell-shaped shooting-touch offset once per fixture (±5% shot chance at the extremes), shared by every shot that night — hot and cold nights are how real upsets happen. Clock fixtures (Quick Sim and Coach Live) draw it from the shared possession stream on the first minute so both modes reconcile exactly; the bare halves path draws it at tip-off. It serializes with the fixture, so paused matches resume with the touch they tipped off with.
- **Split rating sensitivity**: shooting skill keeps most of its bite (×.8 — development and stars stay felt; the +10pp-per-36-rating-points shooting guarantee still passes), while the grind terms that stack across every possession (turnovers, contests, rebounds) are damped to ×.5.

After (seeded, N=160 per scenario): equal teams average 109 points, margin 9.8, 34% of games within 5, 8% blowouts; best-vs-worst favourite ~95% (exactly the documented cap) with mean margin ~17; a ~3.5-OVR gap gives the favourite ~80%. A new seeded regression suite (`test/match-balance.test.mjs`) locks these bands through the quick-clock path. Tests that relied on exact engine-5 streams or on strict isolation (free throws changing nothing downstream — impossible once the engine reads the scoreboard) now pin `engineVersion: 5` explicitly, which keeps their original byte-exact expectations meaningful.

## Gameplay: Analytics screen (was the last "Soon" stub)

The Analytics nav entry is now a real screen, computed entirely from stored results so it always agrees with the Results screen and adds nothing to the save: season profile with league ranks and a win/loss margin strip, the four factors (attack and defence vs the league average), a player value board from the possession-impact ledger (points created vs points given straight back, coached fixtures only — the screen says so), and a season shot profile with the aggregated court shot chart for fixtures that tracked exact spots. Pure maths lives in `src/game/seasonAnalytics.ts` with its own unit suite (`test/season-analytics.test.mjs`), including a guard that the aggregation can never mutate stored results (the shot-line merge returns one operand by reference when the other is empty, so the module always seeds a fresh line).

## Gameplay: league leaders, MVP race and honest season awards

The League screen now carries an individual season race, read straight out of stored box scores so every simulated fixture counts: top-five boards for scoring, rebounding, playmaking and efficiency (qualification scales with the busiest schedule; the efficiency board needs eight attempts a night so tiny hot streaks can't top it), and a transparent MVP race — nightly production (points + 1.2 × rebounds + 1.7 × assists) scaled by the club's winning percentage, with the formula printed on the table. Your own players are highlighted. The Season Summary's awards stop being placeholders: the MVP is the race winner with their real stat line (falling back to ratings only when a save carries no results), and the morale-based "Defensive Player" is replaced by Best Defence, the club conceding fewest points per game. Maths in `src/game/leagueLeaders.ts` with its own suite (`test/league-leaders.test.mjs`): traded players' rows follow their newest club, cameo games can't lead rate boards, and the MVP blend is pinned.

## Deliberately not done

A persistent cross-session head cache (storing rendered faces in browser cache storage) was considered and rejected: restored pixels would bypass the renderer's art-fallback guarantees, and any future art change that forgot a version bump would silently serve stale faces — the exact identity-drift bug class this project guards hardest against. The in-memory cache already removes all in-session jank.

## Verification state

- All 18 GM screens were swept with a console/page-error listener (Dashboard through Playoffs, Staff Recruitment included): zero errors.
- `npm test`: **388/388** (378 after the portrait work + 3 new match-balance calibration tests; 7 existing tests re-pinned or version-pinned for engine 6 as described above).
- Browser suite on the final build: career_portrait_studio, studio_render_quality, scouting_portraits, lineup_portraits (3 configs), staff_recruitment, staff_offers, kits_and_focus, controller_launch_flow, title_sequence, and the new gm_portrait_browsing all pass. (`staff_club_transition` needs its pre-existing `HARDWOOD_STAFF_RETURN_FIXTURE` env fixture — not a regression.)
- 48 third-donor faces were rendered through the real pipeline at dossier and roster size and inspected: single brows, no stray locks, coherent beards, collars meeting necks.

## Still needs a human

1. Windows packaged app: launch, create career, save, fully close, reopen, import a long-career save.
2. If `c78b66b09…` exists locally, push it so this branch can be rebased onto the real latest.
3. Review and merge decision on `ccr-b6847c8c-5exchj` (nothing was merged or published).
