# Hardwood Dynasty: what is missing before release?

**Verdict:** A working Manager Mode prototype, not yet a release candidate. The first version should sell one promise: **take over a fictional basketball club, win with a plan of your own, and build a team worth coming back to next season.** Start with the existing league on desktop. Everything else has to earn its place.

## What already works

- Twelve fictional clubs, custom club setup, schedule, standings, playoffs, a champion and rollover into a new season.
- Rotation and minutes, pace, shot emphasis, defence/rebounding settings, player roles, a possession simulation, a real half-time pause, and post-game box scores and shot splits.
- Twelve match-linked skills, separate practice sessions, fatigue/injuries, basic development, staff control and one-off overrides.
- Contracts and the free-agent market, some rival bids, persistent recruits, staff hiring and assignment, staff stat sheets and role-fit comparisons.
- Browser save, export/import, desktop and TV display presets. Prior automated and browser runs proved out a 139-fixture league-and-playoff season; that is not proof of a stable multi-season career, physical controller play, or a Steam/console release.

## P0 | Before an outside playtest

- [ ] **Make saves trustworthy.** Large custom crests can make storage reject a save while the dashboard claims it saved; the retry can delete a usable backup, and Export can fetch an older career. Reproduced with a capped storage harness, not reported by a player. Report primary and backup outcomes separately; keep the last confirmed timestamp, preserve a usable backup, export the open career, and avoid duplicating artwork across team and pending-match data. Test real uploads, failed storage, valid old imports and resuming at half-time.
- [ ] **Prove repeatable careers.** Test at least three consecutive seasons with a big club, a small club and a custom club, using hands-on, delegated and mixed play. Reload before matches, at half-time, after offseason decisions and after import into a fresh profile. Check fixture counts, unique players, minutes, contracts, rosters, league tables and archived stats. Run a longer automated soak for performance and data growth.
- [ ] **Teach the first 15 minutes.** Guide players from choosing a club to seeing the board objective, checking availability, selecting or delegating a lineup, playing a game, and reading what worked. Make Quick Management and Hands-on discoverable without hiding options. Provide short explanations in context, not a tutorial wall.
- [ ] **Make match day readable and useful on a normal laptop.** Add a short possession/event feed, shot profile and clear explanations of swings, substitutions and tactical trade-offs using events the engine actually produces. Give players clear next actions after Results. Check keyboard/focus and readable controls on 1366×768; keep the TV layout legible at 720p/1080p. Physical controller support is a separate test.
- [ ] **Run an independent prototype test.** Get five people outside development to play without being coached, ideally some basketball fans and some management-sim players. Watch where they get lost. First target: four of five finish a first match unaided; at least three explain a result and make a second intentional decision; at least two voluntarily return to the same career. Treat this small group as a diagnostic, not proof of demand.

## P1 | What makes the manager game worth buying

### Match engine and tactical identity
- [ ] Give possession outcomes more basketball context: play creation, shot quality, on-ball and help defence, foul drawing vs free-throw accuracy, offensive rebounds and turnover causes. Track real opportunities and results so scouting can explain them.
- [ ] Make lineups and opposing systems meaningfully interact. Add matchups, substitutions/stints, foul trouble and more useful half-time decisions than pace. Let the manager see why a change worked and the downside it brought. Start with a text/2D view; 3D isn't needed to prove this.
- [ ] Test across many seeded matches: realistic pace and efficiency, shot distribution, usage, foul rates, upsets and no one unbeatable tactic. Establish season-appropriate basketball benchmarks before calling it realistic.
- [ ] Ship rating-based player styles in the actual game. The draft catalogue has 28 styles using existing ratings and 22 that need new mechanics; those labels aren’t live. Show qualifying ratings, recruitment fit and limitations rather than rewarding overall or counting the same skill twice.

