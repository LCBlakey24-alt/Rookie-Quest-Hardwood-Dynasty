# Hardwood Dynasty Visual Design System

GM Mode puts the club, the career calendar and pending decisions first. Match nights use broadcast score graphics. The front office uses compact neutral panels for contracts, scouting and finances.

The established Midnight Broadcast direction combines a dark arena palette on match night with a quieter front office. Blue can identify analytics and gold can identify championship and club history records.

## Title and competition artwork

The title is the most atmospheric screen. An original courtside arena image carries the right half of the composition. The left half reserves quiet space for the game wordmark and career actions. Typography, focus outlines and menu labels stay live so they scale with the interface. The optional opening sequence gives the studio and game their own beat, supports immediate skip and respects reduced motion. [Opening sequence](art/opening-sequence.mp4) · [Title screen](art/title-screen.webp)

The 17 professional leagues and US College Basketball each have an original competition mark. The two Iberian divisions share a family resemblance. The 16 college conferences have secondary marks in the college standings. Use league identities in selection, standings and the draft room, and keep the managed club at the top of the GM dashboard. [League identities](art/competition-identities.webp) · [College conference emblems](art/college-conferences.webp)

All 290 professional clubs and 96 colleges have crests and distinct four-colour schemes. Each team has a wordmark face from the 12 fonts bundled with the game. The 12 British and 30 North American professional clubs have individually selected faces. The other teams have stable assignments from the same collection. Menus, scouting reports and statistical tables use the interface font. [Club and college identities](art/stock-team-identities.webp)

Bristol’s original bridge-and-wave badge and Orlando’s orbital comet each have a full badge, a small icon and a single-ink mark. The remaining clubs retain their British badge or share the drawn nickname and frame system. The 30 North American pro teams each have a selected display face, secondary colour and trim. The BSBL and NABL have new competition emblems. Club settings retain authority over saved colours, strip designs and uploaded crests. [Bristol and Orlando at game size](art/club-wordmarks.webp)

## Choosing a GM job

The desktop and TV club directory keeps the four competition regions beside the clubs. Selecting a league with a keyboard or controller focuses its first offer. A phone shows a single **Change league** control above the clubs. Every league uses the same display face here and in its standings. The British crown and North American star simplify below 29 px. [British club directory](art/british-club-directory.webp) · [North American club directory](art/north-american-club-directory.webp)

The British and North American backdrops are fictional venue illustrations created with the built-in image generator. The British brief called for a close-seated, single-tier hall with steel trusses and warm afternoon light. The North American brief called for several tiers, a centre-hung scoreboard and a cool blue upper bowl. Both use a courtside view with dark space on the left for live text. [British hall](../public/art/bsbl-arena.webp) · [North American arena](../public/art/nabl-arena.webp)

The backdrop behind the club header, the job offer, the fixture briefing, the match header and the broadcast follows the venue grade of the club whose court it is, not the league. The grades are Sports hall, Community arena, Regional arena, Major arena and Championship arena (`venueClasses`, `startingGrade` and `venueAt` in `src/game/arenaDevelopment.ts`). A club starts in the grade its league and reputation give it, and moves up when the GM opens a bigger arena. Each grade has its own picture (`public/art/venues/grade-0.webp` to `grade-4.webp`), chosen by `venueArt` in `src/components/venueArt.ts`. The Staff, Board & Finance, Training, Development, Roster and Tactics pages show an office, training hall or locker room that also steps up with the grade. A match records the grade it was played in, so an old report keeps the hall it happened in. Neutral courts and games without a recorded grade use the large stock arena.

Club cards show playing style, annual player budget, reputation and championships. Opening an offer brings the board objective, spare player and staff wages, squad and delegation choices together. Detailed budgets and all three kits expand in place. Returning takes the GM to the club they opened, including an edited custom club. [Bristol job offer](art/bristol-gm-offer.webp)

## Player media day and uniform artwork

The opening professional rosters contain 3,456 players, and the 96 colleges have 960. Each has an individual face generated from a stable appearance seed. Bristol’s ten and Orlando’s twelve also have original photographic-style media-day headshots, matched to the player and seed. The illustration appears while the packaged headshot loads and also covers a missing image. [Bristol’s squad](art/bristol-player-portraits.webp) · [Orlando’s squad](art/orlando-player-portraits.webp) · [Illustrated players](art/generated-player-portraits.webp)

### Career headshot studio

