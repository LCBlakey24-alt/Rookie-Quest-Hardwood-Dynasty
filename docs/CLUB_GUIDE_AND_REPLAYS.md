# Club guide and replay library

This review branch builds on `feature/career-game-day` at `bcc1d42`. These changes are verified in the candidate. The public playtest is separate.

## Finding your club

Open **League → Club guide** in a GM career. Switch clubs with the arrows or the selector to see the badge, colours, wordmark, founding year, home venue, crowd tradition and all three strips. Switching the guide does not change your managed club. College supporters and venues appear on the prospect board.

The 290 professionals in 17 leagues and 96 schools in 16 conferences have distinct nicknames, codes, palettes, display styles, home courts and traditions. The display styles share licensed font files. The new names replace repeated generic names in the domestic leagues and colleges. Ljubljana now uses Zmaji. Existing artwork is retained, including both sizes of the 14 Greek crests corrected to their cities. Uniform IDs and fabric images remain unchanged.

The save reader recognises previous stock names by permanent franchise ID, city, name and code. User renames, custom colours, uploaded art, contracts and kits survive. Already published news, pending games and historical selections can still show the names in use at the time.

## Watching a game again

Finish a **Coach Live** match and go to **Results → Replay library**. Filter by season, club, code, stage or round. Older recordings may have no round identifier. **Watch** opens the original sequence of recorded events, including substitutions. The replay menu can show highlights, scoring plays, all plays or a single period. **Report** opens the saved box scores and available shot maps. Playback never reruns the simulation or changes the result.

The latest live event feed stays directly available. Completing a later match compresses earlier recordings individually. All valid recordings for the current season are retained. On rollover, up to 120 past games are kept newest first within a 3 MiB budget for encoded recording data. Reports and permanent season history are independent of that limit. Use named careers for multi-season play because legacy browser storage can fill up sooner. Save exports carry their recordings offline.

A previous career can supply only the recordings still present in its save. Quick Sim and games whose footage was already discarded cannot provide court replays. A damaged optional recording is skipped or marked unavailable. The court infers player routes, jumps, ball flight and camera movement from the recorded events.

## Candidate checks

- `npm ci`, `npm run kits:check` and `npm test`. The suite covers all 290 professional opening games, archived events, old save imports, multiple seasons, malformed packets and the retention limits. Kit checks cover 870 designs and 3,480 transparent images.
- With a production build served locally, run `GAME_URL=http://127.0.0.1:8879 CHROMIUM_PATH=/usr/bin/chromium python test/browser/replay_archive.py`. Repeat with `league_identities.py`, `tactical_court.py`, `live_match_motion.py`, `live_scoreboard.py`, `shot_film.py`, `club_reports.py`, `fixture_briefing.py`, `result_scorecard.py`, `fixture_calendar.py`, `club_identity.py` and `solo_player_career.py`.
- A previous-build Bristol export retained its 114–105 Glasgow match through a season rollover, reload and another live game. Season filters separated the two meetings.
- Physical controllers, consoles, Steam installation and long-term device storage limits remain release checks.
