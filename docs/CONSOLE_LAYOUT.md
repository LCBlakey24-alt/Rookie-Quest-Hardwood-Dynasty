# Console layout: screen-by-screen design

The product owner wants important actions visible without mouse-wheel scrolling, particularly on future console hardware. A 16:9 720p or 1080p screen is the baseline. Keep accessibility text scaling and the existing Standard, Compact, Extra compact and TV layouts; Console is an opt-in preview, not a console release. Never hide essential controls or shrink the whole page with CSS transforms to claim everything fits.

## First slice

The Console interface layout tightens shared management-page spacing. Club selection uses a single competition selector, a page indicator and Previous/Next buttons, with viewport-aware groups of clubs. Search and shortlist results paginate too. Returning from a club offer restores the original offer focus. All club cards stay accessible. Opening detailed content or increasing text size may legitimately require scrolling until each detail screen is redesigned.

## Next screens to convert

- Dashboard: top calendar/advance, next match and urgent decisions on one screen; separate Today's tasks, club progress and kit collections into controller-selectable pages.
- Club offer: pinned accept/back actions, Budget, Squad and Responsibilities tabs; preserve custom club form and returning keyboard focus.
- Sidebar: visible navigation categories, switch groups with shoulder buttons; no offscreen essential destinations.
- Roster, free agents, staff, contracts, scouting and transfers: table pages/filters, persistent selected row, separate detail screen and back-to-row focus. Always show the count and current page, no inaccessible overflow.
- Schedule and league/standings: paginated week/month and season data, division and fixture filters, no unreadably tiny text. Preserve statistics and horizontal table access.
- GM Office, Board & Finance, development and training: compact summary with explicit detail tabs; match-day finance and notices on visible screen; don't remove any management decisions.
- Match day, live coaching and results: primary Tip Off/pause/tactical decisions remain visible; separate full box score, replay, analytics and reports. Long reports need meaningful section breaks and accessible navigation.
- Solo Player and Story Career: compact character creation steps; locker room summary, training, contract offers, journal and historical results as distinct pages.

## Acceptance

At 1024×600, 1280×720, 1920×1080 and real console/TV hardware, verify the primary controls and page navigation are visible, hit-testable and keyboard/controller accessible, with no mandatory free scrolling in normal text settings. At 150% and 200% text size prioritize legibility/reflow over visual density; scrolling remains a safe fallback. Verify every page of every supported league and preserve saves. No simulation or data removal for presentation changes.