The ten named opening free agents in a new career have individual photographic portraits. Fourteen more original headshots are reserved for new domestic and overseas cohorts over seven seasons. The headshot studio creates further faces offline using the same 660 px photographic source material. Each player stores two small identity numbers and, where applicable, a reserve number. Clubs supply the jersey. The career never stores a growing collection of image files. [Compare studio portraits at dossier size](art/career-portrait-studio.webp) · [See the complete reserve bank](art/headshot-bank.webp)

The studio combines photographic eye, nose and lower-face regions registered to real pupil and nose landmarks, then shapes the jaw, cheekbones, forehead, eye spacing, nose and lips. The small roster image and large profile use the same proportions. The 24 original models provide the hair and facial-hair silhouettes, so these styles can recur. The starting professional squads keep their existing art. Loading an older career preserves the appearance of players already present, including an intake already prepared during the offseason.

For the reserve shoot, the built-in image generator produced one fictional athlete at a time, looking into the lens under the same soft upper-left media-day lighting as Bristol and Orlando. Every source includes the entire hairline, ears and neck on transparency, ready for the game’s jersey.

| Plate | Casting brief |
| --- | --- |
| 01 | Young adult, deep brown skin, short black coils, clean-shaven |
| 02 | Fair and freckled, copper waves, light ginger stubble |
| 03 | Warm tan complexion, straight black side part, clean-shaven |
| 04 | Olive complexion, thick dark curls, close beard |
| 05 | Deep brown skin, pulled-back cornrows, clean-shaven |
| 06 | Light olive skin, shaved scalp, full black beard |
| 07 | Medium brown skin, close curls and a fine moustache |
| 08 | Fair complexion, sandy blond crop, clean-shaven |
| 09 | Rich dark skin, tall coily top, short chin goatee |
| 10 | Tan complexion, dark hair tied low, stubble |
| 11 | Warm brown skin, thick brows, dark wavy sweep |
| 12 | Deep brown skin, shaved scalp and a boxed beard |
| 13 | Dark warm brown complexion, close fade, short sculpted beard |
| 14 | Pale and freckled, short ginger buzz, copper moustache |
| 15 | Warm tan complexion, wavy black fringe and undercut |
| 16 | Olive complexion, close dark waves, clean-shaven |
| 17 | Rich dark skin, loose twists, fine moustache |
| 18 | Light olive complexion, curly high top and widow’s peak |
| 19 | Medium brown skin, shaved head, shaped full beard |
| 20 | Fair complexion, blond hair tied back and light stubble |
| 21 | Deep dark skin, short waves, clean-shaven |
| 22 | Warm olive complexion, salt-and-pepper crop and compact beard |
| 23 | Golden brown skin, voluminous curls and a neat goatee |
| 24 | Dark brown complexion, medium afro, clean-shaven |

The masters are in `public/art/portraits/reserve/`. The five facial landmarks for each image are in `scripts/portrait-landmarks.json`. Run `python scripts/portrait_studio.py` with Pillow, NumPy and SciPy to rebuild the aligned feature sheets, 144 px assets and geometry. The shipped game reads the packaged images and runs its renderer in the browser. Keep the original files, geometry and selection rules of a shipped studio version together so that saved identities can be reconstructed.

The full squad opens from a club’s job offer. The British academy, college prospect board, unsigned market and North American draft room show the same faces used on the senior roster. A college player can wear school colours on draft night and then the signing club’s kit as a rookie. Unsigned players and overseas draft entrants wear a plain training vest.

The game draws the jersey separately. Roster and general rotation views use the current club’s home strip. Live substitutions use the home or away strip for that fixture, as do the scoring leaders on the match report. Home, away and alternate kit previews include jersey and shorts. [Live lineup](art/bristol-live-lineup.webp) · [Bristol and Orlando kit previews](art/player-and-kit-art.webp)

For each head, match the player’s saved features, hair, facial hair and starting age. Use the built-in image generator for one front-facing, eye-level media-day portrait on transparency, with a soft upper-left studio light. Include the whole head and neck to the collar line. Trim the transparent border, preserve the aspect ratio and export a transparent WebP to `public/art/portraits/`. The game supplies the shoulders and jersey. Run `python scripts/portrait_thumbnails.py` with Pillow to rebuild the 144 px compact images. Check the actual roster tile, substitution and dossier crops. The larger source is reserved for the dossier.

