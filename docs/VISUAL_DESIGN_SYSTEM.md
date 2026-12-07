# Hardwood Dynasty Visual Design System

GM Mode puts the club, the career calendar and pending decisions first. Match nights use broadcast score graphics. The front office uses compact neutral panels for contracts, scouting and finances.

The established Midnight Broadcast direction combines a dark arena palette on match night with a quieter front office. Blue can identify analytics and gold can identify championship and club history records.

## Club colours and type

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

Fade the changing view over 120–180 ms. Keep the persistent header and calendar still. Short panels and the phone rise and fade over 180–220 ms and return focus to their opening control. A typing indicator requires a scheduled reply. Keep every control usable throughout a transition and honour both the game setting and the system’s reduced-motion preference.

On match night, briefly highlight the changed score and show the newest possession first. Mark quarter breaks with a short banner and keep a readable period label. Allow pause, substitutions and tactical changes when the competition rules permit. Playback speed controls presentation timing independently of simulation.

## Implementation order

1. Exercise the existing Bristol opening menu, dashboard and live scoreboard. Repeat with a contrasting club.
2. Reuse shared theme, scoreboard, table, focus and motion rules across desktop, mobile and TV. Use the same save format and match rules for all three.
3. Check full, small and one-colour club marks at their actual sizes, and inspect kits including the shorts. Preserve the player’s face when a transfer changes the jersey. Defer detailed artwork, 3D highlights and cinematic intros until the career flow is reliable.
