# Steam release checklist audit, 17 December 2026

This compares every item in [STEAM_RELEASE_TODO.md](STEAM_RELEASE_TODO.md) with what the repository actually contains, at revision `c2a70f1` on the `ccr-b6847c8c-5exchj` branch.

**How it was done.** By reading the code, tests and CI configuration, item by item. Nothing here was play-tested by a person for this audit. "Done" means the rule exists in `src/game` (or `desktop/`), a screen uses it, and usually a test covers it. It does not mean the feature is good, balanced or finished to a store standard.

**Why this exists.** The checklist was written early. Most of its boxes are still unticked even where the feature now works, so it understates progress on the game and does not show which gaps are real. The boxes have not been changed in bulk; use this page to decide which to tick.

## Summary

| | Items |
| --- | --- |
| Done in code | about 300 |
| Partly done | about 105 |
| Not done | about 90 |
| Cannot be judged from the repository (needs Steamworks, a person, hardware, legal or design work) | about 50 |

Every box that was already ticked (27) was checked and is backed by the code. Two need a caveat: the automated build check lints `.js` files only, not TypeScript, and the controller/mouse hybrid item is covered by a browser scenario that CI does not run.

By area:

- **The game itself is mostly built.** Career loop, saves, season simulation, playoffs, offseason, contracts, staff, board and finance, inbox: sections 1–3 and 7–13 are roughly 85% done.
- **Records and legacy are the thinnest game area.** Section 15 has more missing than done.
- **The desktop build is done apart from Steam features.** Section 20: 13 of 17.
- **Store, trailer, marketing and Steamworks have barely started.** Sections 21–24 are almost all "not done" or "needs an outside step".
- **Code structure.** `App.tsx` is still 2,628 lines; several refactoring files were written but never connected (see below).

## Fixed as part of this audit

- **Club title counts were wrong.** The Season Summary said the champion "now stands on N titles" using the club's fixed starting number, so a title won in the career never counted. It now adds titles won in archived seasons and the season just finished (`src/game/clubTitles.ts`, `test/club-titles.test.mjs`). The Roster page's "Championship Banners" uses the same count.
- **"NBA Cup-style"** in the NABL competition note is now "in-season cup".
- **`docs/STEAM_PLAYTEST.md`** said the Windows build had never run on Windows; CI runs it on every pull request.

## Done since, on the candidate branch

