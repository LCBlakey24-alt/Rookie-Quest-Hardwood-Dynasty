# Career Loop Vertical Slice

## Release candidate playtest, 7 December 2026

| Status | Evidence or remaining work |
| --- | --- |
| Playable in the candidate | Bristol finished 132 league fixtures and seven playoff games, reviewed its budget, extended Ruben Scott and played its first Season 2 fixture. A newly hired staff member renewed into a new role in one save. In another, the contract expired and a replacement filled the vacancy. Browser reloads preserved the archive, contracts and opening result. |
| Playable in the candidate | Orlando finished its college championship and 1,230-game pro schedule, completed the playoffs, made a manual draft pick and archived 60 unique selections in order. The selected player joined the Season 2 roster with the same ID. The opening result survived reload. |
| Match and identity | Quick Sim and all three live playback speeds produced the same quarter scores and player box scores from one Bristol save with unchanged coaching. Bristol and Leeds were exercised at desktop and phone sizes. The two careers use the same game logic across layouts. |
| Untested in this pass | Physical TV, controller and Steam/Windows builds, career-length browser play over decades, and current public playtest parity. Starter staff are a fixed pool. The staff renewal checks cover contracted hires. These simulations exercise the two fictional league profiles. Real-world rule accuracy needs a separate review. |
| Planned | Player Career, 3D highlights and collectible cards. |

The repeatable browser runs are in [Bristol career](../test/browser/bristol_career_slice.py), [Orlando career](../test/browser/orlando_career_slice.py) and [match playback](../test/browser/live_scoreboard.py). Run them against a local production build using Playwright, `GAME_URL` and `CHROMIUM_PATH`.

## Original implementation plan

The sections below record the original build sequence and its starting state.

The target is a complete playable loop:

New Career -> Regular Season -> Playoffs -> Season Summary -> Offseason -> Next Season.

This is smaller than full Steam readiness, but it proves the game is a real multi-season management sim.

## Goal

The player should be able to start a career, play through one full season, complete playoffs, enter offseason, process rollover changes, and start season two without the game breaking or losing state.

## State at the start of the slice

Already present:

- Team selection.
- Regular season fixtures.
- Match simulation.
- League table.
- Playoffs.
- Season summary.
- Offseason model helpers.
- Offseason screen component.
- Career save model types.
- Local save/export/import.

Not fully connected yet:

- Offseason is not part of the actual save loop.
- Next season is not generated.
- Career season number is not persisted.
- Champion history is not archived.
- Contract rollover is not save-backed.
- Player ageing is not applied through UI action.
- Staff is visible but not save-backed.

## Phase 1: Make Offseason Visible Safely

Required:

- Add offseason preview to Season Summary.
- Show locked offseason state before champion exists.
- Show full offseason preview once champion exists.
- Avoid App.tsx changes if possible.

Success condition:

- Player can see offseason planning after completing playoffs.

## Phase 2: Add Career Progression Utility

Create a utility that takes the current season state and returns next-season state.

Required helper should handle:

- Increase season number.
- Clear regular-season results.
- Clear playoff results.
- Progress player ages.
- Progress contract years.
- Archive champion.
- Archive standings.
- Archive results.
- Reset condition/development reports.
- Reset training if needed.

Success condition:

- A pure function can create next season state without touching React.

## Phase 3: Add Start Next Season Action

Required:

- Button in offseason/season summary.
- Calls rollover helper.
- Updates app state.
- Returns player to Dashboard.
- Save persists after rollover.

Success condition:

- Player can finish Season 1 and begin Season 2.

## Phase 4: Save Model Upgrade

Required:

- Persist currentSeason.
- Persist career history.
- Persist career phase.
- Preserve backwards compatibility with old saves.
- Save migration if fields are missing.

Success condition:

- Reloading after offseason still shows correct season/history.

## Phase 5: First Multi-Season Test

Manual test:

1. Start new franchise.
2. Simulate regular season.
3. Simulate playoffs.
4. View summary.
5. Start offseason.
6. Start next season.
7. Simulate at least one Season 2 fixture.
8. Reload page.
9. Confirm Season 2 state remains.

Success condition:

- No crashes.
- No lost state.
- No impossible data.

## Phase 6: Polish The Loop

Required:

- Better offseason copy.
- Clear next-season confirmation.
- Season number visible in header.
- Champion history visible.
- Contract expiry impact clear.
- Player ageing report clear.

Success condition:

- The loop feels intentional, not like a debug tool.

## Next Recommended Code Step

Create `src/game/careerRollover.ts`.

It should be a pure utility file first. Do not wire it into App.tsx until it builds cleanly.