| Player | Individual art brief |
| --- | --- |
| Mason Reid | A 22-year-old wing with medium, warm brown skin, high cheeks, a silver-dyed buzz cut with dark roots, a separate moustache and chin goatee, and green-hazel eyes. A trace of a smile. |
| Kai Mercer | Warm cinnamon complexion, shaved scalp, grey-blue eyes, freckles and a short ash beard. |
| Dante Vale | Fair complexion, a sandy crop, hazel eyes and a full blond beard. |
| Owen Stroud | Dark complexion, centre-parted twists, grey-green eyes and a close chinstrap beard. |
| Theo Banks | Umber complexion, dark low fade, full beard and a small mark on his left cheek. |
| Archie Voss | Golden curls, amber eyes and a shaped full beard. |
| Kian Porter | Swept auburn hair, blue-grey eyes and a fine moustache. |
| Ellis Ford | Auburn locs tied up in a topknot and a small chin patch. |
| Ruben Scott | Silver hair swept back, grey-blue eyes and a short jaw beard. |
| Jamie Vale | Dark textured crop, freckles and a clean-shaven face. |
| Amari Avery | A 31-year-old guard with a deep brown complexion, a tapered face, short dark coils in a low fade, a shaped moustache and chin goatee, and warm brown eyes. A composed, appraising expression. |

## Bristol from the front office to the final score

The dashboard puts the club crest, name and record above the calendar. During the first week, the lineup decision names the opponent. The fixture card shows both club wordmarks and their home or away roles. On small screens and at enlarged text sizes the calendar scrolls with the page. Players can move along its seven days with touch, arrow keys or a controller. [Bristol dashboard](art/bristol-front-office.webp)

Management pages share a neutral slate surface, locally bundled Inter text and tabular numbers. The sidebar groups squad, recruitment, club and competition work. Roster filters sit above the scrolling rows. Both the default GM view and the league detail view show the British standings table with 24 px crests. [Bristol roster](art/roster-desktop.webp)

The live scoreboard keeps the clock between the two scores. The primary match control shares a strip with playback speed and the available coaching actions. The feed gives the latest recorded play its period and time. [Match night](art/bristol-match-night.webp) · [Phone layout](art/bristol-match-night-mobile.webp)

The final report reuses the scoreboard. A two-row table shows saved quarter or half scores and any overtime periods. Each club’s leading scorer comes from its full player box score, including ties. The links below the score lead to shot analysis, staff reviews and player totals. Older records with just a final score can still be opened. [Post-match report](art/bristol-match-report.webp)

## Design references