Added on 23 December 2026 and marked below as missing or partly done at the audited revision: the credits page and the version number in the game (41, 42), club reputation that moves with results (64, 435), and the trophy night with its finals MVP (404, 406). What was tested is in the [product specification](PRODUCT_SPEC.md#22-december-2026-integrated-candidate-verification).

## What is missing, by section

Only the items that are partly done or not done. Numbers are line numbers in `STEAM_RELEASE_TODO.md` at this revision.

### Game

**1. Core game loop.** Not done: credits/about screen (41), manager reputation (63), club reputation changing over time (64; `team.reputation` is read everywhere but never written). Partly: version number shown in game (42; only inside the desktop problem report), onboarding (43; first-week guide only), difficulty (47; only a custom club's tier), rivalries (65; text only, no effect), storylines across seasons (66).

**2. Saves.** Partly: playoff brackets are archived as scores, not as a bracket (91); no "Save now" button, only autosave and export (94).

**3. Season play.** Partly: the opponent scouting report is team-level only (132).

**4. Match engine.** Not done: mentality or composure in close games (164); staff scouting quality affecting previews (165). Partly: no test of home-court win rate (148), no NaN check over simulation output (157), pace comes only from tactics (163), tactical matchups are not opponent-specific (166), the 1,000-game harness runs 500 games in development builds only (167).

**5. Players.** Not done: award history (202), injury history (206). Partly: overall offence, defence, athleticism and mentality ratings and the mental sub-ratings are computed in `PlayerAttributePanel.tsx`, which nothing shows (187–190, 194); career stat totals (201); player history timeline (199); morale reasons on the profile (203); development trait (205).

**6. Roster.** Not done: drag-and-drop rotation (232). Partly: sort by stats is points only (218); attribute leaders read archetype numbers rather than the skills the engine uses (227); no staff opinion on your own players (238).

**7. Tactics.** Not done: opponent-specific tactics (258), saved tactic presets (259). Partly: court diagram (254), bench units (256), staff tactical warnings (257), tactical familiarity outside a live match (260), identity label from the chosen settings (261).

**8. Training.** Partly: weekly training report (278), overtraining warning (279).

**9. Contracts.** Partly: staff contract advice only lists expiring deals (302); no free-agent signing deadline (305).

**10. Staff.** Not done: staff input into match previews (334); staff wages in the club's projected costs (335; staff use a separate allowance). Partly: only two duties can be assigned (316); contract advice does not depend on staff skill (333).

**11. Board and finance.** Partly: transfer budget is a forecast, not spendable (346); revenue has no playoff effect (356); no cash prize money (357); sponsorship was visual only at the time of this audit (358); the candidate has since gained paid sponsor deals.

**12. Inbox.** Not done: offseason reminders (381), rivalry news (382). Partly: staff reports go to the phone, not the inbox (378); player concerns only after camps (379); scouting reports are not in the inbox (385); no archive action, and pin/snooze live in preferences rather than the save (386).

**13. Playoffs.** Not done: playoff MVP (404), trophy presentation screen (406). Partly: bracket polish (402), best-of series is fixed by league rules (403), finals recap (405).

**14. Offseason.** Not done: club reputation changes (435), season awards archive (437), hall of fame (438). Partly: the offseason is a plain panel on the Summary page (413); development and veteran watch lists (417–418) and the offseason checklist (420) exist only in `OffseasonScreen.tsx`, which nothing shows, and that checklist still marks working steps as "Planned"; young players only develop at rollover if a camp is chosen (424).

**15. Records and legacy.** Not done: club titles updated (449, now fixed for display; `team.championships` itself still never changes), award winners by season (454), team records (455), biggest wins (456), hall of fame (458), manager milestones (459). Partly: career stats (453), best seasons (457).

**16. Interface.** Not done: optional UI sounds (488). Partly: the no-glow rule is enforced by an override sheet, not a check (465); the offseason screen (471); several button families (476); tablet widths (481); real monitors (482); loading, empty states and tooltips have no shared pattern, and tooltips are mouse-only (490, 491, 493); key rebinding (494). Nine items are design judgements.

**17. Accessibility.** Not done: no check for information shown only by colour (508); colour-blind mode (513). Partly: real monitors and TVs (500–501); contrast checked only for custom club colours (502); click-target sizes checked on phones only (504); no accessibility lint, because ESLint only covers `.js` files (506–507); no recorded keyboard-only pass (516). High-contrast mode (514) works but is unticked.

**18. Performance.** Not done: no render profiling (527). Partly: phone freeze only emulated (525), no infinite-loop check beyond page errors (526), archive drawing time not measured automatically (536).

**19. Code structure.** Not done (10 of 18): `DashboardView`, the navigation config and helpers are still inside `App.tsx` although copies exist in `components/DashboardView.tsx`, `appConfig.ts` and `appHelpers.ts`, which nothing imports; `types/appState.ts` is unused; the temporary global type file and the global backup bridge in `localSave.ts` are still there; no save hooks; no component previews.

### Desktop and Steam

**20. Desktop build.** Not done: auto-updater (590; Steam would normally handle this), cloud saves (593). Partly: release reproducibility (586; no signing, installer or depot), Steam Deck control pass (591; emulated only).

**21. Steamworks.** Not done in the repository: SteamPipe upload scripts (605), achievements (620), rich presence (622), screenshots (623), a demo (626). Partly: Steam Cloud is planned in `DESKTOP_BUILD.md` but not configured (621). Nineteen items are owner or Valve steps. Updated 23 December: the upload script and 23 achievements are in the repository (605, 620). Both wait for an App ID; see [STEAM_SETUP.md](STEAM_SETUP.md).

**22. Store assets.** Present at Steam's sizes: library capsule 600×900, library hero 3840×1240, library logo 1280×720, client icon (637–640; not uploaded, still unticked). Not done: header, small, main and vertical capsules (633–636), trailer (643), short and long descriptions, feature list, system requirements, "about this game" (644–648), press kit, social templates, announcement images (654, 656, 657). Partly: community icon needs a 184×184 export (641); screenshots are development shots below 1920×1080 and some predate the new logo (642). Updated 23 December: the four capsules, eight 1920×1080 screenshots, both descriptions, a feature list and draft system requirements are in [`packaging/steam/store`](../packaging/steam/store/README.md) (633–636, 642, 644–648). They are drafts for the owner, and the requirements have not been measured.

**23. Trailer and screenshots.** Nothing store-ready. The longest video clip is 10 seconds; there are no tactics, staff, offseason or season-summary screenshots. Updated 23 December: a 61-second trailer of recorded play was made and sent to the owner. It is not kept in the repository. Season-summary and offseason pictures are still missing.

**24. Marketing.** The logo is confirmed. Everything else is not started or is an owner decision. Updated 23 December: the installed program is named Hardwood Champions. The root `package.json` keeps its old internal name, which players never see.

**25. Legal.** Needs the owner's attention before a store release:
- The NABL's clubs are invented, but their cities and internal IDs mirror NBA franchises (for example `nabl-nyk`, `nabl-lag`) (711). Updated 23 December: their scoreboard codes no longer do (New York is NYS, Brooklyn BKS). The IDs are saved in careers and never shown.
- Updated 23 December: the panel in **League** no longer links to real leagues' documents. It describes each fictional league in a sentence or two; the research and its sources are in [LEAGUE_GOVERNANCE.md](LEAGUE_GOVERNANCE.md).
- Updated 23 December: the game ships the licences of its npm packages and fonts and shows them in **Settings → Open-source licences** (718). [ART_PROVENANCE.md](ART_PROVENANCE.md) records where the art came from, with a draft answer for Steam's AI question; the unknowns in it need the owner (715, 719).

**26. Testing.** Not done: known-issues list (758), balance feedback form (759). Partly: no reset-career test (748); the feedback form copies text but sends nothing (757). The Python browser scenarios in `test/browser/` are not run in CI.

**27. Release gates.** "Ten consecutive green commits" is not met: one commit on this branch failed CI (a merge mistake, fixed in the next commit).

## Unused code found

These files are complete but nothing imports them. Each is either a feature that was never connected or a leftover:

- `src/components/OffseasonScreen.tsx`, `SeasonSummaryOffseasonPreview.tsx`, `CareerRolloverPreview.tsx`: a styled offseason screen with development, veteran and checklist panels.
- `src/components/PlayerAttributePanel.tsx`: overall offence, defence, athleticism and mentality ratings.
- `src/components/ClubProfileScreen.tsx`: club profile with rivalries.
- `src/components/DashboardView.tsx`, `src/appConfig.ts`, `src/appHelpers.ts`, `src/types/appState.ts`: refactoring copies of code still inside `App.tsx`.
- `createDelegatedStaffReport` and the "Opponent Preview" and "Rotation Advice" staff outputs in `src/game/staffManagement.ts`.
- Old `src/gameSim.js`, `league.js`, `player.js`, `storage.js` and `team.js` appear unused.

## Systems that used to run in one league

Board employment, board notes, objectives that refresh each season, dismissal and the job centre, ticket pricing, gate income and the matchday wage reinvestment now run for every club in every league. So do the Club Academy and the Trade Centre. All of this was implemented locally in December 2026 and has not been verified in a candidate or live. Board and matchday money is shown in the career's display currency. NABL clubs keep the Governor briefing as their board meeting; the two board directors meet clubs in every other league. Job vacancies after a dismissal are still in the GM's current league only.
