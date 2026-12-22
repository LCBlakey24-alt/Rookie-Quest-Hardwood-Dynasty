# GM dashboard: club first

The managed club name, crest and league record lead the page. The slim rolling calendar sits directly beneath the heading and stays pinned when scrolling. It still lists all seven days with training, fixtures and the link to Full schedule. The live-match and half-time calendar remains an optional compact disclosure.

Before the first fixture, the GM can expand Set your opening lineup directly below the calendar, select or delegate the rotation and see the saved plan. They can also go straight to Coach Live, Sim to Half-Time or Quick Sim My Next Game. The kits remain available in a separate disclosure. When staff contracts approach expiry, Review staff deals opens the staff screen from the calendar.

The sidebar is for navigation and settings, not branding. The small Hardwood Dynasty court mark sits at the lower right of the Match Day panel (or the page footer in other GM sections) and does not cover controls. Escape and Done close the Settings dialog and return focus to its button. The sidebar toggle keeps the same saved preference. Skip to match day measures the current sticky calendar and puts the focused panel below it. None of these changes alter matches, training, or saves.

## Layout pass (December 2026)

Status: implemented locally and checked with the browser scenarios listed in the pull request. Not yet verified in a release candidate or live. Screenshots: [docs/screenshots/gm-layout-pass](screenshots/gm-layout-pass/).

- **Today card:** Club routine is now a Today card directly below the match card, so the match controls stay on the first screen on phones. It shows the day's session (practice, recovery or match day), the weekly default and the days to tip-off. Governor briefings and board meetings appear here on their day.
  - *Who runs the week* has a Hands-on / Delegate to staff toggle plus the separate Training lead and Lineup lead choices.
  - *This week's practice* holds the Tuesday and Thursday choices, or the staff recommendation when training is delegated.
  - Review staff plans, Manage individual training (or Open training calendar) and Open Medical Room sit underneath as small buttons.
- **Continue button:** Moving the career forward lives in one place: a Continue button fixed in the bottom-right corner of every front-office page, not only the Dashboard. It shows **Advance One Day** (or **Advance Prep Slot** outside the BSBL) with the next day's plan above it. When a board meeting or Governor briefing the GM booked is due, it becomes **Go to board meeting** or **Go to governor briefing** and opens Board & Finance at that meeting. It never advances past a booked meeting: the meeting's own buttons attend it, send the secretary, cancel it or skip it. On match day it becomes **Go to match day**, which opens the Dashboard at the match card, or **Go to playoff game**, which opens the Playoffs screen. After the club's games it offers **Finish league games**, then **Go to playoffs**, then **Go to season summary**. It is hidden on the page it would open and while a match is in progress. The rule is `nextContinueStep` in `src/game/continueStep.ts`. Y on a pad or Space on a keyboard jumps to it.
- **Compact header:** On every page except the Dashboard, the club masthead shrinks to one line and the week strip shows each day on one line (two short lines below 1500px wide), so the page starts much higher on a 1080p monitor or a Steam Deck.
- **Same layout in every league:** The League and Playoffs pages are now one page each for all 17 leagues, instead of separate British, North American, Iberian/European and national versions.
  - *League* has the heading, a collapsible Competition rules box, four summary cards (Your position, League leader, Playoff cutline, Games remaining) and the same table columns everywhere: Pos, Team, P, W, L, Win%, PF, PA, +/- and a Projected column (Playoffs, Play-In, Outside, Relegation or Promotion). NABL shows one table per conference and the JPL one per division. Each league's own panels, such as the Iberian pyramid, sit below the table. The zones come from `tableZone` in `src/game/leagueTable.ts`.
  - *Playoffs* shows the playoff race until the regular season ends, then the bracket: four summary cards, Postseason control and Seeds and threats, the actions in one row, and a panel per stage with a card per matchup. Single games (BSBL) and series (every other league) use the same cards; a series shows games won, its length and the next host. Stages not drawn yet show as locked. The rules are `bsblPlayoffView` and `seriesPlayoffView` in `src/game/playoffView.ts`.
  - The Trade Centre is the same page in every league, with each league's own trade deadline (see the trade inbox note).
  - The compact header has a fixed title height, so every club's header is the same height whatever its wordmark font.
  - The header backdrop follows the club's venue grade instead of its league, and moves up when the GM opens a bigger arena (see the visual design system).
- **Dashboard cards:**
  - Three cards sit under the match card: League position (with the record), Board confidence, and Squad availability (fit players out of the squad, plus injured, tired and near-growth counts).
  - Below them are Manager tasks and the Season objective, then the latest result beside the league table. The table adds games played and points difference, and highlights your club.
  - Sim health, the repeated record, the save card and the games-simulated count are no longer on the dashboard.
  - The career save (last saved, Export Save, Load or import a save) is now in Settings. Club kits sit at the bottom of the dashboard.
- **Inbox:**
  - Messages are an ordinary list: an unread dot, the title, a preview and small type, tag and due-round pills. *Urgent*, *Pinned* and *Overdue* show as coloured pills.
  - Each message keeps its Open action, plus Mark read, Pin, Snooze and (for fixtures) Resolve.
  - All, Unread, Pinned and Snoozed filters show their counts, with type chips and search beside them. The seven count cards and the duplicate priority stack are gone.
- **Controls:**
  - Secondary buttons on the Dashboard, Results and Playoffs pages now look like buttons. An older rule had stripped them to plain text there; the office pages already had the fix.
  - Dropdowns, search boxes and the practice plan box use the dark theme on every GM page.
- **Board & Finance:**
  - The three ticket prices are side-by-side choices with the selected one outlined.
  - Finance figures are plain right-aligned values.
  - Director booking buttons sit inline, with each director's brief on its own line.
  - The Wage position card is only shown beside Board expectations, because the Wage status card already gives the same figure.
- **Calendar strip on phones:** days snap into place and the right edge fades, to show the strip scrolls.

Nothing here changes simulation, training, finances or saves. The inbox's read, pinned and snoozed state uses the same stored preference as before.

