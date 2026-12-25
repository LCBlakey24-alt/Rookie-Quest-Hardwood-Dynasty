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

## Single-screen roster candidate (24 December 2026)

Normal-size landscape desktop/TV surfaces (at least 981×650) now have a candidate senior-squad page using real section navigation and bounded collection pages: two player cards on shorter displays, four on taller displays; explicit previous/next, exact page counts, sort/filter resetting to page one, squad summary, attribute strengths and paged history. All player rows and the original rating, minutes, role, condition and season-stat information remain accessible, with profile/compare/academy actions retained. Back returns to the previous selected player row, and explicit Back to Dashboard plus one open sidebar group prevents an overflowing menu. The compact layout uses original text sizing and does not apply fixed viewport clipping, CSS scaling, or hidden document overflow. A longer unusual content item may still grow rather than clipping; layout QA must catch it.

Coverage gates in `test/browser/roster_single_screen.py`: 1280×720 Compact and 1920×1080 TV; assert root document width/height do not overflow; check all visible action hit targets, page through every unique player, reset filters, open/reopen a profile, view summary/strengths/history pages and switch sidebar groups; simulated pad selection. `test/single-screen-pages.test.mjs` covers unique collection coverage and bounds after data changes. Script syntax and deterministic tests locally verified; actual browser execution gated by CI (local Chromium missing). Do not mark strict viewport tests as passed until the actual browser workflow passes.

Per-route coverage remains intentionally explicit: roster list/summary/strengths/history are the candidate; full player profile, academy, comparison, Dashboard, global recruitment and trades, GM/staff, match, finance, development, training, schedule, league/results and all other routes still need dedicated single-screen redesign and independent tests. The existing paginated Console club directory is unchanged; normal-density career setup still scrolls. Landscape phone, portrait phone, enlarged accessibility text and unsupported sizes retain the existing readable scrolling fallback. Landscape mobile at standard type still needs its own compact panel/touch treatment before declaring one-screen acceptance. Browser checks are not physical Xbox tests.

## Dashboard section candidate (25 December 2026; stacked after roster)

Normal-text landscape desktop/TV Dashboard now separates the next match, opening lineup, date advances, staff routine, club status, manager tasks, recent form, standings and kits. Match day stays the default, Continue/Skip opens it even from another tab, and navigation retains one expanded category. League standings and tasks use bounded previous/next pages and full counts, rather than a clipped scrolling table. Existing card actions, saved career behavior and rich detail disclosures are retained. This is not a complete every-page conversion: expanded matchup briefing, full kit editing and exceptional long decision content still reflow, and recruitment/profile routes and mobile landscape need their own conversion. Portrait and enlarged type retain the original natural page layout.

The browser gate exercises the selected sections and all unique standings rows at 1280×720 and 1920×1080, synthetic pad selection, game settlement and cold reload; it checks document extent and visible controls' actual bounds/hit targets without masking scrollbar overflow. Only report the specific passed viewport checks once the exact candidate's CI run completes. Full-page and certification readiness are independent.

## Recruitment and scouting dossier candidate (25 December 2026; stacked on Dashboard)

The world player directory retains all country, age, position and league filters while using bounded two-column player pages with exact counts. Profile return restores the original player control and its directory page. A normal-sized desktop/TV scouting dossier now uses Overview, Match record, Core skills, Shooting (18 locations), Movement and technique, Physical profile, and Scouting reports pages. Active-club attributes remain exact; external ratings still use the same observed/stale/unknown evidence, not hidden private ratings. All profile cards remain reachable via explicit previous/next pages. On small screens or enlarged text, the original full-detail reflow remains.

The free-agent list has a bounded player pool, an explicit More filters page (age, style, sorting, affordability, shortlist), and dedicated league rules, academy, comparison and past decision sections. Search, position, shortlist, negotiation, academy and evidence logic are unchanged. Expanded public sample details, comparison/academy, transfer negotiation, regional scouting maps, the team's separate roster-specific full dossier, and mobile landscape remain further layout work, not claimed single-screen. Actual CI browser coverage exercises both 1280×720 and 1920×1080, filtered results, page/focus restoration, own attribute coverage and unknown opposing skills. No production deployment or native console claim.

## Club offer: normal-text TV and Console layout (25 December candidate)

The existing offer measured 1,021 px tall on a 720 px TV viewport, with the Accept
job action over 200 px below the screen. At 1080p it measured 1,289 px. The new
TV/Console offer splits into Overview, Budget, Squad, Responsibilities, Arena and
Kits. The board objective and accept/back actions stay visible, manager name and
identity remain on Overview, and roster pages preserve every player without
clipping. Y focuses Accept job (A confirms), while B returns to the original
club card. Preserve the readable original flow in Standard/Compact, narrow or
enlarged-text layouts; detailed popups such as manager customization and uniform
inspection retain their own layout. Browser acceptance at 720p and 1080p must
verify actual document extent and hit targets, all squad rows, kit front/back,
pad launch, acceptance, and cold reload. No native Xbox release is implied.

## Manager-first career candidate

Starting a new GM career now confirms the manager's name, age, background and
starting skill distribution before club discovery. The temporary draft carries
across league/club offers, can be edited, and is not persisted as a career until
Accept job; older existing careers are not migrated or required to make a new
profile. The offer reports actual wage and staff allowances, separate arena cash,
scouting and eligible transfer fee budgets, opening board targets/priority, roster
asking-price estimate where applicable, reputation and forecast, venue art and
seating. An estimated sum of fees is not a full enterprise valuation and is not
guaranteed revenue. Arena opening cash uses the existing game seed of £85k
rather than promising a new board grant. Staff and signing story enhancements
use the existing career state. Actual title receipts are separate from the
season championship archive; only settled supported championships receive them.
