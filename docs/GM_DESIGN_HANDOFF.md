# Hardwood Dynasty: GM design handoff

GM mode is the launch focus. Player Career, international expansion and controller/console packaging are not part of this pass. The current project is a React/TypeScript browser prototype. Test at 1280×720 TV and 1440×900 desktop before changing mobile.

## Journey and boundaries

1. **Title:** Continue, New GM Career, Load Game and Settings. Current browser save and rolling backup are not permanent career slots. Export keeps an independent file.
2. **Take the job:** select a club, read its existing regular-season objective and staffing allowance, then choose hands-on, delegated training or delegated training and lineup. The fictional custom franchise takes an existing league slot. No club selection or save changes until Accept Job. Leave recurring reports off unless the GM names an employed reviewer.
3. **First week:** land on the existing dashboard. One optional, real lineup decision; prepare, coach live or quick sim; then read actual results and staff reviews. Keep other controls available rather than forcing a tutorial.
4. **Season:** tighten the path from the first contract and rotation decision through playoffs and the next roster. Avoid opening new modes while the GM loop still needs unaided testing.

## Entry points for Claude Code or Codex

- `src/components/LandingScreen.tsx`, `TeamSelectScreen.tsx`, `ClubOfferScreen.tsx`: menu and takeover.
- `src/App.tsx`: screen and save wiring; `src/game/clubOffer.ts` shares actual season goals and delegation with the dashboard.
- `src/game/localSave.ts`: protected replacement and preview. Read [GM title and saves](GM_TITLE_AND_SAVES.md) before editing.
- `src/components/PlayerProfileScreen.tsx` and `src/styles/player-profile.css`: Courtside Slate sample. Reference it for legible numbers, strong focus, useful density, and restrained orange/teal accents.
- `src/components/LiveCoachingScreen.tsx`, `MatchResultScreen.tsx`, `StaffMatchReviews.tsx`: match-day and follow-through. Preserve the separation between recorded evidence and staff opinions.

Start with a small vertical slice and use fictional saves. Run `npm test` (lint, deterministic regression tests, production build). Browser acceptance: keyboard-only New GM Career → read an offer → back out safely → accept another club → play opener → reopen save. A visual-only pass should not change RNG, budgets, existing save formats or tactical outcomes. Document anything that was not tested on real TV/controller hardware.