### Squad building and development
- [ ] Add proper player search, shortlist, comparisons, scouting assignments and uncertainty. Explain what a player brings to *your* scheme. Separate ratings, tendencies, observed output and coach instructions.
- [ ] Expand roster turnover: ageing, retirement, incoming prospects and sensible AI recruitment/renewals across the league. Complete core offseasons so year three feels different from year one. Add trades, loans, drafts or registration only where compatible with the league rules.
- [ ] Add individual development plans with observable skill progress, meaningful choices around workload and playing time, and more believable injuries/recovery. Manager may delegate routine actions but should see what happened.
- [ ] Make roles and playing-time expectations matter, with morale and contract decisions that make sense. Give AI clubs coherent needs, budgets, and reasons to make offers.

### Staff and manager control
- [ ] Keep the current independent choices for training and lineups and preserve temporary overrides. Add manager guardrails: protected starters, minutes targets/caps, tactical preferences, and inbox explanations when staff cannot satisfy them.
- [ ] Turn role fit into optional job offers. Store agreed job, salary and term separately from profession, ratings and listed pay; willingness can produce a refusal or counter. Delivered duties and reports must use the signed role, even after reload. Add expiry, renewal and vacancy handling before calling it a full staff market.
- [ ] Make growing a department feel different from changing labels. Add bounded scout assignments and distinguish coaching plans, workload advice, opponent reports and contract recommendations. Final approval for deals stays with the manager. Fix the draft contract briefing so a signed renewal no longer appears on the expiring list.

### A career worth returning to
- [ ] Give the starter league original identities, rivalries, board goals and differences in club budgets and expectations. Add a useful inbox, honest season summaries, awards, records, career histories and meaningful consequences for results.
- [ ] Make a small club rebuild and a favourite chasing a title different problems. Connect wages, income and spending to the decisions the current board and finance screens actually expose. Save deep arena economics and league growth for later.
- [ ] Improve desktop navigation, first-run setup, accessibility and explanation of key ratings. Keep original team crests; invest in stronger detailed kit art, animation and sound only after the loop is proven. Add reduced-motion, contrast, readable text and actionable empty/error states.

## P2 | Before a paid desktop release

- [ ] Provide an installable and updatable desktop build, a proper load/manage save screen with independent slots, reliable manual backup/import/export, and safe save migration across releases. Test offline behaviour, long careers, updates and recovery on supported hardware.
- [ ] Decide the supported interaction honestly: keyboard/mouse first, physical controller and TV from setup through match and offseason if advertised. Console support is a later platform decision, not covered by TV mode. Mobile stays deferred.
- [ ] Define the release scope and performance targets; run a wider beta, regression tests and patch/recovery drills. Keep a way to report errors with build and save context; do not assume you need to collect gameplay data.
- [ ] Prepare a genuine gameplay demo, screenshots/trailer, store copy that matches the build, original/licensed assets audit, settings/credits/help, and a realistic support and update plan. Verify current platform rules when release work starts. Choose Early Access only if the playable career is already worth the asking price and the support commitment is sustainable; don't sell a roadmap.

## P3 | Expansions, not first-release blockers

- [ ] **Global leagues:** data-driven local rules inspired by real country structures and original brands, cross-league movement, registration, licensing, cups, tier movement where appropriate, and rulesets that don't break existing careers. Prove a second contrasting league before scaling globally.
- [ ] **Club and league growth:** upgrades for facilities, seating, stands, lighting, pre-shows, parking and fan nights; plausible effects on demand, finances and reputation. A star staying can lift club and eventually league appeal, not guarantee wealth.
- [ ] **Player Career:** a separate text-led loop with coach/trainer messages, relationships, fictional map locations, training mini-games, moves between leagues and optional chapters added to the same game. Don't make it a dependency of Manager Mode.
- [ ] Detailed kit/crest customisation, richer league editors/modding, better match visuals, consoles, mobile or multiplayer only when there is demand and scope to support them.

## Suggested order for the next build

1. Fix save failures, backups and export; run a three-season reliability test.
2. Make the first three matches understandable and competitive. Add foul drawing/free-throw conversion as one explained skill pairing, actual player styles, and a match report that shows why decisions mattered.
3. Prove a different squad and challenge in year two, then run a five-person desktop test and let their behaviour reorder the rest of the backlog.

**The test of success:** someone loses a game, understands enough to try something different, and comes back to see whether it works. Headline feature count is secondary.
