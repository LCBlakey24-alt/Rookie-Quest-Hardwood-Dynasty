# Midnight Broadcast implementation review

Reviewed base: `f53431777c1ba1643faa3a9c53b15c5f5a7d74c9` (main).

## Scope and findings

Inspected the repository structure, app routing/state orchestration, shared CSS cascade, branding assets, screen components and existing design/release documents. Exercised all 15 enabled management screens in a new Bristol career. This is a presentation and navigation review, not a line-by-line certification of every simulation module or every career state.

1. **Inaccessible content:** the body hid overflow while the app grew beyond the viewport. At 1366×768, document height ranged from 1226 to 4306 pixels. There was no workspace scroll owner. Setup and long roster/staff screens could hide controls.
2. **Conflicting visual rules:** an early `!important` block removed panel borders/backgrounds and overrode semantic success/warning colors. Later component styles could not restore the intended hierarchy.
3. **Navigation competition:** three preference panels preceded navigation, pushing lower destinations below the screen. The title used the current club crest in place of a game identity.
4. **Weak main menu:** the title was a plain text box with substantial unused space. Existing brand assets were not used by the active menu.
5. **Dashboard hierarchy:** the optional first-week guide preceded the next-match actions.
6. **Regression coverage:** CI only built the application. No viewport/navigation test guarded the clipping problem. No dependency lockfile was committed.

## Implemented

- A shared dark navy surface system, ivory text, gold prestige accents, orange action buttons and distinct green success/amber warning states. Retained the existing original team crests.
- A scalable crown-and-basketball companion emblem inspired by the supplied reference, used with a typographic lockup in the title and navigation and as the favicon. This is a companion interpretation; the uploaded raster logo is not reproduced pixel-for-pixel. Existing SVG brand assets remain available.
- A court-inspired main menu with a strong vertical menu, readable save card, edition information and cohesive settings/load panes. Background artwork uses CSS, with no external image/font dependency.
- Separated game identity and club identity. Preferences and the rating glossary live in an expandable sidebar section. Compact navigation retains accessible names and tooltips.
- Desktop workspace and navigation own scrolling independently. Setup owns its scrolling. Mobile uses a compact navigation rail. No vertical/horizontal document overflow in tested management screens.
- Match command panel appears before the optional guide. Panel borders, selected states, tables and action hierarchy apply throughout the game.
- Roster-to-player navigation saves/restores the workspace scroll position. View changes start at the workspace top.
- System reduced-motion preference, visible keyboard focus and sidebar expanded-state semantics.
- A committed dependency lockfile and repeatable browser regression test; CI now runs existing tests, the build and the browser checks.

## Validation

- `npm test`: 100 existing tests passed; TypeScript and Vite production build passed.
- `CHROMIUM_PATH=/usr/bin/chromium npm run test:ui`: 45 management screen/viewport combinations (1920×1080, 1366×768, 390×844), scroll reachability, player-profile return position, match-to-half-time-to-result flow and save/reload at all three sizes. No uncaught browser errors.
- Visually inspected main menu, dashboard and roster captures at desktop size, plus the narrow dashboard.

The browser smoke test uses a temporary browser profile and a new career; it does not touch a user's existing save. Run `npx playwright install chromium` once, then `npm run test:ui`, or provide `CHROMIUM_PATH` for an installed compatible browser.

## Remaining release work

This improves the web game's presentation and accessibility; it does not establish AAA or console release readiness. The following still need dedicated work:

- Gamepad navigation, input prompts, focus restoration across every modal and console/platform integration; TV mode is a display preference, not controller support.
- Desktop packaging, Steam APIs/cloud saves, offline install/update behavior and platform certification.
- Art direction review of every match, season-end and long-career state; bespoke team kits/portraits and audio.
- Long-career balance/soak tests, assistive-technology review, contrast audit and localization/text-scaling tests.
- Reduce the large initial JS bundle with deliberate code splitting. Vite still reports a chunk above 500 kB.
- Consolidate the remaining legacy styles into shared tokens/components. The obsolete flattening override is removed, but `broadcast.css` remains an integration layer over screen-specific styles.
- ESLint currently checks JS only; TypeScript is checked by the build, not a full TS lint configuration.

See `RELEASE_GAP_CHECKLIST.md` for the broader gameplay and product roadmap. Earlier audit documents describe older code and should not be treated as proof that their listed bugs still exist.
