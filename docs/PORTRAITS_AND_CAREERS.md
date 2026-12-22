# Portrait fit and long careers

Candidate based on `6c0903d` (club identities and replay archive). These checks use fictional, disposable careers.

## Portraits

Keep the original face at a consistent aspect ratio. The 24 reserve portraits, 22 named players and six media-day originals share a jaw position in the 120 × 144 frame. The crop is centred using the two neck edges below the chin. The front binding sits below the jaw. Only the short strip inside the collar extends the original neck texture. When adding a plate, regenerate its landmarks with `scripts/portrait_studio.py` or supply the matching media coordinates in `src/game/portraitFit.ts`. Check compact and full views, the local fallback and both collar types. A staff outfit has its own layering.

The jersey samples the selected uniform and retains separate marks. It uses the small asset for compact portraits and the full asset for profiles. No new face downloads or image service are needed. When a managed game finishes, the box score can keep the public appearance and position for later reports. A missing historical face cannot always be recovered from an old save. No image bytes are stored in the report.

## Season continuity

- The result archive records the employer for that season. Older rows use the stored evidence of who the manager represented.
- Resume advances the seeded stream directly to the recorded draw count. Zero draws is a valid starting position.
- After a game, form retains 60% of the difference from 70, rounded toward neutral. Minutes, workload and injury still matter. For stints of eight minutes or more, a recorded shooting line can move form by up to four points. Both clubs use the same calculation. Rivals carry form alongside fatigue for dated fixtures in the same season. Old fatigue-only records use the original rating until a result is recorded. Undated games still use the regular roster for opponents.
- Only new solo players use progression version 2. Version 1 save files without the field keep their original rules, points and attributes. XP still accrues when all ratings reach 99.
- Overall starts at 66 and reaches 88 at level 110 for a new player. The first five pregame practices per skill give permanent gains. Further practices boost that game.
- Individual workouts and purchases have separate costs for each skill. The first three increases cost one workout or point each. The next three cost two each, and so on. Workouts earn 25 XP even between gains. Each of three camp sessions gives up to +2 and 50 XP. Unfinished training carries across a signing.

## Reproduce

Run from the root with the lockfile, Python with Pillow and Playwright, and a local Chromium install. Use the local server address and executable on the test system.

```sh
npm ci
npm test
npm run kits:check
node test/soak/gm-careers.mjs 5 BSBL NABL IB2 FPL OPS CPL
GM_SEED=4427 GM_CLUB_ID=ops-07 node test/soak/gm-careers.mjs 5 OPS
node test/soak/solo-career.mjs NABL 7
node test/soak/solo-career.mjs NABL 2 legacy
node test/soak/solo-career.mjs BSBL 8
```

Serve the built files with `python -m http.server 8884 --bind 127.0.0.1 --directory dist` in another terminal.

```sh
export GAME_URL=http://127.0.0.1:8884 CHROMIUM_PATH=/usr/bin/chromium
export HARDWOOD_BOARD_FIXTURE="$(mktemp)"
node --test test/board-employment.test.mjs
for path in bristol_media_day lineup_portraits arena_and_portrait_bank world_player_portraits \
  career_portrait_studio studio_render_quality gm_portrait_browsing scouting_portraits \
  kits_and_focus custom_club_brand historical_portraits club_reports replay_archive \
  gm_staff_layout solo_form solo_player_career board_employment
do
  python "test/browser/$path.py" || exit 1
done
```

Before tuning form, six five-season simulations covered 13,615 senior and 4,455 college games, five full drafts and 60 save round trips. The Iberian club won promotion. Bristol repeated with the same champions after the faster RNG resume. These runs exercise game modules, with separate browser tests for actual actions. They do not measure league parity. Two managed clubs won all five titles in this fixed-seed run. The updated harness runs delegated coaching and rival workloads. With the same setup and seed 4427, Cairns went from five titles in five seasons to one when temporary form replaced accumulating bonuses. Sydney’s mean form ahead of game 20 fell from 99 to 74.1 in a comparison run. These are observations from specific saves. Compare long-term rival development across more leagues before drawing balance conclusions.

The solo test greedily trains weaker attributes, spending available points and using all camp sessions. With seed 191 in the 82-game league, average attributes reached 81.8 after two years and the final attribute reached 99 in season seven. Check the same strategy against other positions and schedule lengths before treating it as a typical career. Browser phone widths are simulated. Physical handhelds, consoles and the Windows executable still require device tests.
