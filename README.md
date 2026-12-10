# Hardwood Dynasty

A fictional basketball management game prototype.

## Vision

Hardwood Dynasty is a web-based basketball management game where players build a fictional franchise, manage rosters, set tactics, simulate seasons, develop talent, and eventually experience a dedicated player career mode.

## Early Direction

- Fictional teams and players first
- Web-based prototype
- Manager mode as the first playable loop
- Player career mode planned after the match/season engine works
- Dark sports command-centre UI using the Midnight Court theme

## First Playable Target

The first target is a small but working loop:

1. Pick a fictional team
2. View the roster
3. Set a starting five
4. Simulate the next match
5. View the result and box score
6. Update the league table
7. Progress through a season

## Project roadmap

[Current milestones](docs/ROADMAP.md) · [Global leagues and club growth](docs/GLOBAL_LEAGUES_AND_CLUB_GROWTH.md) · [Text-first Player Career](docs/PLAYER_CAREER.md)

## Design and verification

[Midnight Broadcast review](docs/BROADCAST_DESIGN_REVIEW.md) describes the current visual system, fixes and remaining release work.

- `npm ci` installs the locked dependencies.
- `npm test` runs the game tests and production build.
- `npx playwright install chromium` then `npm run test:ui` checks navigation, viewport containment, player-profile return position and career persistence. Set `CHROMIUM_PATH` to use a system Chromium instead.

[Club identities](docs/CLUB_IDENTITIES.md) lists every club’s crest, display font and home palette, including how the GM interface adopts saved custom colors.
