# GM interface review and regression checks

This is a follow-up to the 21 December 2026 page review of the Hardwood Champions branding candidate (#198). This is a candidate, not a statement about what is live. Keep simulation rules, club IDs and saves independent of the display title.

## What the GM should see

- **Fixtures and standings:** A future opponent is the next game, not game day. With no league results, do not show a leader, confirmed qualification, or pre-game rank. Date and league rules belong beside the fixture.
- **Knowledge and evidence:** An own-squad comparison can show ratings. An unscouted rival cannot be exposed through an alternate screen. Public box scores and attributed staff assessments are distinct. Do not present potential as a performance award.
- **Results:** A game’s event feed belongs to that game. A prior coached replay is a separately labelled archive; the newest result still has its own box score and play-by-play when available.
- **Training:** Clearing sessions is not the same as booking rest. The player needs to see which team and individual sessions will be removed, and which training plan is active.
- **The office:** Put decisions, deadlines, board objectives and remaining wage room ahead of optional detail. Differentiate official updates from rumours and accepted offers from completed signings.

## How to verify

Start with `npm test`. For the browser smoke, start Vite and run `GAME_URL=http://127.0.0.1:4182/ CHROMIUM_PATH=/path/to/chromium python test/browser/gm_ui_audit.py` in an environment with Python Playwright. This starts disposable Bristol and Orlando careers and verifies opening wage quotes, season/analytics empty states, the NABL draft gate, college prospect copy and reloading a save. Check that opening an older coached replay never masks a newer simulated game. Also verify clearing a training date and reopening the save, and that the player comparison enumerates own-squad players only.

Still separate: all-club and long-career sweeps, physical controller/TV checks, real devices and Steam assets. Do not treat a pass on the browser smoke as a release approval.