- Put playing style, budget and reputation on the club card. Put heritage and historical players under **Club background**. Sports Interactive describes using its overview to surface the most relevant information and letting the player ask for more detail. [Football Manager 26 interface design](https://www.footballmanager.com/fm26/features/fm26s-reimagined-user-interface)
- Give each league a recognisable silhouette and a consistent relationship between its mark and lettering. EuroLeague’s brand guide sets out how symbol, palette and type work together across media. The artwork here was drawn for these fictional competitions. [EuroLeague brand guide](https://brandcenter.euroleague.net/en/assets/492/EuroLeague)
- Use a condensed display face where there is room to enjoy it. Preserve a readable interface family and tabular figures in reports. Barlow Condensed comes from a family influenced by public signage. [Barlow Condensed design notes](https://fonts.adobe.com/fonts/barlow-condensed)
- Place controls and small text on a predictable surface. Use a 4.5:1 target for ordinary essential text. Keep a visible focus outline and an explicit label for selected or injured states. Give players control over text scale and motion. [Xbox contrast guidance](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) · [Text display](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) · [Motion settings](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117)

## Club colours and type

In **New GM Career → Create a custom club**, the font gallery sets the club name in each of the twelve bundled display families. The kit editor shows the selected shirt’s chest text in the same collection. Each strip starts with the club face and can keep a separate choice. [Club font collection](art/club-font-collection.webp)

Players can start with Harbour Blue, Court Plum, Forest Gold, Red Brick, Ice Blue or Midnight Copper, edit all four colours, and restore the custom colours they were trying before a preset. The front office preview uses the same crest, wordmark, surfaces and action colour as the job offer and career. [Colour editor](art/club-colour-editor.webp) · [Two custom GM dashboards](art/custom-club-dashboards.webp)

| Club setting | Interface use |
| --- | --- |
| Base | Dashboard canvas. Darken the interface surface when the chosen colour would obscure the text. |
| Primary | Active navigation and key actions. Use the contrast-tested interface accent on dark panels. |
| Secondary | Supporting accents in the club header and match presentation. |
| Trim | Small details such as the divider beside the club record. |

Keep the original kit choices in the save. Derive interface colours in `src/game/clubTheme.ts`. Use text as well as colour for injuries, warnings and positive outcomes. The meaning and colour of these states stay consistent across clubs.

Use the club display face for the club name, wordmark and jersey. Menus, scouting reports, financial tables and the game clock use the interface font with tabular numerals. Use a full badge at header size, a simplified motif in table rows and a one-colour mark where the artwork must take the foreground colour. Keep uploaded club identity assets when present.

| Shared state | Text colour on a dark surface |
| --- | --- |
| Success | `#82e2ad` |
| Warning | `#ffd18b` |
| Injury | `#ffabb3` |

## Opening menu and dashboard

The menu offers New GM Career, Load Game and Settings. A current career adds Continue and shows the club and season. Feedback stays in its own menu entry.

Lead the dashboard with the managed crest, club name and record. The next row shows the compact seven-day calendar, or fixture preparation slots where the league uses them. Keep the game mark small in the corner or footer. Surface genuine decisions such as an unanswered player, a staff deal nearing expiry or the next fixture. Allow the GM to inspect the evidence, delegate or leave the choice open.

The dashboard can also show league position, board confidence, results, squad risk and staff opinions. Keep supporting detail one click away.

## Roster Target

Roster should feel like squad management, not just a list.

Required layout:

- Squad summary strip.
- Player table.
- Filter tabs.
- Selected player panel.
- Attribute/status indicators.
- Contract/development/fatigue badges.

Future target:

Clicking a player row should show a player detail panel on the right.

## Tactics Target

Tactics should feel like a basketball coaching board.

Required layout:

- Court-style starting five layout.
- Rotation list.
- Tactical identity panel.
- Sliders/options for pace, spacing, defence, rebounding, press intensity.
- Assistant warnings.

This screen should be one of the most visually basketball-specific screens in the game.

## Matchday Target

Matchday should become a three-step flow.

### Step 1: Preview

Show:

- Opponent.
- Venue.
- Form.
- Win probability.
- Key matchup.
- Staff recommendation.

### Step 2: Simulation

Show:

- Quarter progress.
- Scoreline.
- Momentum/flow.
- Pause and Slow, Medium and Fast playback.

### Step 3: Post-Match Report

Show:

- Final score.
- Top performers.
- Team stats.
- Condition report.
- Development report.
- Inbox reactions.

## Offseason Target

Offseason should feel like a major game phase.

Required layout:

- Season complete title.
- Champion spotlight.
- User season verdict.
- Offseason checklist.
- Player ageing report.
- Contract expiry report.
- Development/regression report.
- Start next season button.
- Dynasty history panel.

## Component System

### Panels and actions

Use quiet, readable panel surfaces with restrained borders. Give the primary action and current navigation item the managed club’s readable accent. Use a neutral treatment for secondary actions and labelled semantic colours for a decision that carries a risk.

### Chips / Badges

Use chips for status clarity.

Examples:

- Healthy.
- Tired.
- Injured.
- Playoff Zone.
- Board Concern.
- Win Now.
- Expiring.
- Development Priority.

### Tables

Tables should look designed.

Required:

- Styled rows.
- Clear headers.
- Hover state.
- Compact stat columns.
- Badges/status markers.
- Better spacing.
- No raw HTML-table feel.

## Motion

The GM content pane fades over 150 ms. The header, calendar and data rows stay still. The phone and settings panels rise and fade over 200 ms. Closing releases focus and pointer input immediately. Keyboard, D-pad and left stick can move to the next control during these transitions. Both the saved motion preference and the system preference take effect. [Front office motion](art/front-office-motion.mp4)

A score increase briefly lights the changed total and shows the points gained. New entries appear at the top of the play feed. A quarter-ending cue settles into the lineup and tactics reminder while the GM can already use those controls. Filtering the feed or changing motion settings on a paused game keeps the displayed match state. [Match night motion](art/match-night-motion.mp4)

On a TV, the filled title-menu row follows controller focus. Select goes into the highlighted item. Back closes a dialog or returns to the previous setup screen. The shoulder buttons jump between the GM navigation menu and the current screen. Check at 1080p TV distance and on a laptop before checking phone layouts.

## Implementation order

1. Exercise the existing Bristol opening menu, dashboard and live scoreboard. Repeat with a contrasting club. Run the desktop and TV controller checks first.
2. Reuse shared theme, scoreboard, table, focus and motion rules across desktop, mobile and TV. Use the same save format and match rules for all three.
3. Check full, small and one-colour club marks at their actual sizes, and inspect kits including the shorts. Preserve the player’s face when a transfer changes the jersey. Long cinematics and 3D highlights remain later work.
